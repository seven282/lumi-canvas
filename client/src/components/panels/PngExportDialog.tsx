// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
// v1.3.9 review split: state + canvas ops live in
// hooks/usePngExport.ts; this file keeps only the dialog JSX.
import { formatMeta } from "../../lib/image-format";
import { type CanvasNode } from "../../lib/types";
import { FormatPicker, WatermarkFold, chipBtn } from "./PngExportExtras";
import { AdvancedFold, DialogHeader, DialogPanel, DialogShell, Spinner } from "../ui";
import { CutoutSlider } from "./CutoutSlider";
import { Download, Eraser, Image as ImageIcon, Paintbrush, ScissorsLineDashed } from "lucide-react";
import { usePngExport } from "../../hooks/usePngExport";

export interface PngExportDialogProps {
  node: CanvasNode;
  canSave: boolean;
  initialMode?: "transparent" | "original";
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: () => void;
  onSelectNode: (id: number) => void;
  onLog: (action: string, detail: string) => void;
}

export function PngExportDialog(props: PngExportDialogProps) {
  const {
    node, img, loadError, mode, setMode, size, setSize, tolerance, setTolerance, feather, setFeather, shrink, setShrink, decontam, setDecontam, stripOutline, setStripOutline, trim, setTrim, brushTool, setBrushTool, brushSize, setBrushSize, previewBg, setPreviewBg, zoom, setZoom, wmText, setWmText, wmPos, setWmPos, wmOpacity, setWmOpacity, format, setFormat, quality, setQuality, watermark, computing, busy, result, hasPaint, cursor, setCursor, canvasRef, paintingRef, wrapRef, paintTo, pointerInfo, brushActive, download, saveAsCard, clearPaint, previewWidth, previewBgStyle, segBtn,
  } = usePngExport(props);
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
          <AdvancedFold label="抠图高级设置" hint="滑杆/描边/笔刷">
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

        <FormatPicker
          format={format}
          quality={quality}
          transparentMode={mode === "transparent"}
          onFormat={setFormat}
          onQuality={setQuality}
        />
        <WatermarkFold
          text={wmText}
          position={wmPos}
          opacity={wmOpacity}
          onText={setWmText}
          onPosition={setWmPos}
          onOpacity={setWmOpacity}
        />

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            aria-label={`下载这张 ${formatMeta(format).label}`}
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
              : mode === "transparent" && format !== "jpeg"
                ? `下载透明 ${formatMeta(format).label}`
                : `下载原图 ${formatMeta(format).label}`}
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
