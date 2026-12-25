// Studio node actions: script-card operations (doctor /
// assets / split shots / previs / publish check) and the
// per-shot 图生视频 entry from a shot card's top bar.
import { api } from "../api";
import { sortedShots } from "../lib/node-utils";
import type { StudioActionFn } from "../lib/studio";
import type { CanvasNode, StringMap } from "../lib/types";
import type { ShowNotice, InvalidateBoard, IdFn } from "../lib/app-shared";
import { patchOrRefetch, type PatchBoard } from "../lib/board-patch";
import { parseScriptAssets, publishCheck, scriptDoctor, splitScriptShots } from "../lib/script";
export interface VideoFocus { shotId: number; nonce: number }
export function useStudioActions(props: {
  nodes: CanvasNode[]; readOnly: boolean;
  invalidateBoard: InvalidateBoard;
  patchBoard: PatchBoard;
  setSelectedId: IdFn;
  setVideoFocus: (v: VideoFocus) => void;
  showNotice: ShowNotice;
}): StudioActionFn {
  return (action, node) => {
    if (action === "video-gen") {
      props.setSelectedId(node.id);
      props.setVideoFocus({ shotId: node.id, nonce: Date.now() });
      return;
    }
    if (props.readOnly) return;
    const shots = sortedShots(props.nodes);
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
  };
}
