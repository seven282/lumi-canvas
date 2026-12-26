import { builtinStateOf, cardLayerOf, hasCardImage, shapeStyleOf } from "./card-layers"; import { fetchRequired } from "./export-fetch";
import { roundRectPath, truncateToWidth, wrapToLines } from "./image-canvas";
import { routeEdge } from "./edge-routing";
import { KIND_META } from "./kind-meta";
import { colorOf, edgeDisplayLabel, summaryLines } from "./node-utils";
import { drawOverlaysOnCanvas, fontFamily } from "./overlay-canvas";
import { exportStamp } from "./save-file";
import { TEXT_LINE_HEIGHT, TEXT_PAD_X, TEXT_PAD_Y, hexToRgba, strokeColorFor, textBgAlpha, textStyleOf } from "./text-style";
import { CONTENT_PAPER, LIGHT_TOKEN_FALLBACK, tintOf } from "./tokens";
import type { CanvasEdge, CanvasNode } from "./types";
import { corridorObstacles, createSharedDecode, mapWithConcurrency, pngExportScale } from "./canvas-png-scale";
import { drawFlippedImage, flipStateOf } from "./card-flip";
import { selectionBounds } from "./zoom-selection";
/** Yield to the next frame so a big-board draw loop cannot freeze the page in one long task. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => resolve());
    } else setTimeout(resolve, 0);
  });
}

export async function renderCanvasPng(
  boardName: string,
  nodes: CanvasNode[],
  edges: CanvasEdge[],
  opts?: { onDownscaled?: (width: number, height: number) => void },
): Promise<Blob> {
  const bounds = selectionBounds(nodes); // empty -> readable error, no Infinity canvas
  if (!bounds) throw new Error("画布为空，无法导出图片");
  const css = getComputedStyle(document.documentElement);
  // Fallbacks come from lib/tokens (mirroring tokens.css) so they cannot drift from the token values again.
  const token = (name: string) =>
    css.getPropertyValue(name).trim() || LIGHT_TOKEN_FALLBACK[name] || "";
  const bg = token("--canvas");
  const dot = token("--dot");
  const surface = token("--surface");
  const surface2 = token("--surface-2");
  const text = token("--text");
  const dim = token("--dim");
  const border = token("--border");
  const edgeColor = token("--edge");

  const pad = 56;
  const titleH = 52;
  const { minX, minY, maxX, maxY } = bounds;
  const worldW = maxX - minX + pad * 2;
  const worldH = maxY - minY + pad * 2 + titleH;
  const { scale, width, height, capped } = pngExportScale(worldW, worldH);
  if (capped) opts?.onDownscaled?.(width, height);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("当前浏览器不支持导出图片");
  ctx.scale(scale, scale);
  const ox = pad - minX;
  const oy = pad + titleH - minY;

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, worldW, worldH);
  ctx.fillStyle = dot;
  // Dot step follows export scale: points ∝ output px.
  const dotStep = Math.max(26, 26 / Math.max(scale, 0.01));
  if (scale >= 0.05) for (let gx = pad % dotStep; gx < worldW; gx += dotStep)
    for (let gy = (pad + titleH) % dotStep; gy < worldH; gy += dotStep) {
      ctx.beginPath();
      ctx.arc(gx, gy, Math.max(1, 1 / Math.max(scale, 0.2)), 0, Math.PI * 2);
      ctx.fill();
    }

  // Title strip, like a shared board snapshot.
  ctx.fillStyle = text;
  ctx.font = `600 22px ${fontFamily}`;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(truncateToWidth(ctx, boardName || "未命名项目", worldW - pad * 2 - 220), pad, pad - 8,);
  ctx.fillStyle = dim;
  ctx.font = `13px ${fontFamily}`;
  const meta = `${nodes.length} 张卡 · ${exportStamp()}`;
  ctx.fillText(meta, worldW - pad - ctx.measureText(meta).width, pad - 8);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  // Centre-x index built once: each edge only tests corridor cards.
  const byCentreX = [...nodes].sort((p, q) => p.x + p.w / 2 - (q.x + q.w / 2),);
  ctx.strokeStyle = edgeColor;
  ctx.fillStyle = edgeColor;
  ctx.lineWidth = 1.6;
  let drawnEdges = 0;
  for (const edge of edges) {
    const a = byId.get(edge.fromId);
    const b = byId.get(edge.toId);
    if (!a || !b) continue;
    drawnEdges += 1;
    if (drawnEdges % 60 === 0) await nextFrame();
    // Same obstacle avoidance as the live canvas （连线自动避让）.
    const forward = b.x + b.w / 2 >= a.x + a.w / 2;
    const anchorX1 = forward ? a.x + a.w : a.x;
    const anchorX2 = forward ? b.x : b.x + b.w;
    const routed = routeEdge(
      a,
      b,
      corridorObstacles(byCentreX, Math.min(anchorX1, anchorX2), Math.max(anchorX1, anchorX2),).filter((n) => n.id !== a.id && n.id !== b.id),
    );
    const x2 = ox + routed.x2;
    const y2 = oy + routed.y2;
    const dir = routed.dir;
    ctx.beginPath();
    for (const curve of routed.curves) {
      ctx.moveTo(ox + curve.x1, oy + curve.y1);
      ctx.bezierCurveTo(
        ox + curve.c1x,
        oy + curve.c1y,
        ox + curve.c2x,
        oy + curve.c2y,
        ox + curve.x2,
        oy + curve.y2,
      );
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 9 * dir, y2 - 4.5);
    ctx.lineTo(x2 - 9 * dir, y2 + 4.5);
    ctx.closePath();
    ctx.fill();
    const label = edgeDisplayLabel(edge, a, b);
    if (label) {
      ctx.font = `11px ${fontFamily}`;
      const tw = ctx.measureText(label).width;
      const mx = ox + routed.midX;
      const my = oy + routed.midY;
      roundRectPath(ctx, mx - tw / 2 - 7, my - 10, tw + 14, 20, 10);
      ctx.fillStyle = surface;
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = dim;
      ctx.fillText(label, mx - tw / 2, my + 4);
      ctx.fillStyle = edgeColor;
    }
  }

  // Thumb first (full image only as fallback), decoded near the drawn
  // size. v1.6.91: cards sharing an image at the same drawn width share
  // one fetch+decode (key = width + URL chain: identical bitmap/pixels).
  type Decoded = { src: CanvasImageSource; w: number; h: number; url?: string } | null;
  const imageNodes = nodes.filter((n) => hasCardImage(n));
  const urlsOf = (n: CanvasNode) =>
    [n.thumbUrl, n.imageUrl].filter((u, i, all): u is string => !!u && all.indexOf(u) === i,);
  const keyOf = (n: CanvasNode) =>
    `${Math.max(1, Math.round(n.w * scale))}|${urlsOf(n).join("|")}`;
  const repByKey = new Map<string, CanvasNode>();
  for (const n of imageNodes)
    if (!repByKey.has(keyOf(n))) repByKey.set(keyOf(n), n);
  const shared = createSharedDecode<Decoded>(
    imageNodes.map(keyOf),
    async (key) => {
      const n = repByKey.get(key) as CanvasNode;
      const targetW = Math.max(1, Math.round(n.w * scale));
      for (const src of urlsOf(n)) {
        try {
          const res = await fetchRequired(src);
          if (!res.ok) continue;
          const blob = await res.blob();
          if (typeof createImageBitmap === "function") {
            try {
              const bmp = await createImageBitmap(blob, { resizeWidth: targetW, resizeQuality: "high", });
              return { src: bmp, w: bmp.width, h: bmp.height };
            } catch {
              /* fall through to the <img> path */
            }
          }
          const url = URL.createObjectURL(blob);
          const img = await new Promise<HTMLImageElement | null>((resolve) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => resolve(null);
            el.src = url;
          });
          if (img) return { src: img, w: img.naturalWidth, h: img.naturalHeight, url };
          URL.revokeObjectURL(url);
        } catch {
          /* try the next URL; card renders without its image */
        }
      }
      return null;
    },
    (v) => {
      if (!v) return;
      if (v.url) URL.revokeObjectURL(v.url);
      if (typeof ImageBitmap !== "undefined" && v.src instanceof ImageBitmap) v.src.close();
    },
  );
  const images = new Map<number, Decoded>();
  await mapWithConcurrency(imageNodes, 5, async (n) => {
    images.set(n.id, await shared.load(keyOf(n)));
  });

  const sorted = [...nodes].sort((a, b) => a.z - b.z);
  let drawnCards = 0;
  for (const node of sorted) {
    drawnCards += 1;
    if (drawnCards % 40 === 0) await nextFrame();
    const x = ox + node.x;
    const y = oy + node.y;
    const { w, h } = node;
    if (node.kind === "frame") {
      const bgL = cardLayerOf(node, "background");
      const strokeL = cardLayerOf(node, "stroke");
      roundRectPath(ctx, x, y, w, h, 18);
      if (!bgL?.hidden) {
        ctx.save();
        ctx.globalAlpha = bgL?.opacity ?? 1;
        ctx.fillStyle = node.data.cardBg || tintOf(node.color, 0.07);
        ctx.fill();
        ctx.restore();
      }
      if (!strokeL?.hidden) {
        ctx.save();
        ctx.globalAlpha = strokeL?.opacity ?? 1;
        ctx.strokeStyle = builtinStateOf(node, "stroke").color || colorOf(node);
        ctx.lineWidth = builtinStateOf(node, "stroke").width ?? 1.6;
        ctx.setLineDash([8, 6]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // Title above the frame only, like the canvas top label.
      ctx.save();
      ctx.fillStyle = dim;
      ctx.font = `500 12px ${fontFamily}`;
      ctx.fillText(truncateToWidth(ctx, node.title || "分组", w), x, y - 8,);
      ctx.restore();
      drawOverlaysOnCanvas(ctx, node, x, y, w, h);
      continue;
    }
    if (node.kind === "shape") {
      const st = shapeStyleOf(node.data);
      const shapeL = cardLayerOf(node, "shape");
      const strokeL2 = cardLayerOf(node, "stroke");
      const textL2 = cardLayerOf(node, "text");
      const bgL2 = cardLayerOf(node, "background");
      if (node.data.cardBg && !bgL2?.hidden) {
        ctx.save();
        ctx.globalAlpha = bgL2?.opacity ?? 1;
        roundRectPath(ctx, x, y, w, h, 12);
        ctx.fillStyle = node.data.cardBg;
        ctx.fill();
        ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = st.opacity;
      ctx.translate(x + w / 2, y + h / 2);
      ctx.rotate((st.rotation * Math.PI) / 180);
      // Flip mirrors the shape only (canvas order: rotate, then scale).
      const shapeFlip = flipStateOf(node.data);
      ctx.scale(shapeFlip.h ? -1 : 1, shapeFlip.v ? -1 : 1);
      ctx.translate(-w / 2, -h / 2);
      ctx.fillStyle = st.fill || "transparent";
      ctx.strokeStyle = st.stroke || "transparent";
      ctx.lineWidth = st.strokeWidth;
      ctx.lineJoin = "round";
      const pad2 = Math.max(2, st.strokeWidth);
      ctx.beginPath();
      if (st.shapeType === "ellipse") ctx.ellipse(w / 2, h / 2, Math.max(1, w / 2 - pad2), Math.max(1, h / 2 - pad2), 0, 0, Math.PI * 2);
      else if (st.shapeType === "triangle") { ctx.moveTo(w / 2, pad2); ctx.lineTo(w - pad2, h - pad2); ctx.lineTo(pad2, h - pad2); ctx.closePath(); }
      else if (st.shapeType === "diamond") { ctx.moveTo(w / 2, pad2); ctx.lineTo(w - pad2, h / 2); ctx.lineTo(w / 2, h - pad2); ctx.lineTo(pad2, h / 2); ctx.closePath(); }
      else if (st.shapeType === "line" || st.shapeType === "arrow") { ctx.moveTo(pad2, h / 2); ctx.lineTo(w - pad2, h / 2); }
      else roundRectPath(ctx, pad2 / 2, pad2 / 2, Math.max(1, w - pad2), Math.max(1, h - pad2), Math.min(st.radius, w / 2, h / 2));
      if (!shapeL?.hidden && st.shapeType !== "line" && st.shapeType !== "arrow" && st.fill) {
        ctx.save();
        ctx.globalAlpha = st.opacity * (shapeL?.opacity ?? 1);
        ctx.fill();
        ctx.restore();
      }
      if (!strokeL2?.hidden && st.strokeWidth > 0 && st.stroke) {
        ctx.save();
        ctx.globalAlpha = st.opacity * (strokeL2?.opacity ?? 1);
        ctx.stroke();
        ctx.restore();
      }
      if (st.shapeType === "arrow") {
        ctx.beginPath();
        ctx.moveTo(w - pad2, h / 2);
        ctx.lineTo(w - pad2 - 16, h / 2 - 8);
        ctx.lineTo(w - pad2 - 16, h / 2 + 8);
        ctx.closePath();
        ctx.fillStyle = st.stroke || st.fill;
        ctx.fill();
      }
      ctx.restore();
      // Shape label never mirrors (readable text), rotation only.
      if (!textL2?.hidden && (node.data.label ?? "").trim()) {
        ctx.save();
        ctx.globalAlpha = st.opacity * (textL2?.opacity ?? 1);
        ctx.translate(x + w / 2, y + h / 2);
        ctx.rotate((st.rotation * Math.PI) / 180);
        ctx.fillStyle = text;
        ctx.font = `600 15px ${fontFamily}`;
        ctx.textAlign = "center";
        ctx.fillText(truncateToWidth(ctx, node.data.label ?? "", w - 24), 0, 5);
        ctx.textAlign = "left";
        ctx.restore();
      }
      drawOverlaysOnCanvas(ctx, node, x, y, w, h);
      continue;
    }
    if (node.kind === "text") {
      const style = textStyleOf(node.data);
      const content = (node.data.text ?? "").trim();
      const bgL3 = cardLayerOf(node, "background");
      const textL3 = cardLayerOf(node, "text");
      if (!bgL3?.hidden && (node.data.cardBg || style.bg)) {
        ctx.save();
        ctx.globalAlpha = bgL3?.opacity ?? 1;
        roundRectPath(ctx, x, y, w, h, 12);
        ctx.fillStyle = node.data.cardBg || hexToRgba(style.bg, textBgAlpha(style));
        ctx.fill();
        ctx.restore();
      }
      if (content && !textL3?.hidden) {
        ctx.save();
        ctx.globalAlpha = textL3?.opacity ?? 1;
        ctx.font = `${style.bold ? 700 : 400} ${style.fontSize}px ${fontFamily}`;
        ctx.textAlign = style.align;
        ctx.textBaseline = "alphabetic";
        const maxW = w - TEXT_PAD_X * 2;
        const tx =
          style.align === "left"
            ? x + TEXT_PAD_X
            : style.align === "right" ? x + w - TEXT_PAD_X : x + w / 2;
        let ly = y + TEXT_PAD_Y + style.fontSize;
        for (const paragraph of content.split("\n")) {
          const wrapped = paragraph ? wrapToLines(ctx, paragraph, maxW, 40) : [""];
          for (const line of wrapped) {
            if (style.stroke) {
              ctx.lineWidth = Math.max(2, style.fontSize / 7);
              ctx.strokeStyle = strokeColorFor(style.color || CONTENT_PAPER);
              ctx.lineJoin = "round";
              ctx.strokeText(line, tx, ly);
            }
            ctx.fillStyle = style.color || text;
            ctx.fillText(line, tx, ly);
            ly += style.fontSize * TEXT_LINE_HEIGHT;
          }
        }
        ctx.textAlign = "left";
        ctx.restore();
      }
      drawOverlaysOnCanvas(ctx, node, x, y, w, h);
      continue;
    }
    const meta2 = KIND_META[node.kind];
    const hasImageKind =
      node.kind === "character" ||
      node.kind === "subject" ||
      node.kind === "image" ||
      node.kind === "ipadapter" ||
      node.kind === "instantid";
    const summary = summaryLines(node).join("  ");
    ctx.font =
      node.kind === "prompt"
        ? `11px ui-monospace, Menlo, monospace`
        : `13px ${fontFamily}`;
    const textLines = wrapToLines(ctx, summary, w - 28, hasImageKind ? 3 : 7);
    const lineH = node.kind === "prompt" ? 17 : 18;
    const textBlockH = textLines.length > 0 ? textLines.length * lineH + 20 : 8;

    const bgL4 = cardLayerOf(node, "background");
    const imageL4 = cardLayerOf(node, "image");
    const textL4 = cardLayerOf(node, "text");
    const strokeL4 = cardLayerOf(node, "stroke");
    ctx.save();
    ctx.shadowColor = "rgba(20,20,30,0.16)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.fillStyle = surface;
    ctx.fill();
    ctx.restore();

    ctx.save();
    roundRectPath(ctx, x, y, w, h, 16);
    ctx.clip();
    if (!bgL4?.hidden) {
      ctx.save();
      ctx.globalAlpha = bgL4?.opacity ?? 1;
      if (node.data.cardBg) {
        ctx.fillStyle = node.data.cardBg;
        ctx.fillRect(x, y, w, h);
      } else if (
        node.kind === "note" ||
        node.kind === "prompt" ||
        node.kind === "ipadapter" ||
        node.kind === "instantid"
      ) {
        ctx.fillStyle = tintOf(node.color, 0.09);
        ctx.fillRect(x, y, w, h);
      }
      ctx.restore();
    }

    // Kind pill + title (text layer)
    ctx.save();
    if (textL4?.hidden) ctx.globalAlpha = 0;
    else ctx.globalAlpha = textL4?.opacity ?? 1;
    ctx.font = `600 11px ${fontFamily}`;
    const labelW = ctx.measureText(meta2.label).width + 18;
    roundRectPath(ctx, x + 14, y + 12, labelW, 20, 10);
    ctx.fillStyle = tintOf(node.color, 0.15);
    ctx.fill();
    ctx.fillStyle = colorOf(node);
    ctx.fillText(meta2.label, x + 23, y + 26);
    const side =
      node.kind === "character"
        ? (node.data.role ?? "")
        : node.kind === "shot"
          ? (node.data.duration ?? "")
          : node.kind === "ipadapter"
            ? `权重 ${node.data.weight || "0.8"}`
            : node.kind === "instantid"
              ? `强度 ${node.data.ipWeight || "0.8"} / ${node.data.cnStrength || "0.8"}`
              : "";
    if (side) {
      ctx.fillStyle = dim;
      ctx.font = `11px ${fontFamily}`;
      const sideText = truncateToWidth(ctx, side, w - labelW - 44);
      ctx.fillText(sideText, x + w - 14 - ctx.measureText(sideText).width, y + 26,);
    }
    ctx.restore();

    // Image area
    const imgTop = y + 42;
    const imgH = Math.max(0, h - 42 - textBlockH);
    if (hasImageKind && imgH > 24 && !imageL4?.hidden) {
      ctx.save();
      ctx.globalAlpha = imageL4?.opacity ?? 1;
      const img = images.get(node.id);
      if (img) {
        ctx.fillStyle = surface2;
        ctx.fillRect(x, imgTop, w, imgH);
        const fit = Math.min(w / img.w, imgH / img.h);
        const dw = img.w * fit;
        const dh = img.h * fit;
        drawFlippedImage(ctx, img.src, x + (w - dw) / 2, imgTop + (imgH - dh) / 2, dw, dh, flipStateOf(node.data));
      } else {
        roundRectPath(ctx, x + 14, imgTop, w - 28, imgH, 12);
        ctx.fillStyle = surface2;
        ctx.fill();
        ctx.strokeStyle = border;
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = dim;
        ctx.font = `12px ${fontFamily}`;
        const hint = "暂无参考图";
        ctx.fillText(hint, x + (w - ctx.measureText(hint).width) / 2, imgTop + imgH / 2 + 4,);
      }
      ctx.restore();
    }

    // Summary lines (text layer)
    ctx.save();
    if (textL4?.hidden) ctx.globalAlpha = 0;
    else ctx.globalAlpha = textL4?.opacity ?? 1;
    ctx.fillStyle = dim;
    ctx.font =
      node.kind === "prompt"
        ? `11px ui-monospace, Menlo, monospace`
        : `13px ${fontFamily}`;
    textLines.forEach((line, i) => {
      const ly = hasImageKind ? y + h - textBlockH + 22 + i * lineH : y + 54 + i * lineH;
      if (ly < y + h - 10) ctx.fillText(line, x + 14, ly);
    });
    ctx.restore();
    ctx.restore();

    ctx.save();
    ctx.fillStyle = dim;
    ctx.font = `500 12px ${fontFamily}`;
    ctx.fillText(truncateToWidth(ctx, node.title || meta2.label, w), x, y - 8,);
    ctx.restore();

    drawOverlaysOnCanvas(ctx, node, x, y, w, h);
    if (!strokeL4?.hidden) {
      ctx.save();
      ctx.globalAlpha = strokeL4?.opacity ?? 1;
      roundRectPath(ctx, x, y, w, h, 16);
      ctx.strokeStyle = builtinStateOf(node, "stroke").color || border;
      ctx.lineWidth = builtinStateOf(node, "stroke").width ?? 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  for (const n of imageNodes) shared.release(keyOf(n)); // last closes once
  shared.disposeAll();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"),);
  if (!blob) throw new Error("生成图片失败，请再试一次");
  return blob;
}
