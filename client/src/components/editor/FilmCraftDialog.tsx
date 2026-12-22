// Professional editing via FilmCraft (v1.6.89, link mode):
// same-origin hosting of its ~13 MB WASM web build is not
// possible on this platform (one bundle; blobs sandboxed), so
// the approved fallback runs here — handoff pack (OTIO +
// FCPXML + SRT + media), official FilmCraft link, final-file
// import back onto the final card. The lightweight editor
// stays for storyboard confirmation until hosting verifies.
import { ExternalLink, PackageOpen, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { api } from "../../api";
import {
  FILMCRAFT_NOTICE, FILMCRAFT_RELEASE_URL, FILMCRAFT_REPO_URL,
  FILMCRAFT_VERSION, classifyFinalImport, filmcraftHandoffReadme,
} from "../../lib/filmcraft";
import { editShotsOf } from "../../lib/prompt-pack";
import { fetchRequired } from "../../lib/export-fetch";
import { linkedOfKind } from "../../lib/node-utils";
import { sanitizeFileBase } from "../../lib/primitives";
import { saveBlob, saveNoticeText } from "../../lib/save-file";
import { subtitleCuesOf } from "../../lib/timeline-keyframes";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasEdge, CanvasNode } from "../../lib/types";
import { buildFcpxml, buildOtio, buildSrt, shotTimeRanges } from "../../lib/video";
import { makeZipBlobAsync, type ZipPartEntry } from "../../lib/zip-async";
import { Button } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { FileInput } from "../ui/Input";
import { LinkifiedText } from "../ui/LinkifiedText";

