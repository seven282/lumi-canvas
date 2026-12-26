// PNG export state + canvas ops .
import { api } from "../api"; import { fetchRequired } from "../lib/export-fetch";
import { CUTOUT_DEFAULTS, type CutoutResult } from "../lib/cutout";
import { cardLayerOf } from "../lib/card-layers";
import { sanitizeFileBase } from "../lib/primitives";
import { canvasToUpload, computeCutoutAsync, cropCanvas, cutoutBBox, cutoutToCanvas, resizeCanvasToLongEdge, writeCutoutPixels } from "../lib/image-tools";
import { loadImageElement } from "../lib/image-hash-annotations";
import { KIND_META } from "../lib/kind-meta";
import { LINK_FAILED_SUFFIX } from "../lib/constants";
import { drawOverlaysOnCanvas } from "../lib/overlay-canvas";
import { requestSaveTarget, saveBlob, saveNoticeText, cancelledNotice } from "../lib/save-file";
import { drawWatermark, normalizeWatermark, type WatermarkPosition } from "../lib/watermark";
import { canvasToFormatBlob, filenameForFormat, formatMeta, type ImageFormat } from "../lib/image-format";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { applyNodeEdgePatch } from "../lib/board-patch";
import type { PngExportDialogProps } from "../components/panels/PngExportProps";
import { CONTENT_CHECKER, CONTENT_PAPER, CONTENT_PREVIEW_DARK } from "../lib/tokens";
import { drawFlippedImage, flipStateOf, flippedCanvas, mirrorBBox } from "../lib/card-flip";
export function usePngExport(props: PngExportDialogProps) {
  const { node } = props;
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [mode, setMode] = useState<"transparent" | "original">(
    props.initialMode ?? "transparent",
  );
  const [size, setSize] = useState<number | null>(null);
  const [tolerance, setTolerance] = useState<number | null>(null);
  const [feather, setFeather] = useState(CUTOUT_DEFAULTS.feather);
  const [shrink, setShrink] = useState(CUTOUT_DEFAULTS.shrink);
  const [decontam, setDecontam] = useState(100);
  const [stripOutline, setStripOutline] = useState(CUTOUT_DEFAULTS.stripOutline);
  const [stripShadow, setStripShadow] = useState(CUTOUT_DEFAULTS.stripShadow);
  const [trim, setTrim] = useState(true);
  const [brushTool, setBrushTool] = useState<"none" | "erase" | "restore">(
    "none",
  );
  const [brushSize, setBrushSize] = useState(56);
  const [previewBg, setPreviewBg] = useState<"checker" | "dark" | "light">(
    "dark",
  );
  const [zoom, setZoom] = useState<"fit" | 1 | 2>("fit");
  // over the picture and burned into the downloaded PNG only.
  const [wmText, setWmText] = useState("");
  const [wmPos, setWmPos] = useState<WatermarkPosition>("bottom-right");
  const [wmOpacity, setWmOpacity] = useState(45);
  const [format, setFormat] = useState<ImageFormat>("png");
  const [quality, setQuality] = useState(90);
  const watermark = normalizeWatermark({ text: wmText, position: wmPos, opacity: wmOpacity });
  const [computing, setComputing] = useState(false);
  const [busy, setBusy] = useState<"download" | "save" | null>(null);
  const [result, setResult] = useState<CutoutResult | null>(null);
  const [hasPaint, setHasPaint] = useState(false);
  const [cursor, setCursor] = useState<{ x: number; y: number; d: number; } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const overrideRef = useRef<Float32Array | null>(null);
  const paintingRef = useRef<{ x: number; y: number } | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetchRequired(node.imageUrl ?? "");
        if (!res.ok) throw new Error("fetch failed");
        const blob = await res.blob();
        objectUrl = URL.createObjectURL(blob);
        const el = await loadImageElement(objectUrl);
        if (!cancelled) setImg(el);
      } catch {
        if (!cancelled) setLoadError(true);
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [node.imageUrl]);

  useEffect(() => {
    if (!img || mode !== "transparent") return;
    setComputing(true);
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void computeCutoutAsync(img, {
        tolerance: tolerance ?? -1,
        feather,
        shrink,
        decontaminate: decontam / 100,
        stripOutline,
        stripShadow,
      }).then((res) => {
      if (cancelled) return;
      if (
        !overrideRef.current ||
        overrideRef.current.length !== res.width * res.height
      ) {
        overrideRef.current = new Float32Array(res.width * res.height).fill(-1,);
        setHasPaint(false);
      }
      setResult(res);
      setComputing(false);
      });
    }, 160);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [img, mode, tolerance, feather, shrink, decontam, stripOutline, stripShadow]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!result || !canvas || mode !== "transparent") return;
    canvas.width = result.width;
    canvas.height = result.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const imageData = ctx.createImageData(result.width, result.height);
    writeCutoutPixels(imageData.data, result, overrideRef.current, 0, 0, result.width, result.height,);
    ctx.putImageData(imageData, 0, 0);
    imageDataRef.current = imageData;
  }, [result, mode]);

  const paintAt = (cx: number, cy: number) => {
    const res = result;
    const override = overrideRef.current;
    const canvas = canvasRef.current;
    const imageData = imageDataRef.current;
    if (!res || !override || !canvas || !imageData) return;
    const target = brushTool === "erase" ? 0 : 1;
    const radius = brushSize / 2;
    const x0 = Math.max(0, Math.floor(cx - radius - 1));
    const y0 = Math.max(0, Math.floor(cy - radius - 1));
    const x1 = Math.min(res.width, Math.ceil(cx + radius + 1));
    const y1 = Math.min(res.height, Math.ceil(cy + radius + 1));
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > radius) continue;
        let falloff =
          d <= radius * 0.55 ? 1 : 1 - (d - radius * 0.55) / Math.max(1, radius * 0.45);
        falloff = falloff * falloff * (3 - 2 * falloff);
        const idx = y * res.width + x;
        const painted = override[idx] ?? -1;
        const current = painted >= 0 ? painted : (res.alpha[idx] ?? 0);
        override[idx] = current + (target - current) * falloff;
      }
    }
    writeCutoutPixels(imageData.data, res, override, x0, y0, x1, y1);
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.putImageData(imageData, 0, 0, x0, y0, x1 - x0, y1 - y0);
    if (!hasPaint) setHasPaint(true);
  };

  const paintTo = (x: number, y: number) => {
    const last = paintingRef.current;
    if (!last) {
      paintAt(x, y);
    } else {
      const distance = Math.hypot(x - last.x, y - last.y);
      const steps = Math.max(1, Math.ceil(distance / Math.max(4, brushSize / 5)));
      for (let i = 1; i <= steps; i++) {
        paintAt(last.x + ((x - last.x) * i) / steps, last.y + ((y - last.y) * i) / steps);
      }
    }
    paintingRef.current = { x, y };
  };

  const pointerInfo = (e: ReactPointerEvent<HTMLDivElement>) => {
    const wrap = wrapRef.current;
    if (!wrap || !result) return null;
    const rect = wrap.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const flip = flipStateOf(node.data);
    const rawX = ((e.clientX - rect.left) / rect.width) * result.width;
    const rawY = ((e.clientY - rect.top) / rect.height) * result.height;
    return {
      // Preview shows the card flipped; brush coords map back.
      imageX: flip.h ? result.width - rawX : rawX,
      imageY: flip.v ? result.height - rawY : rawY,
      cssX: e.clientX - rect.left,
      cssY: e.clientY - rect.top,
      brushCss: (brushSize / result.width) * rect.width,
    };
  };

  const brushActive = mode === "transparent" && brushTool !== "none" && !!result;

  const buildExportCanvas = (ignoreSize = false): HTMLCanvasElement | null => {
    if (!img) return null;
    const longEdge = ignoreSize ? null : size;
    if (mode === "original") {
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      if (!cardLayerOf(node, "image")?.hidden) {
        ctx.globalAlpha = cardLayerOf(node, "image")?.opacity ?? 1;
        drawFlippedImage(ctx, img, 0, 0, canvas.width, canvas.height, flipStateOf(node.data));
        ctx.globalAlpha = 1;
      }
      // Added text/shape layers merge here, at export only.
      drawOverlaysOnCanvas(ctx, node, 0, 0, canvas.width, canvas.height);
      if (!ignoreSize) drawWatermark(ctx, canvas.width, canvas.height, watermark);
      return resizeCanvasToLongEdge(canvas, longEdge);
    }
    if (!result) return null;
    const flip = flipStateOf(node.data);
    let canvas = flippedCanvas(cutoutToCanvas(result, overrideRef.current), flip);
    const octx = canvas.getContext("2d");
    if (octx) drawOverlaysOnCanvas(octx, node, 0, 0, canvas.width, canvas.height);
    if (trim) {
      const bbox = cutoutBBox(result, overrideRef.current);
      if (bbox) canvas = cropCanvas(canvas, mirrorBBox(bbox, result.width, result.height, flip), 8);
    }
    if (!ignoreSize) {
      const wctx = canvas.getContext("2d");
      if (wctx) drawWatermark(wctx, canvas.width, canvas.height, watermark);
    }
    return resizeCanvasToLongEdge(canvas, longEdge);
  };

  const filename = filenameForFormat(
    `${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}${mode === "transparent" && format !== "jpeg" ? "-透明" : ""}${watermark.text ? "-水印" : ""}${size ? `-${size}` : ""}.png`,
    format,
  );

  const download = async () => {
    if (busy) return;
    const canvas = buildExportCanvas();
    if (!canvas) {
      props.showNotice("图片还没处理好，稍等一下");
      return;
    }
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(cancelledNotice(filename));
      return;
    }
    setBusy("download");
    try {
      const encoded = await canvasToFormatBlob(canvas, format, quality);
      if (!encoded) throw new Error("encode failed");
      const actualName = filenameForFormat(filename, encoded.format);
      const result = await saveBlob(encoded.blob, actualName, target);
      props.onLog(`导出单张${formatMeta(encoded.format).label}`, result.filename);
      props.showNotice(
        saveNoticeText(
          result,
          `${canvas.width} × ${canvas.height} · ${formatMeta(encoded.format).label}${encoded.format !== format ? "（此设备不支持该格式编码，已改存此格式）" : ""}`,
        ),
      );
    } catch {
      props.showNotice("导出图片失败，请再试一次");
    } finally {
      setBusy(null);
    }
  };

  const saveAsCard = async () => {
    if (busy) return;
    const canvas = buildExportCanvas(true);
    if (!canvas) {
      props.showNotice("图片还没处理好，稍等一下");
      return;
    }
    setBusy("save");
    try {
      const upload = await canvasToUpload(canvas);
      const { node: created } = await api.createNode({
        boardId: node.boardId,
        kind: "image",
        title: `${node.title || "图片"} · 透明版`.slice(0, 80),
        x: Math.round(node.x + node.w + 48),
        y: Math.round(node.y),
        w: 264,
        h: 330,
        color: "violet",
        data: {
          caption: `由「${node.title || "图片"}」精细抠图得到，透明背景`,
          prompt: node.data.prompt ?? "",
        },
      });
      const uploaded = await api.uploadImage({ nodeId: created.id, ...upload });
      const link = await api
        .createEdge({ boardId: node.boardId, fromId: node.id, toId: created.id, label: "抠图自", })
        .catch(() => null);
      const linked = link != null;
      if (!props.patchBoard(
        (old) => applyNodeEdgePatch(old, {
          nodes: [created],
          edges: link ? [link.edge] : [],
          nodePatches: new Map([[created.id, {
            imageUrl: uploaded.imageUrl, thumbUrl: uploaded.thumbUrl,
            imageBlobKey: uploaded.imageBlobKey,
            thumbBlobKey: uploaded.thumbBlobKey,
            updatedAt: uploaded.updatedAt,
          }]]),
        }),
        2 + (link?.created ? 1 : 0),
      )) props.invalidate("no-cache-fallback");
      props.onSelectNode(created.id);
      props.onLog("抠图存为新卡", `${created.title}${linked ? "" : "（连线没连上）"}`);
      props.showNotice(
        linked
          ? `透明版已存为新卡「${created.title}」，原图不动`
          : `透明版已存为新卡「${created.title}」，原图不动${LINK_FAILED_SUFFIX}`,
      );
      props.onClose();
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "保存透明版失败，请再试一次",);
    } finally {
      setBusy(null);
    }
  };

  const clearPaint = () => {
    const res = result;
    if (!res) return;
    overrideRef.current = new Float32Array(res.width * res.height).fill(-1);
    setHasPaint(false);
    const canvas = canvasRef.current;
    const imageData = imageDataRef.current;
    if (canvas && imageData) {
      writeCutoutPixels(imageData.data, res, overrideRef.current, 0, 0, res.width, res.height,);
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.putImageData(imageData, 0, 0);
    }
  };

  const aspect =
    result && mode === "transparent"
      ? result.width / result.height
      : img ? img.naturalWidth / Math.max(1, img.naturalHeight) : 1;
  const previewWidth =
    zoom === "fit"
      ? `min(100%, calc(44vh * ${aspect.toFixed(4)}))`
      : `${Math.round((result?.width ?? img?.naturalWidth ?? 320) * zoom)}px`;
  const previewBgStyle =
    previewBg === "checker"
      ? {
          background:
            `repeating-conic-gradient(${CONTENT_CHECKER} 0% 25%, ${CONTENT_PAPER} 0% 50%) 0 0 / 16px 16px`,
        }
      : previewBg === "dark" ? { background: CONTENT_PREVIEW_DARK } : { background: CONTENT_PAPER };

  return {
    node, img, loadError, mode, setMode, size, setSize, tolerance, setTolerance, feather, setFeather, shrink, setShrink, decontam, setDecontam, stripOutline, setStripOutline, stripShadow, setStripShadow, trim, setTrim, brushTool, setBrushTool, brushSize, setBrushSize, previewBg, setPreviewBg, zoom, setZoom, wmText, setWmText, wmPos, setWmPos, wmOpacity, setWmOpacity, format, setFormat, quality, setQuality, watermark, computing, busy, result, hasPaint, cursor, setCursor, canvasRef, paintingRef, wrapRef, paintTo, pointerInfo, brushActive, download, saveAsCard, clearPaint, previewWidth, previewBgStyle,
  };
}
