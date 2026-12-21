// Code/image export target resolution (split from lib/core.ts,
// review #350 v1.6.54): what the export menu acts on.
import { escapeHtml } from "./primitives";

/** What the export menu's 代码 group acts on. The selection is the
 *  scope (Figma/Jimeng export-selected semantics): a selected UI
 *  frame exports its own code, a selected picture card exports that
 *  picture (PNG / image-page HTML) — never some other frame's code —
 *  and only an empty selection falls back to every UI frame. */
export interface ExportTargetNode {
  id: number;
  kind: string;
  title: string;
  imageUrl: string | null;
}
export type CodeExportTarget<T extends ExportTargetNode> =
  | { mode: "selected-ui"; frames: T[] }
  | { mode: "all-ui"; frames: T[] }
  | { mode: "selected-image"; node: T }
  | { mode: "selected-lottie"; node: T }
  | { mode: "blocked"; reason: string };

export function resolveCodeExportTarget<T extends ExportTargetNode>(
  selection: T[],
  allUiFrames: T[],
): CodeExportTarget<T> {
  if (selection.length === 0) return { mode: "all-ui", frames: allUiFrames };
  const frames = selection.filter((n) => n.kind === "ui");
  if (frames.length > 0) return { mode: "selected-ui", frames };
  const only = selection.length === 1 ? selection[0] : undefined;
  if (only && only.kind === "lottie" && only.imageUrl) {
    return { mode: "selected-lottie", node: only };
  }
  if (only && only.imageUrl && only.kind !== "audio" && only.kind !== "lottie") {
    return { mode: "selected-image", node: only };
  }
  return {
    mode: "blocked",
    reason:
      selection.length === 1
        ? `已选中「${only?.title || "未命名"}」，它不是 UI 画板，代码导出不会改导其它画板；取消选中可导出全部画板`
        : `已选中 ${selection.length} 张非 UI 卡，代码导出不会改导其它画板；取消选中可导出全部画板`,
  };
}

/** Single-file HTML page for one picture card （视觉稿）: the image is
 *  embedded as a data URL so the file is self-contained offline,
 *  title shown once above it, matching the canvas top label. Only
 *  raster data URLs are embedded; anything else renders no image
 *  rather than an attacker-controlled src. */
export function buildImagePageHtml(opts: {
  title: string;
  boardName: string;
  imageDataUrl: string;
}): string {
  const title = opts.title.trim() || "未命名";
  const safeSrc = /^data:image\/(?:png|jpeg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(
    opts.imageDataUrl,
  )
    ? opts.imageDataUrl
    : "";
  return `<!doctype html>
<!--
  ${escapeHtml(title).replace(/--+/g, "-")} — 由无限画布工作台导出（选中卡图片页，可直接编辑）
  这是图片卡的视觉稿，图片已内嵌在本文件里，离线打开也在；
  改标题改 h1 标签，换图替换 img 标签的 src。
-->
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: #f2f2f7; color: #17171a;
      font-family: system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
      display: grid; place-items: start center; padding: 24px 16px 48px; }
    main { width: min(430px, 100%); }
    h1 { font-size: 20px; letter-spacing: -0.01em; margin: 0 0 4px; }
    .sub { color: #6b6b76; font-size: 13px; margin: 0 0 16px; }
    figure { margin: 0; background: #fff; border-radius: 20px; overflow: hidden;
      box-shadow: 0 16px 44px rgba(0, 0, 0, 0.14); }
    figure img { display: block; width: 100%; height: auto; }
  </style>
</head>
<body>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <p class="sub">${escapeHtml(opts.boardName)} · 视觉稿图片页</p>
    <figure>${safeSrc ? `<img src="${safeSrc}" alt="${escapeHtml(title)}">` : ""}</figure>
  </main>
</body>
</html>
`;
}