export function FilmCraftDialog(props: {
  boardName: string;
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  editorNode: CanvasNode | null;
  readOnly: boolean;
  showNotice: (msg: string) => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState("");
  const [dirty, setDirty] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [done, setDone] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);
  const close = () => {
    if (dirty && !done && !confirmLeave) { setConfirmLeave(true); return; }
    props.onClose();
  };
  const exportPack = async () => {
    if (busy) return;
    setBusy("pack");
    try {
      const byId = new Map(props.nodes.map((n) => [n.id, n]));
      const linked = (id: number) => props.edges
        .flatMap((e) => e.fromId === id ? [e.toId] : e.toId === id ? [e.fromId] : [])
        .map((x) => byId.get(x))
        .filter((n): n is CanvasNode =>
          n != null && (n.kind === "character" || n.kind === "subject"));
      const shots = editShotsOf(props.nodes, props.edges, linked);
      if (!shots.length) { props.showNotice("还没有镜头卡，先建镜头再交接"); return; }
      const enc = new TextEncoder();
      const entries: ZipPartEntry[] = [
        { name: "timeline.otio", data: enc.encode(buildOtio(props.boardName, shots)) },
        { name: "timeline.fcpxml", data: enc.encode(buildFcpxml(props.boardName, shots)) },
      ];
      const cues = subtitleCuesOf(shots, shotTimeRanges(shots.map((s) => s.durationSec)));
      if (cues.length) entries.push({ name: "subtitles.srt", data: enc.encode(buildSrt(cues)) });
      // Media: per-shot real video first, else its image; linked
      // audio alongside. Fetch failures are listed, never faked.
      let media = 0;
      const missing: string[] = [];
      for (const [i, s] of shots.entries()) {
        const tag = String(i + 1).padStart(2, "0");
        const url = s.node.genVideoUrl ?? s.node.imageUrl;
        const ext = s.node.genVideoUrl ? "mp4" : "png";
        if (url) {
          try {
            const r = await fetchRequired(url);
            if (!r.ok) throw new Error(String(r.status));
            entries.push({ name: `media/${tag}-${sanitizeFileBase(s.title, "shot")}.${ext}`, data: await r.blob() });
            media += 1;
          } catch { missing.push(`${tag} ${s.title}`); }
        } else missing.push(`${tag} ${s.title}（无视频/图）`);
        for (const a of linkedOfKind(props.nodes, props.edges, s.node.id, ["audio"])) {
          if (!a.imageUrl) continue;
          try {
            const r = await fetchRequired(a.imageUrl);
            if (!r.ok) throw new Error(String(r.status));
            entries.push({ name: `media/${tag}-audio-${sanitizeFileBase(a.title, "audio")}.mp3`, data: await r.blob() });
            media += 1;
          } catch { missing.push(`${tag} 音频 ${a.title}`); }
        }
      }
      entries.push(
        { name: "README.md", data: enc.encode(filmcraftHandoffReadme(props.boardName, shots.length, media)) },
        { name: "NOTICE.txt", data: enc.encode(`${FILMCRAFT_NOTICE}\n`) },
      );
      if (missing.length) {
        entries.push({ name: "missing-media.txt", data: enc.encode(missing.join("\n")) });
      }
      const zip = await makeZipBlobAsync(entries);
      const result = await saveBlob(zip, `${sanitizeFileBase(props.boardName, "lumi")}-filmcraft-handoff.zip`);
      setDirty(true);
      props.showNotice(saveNoticeText(result,
        `交接包 ${shots.length}镜·素材${media}` +
        (missing.length ? `·缺${missing.length}` : "")));
    } catch {
      props.showNotice("交接包导出失败，请再试一次");
    } finally { setBusy(""); }
  };
  const importFinal = async (file: File) => {
    const gate = classifyFinalImport(file.name, file.type, file.size);
    if (!gate.ok) { props.showNotice(gate.reason); return; }
    if (props.readOnly) { props.showNotice("只读中，先退出只读再导入成片"); return; }
    setBusy("import");
    try {
      let final = props.nodes.find((n) =>
        n.kind === "shot" && n.data.shotRole === "final");
      if (!final) {
        const anchor = props.editorNode ?? props.shots[0];
        if (!anchor) { props.showNotice("还没有镜头卡，先建镜头"); return; }
        const created = await api.createNode({
          boardId: anchor.boardId, kind: "shot",
          title: "成片 · FilmCraft",
          x: Math.round(anchor.x + anchor.w + 64),
          y: Math.round(anchor.y), w: 288, h: 300, color: "lime",
          data: { shotRole: "final", dialogue: props.shots
            .map((s) => s.data.dialogue).filter(Boolean).join(" ") },
        });
        final = created.node as CanvasNode;
      }
      const { dataBase64 } = await fileToBase64(file);
      await api.importNodeVideo({
        nodeId: final.id, dataBase64, mimeType: gate.mimeType,
      });
      setDone(file.name);
      setDirty(false);
      props.showNotice(`成片「${file.name}」已回流成片卡`);
    } catch {
      props.showNotice("成片导入失败，查格式与大小");
    } finally { setBusy(""); }
  };
  return (
    <DialogShell onClose={close}>
      <DialogPanel label="专业剪辑 FilmCraft" size="xl" scroll maxHeight="92%">
        <DialogHeader title="专业剪辑 · FilmCraft"
          subtitle={`链接模式（同源托管未验证通过）· 锁定 v${FILMCRAFT_VERSION} alpha · ${props.shots.length} 镜`}
          onClose={close} closeLabel="关闭专业剪辑" />
        <div className="flex flex-col gap-3 text-sm">
          <p className="text-dim">
            平台暂不能同源托管 FilmCraft 的 Web 版（约 13MB WASM），
            先用交接包：导出分镜与素材，在 FilmCraft 里修剪/调色/字幕，
            导出成片后回这里导入成片卡。轻量剪辑保留作分镜确认。
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" loading={busy === "pack"}
              aria-label="导出 FilmCraft 交接包（OTIO FCPXML 字幕素材）"
              onClick={() => void exportPack()}>
              <PackageOpen size={ICON_SIZE.sm} /> 导出交接包
            </Button>
            <span className="ui-btn ui-btn-ghost"
              aria-label={`打开 FilmCraft 官方发布页 v${FILMCRAFT_VERSION}`}
              onClick={() => setDirty(true)}>
              <ExternalLink size={ICON_SIZE.sm} />
              <LinkifiedText text={`打开 FilmCraft v${FILMCRAFT_VERSION} ${FILMCRAFT_RELEASE_URL}`} />
            </span>
            <Button variant="ghost" loading={busy === "import"}
              aria-label="导入成片回流成片卡（MP4 或 WebM）"
              onClick={() => fileRef.current?.click()}>
              <Upload size={ICON_SIZE.sm} /> 导入成片
            </Button>
            <FileInput ref={fileRef} accept="video/mp4,video/webm,.mp4,.m4v,.webm"
              aria-label="选择成片文件"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void importFinal(f);
              }} />
          </div>
          {done && <p role="status">已回流：{done}（成片卡可直接播放）</p>}
          {confirmLeave && (
            <div role="alert" className="flex flex-wrap items-center gap-2">
              <span>交接还没回流成片，离开后记得回来导入。</span>
              <Button size="sm" variant="dangerSoft" aria-label="仍要离开专业剪辑"
                onClick={props.onClose}>仍要离开</Button>
              <Button size="sm" variant="ghost" aria-label="留在这里继续"
                onClick={() => setConfirmLeave(false)}>留在这里</Button>
            </div>
          )}
          <p className="text-xs text-dim">
            FilmCraft 开源（MIT OR Apache-2.0，alpha）；简体中文界面需
            官方包内字体，Web 版 WebGPU 优先、WebGL2 回退。
            源码与归属：<LinkifiedText text={FILMCRAFT_REPO_URL} />
          </p>
        </div>
      </DialogPanel>
    </DialogShell>
  );
}
