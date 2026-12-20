// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { type AnimSettings, animFramePlan, animPresetOf, animProgressAt, animTransform, createGifEncoder, exportDurationSec, extractWebpFramePayload, muxAnimatedWebp } from "./animation";
import { createGifWorkerEncoder } from "./gif-worker";
import { clamp, sanitizeFileBase } from "./primitives";
import { loadImageElement } from "./image-tools";
import { type Kind } from "./types";

// ---- Picture animation （图片动画） rendering -------------------------
// Preset math + GIF/WebP encoders live in lib/animation.ts (pure,
// tested); here is the DOM side: draw each frame on a canvas, then
// encode GIF / animated WebP / MP4-or-WebM entirely on-device.

export const ANIMATABLE_KINDS: Kind[] = ["image", "character", "subject", "shot"];

export function animOutputSize(img: HTMLImageElement, settings: AnimSettings): { w: number; h: number } {
  const iw = Math.max(1, img.naturalWidth);
  const ih = Math.max(1, img.naturalHeight);
  const scale = settings.size / Math.max(iw, ih);
  const even = (v: number) => Math.max(2, Math.round(v / 2) * 2);
  return { w: even(iw * scale), h: even(ih * scale) };
}

export function drawAnimFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  settings: AnimSettings,
  progress: number,
  w: number,
  h: number,
): void {
  ctx.clearRect(0, 0, w, h);
  if (settings.bg !== "transparent") {
    ctx.fillStyle = settings.bg === "white" ? "#ffffff" : "#000000";
    ctx.fillRect(0, 0, w, h);
  }
  const preset = animPresetOf(settings.preset);
  const tr = animTransform(settings.preset, progress, settings.intensity, settings.easing);
  const iw = Math.max(1, img.naturalWidth);
  const ih = Math.max(1, img.naturalHeight);
  // Camera moves cover the frame with overscan so pan/zoom never
  // reveals an edge; sticker moves contain with a margin so bounce /
  // rotate is not clipped.
  const scale =
    preset.fit === "camera"
      ? Math.max(w / iw, h / ih) * 1.12
      : Math.min(w / iw, h / ih) * (settings.preset === "spin" ? 0.82 : 0.94);
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.save();
  ctx.globalAlpha = tr.opacity;
  ctx.translate(w / 2 + tr.tx * w, h / 2 + tr.ty * h);
  ctx.rotate((tr.rotateDeg * Math.PI) / 180);
  ctx.scale(tr.scaleX, tr.scaleY);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

export type AnimExportFormat = "gif" | "webp" | "video";

/** Render one card picture into an animated file. Progress is
 *  0..100. Video uses MediaRecorder: MP4 where the browser supports
 *  it, WebM otherwise — the returned ext always tells the truth. */
export async function renderAnimatedBlob(
  imageUrl: string,
  settings: AnimSettings,
  format: AnimExportFormat,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; ext: string }> {
  const res = await fetch(imageUrl);
  if (!res.ok) throw new Error("图片读取失败，确认这张卡的图片能打开");
  const objectUrl = URL.createObjectURL(await res.blob());
  try {
    const img = await loadImageElement(objectUrl);
    const { w, h } = animOutputSize(img, settings);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d", { willReadFrequently: format === "gif" });
    if (!ctx) throw new Error("这个浏览器不支持画布导出");
    const yieldUi = () => new Promise((r) => window.setTimeout(r, 0));

    if (format === "video") {
      const streamFn = (canvas as HTMLCanvasElement & {
        captureStream?: (fps: number) => MediaStream;
      }).captureStream;
      if (!streamFn || typeof MediaRecorder === "undefined") {
        throw new Error("这个浏览器不支持录制短片，改导出 GIF 或 WebP 动图");
      }
      const mime =
        ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find(
          (m) => MediaRecorder.isTypeSupported(m),
        ) ?? "";
      if (!mime) throw new Error("这个浏览器不支持录制短片，改导出 GIF 或 WebP 动图");
      const durationSec = exportDurationSec(settings, "video");
      const recorder = new MediaRecorder(streamFn.call(canvas, 30), {
        mimeType: mime,
        videoBitsPerSecond: 5_000_000,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });
      drawAnimFrame(ctx, img, settings, animProgressAt(0, settings), w, h);
      recorder.start(200);
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const tick = () => {
          const elapsed = (performance.now() - start) / 1000;
          drawAnimFrame(ctx, img, settings, animProgressAt(elapsed, settings), w, h);
          onProgress?.(Math.min(100, Math.round((elapsed / durationSec) * 100)));
          if (elapsed >= durationSec) resolve();
          else window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      });
      recorder.stop();
      await stopped;
      return {
        blob: new Blob(chunks, { type: mime.split(";")[0] }),
        ext: mime.includes("mp4") ? "mp4" : "webm",
      };
    }

    const plan = animFramePlan(settings, format);
    if (format === "gif") {
      // Streaming encode (item 20): palette from two sample frames,
      // then draw -> encode -> release one frame at a time instead
      // of retaining every RGBA frame. Tries an inline Blob worker
      // first; any worker failure re-runs the same loop on the main
      // thread with per-frame yields (frames redraw deterministically).
      const drawAt = (i: number) => {
        const elapsed = (i / plan.count) * plan.durationSec;
        drawAnimFrame(ctx, img, settings, animProgressAt(elapsed, settings), w, h);
        return ctx.getImageData(0, 0, w, h).data;
      };
      const samples = [drawAt(0)];
      if (plan.count > 2) samples.push(drawAt(Math.floor(plan.count / 2)));
      const loop = settings.loop !== "once";
      const runLoop = async (
        addFrame: (rgba: Uint8ClampedArray) => Promise<void> | void,
      ) => {
        for (let i = 0; i < plan.count; i++) {
          await addFrame(drawAt(i));
          onProgress?.(Math.round(((i + 1) / plan.count) * 95));
          if (i % 2 === 1) await yieldUi();
        }
      };
      let gif: Uint8Array | null = null;
      const workerEnc = await createGifWorkerEncoder({
        width: w, height: h, loop, sampleFrames: samples,
      });
      if (workerEnc) {
        try {
          await runLoop((rgba) => workerEnc.addFrame(rgba, plan.delayMs));
          gif = await workerEnc.finish();
        } catch {
          workerEnc.dispose();
          gif = null; // fall through to main-thread encode below
        }
      }
      if (!gif) {
        const enc = createGifEncoder({
          width: w, height: h, loop, sampleFrames: samples,
        });
        await runLoop((rgba) => enc.addFrame(rgba, plan.delayMs));
        gif = enc.finish();
      }
      onProgress?.(100);
      return { blob: new Blob([gif.buffer as ArrayBuffer], { type: "image/gif" }), ext: "gif" };
    }

    // Animated WebP: encode stills, mux the bitstreams by hand.
    const payloads: { payload: Uint8Array; durationMs: number }[] = [];
    for (let i = 0; i < plan.count; i++) {
      const elapsed = (i / plan.count) * plan.durationSec;
      drawAnimFrame(ctx, img, settings, animProgressAt(elapsed, settings), w, h);
      const still = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/webp", 0.92),
      );
      if (!still || still.type !== "image/webp") {
        throw new Error("这个浏览器不能编码 WebP，改导出 GIF 动图");
      }
      const payload = extractWebpFramePayload(new Uint8Array(await still.arrayBuffer()));
      if (!payload) throw new Error("WebP 编码失败，改导出 GIF 动图");
      payloads.push({ payload, durationMs: plan.delayMs });
      onProgress?.(Math.round(((i + 1) / plan.count) * 95));
      if (i % 6 === 5) await yieldUi();
    }
    const webp = muxAnimatedWebp(payloads, {
      width: w,
      height: h,
      loop: settings.loop !== "once",
      hasAlpha: settings.bg === "transparent",
    });
    onProgress?.(100);
    return { blob: new Blob([webp.buffer as ArrayBuffer], { type: "image/webp" }), ext: "webp" };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function animFileName(title: string, settings: AnimSettings, ext: string): string {
  const label = animPresetOf(settings.preset).label;
  return `${sanitizeFileBase(title || "图片", "图片")}-${label}动画.${ext}`;
}

export function upscaleCanvas(img: HTMLImageElement, factor: number): HTMLCanvasElement {
  // Cap lowered from 4096 (item 20): the unsharp convolution is a
  // synchronous per-pixel pass, and 4096^2 froze/OOM'd old WebViews.
  // Low-memory devices get a smaller ceiling still.
  const deviceMemory =
    (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8;
  const cap = deviceMemory <= 4 ? 2048 : 3072;
  const scale = Math.min(
    factor,
    cap / Math.max(img.naturalWidth, img.naturalHeight),
  );
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  // Gentle unsharp convolution so the enlarged image keeps its edges.
  try {
    const src = ctx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    const sp = src.data;
    const op = out.data;
    const amount = 0.55;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const up = (Math.max(0, y - 1) * w + x) * 4;
        const down = (Math.min(h - 1, y + 1) * w + x) * 4;
        const left = (y * w + Math.max(0, x - 1)) * 4;
        const right = (y * w + Math.min(w - 1, x + 1)) * 4;
        for (let c = 0; c < 3; c++) {
          const blur =
            ((sp[up + c] ?? 0) +
              (sp[down + c] ?? 0) +
              (sp[left + c] ?? 0) +
              (sp[right + c] ?? 0)) /
            4;
          const v = (sp[i + c] ?? 0) + amount * ((sp[i + c] ?? 0) - blur);
          op[i + c] = clamp(Math.round(v), 0, 255);
        }
        op[i + 3] = sp[i + 3] ?? 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  } catch {
    /* sharpening is best-effort */
  }
  return canvas;
}
