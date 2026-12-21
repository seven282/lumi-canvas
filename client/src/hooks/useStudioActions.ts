// Studio node actions: editor clip operations wired to the
// existing timeline, subtitle QC and per-shot video generation.
import { api } from "../api";
import { sortedShots } from "../lib/node-utils";
import {
  rangeLabel, smartSubtitleUpdates, type StudioActionFn,
} from "../lib/studio";
import { SUBTITLE_STYLES, subtitleStyleOf } from "../lib/timeline-keyframes";
import type { CanvasNode, StringMap } from "../lib/types";
import type { ShowNotice } from "../lib/app-shared";
import { patchOrRefetch, type PatchBoard } from "../lib/board-patch";
import { parseScriptAssets, publishCheck, scriptDoctor, splitScriptShots } from "../lib/script";
export interface VideoFocus { shotId: number; nonce: number }
export function useStudioActions(props: {
  nodes: CanvasNode[]; readOnly: boolean;
  batchUpdateNodes: { mutate: (a: {
    updates: { id: number; data: StringMap }[];
  }) => void };
  updateNode: { mutate: (a: { id: number; data: StringMap }) => void };
  invalidateBoard: (reason: string) => void;
  patchBoard: PatchBoard;
  pickImageFor: (id: number | null) => void;
  setSelectedId: (id: number) => void;
  setShowTimeline: (v: boolean) => void;
  setVideoFocus: (v: VideoFocus) => void;
  showNotice: ShowNotice;
}): StudioActionFn {
  return (action, node, shot, range) => {
    const shots = sortedShots(props.nodes);
    if (action === "open-timeline") {
      props.setShowTimeline(true);
      return;
    }
    if (props.readOnly) return;
    if (action === "smart-subtitles" || action === "subtitles") {
      const targets = action === "subtitles" && shot ? [shot] : shots;
      const { updates, fixed } = smartSubtitleUpdates(targets);
      if (!updates.length) {
        props.showNotice(targets.some((s) => s.data.dialogue)
          ? "字幕已与台词对齐，无需修改"
          : "没有台词，先给镜头写台词（智能字幕按台词生成，非语音识别）");
        return;
      }
      props.batchUpdateNodes.mutate({ updates });
      props.showNotice(
        `智能字幕已按台词写入 ${updates.length} 镜（${fixed} 处修正，含去重；非语音识别）`);
      return;
    }
    if (action === "subtitle-style") {
      const cur = subtitleStyleOf(shots[0]?.data.subtitleStyle).key;
      const i = SUBTITLE_STYLES.findIndex((s) => s.key === cur);
      const next = SUBTITLE_STYLES[(i + 1) % SUBTITLE_STYLES.length]!;
      props.batchUpdateNodes.mutate({
        updates: shots.map((s) => ({
          id: s.id, data: { ...s.data, subtitleStyle: next.key },
        })),
      });
      props.showNotice(`字幕样式「${next.label}」已应用全片 ${shots.length} 镜`);
      return;
    }
    if (action === "add-shot" || action === "backflow") {
      const total = shots.reduce((sum, x) =>
        sum + (Number.parseFloat(x.data.duration ?? "") || 3), 0);
      const final = props.nodes.find((n) =>
        n.kind === "shot" && n.data.shotRole === "final");
      void (async () => {
        try {
          if (action === "backflow" && final) {
            props.updateNode.mutate({ id: final.id, data: {
              ...final.data, duration: `${total} 秒`,
              dialogue: shots.map((x) => x.data.dialogue)
                .filter(Boolean).join(" "),
            } });
            props.setSelectedId(final.id);
            props.showNotice("剪辑结果已回流成片卡");
            return;
          }
          const { node: created } = await api.createNode({
            boardId: node.boardId, kind: "shot",
            title: action === "backflow" ? "成片 · 剪辑器结果"
              : `镜头 ${String(shots.length + 1).padStart(2, "0")}`,
            x: Math.round(node.x + node.w + 64),
            y: Math.round(node.y + shots.length * 24),
            w: 288, h: 300, color: "lime",
            data: action === "backflow"
              ? { shotRole: "final", duration: `${total} 秒`,
                  dialogue: shots.map((x) => x.data.dialogue)
                    .filter(Boolean).join(" ") }
              : { seq: String(shots.length + 1), duration: "3 秒" },
          });
          patchOrRefetch(props.patchBoard, props.invalidateBoard, { nodes: [created] });
          props.setSelectedId(created.id);
          props.showNotice(action === "backflow"
            ? "剪辑结果已回流画布成片卡" : "新片段已上轨");
        } catch { props.showNotice("操作失败，请再试一次"); }
      })();
      return;
    }
    if (action.startsWith("script-") || action === "publish-check" || action === "previs") {
      const body = node.data.scriptBody || node.data.text || "";
      void (async () => {
        try {
          const mk = async (kind: "note" | "character" | "shot", title: string, i: number, data: StringMap) => {
            const { node: created } = await api.createNode({
              boardId: node.boardId, kind, title,
              x: Math.round(node.x + node.w + 64), y: Math.round(node.y + i * 220),
              w: 288, h: 200, color: "lime", data,
            });
            return created;
          };
          let created: CanvasNode[] = [];
          if (action === "script-doctor") {
            created = [await mk("note", "剧本医生报告", 0, {
              text: scriptDoctor(body).map((d) => `${d.area}：${d.ok ? "✓" : "!"} ${d.note}`).join("\n"),
            })];
          } else if (action === "script-assets") {
            const a = parseScriptAssets(body);
            const names = [...a.characters.map((n) => ["character", n] as const),
              ...a.scenes.map((n) => ["note", `场景 · ${n}`] as const),
              ...a.props.map((n) => ["note", `道具 · ${n}`] as const)];
            if (!names.length) { props.showNotice("未解析到资产，先在正文写角色：/场景：/道具："); return; }
            for (let i = 0; i < names.length; i++) {
              const [kind, title] = names[i]!;
              created.push(await mk(kind, title, i, { text: "跨集复用资产，确认后再批量生成" }));
            }
          } else if (action === "script-shots" || action === "previs") {
            const rows = splitScriptShots(body);
            if (!rows.length) { props.showNotice("正文为空，先写剧本正文"); return; }
            for (let i = 0; i < rows.length; i++) {
              created.push(await mk("shot", rows[i]!.title, i, {
                seq: String(i + 1), dialogue: rows[i]!.dialogue, duration: "3 秒",
                shotSize: "中景", camera: "固定机位",
                scene: action === "previs" ? "低成本预演：先看节奏再逐镜生成" : "",
              }));
            }
          } else {
            created = [await mk("note", "发布检查", 0, {
              text: publishCheck(shots).map((d) => `${d.area}：${d.ok ? "✓" : "!"} ${d.note}`).join("\n"),
            })];
          }
          patchOrRefetch(props.patchBoard, props.invalidateBoard, { nodes: created }, created.length);
          if (created[0]) props.setSelectedId(created[0].id);
          props.showNotice(`已落回画布 ${created.length} 张卡`);
        } catch { props.showNotice("操作失败，请再试一次"); }
      })();
      return;
    }
    if (!shot) return;
    props.setSelectedId(shot.id);
    if (action === "replace") {
      props.pickImageFor(shot.id);
      props.showNotice("选一张图换这一镜的素材，其余镜头不变");
    } else if (action === "reshoot" || action === "range-regen") {
      if (range)
        props.updateNode.mutate({
          id: shot.id,
          data: { ...shot.data, regenRange: range.join("-") },
        });
      props.setShowTimeline(true);
      props.setVideoFocus({ shotId: shot.id, nonce: Date.now() });
      props.showNotice(range
        ? `只重生成这一镜 ${rangeLabel(range)}，其余镜头保留；失败不会换成图片`
        : "只重拍这一镜，其余镜头保留；失败不会换成图片");
    } else if (action === "trim" && range) {
      props.updateNode.mutate({ id: shot.id, data: {
        ...shot.data, duration: `${(range[1] - range[0]).toFixed(1)} 秒`,
        trimRange: range.join("-"),
      } });
      props.showNotice(`片段已裁剪到 ${rangeLabel(range)}`);
    } else if (action === "split") {
      const at = range?.[0] && range[0] > 0.4 ? range[0]
        : (Number.parseFloat(shot.data.duration ?? "") || 3) / 2;
      const dur = Number.parseFloat(shot.data.duration ?? "") || 3;
      void (async () => {
        try {
          const { node: created } = await api.createNode({
            boardId: shot.boardId, kind: "shot",
            title: `${shot.title || "镜头"} · 后半`,
            x: Math.round(shot.x + shot.w + 48), y: Math.round(shot.y),
            w: shot.w, h: shot.h, color: shot.color,
            data: { ...shot.data, duration: `${(dur - at).toFixed(1)} 秒`,
              dialogue: "", subtitleText: "" },
          });
          const ordered = [...shots];
          ordered.splice(shots.findIndex((x) => x.id === shot.id) + 1,
            0, created);
          props.batchUpdateNodes.mutate({ updates: ordered.map((x, i) => ({
            id: x.id, data: { ...x.data, seq: String(i + 1),
              ...(x.id === shot.id
                ? { duration: `${at.toFixed(1)} 秒` } : {}) },
          })) });
          patchOrRefetch(props.patchBoard, props.invalidateBoard, { nodes: [created] });
          props.showNotice("片段已分割成两镜，顺序已重排");
        } catch { props.showNotice("分割失败，请再试一次"); }
      })();
    } else if (action === "move-left" || action === "move-right") {
      const i = shots.findIndex((x) => x.id === shot.id);
      const j = i + (action === "move-left" ? -1 : 1);
      if (j < 0 || j >= shots.length) {
        props.showNotice("已经在轨道尽头");
        return;
      }
      const ordered = [...shots];
      [ordered[i], ordered[j]] = [ordered[j]!, ordered[i]!];
      props.batchUpdateNodes.mutate({ updates: ordered.map((x, k) => ({
        id: x.id, data: { ...x.data, seq: String(k + 1) },
      })) });
      props.showNotice("片段顺序已移动，时间线同步更新");
    } else if (action === "separate-audio") {
      const existing = props.nodes.find((n) =>
        n.kind === "audio" && Number(n.data.sourceShotId) === shot.id);
      if (existing) {
        props.setSelectedId(existing.id);
        props.showNotice("这一镜的音频已分离成音频卡");
        return;
      }
      void (async () => {
        try {
          const { node: audio } = await api.createNode({
            boardId: shot.boardId, kind: "audio",
            title: `${shot.title || "镜头"} · 音频`,
            x: Math.round(shot.x), y: Math.round(shot.y + shot.h + 48),
            w: 288, h: 180, color: "teal",
            data: {
              sourceShotId: String(shot.id),
              sound: shot.data.sound ?? "",
              dialogue: shot.data.dialogue ?? "",
              duration: shot.data.duration ?? "",
            },
          });
          const linked = await api.createEdge({
            boardId: shot.boardId, fromId: shot.id,
            toId: audio.id, label: "分离音频",
          });
          patchOrRefetch(props.patchBoard, props.invalidateBoard,
            { nodes: [audio], edges: [linked.edge] },
            linked.created ? 2 : 1);
          props.setSelectedId(audio.id);
          props.showNotice("音频已分离成音频卡并连回这一镜，可单独换配音/调音量");
        } catch {
          props.showNotice("分离音频失败，请再试一次");
        }
      })();
    }
    void node;
  };
}
