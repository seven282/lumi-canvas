// One-click video pack for a shot （单镜视频包 split from
import { cancelledNotice } from "./save-file";
import { api } from "../api";
import { fetchRequired } from "./export-fetch";
import { hasCardImage } from "../lib/card-layers";
import { saveZipEntries, type ZipPartEntry } from "../lib/zip-async";
import { sanitizeFileBase } from "../lib/primitives";
import { referenceNodeFor, referencePayloadFor } from "../lib/image-tools";
import { shotVideoPrompt } from "../lib/prompt-pack";
import { requestSaveTarget, saveNoticeText } from "../lib/save-file";
import type { CanvasEdge, CanvasNode } from "../lib/types";
import { type PatchBoard, patchOrRefetch } from "./board-patch";
import { videoModelOf } from "../lib/video";
import { attachGeneratedThumbnail } from "./generated-thumbnail";
import type { ShowNotice, StringMap, LogClient, InvalidateBoard } from "./app-shared";

export async function exportVideoPackFile(args: {
  shot: CanvasNode;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  exportBusy: string | null;
  invalidateBoard: InvalidateBoard;
  patchBoard: PatchBoard;
  logClient: LogClient;
  showNotice: ShowNotice;
}): Promise<void> {
  const { shot } = args;
  if (args.exportBusy) { args.showNotice("正在导出，等一下再点"); return; }
  // Review18 #600: save target inside the click gesture, before
  // frame generation/packing eats the transient activation.
  const filename = `${sanitizeFileBase(shot.title || "镜头", "镜头")}-视频包.zip`;
  const target = await requestSaveTarget(filename);
  if (target.kind === "cancelled") {
    args.showNotice(cancelledNotice(filename));
    return;
  }
  const byId = new Map(args.nodes.map((n) => [n.id, n]));
  const frameNode = (raw: string | undefined) => {
    const id = Number(raw);
    const n = Number.isFinite(id) && id > 0 ? byId.get(id) : undefined;
    return n && hasCardImage(n) ? n : null;
  };
  let first = frameNode(shot.data.firstFrameId);
  let last = frameNode(shot.data.lastFrameId);
  const dataPatch: StringMap = {};
  const generated: CanvasNode[] = [];
  const generatedEdges: CanvasEdge[] = [];
  try {
    const reference = await referencePayloadFor(referenceNodeFor(shot, args.nodes, args.edges));
    if (!first) {
      args.showNotice("正在生成首帧（参考转描述）…");
      const r = await api.generateFromCard({
        sourceNodeId: shot.id,
        instruction: "opening frame of this shot, the exact first moment, establish the scene and character position",
        orientation: "landscape",
        reference,
        titleOverride: `${shot.title || "镜头"} · 首帧`,
      });
      first = r.node;
      attachGeneratedThumbnail(r.node.id, r.node.imageBlobKey, r.node.imageUrl,
        (patch) => patchOrRefetch(args.patchBoard, args.invalidateBoard,
          { nodePatches: new Map([[r.node.id, patch]]) }));
      generated.push(r.node);
      generatedEdges.push(r.edge);
      dataPatch.firstFrameId = String(r.node.id);
    }
    if (!last) {
      args.showNotice("正在生成尾帧（参考转描述）…");
      const r = await api.generateFromCard({
        sourceNodeId: shot.id,
        instruction: "closing frame of this shot, the exact final moment after the action completes",
        orientation: "landscape",
        reference,
        titleOverride: `${shot.title || "镜头"} · 尾帧`,
      });
      last = r.node;
      attachGeneratedThumbnail(r.node.id, r.node.imageBlobKey, r.node.imageUrl,
        (patch) => patchOrRefetch(args.patchBoard, args.invalidateBoard,
          { nodePatches: new Map([[r.node.id, patch]]) }));
      generated.push(r.node);
      generatedEdges.push(r.edge);
      dataPatch.lastFrameId = String(r.node.id);
    }
    if (Object.keys(dataPatch).length > 0) {
      const { updatedAt } = await api.updateNode({ id: shot.id, data: { ...shot.data, ...dataPatch } });
      patchOrRefetch(args.patchBoard, args.invalidateBoard, {
          nodes: generated, edges: generatedEdges,
          nodePatches: new Map([[shot.id, { data: { ...shot.data, ...dataPatch }, updatedAt, }]]),
        }, generated.length + 1);
    }
  } catch (e) {
    args.showNotice(e instanceof Error ? `首尾帧生成失败：${e.message}` : "首尾帧生成失败，仍打包已有内容");
  }
  const linked = args.nodes.filter((n) => (n.kind === "subject" || n.kind === "character") && args.edges.some((e) => (e.fromId === shot.id && e.toId === n.id) || (e.toId === shot.id && e.fromId === n.id)));
  const promptText = shotVideoPrompt(shot, linked, [], { first: first?.title, last: last?.title });
  const enc = new TextEncoder();
  const entries: ZipPartEntry[] = [
    { name: "视频提示词.txt", data: enc.encode(`${promptText}\n`) },
    { name: "负面提示词.txt", data: enc.encode(`${shot.data.negative ?? ""}\n`) },
    { name: "分镜说明.md", data: enc.encode([
      `# ${shot.title || "镜头"} 视频包`, "",
      `- 景别：${shot.data.shotSize ?? ""}`, `- 机位：${shot.data.angle ?? ""}`, `- 场景：${shot.data.scene ?? ""}`,
      `- 动作：${shot.data.action ?? ""}`, `- 运镜：${shot.data.camera ?? ""}`, `- 焦段：${shot.data.lens ?? ""}`,
      `- 光线：${shot.data.lighting ?? ""}`, `- 节拍：${shot.data.beats ?? ""}`,
      `- 台词：${shot.data.dialogue ?? ""}`, `- 时长：${shot.data.duration ?? ""}`,
      `- 音效/配乐：${shot.data.sound ?? ""}`, `- 转场：${shot.data.transition ?? ""}`,
      `- 目标模型：${videoModelOf(shot.data.model).label}`, `- 质检结论：${shot.data.qcVerdict || "未检"}`,
      `- 出场主体：${linked.map((c) => c.title || "未命名").join("、") || "无"}`,
      "", "用法：图生视频工具选首帧图为起始帧、尾帧图为结束帧，粘贴《视频提示词.txt》，负面词填《负面提示词.txt》。",
    ].join("\n")) },
  ];
  // Images that fail to load are counted, not silently dropped:
  // the closing notice must not claim frames that are not in the ZIP.
  let missingImages = 0;
  const addImage = async (node: CanvasNode | null, name: string) => {
    if (!node?.imageUrl) return;
    try {
      const res = await fetchRequired(node.imageUrl);
      if (!res.ok) { missingImages += 1; return; }
      const blob = await res.blob();
      const ext = blob.type.includes("jpeg") ? "jpg" : blob.type.includes("webp") ? "webp" : "png";
      // Blob part: async ZIP CRCs in yielding slices (see zip-async).
      entries.push({ name: `${name}.${ext}`, data: blob });
    } catch { missingImages += 1; /* prompt still packs; notice says so */ }
  };
  await addImage(first, "首帧");
  await addImage(last, "尾帧");
  for (const c of linked) {
    if (hasCardImage(c)) await addImage(c, `参考图-${sanitizeFileBase(c.title || "主体", "主体")}`);
  }
  const result = await saveZipEntries(entries, filename, target);
  args.logClient("导出视频包", `${shot.title || "镜头"} · ${entries.length} 个文件${missingImages ? ` · ${missingImages} 张图没打包` : ""}`);
  args.showNotice(saveNoticeText(result, missingImages
    ? `提示词都在 ZIP 里，但有 ${missingImages} 张图没读出来没打包`
    : "提示词、首尾帧和参考图都在 ZIP 里"));
}
