// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";
import { CUTOUT_DEFAULTS, type CutoutResult, cardLayerOf, sanitizeFileBase } from "../../lib/core";
import { canvasToPngBlob, canvasToUpload, computeCutout, cropCanvas, cutoutBBox, cutoutToCanvas, loadImageElement, resizeCanvasToLongEdge, writeCutoutPixels } from "../../lib/image-tools";
import { KIND_META } from "../../lib/kind-meta";
import { drawOverlaysOnCanvas } from "../../lib/overlay-canvas";
import { requestSaveTarget, saveBlob, saveNoticeText } from "../../lib/save-file";
import { type CanvasNode } from "../../lib/types";
import { WATERMARK_POSITIONS, drawWatermark, normalizeWatermark, type WatermarkPosition } from "../../lib/watermark";
import { AdvancedFold, DialogHeader, DialogPanel, DialogShell, Spinner } from "../ui";
import { CutoutSlider } from "./ImageEditor";
import { Download, Eraser, Image as ImageIcon, Paintbrush, ScissorsLineDashed } from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";

export function PngExportDialog(props: {
  node: CanvasNode;
  canSave: boolean;
  initialMode?: "transparent" | "original";
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onSelectNode: (id: number) => void;
  onLog: (action: string, detail: string) => void;
}) {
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
  const [stripOutline, setStripOutline] = useState(
    CUTOUT_DEFAULTS.stripOutline,
  );
  const [trim, setTrim] = useState(true);
  const [brushTool, setBrushTool] = useState<"none" | "erase" | "restore">(
    "none",
  );
  const [brushSize, setBrushSize] = useState(56);
  // Dark preview by default: a leftover white ring is obvious on it.
  const [previewBg, setPreviewBg] = useState<"checker" | "dark" | "light">(
    "dark",
  );
  const [zoom, setZoom] = useState<"fit" | 1 | 2>("fit");
  // Watermark preview （水印预览）: text/position/opacity previewed
  // over the picture and burned into the downloaded PNG only.
  const [wmText, setWmText] = useState("");
  const [wmPos, setWmPos] = useState<WatermarkPosition>("bottom-right");
  const [wmOpacity, setWmOpacity] = useState(45);
  const watermark = normalizeWatermark({ text: wmText, position: wmPos, opacity: wmOpacity });
  const [computing, setComputing] = useState(false);
  const [busy, setBusy] = useState<"download" | "save" | null>(null);
  const [result, setResult] = useState<CutoutResult | null>(null);
  const [hasPaint, setHasPaint] = useState(false);
  const [cursor, setCursor] = useState<{
    x: number;
    y: number;
    d: number;
  } | null>(null);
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
        const res = await fetch(node.imageUrl ?? "");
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
    const timer = window.setTimeout(() => {
      const res = computeCutout(img, {
        tolerance: tolerance ?? -1,
        feather,
        shrink,
        decontaminate: decontam / 100,
        stripOutline,
      });
      if (
        !overrideRef.current ||
        overrideRef.current.length !== res.width * res.height
      ) {
        overrideRef.current = new Float32Array(res.width * res.height).fill(
          -1,
        );
        setHasPaint(false);
      }
      setResult(res);
      setComputing(false);
    }, 160);
    return () => window.clearTimeout(timer);
  }, [img, mode, tolerance, feather, shrink, decontam, stripOutline]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!result || !canvas || mode !== "transparent") return;
    canvas.width = result.width;
    canvas.height = result.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const imageData = ctx.createImageData(result.width, result.height);
    writeCutoutPixels(
      imageData.data,
      result,
      overrideRef.current,
      0,
      0,
      result.width,
      result.height,
    );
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
          d <= radius * 0.55
            ? 1
            : 1 - (d - radius * 0.55) / Math.max(1, radius * 0.45);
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
    return {
      imageX: ((e.clientX - rect.left) / rect.width) * result.width,
      imageY: ((e.clientY - rect.top) / rect.height) * result.height,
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
        ctx.drawImage(img, 0, 0);
        ctx.globalAlpha = 1;
      }
      // Added text/shape layers merge here, at export only.
      drawOverlaysOnCanvas(ctx, node, 0, 0, canvas.width, canvas.height);
      if (!ignoreSize) drawWatermark(ctx, canvas.width, canvas.height, watermark);
      return resizeCanvasToLongEdge(canvas, longEdge);
    }
    if (!result) return null;
    let canvas = cutoutToCanvas(result, overrideRef.current);
    const octx = canvas.getContext("2d");
    if (octx) drawOverlaysOnCanvas(octx, node, 0, 0, canvas.width, canvas.height);
    if (trim) {
      const bbox = cutoutBBox(result, overrideRef.current);
      if (bbox) canvas = cropCanvas(canvas, bbox, 8);
    }
    if (!ignoreSize) {
      const wctx = canvas.getContext("2d");
      if (wctx) drawWatermark(wctx, canvas.width, canvas.height, watermark);
    }
    return resizeCanvasToLongEdge(canvas, longEdge);
  };

  const filename = `${sanitizeFileBase(node.title || KIND_META[node.kind].label, "图片")}${mode === "transparent" ? "-透明" : ""}${watermark.text ? "-水印" : ""}${size ? `-${size}` : ""}.png`;

  const download = async () => {
    if (busy) return;
    const canvas = buildExportCanvas();
    if (!canvas) {
      props.showNotice("图片还没处理好，稍等一下");
      return;
    }
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setBusy("download");
    try {
      const blob = await canvasToPngBlob(canvas);
      if (!blob) throw new Error("png failed");
      const result = await saveBlob(blob, filename, target);
      props.onLog("导出单张PNG", result.filename);
      props.showNotice(
        saveNoticeText(result, `${canvas.width} × ${canvas.height}`),
      );
    } catch {
      props.showNotice("导出 PNG 失败，请再试一次");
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
      await api.uploadImage({ nodeId: created.id, ...upload });
      await api
        .createEdge({
          boardId: node.boardId,
          fromId: node.id,
          toId: created.id,
          label: "抠图自",
        })
        .catch(() => undefined);
      props.invalidate();
      props.onSelectNode(created.id);
      props.onLog("抠图存为新卡", created.title);
      props.showNotice(`透明版已存为新卡「${created.title}」，原图不动`);
      props.onClose();
    } catch (e) {
      props.showNotice(
        e instanceof Error ? e.message : "保存透明版失败，请再试一次",
      );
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
      writeCutoutPixels(
        imageData.data,
        res,
        overrideRef.current,
        0,
        0,
        res.width,
        res.height,
      );
      const ctx = canvas.getContext("2d");
      if (ctx) ctx.putImageData(imageData, 0, 0);
    }
  };

  const aspect =
    result && mode === "transparent"
      ? result.width / result.height
      : img
        ? img.naturalWidth / Math.max(1, img.naturalHeight)
        : 1;
  const previewWidth =
    zoom === "fit"
      ? `min(100%, calc(44vh * ${aspect.toFixed(4)}))`
      : `${Math.round((result?.width ?? img?.naturalWidth ?? 320) * zoom)}px`;
  const previewBgStyle =
    previewBg === "checker"
      ? {
          background:
            "repeating-conic-gradient(#d6d6dc 0% 25%, #ffffff 0% 50%) 0 0 / 16px 16px",
        }
      : previewBg === "dark"
        ? { background: "#17171c" }
        : { background: "#ffffff" };

  const segBtn = (active: boolean) =>
    `flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-medium ${
      active
        ? "bg-[var(--accent)] text-[var(--on-accent)]"
        : "bg-[var(--surface-2)]"
    }`;
  const chipBtn = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-[13px] font-medium ${
      active
        ? "bg-[var(--accent)] text-[var(--on-accent)]"
        : "bg-[var(--surface-2)]"
    }`;

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label={`导出 PNG：${node.title || "未命名"}`} size="xl" scroll maxHeight="94%">
        <DialogHeader
          title={`导出 PNG · ${node.title || "未命名"}`}
          subtitle={img ? `原图 ${img.naturalWidth} × ${img.naturalHeight}` : loadError ? "图片加载失败，关掉重试" : "图片加载中…"}
          onClose={props.onClose}
          closeLabel="关闭导出 PNG"
        />

        <div className="mt-3 flex gap-1.5" role="tablist" aria-label="导出模式">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "transparent"}
            aria-label="透明 PNG 精细抠图"
            onClick={() => setMode("transparent")}
            className={segBtn(mode === "transparent")}
          >
            <ScissorsLineDashed size={15} /> 透明 PNG
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "original"}
            aria-label="原图 PNG 带背景"
            onClick={() => setMode("original")}
            className={segBtn(mode === "original")}
          >
            <ImageIcon size={15} /> 原图 PNG
          </button>
        </div>

        <div
          className="relative mt-3 max-h-[44vh] overflow-auto rounded-2xl"
          style={previewBgStyle}
        >
          <div
            ref={wrapRef}
            className="relative mx-auto"
            style={{ width: previewWidth }}
          >
            {mode === "transparent" ? (
              <canvas
                ref={canvasRef}
                role="img"
                aria-label={`${node.title || "图片"}抠图预览`}
                className="block h-auto w-full"
              />
            ) : img ? (
              <img
                src={img.src}
                alt={`${node.title || "图片"}原图预览`}
                draggable={false}
                className="block h-auto w-full" loading="lazy" decoding="async" />
            ) : null}
            {watermark.text && (
              <div aria-label={`水印预览：${watermark.text}`} className="pointer-events-none absolute inset-0 overflow-hidden">
                {watermark.position === "tile" ? (
                  <div className="absolute inset-[-30%] grid grid-cols-3 items-center justify-items-center" style={{ transform: "rotate(-24deg)", opacity: watermark.opacity / 100 }}>
                    {Array.from({ length: 9 }).map((_, i) => (
                      <span key={i} className="whitespace-nowrap text-sm font-semibold text-white" style={{ textShadow: "0 1px 4px rgba(0,0,0,0.6)" }}>{watermark.text}</span>
                    ))}
                  </div>
                ) : (
                  <span className="absolute whitespace-nowrap text-sm font-semibold text-white"
                    style={{
                      opacity: watermark.opacity / 100,
                      textShadow: "0 1px 4px rgba(0,0,0,0.6)",
                      ...(watermark.position === "bottom-right" ? { right: 12, bottom: 10 }
                        : watermark.position === "bottom-left" ? { left: 12, bottom: 10 }
                        : watermark.position === "top-right" ? { right: 12, top: 10 }
                        : { left: "50%", top: "50%", transform: "translate(-50%,-50%)" }),
                    }}>
                    {watermark.text}
                  </span>
                )}
              </div>
            )}
            {brushActive && (
              <div
                role="application"
                aria-label={
                  brushTool === "erase"
                    ? "擦除笔刷，在图上涂抹擦掉残留背景"
                    : "补回笔刷，在图上涂抹补回被误删的主体"
                }
                className="no-touch-action absolute inset-0 cursor-crosshair"
                onPointerDown={(e) => {
                  const info = pointerInfo(e);
                  if (!info) return;
                  (e.currentTarget as HTMLDivElement).setPointerCapture(
                    e.pointerId,
                  );
                  paintingRef.current = null;
                  paintTo(info.imageX, info.imageY);
                }}
                onPointerMove={(e) => {
                  const info = pointerInfo(e);
                  if (!info) return;
                  setCursor({ x: info.cssX, y: info.cssY, d: info.brushCss });
                  if (paintingRef.current) paintTo(info.imageX, info.imageY);
                }}
                onPointerUp={() => {
                  paintingRef.current = null;
                }}
                onPointerCancel={() => {
                  paintingRef.current = null;
                }}
                onPointerLeave={() => setCursor(null)}
              >
                {cursor && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute rounded-full border-2 border-[var(--accent)] bg-[var(--accent-soft)]"
                    style={{
                      left: cursor.x - cursor.d / 2,
                      top: cursor.y - cursor.d / 2,
                      width: cursor.d,
                      height: cursor.d,
                    }}
                  />
                )}
              </div>
            )}
          </div>
          {!img && (
            <p className="flex h-48 items-center justify-center gap-2 text-sm text-[var(--dim)]">
              {loadError ? (
                "图片加载失败"
              ) : (
                <>
                  <Spinner size={16} /> 加载图片中…
                </>
              )}
            </p>
          )}
          {computing && (
            <p className="absolute right-2 top-2 flex items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1 text-xs font-medium text-white">
              <Spinner size={13} /> 精细抠图中…
            </p>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--dim)]">预览底</span>
          {(
            [
              ["checker", "棋盘格"],
              ["dark", "深色"],
              ["light", "浅色"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-label={`预览背景 ${label}`}
              aria-pressed={previewBg === key}
              onClick={() => setPreviewBg(key)}
              className={chipBtn(previewBg === key)}
            >
              {label}
            </button>
          ))}
          <span className="ml-1 text-xs font-medium text-[var(--dim)]">放大</span>
          {(
            [
              ["fit", "适应"],
              [1, "100%"],
              [2, "200%"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={label}
              type="button"
              aria-label={`预览放大 ${label}`}
              aria-pressed={zoom === key}
              onClick={() => setZoom(key)}
              className={chipBtn(zoom === key)}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "transparent" && result?.alreadyTransparent && (
          <p className="mt-2 text-xs text-[var(--dim)]">
            原图已透明，只去掉残留的白色描边
          </p>
        )}
        {mode === "transparent" &&
          result &&
          !result.alreadyTransparent &&
          result.coverage > 0.97 && (
            <p className="mt-1.5 text-xs leading-relaxed text-amber-600 dark:text-amber-400">
              背景几乎没去掉：展开高级设置调高「去除强度」，或用擦除笔刷。
            </p>
          )}
        {mode === "transparent" && result && result.coverage < 0.03 && (
          <p className="mt-1.5 text-xs leading-relaxed text-amber-600 dark:text-amber-400">
            主体快被去没了：展开高级设置调低「去除强度」，或用补回笔刷。
          </p>
        )}

        {mode === "transparent" && (
          <AdvancedFold hint="滑杆 · 描边 · 修补笔刷">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <CutoutSlider
                    label="去除强度"
                    valueLabel={String(
                      tolerance ?? result?.toleranceUsed ?? 36,
                    )}
                    min={10}
                    max={90}
                    step={1}
                    value={tolerance ?? result?.toleranceUsed ?? 36}
                    onChange={(v) => setTolerance(v)}
                  />
                </div>
                {tolerance != null && (
                  <button
                    type="button"
                    aria-label="去除强度恢复自动"
                    onClick={() => setTolerance(null)}
                    className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
                  >
                    自动
                  </button>
                )}
              </div>
              <CutoutSlider
                label="边缘羽化"
                valueLabel={`${feather}px`}
                min={0}
                max={3}
                step={0.5}
                value={feather}
                onChange={setFeather}
              />
              <CutoutSlider
                label="收边去白圈"
                valueLabel={`${shrink}px`}
                min={0}
                max={4}
                step={0.5}
                value={shrink}
                onChange={setShrink}
              />
              <CutoutSlider
                label="去白边强度"
                valueLabel={`${decontam}%`}
                min={0}
                max={100}
                step={5}
                value={decontam}
                onChange={setDecontam}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label="去贴纸描边：去掉白色描边和灰色阴影圈"
                aria-pressed={stripOutline}
                onClick={() => setStripOutline((v) => !v)}
                className={chipBtn(stripOutline)}
              >
                去贴纸描边{stripOutline ? "（开）" : "（关）"}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-medium text-[var(--dim)]">
                局部修补
              </span>
              <button
                type="button"
                aria-label="不用笔刷"
                aria-pressed={brushTool === "none"}
                onClick={() => setBrushTool("none")}
                className={chipBtn(brushTool === "none")}
              >
                不修补
              </button>
              <button
                type="button"
                aria-label="擦除残留背景笔刷"
                aria-pressed={brushTool === "erase"}
                onClick={() => setBrushTool("erase")}
                className={`${chipBtn(brushTool === "erase")} flex items-center gap-1`}
              >
                <Eraser size={13} /> 擦除残留
              </button>
              <button
                type="button"
                aria-label="补回主体笔刷"
                aria-pressed={brushTool === "restore"}
                onClick={() => setBrushTool("restore")}
                className={`${chipBtn(brushTool === "restore")} flex items-center gap-1`}
              >
                <Paintbrush size={13} /> 补回主体
              </button>
              {hasPaint && (
                <button
                  type="button"
                  aria-label="清除全部涂抹修补"
                  onClick={clearPaint}
                  className="rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium text-[var(--danger)]"
                >
                  清除涂抹
                </button>
              )}
            </div>
            {brushTool !== "none" && (
              <div className="mt-2">
                <CutoutSlider
                  label="笔刷大小"
                  valueLabel={`${brushSize}px`}
                  min={12}
                  max={160}
                  step={4}
                  value={brushSize}
                  onChange={setBrushSize}
                />
              </div>
            )}
          </AdvancedFold>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-[var(--dim)]">导出尺寸</span>
          {(
            [
              [null, "原尺寸"],
              [1024, "长边 1024"],
              [512, "长边 512"],
            ] as [number | null, string][]
          ).map(([value, label]) => (
            <button
              key={label}
              type="button"
              aria-label={`导出尺寸 ${label}`}
              aria-pressed={size === value}
              onClick={() => setSize(value)}
              className={chipBtn(size === value)}
            >
              {label}
            </button>
          ))}
          {mode === "transparent" && (
            <label className="ml-1 flex items-center gap-1.5 text-[13px] font-medium">
              <input
                type="checkbox"
                aria-label="裁掉透明边距"
                checked={trim}
                onChange={(e) => setTrim(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              裁掉透明边距
            </label>
          )}
        </div>

        <AdvancedFold hint={`水印预览${watermark.text ? ` · ${watermark.text}` : ""}`}>
          <div className="space-y-2.5">
            <input aria-label="水印文字，留空不加水印" value={wmText} maxLength={40}
              onChange={(e) => setWmText(e.target.value)}
              placeholder="水印文字，如：小鹿 lumi · 样张（留空不加）"
              className="w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]" />
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="水印位置">
              <span className="text-xs font-medium text-[var(--dim)]">位置</span>
              {WATERMARK_POSITIONS.map((pos) => (
                <button key={pos.key} type="button" aria-label={`水印位置 ${pos.label}`}
                  aria-pressed={wmPos === pos.key} onClick={() => setWmPos(pos.key)}
                  className={chipBtn(wmPos === pos.key)}>
                  {pos.label}
                </button>
              ))}
            </div>
            <CutoutSlider label="水印不透明度" valueLabel={`${wmOpacity}%`} min={10} max={90} step={5}
              value={wmOpacity} onChange={setWmOpacity} />
            <p className="text-xs leading-relaxed text-[var(--dim)]">预览就在图上；下载 PNG 时烧录进图，「存为新卡」不带水印。</p>
          </div>
        </AdvancedFold>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            aria-label="下载这张 PNG"
            disabled={!img || busy != null || (mode === "transparent" && !result)}
            onClick={() => void download()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-3 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
          >
            {busy === "download" ? (
              <Spinner size={15} />
            ) : (
              <Download size={15} />
            )}
            {busy === "download"
              ? "导出中…"
              : mode === "transparent"
                ? "下载透明 PNG"
                : "下载原图 PNG"}
          </button>
          {mode === "transparent" && props.canSave && (
            <button
              type="button"
              aria-label="把透明版存为新卡"
              disabled={!img || busy != null || !result}
              onClick={() => void saveAsCard()}
              className="flex-1 rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {busy === "save" ? "保存中…" : "存为新卡"}
            </button>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}
