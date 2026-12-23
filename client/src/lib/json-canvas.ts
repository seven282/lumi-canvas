// JSON Canvas (.canvas, Obsidian) interop: frame->group, media->file,
// link-like->link, rest->text; import validates before any board exists.
import { clamp, isRecord, sanitizeFileBase } from "./primitives";
import { CARD_COLORS } from "./tokens";
import { resolveShotMedia } from "./shot-media";
import { classifyLink } from "./link-safety";
import type { CanvasEdge, CanvasNode, Kind, StringMap } from "./types";
const JSON_CANVAS_MAX_NODES = 5000, JSON_CANVAS_MAX_EDGES = 10000;
export const JSON_CANVAS_MAX_BYTES = 20 * 1024 * 1024;
export interface JsonCanvasImportNode { id: number; kind: Kind; title: string;
  x: number; y: number; w: number; h: number; z: number; color: string; data: StringMap }
export interface JsonCanvasImport { nodes: JsonCanvasImportNode[];
  skippedNodes: number; skippedEdges: number;
  edges: { fromId: number; toId: number; label: string }[] }
const hexOf = (color: string) => CARD_COLORS[color] ??
  (/^#[0-9a-f]{6}$/i.test(color) ? color : String(CARD_COLORS.orange));
const clip = (s: string, cap: number) => (s.length > cap ? s.slice(0, cap) : s);
function textBody(n: CanvasNode): string {
  const d = n.data, keys = ["text", "prompt", "appearance", "outfit", "scene", "action",
    "dialogue", "caption", "note", "label", "transcript", "negative", "params"];
  const seen = new Set<string>(); const lines: string[] = [];
  for (const k of keys) {
    const v = (d[k] ?? "").trim();
    if (!v || seen.has(v) || v === n.title.trim()) continue;
    seen.add(v); lines.push(k === "negative" ? `负面：${v}` : clip(v, 600));
  }
  const title = n.title.trim(); const body = lines.join("\n");
  if (n.kind === "text" && body) return clip(body, 4000);
  return clip([title ? `# ${title}` : "", body].filter(Boolean).join("\n\n") || title || "未命名", 4000);
}
/** JSON Canvas link nodes carry web URLs only: judge through the
 *  one link-safety policy (v1.7.3 audit), then keep http/https. */
function webUrlOf(raw: string): string | null {
  const verdict = classifyLink(raw);
  return verdict.kind === "external" &&
    (verdict.scheme === "https" || verdict.scheme === "http") &&
    verdict.href && !/\s/.test(verdict.href)
    ? verdict.href
    : null;
}
function linkUrlOf(n: CanvasNode): string | null {
  for (const v of [n.data.url, n.data.link, n.data.href, n.data.text]) {
    const url = webUrlOf((v ?? "").trim());
    if (url) return url;
  }
  return null;
}
function fileNameOf(n: CanvasNode): string | null {
  const named = (n.data.fileName || n.data.imageName || "").trim(), base = sanitizeFileBase(n.title, "card");
  if (n.kind === "audio" && (named || n.imageUrl)) return named || `${base}-${n.id}.mp3`;
  if (n.kind === "lottie" && (named || n.imageUrl)) return named || `${base}-${n.id}.json`;
  if (n.kind === "image" && n.imageUrl) {
    if (named) return named;
    const ext = /\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.exec(n.imageUrl)?.[1]?.toLowerCase() ?? "png";
    return `${base}-${n.id}.${ext === "jpeg" ? "jpg" : ext}`;
  }
  const media = n.kind === "shot" ? resolveShotMedia(n) : null;
  if (media?.hasVideo && media.url)
    return named || `${base}-${n.id}.${/\.webm(?:[?#]|$)/i.test(media.url) ? "webm" : "mp4"}`;
  return null;
}
export function buildJsonCanvas(nodes: CanvasNode[], edges: CanvasEdge[]) {
  const sorted = [...nodes].sort((a, b) => a.z - b.z || a.id - b.id), byId = new Map(sorted.map((n) => [n.id, n]));
  const outNodes = sorted.map((n) => {
    const base = { id: String(n.id), x: Math.round(n.x), y: Math.round(n.y),
      width: Math.max(1, Math.round(n.w)), height: Math.max(1, Math.round(n.h)), color: hexOf(n.color) };
    if (n.kind === "frame") return { ...base, type: "group" as const, label: n.title.trim() || "分组" };
    const file = fileNameOf(n); if (file) return { ...base, type: "file" as const, file };
    const url = linkUrlOf(n); if (url) return { ...base, type: "link" as const, url };
    return { ...base, type: "text" as const, text: textBody(n) };
  });
  const outEdges = edges.flatMap((e) => {
    const a = byId.get(e.fromId), b = byId.get(e.toId); if (!a || !b) return [];
    const dx = b.x + b.w / 2 - (a.x + a.w / 2), dy = b.y + b.h / 2 - (a.y + a.h / 2);
    const horiz = Math.abs(dx) >= Math.abs(dy);
    return [{ id: String(e.id), fromNode: String(e.fromId), toNode: String(e.toId),
      fromSide: horiz ? (dx >= 0 ? "right" : "left") : dy >= 0 ? "bottom" : "top",
      toSide: horiz ? (dx >= 0 ? "left" : "right") : dy >= 0 ? "top" : "bottom",
      fromEnd: "none" as const, toEnd: "arrow" as const, color: hexOf(a.color),
      ...(e.label?.trim() ? { label: clip(e.label.trim(), 60) } : {}) }];
  });
  return { nodes: outNodes, edges: outEdges };
}
function colorKeyOf(raw: unknown): string {
  if (typeof raw !== "string") return "orange";
  const preset = ["rose", "orange", "sand", "lime", "teal", "violet"][Number(raw) - 1]; if (preset) return preset;
  const m = /^#([0-9a-f]{6})$/i.exec(raw.trim()); if (!m) return "orange";
  const rgb = [0, 2, 4].map((i) => parseInt((m[1] ?? "").slice(i, i + 2), 16));
  let best = "orange", bestDist = Infinity;
  for (const [key, hex] of Object.entries(CARD_COLORS)) {
    const dist = [1, 3, 5].reduce((sum, i, j) => sum + (parseInt(hex.slice(i, i + 2), 16) - (rgb[j] ?? 0)) ** 2, 0);
    if (dist < bestDist) { bestDist = dist; best = key; }
  }
  return best;
}
const hasExt = (list: string, ext: string) => ` ${list} `.includes(` ${ext} `);
function importNode(raw: Record<string, unknown>, id: number, z: number): JsonCanvasImportNode | null {
  const type = raw.type, num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const x = num(raw.x), y = num(raw.y), w = num(raw.width), h = num(raw.height);
  if (x == null || y == null || w == null || h == null || w <= 0 || h <= 0) return null;
  const geo = { id, x: clamp(Math.round(x), -100000, 100000), y: clamp(Math.round(y), -100000, 100000),
    w: clamp(Math.round(w), 40, 3000), h: clamp(Math.round(h), 24, 3000), z, color: colorKeyOf(raw.color) };
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (type === "text") {
    const text = clip(str(raw.text), 4000), first = text.split("\n").find((l) => l.trim()) ?? "";
    const title = clip(first.replace(/^#{1,6}\s+/, "").trim(), 80) || "文本";
    return { ...geo, kind: "text", title, data: { text } };
  }
  if (type === "group") {
    const label = clip(str(raw.label).trim(), 80);
    return { ...geo, kind: "frame", title: label || "分组", data: label ? { note: label } : {} };
  }
  if (type === "link") {
    const url = str(raw.url).trim(); if (!url) return null;
    let title = "链接";
    try { title = new URL(url).hostname || title; } catch { /* keep default */ }
    const safeUrl = webUrlOf(url);
    return { ...geo, kind: "note", title: clip(title, 80),
      data: { text: clip(url, 4000), ...(safeUrl ? { url: safeUrl } : {}) } };
  }
  if (type === "file") {
    const file = str(raw.file).trim(); if (!file) return null;
    const base = file.split(/[\\/]/).pop() ?? file, ext = (base.split(".").pop() ?? "").toLowerCase();
    const sub = str(raw.subpath).trim();
    const note = `原文件：${file}${sub ? `#${sub}` : ""}（导入占位，请重新上传）`;
    const title = clip(base.replace(/\.[^.]+$/, "") || base, 80);
    if (hasExt("png jpg jpeg webp gif svg bmp avif", ext)) return { ...geo, kind: "image", title, data: { caption: note, fileName: base } };
    if (hasExt("mp3 wav m4a ogg aac flac", ext)) return { ...geo, kind: "audio", title, data: { note, fileName: base, category: "其他" } };
    if (hasExt("mp4 webm mov m4v", ext)) return { ...geo, kind: "shot", title, data: { scene: note, fileName: base, shotRole: "reference" } };
    if (ext === "json") return { ...geo, kind: "lottie", title, data: { note, fileName: base } };
    return { ...geo, kind: "note", title, data: { text: note, fileName: base } };
  }
  return null;
}
/** Parse+validate .canvas (unknown fields ignored, bad singles skipped). */
export function parseJsonCanvas(text: string): JsonCanvasImport {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("JSON Canvas 不是合法 JSON，已拒绝导入，未新建画布"); }
  if (!isRecord(parsed) || !Array.isArray(parsed.nodes) ||
    (parsed.edges !== undefined && !Array.isArray(parsed.edges))) {
    throw new Error("不是 JSON Canvas（缺少 nodes），已拒绝导入，未新建画布");
  }
  const rawEdges = Array.isArray(parsed.edges) ? parsed.edges : [];
  if (parsed.nodes.length > JSON_CANVAS_MAX_NODES || rawEdges.length > JSON_CANVAS_MAX_EDGES) {
    throw new Error(
      `JSON Canvas 超出导入上限：${parsed.nodes.length} 个节点（上限 ${JSON_CANVAS_MAX_NODES}）、` +
      `${rawEdges.length} 条连线（上限 ${JSON_CANVAS_MAX_EDGES}），已拒绝导入，未新建画布`,
    );
  }
  const idMap = new Map<string, number>(); const nodes: JsonCanvasImportNode[] = [];
  let skippedNodes = 0;
  for (const raw of parsed.nodes) {
    if (!isRecord(raw) || (typeof raw.id !== "string" && typeof raw.id !== "number") ||
      String(raw.id) === "") { skippedNodes++; continue; }
    const key = String(raw.id);
    if (idMap.has(key)) throw new Error("JSON Canvas 有重复节点 id，已拒绝导入，未新建画布");
    const node = importNode(raw, nodes.length + 1, nodes.length + 1);
    if (!node) { skippedNodes++; continue; }
    idMap.set(key, node.id); nodes.push(node);
  }
  if (nodes.length === 0) throw new Error("JSON Canvas 没有可导入节点，已拒绝导入，未新建画布");
  const edges: JsonCanvasImport["edges"] = []; let skippedEdges = 0;
  for (const raw of rawEdges) {
    if (!isRecord(raw)) { skippedEdges++; continue; }
    const fromId = idMap.get(String(raw.fromNode ?? "")), toId = idMap.get(String(raw.toNode ?? ""));
    if (fromId == null || toId == null || fromId === toId) { skippedEdges++; continue; }
    edges.push({ fromId, toId, label: typeof raw.label === "string" ? clip(raw.label.trim(), 60) : "" });
  }
  return { nodes, edges, skippedNodes, skippedEdges };
}
