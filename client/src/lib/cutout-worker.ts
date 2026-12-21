// Cutout worker offload (code-review item 26): see cutout.ts for
// the pixel engine. Helpers are exported from cutout.ts solely so
// they can be serialised into the Blob worker here.
import {
  blurAlphaOnce,
  clampNum,
  colorDistance,
  cutoutFromPixels,
  dilateAlpha,
  erodeAlpha,
  fillSmallHoles,
  medianOf,
  peelGroundShadow,
  peelStickerOutline,
  refineAlphaEdge,
  removeSpeckles,
  type CutoutOptions,
  type CutoutResult,
} from "./cutout";

// ---- Worker offload (code-review item 26) --------------------------
// cutoutFromPixels is several synchronous passes over up to ~3.2M
// pixels; on the main thread every slider tick froze the UI on old
// phones. Same Blob-worker pattern as lib/gif-worker: serialise the
// pure helpers + engine into a worker, probe with a real round-trip,
// and ANY failure (CSP, old WebView, minifier renaming) falls back
// to the identical main-thread computation. Never throws.

let cutoutWorkerFailed = false;

function cutoutWorkerSource(): string {
  return [
    `const clampNum = ${clampNum.toString()};`,
    `const medianOf = ${medianOf.toString()};`,
    `const colorDistance = ${colorDistance.toString()};`,
    `const erodeAlpha = ${erodeAlpha.toString()};`,
    `const dilateAlpha = ${dilateAlpha.toString()};`,
    `const blurAlphaOnce = ${blurAlphaOnce.toString()};`,
    `const refineAlphaEdge = ${refineAlphaEdge.toString()};`,
    `const removeSpeckles = ${removeSpeckles.toString()};`,
    `const peelStickerOutline = ${peelStickerOutline.toString()};`,
    `const peelGroundShadow = ${peelGroundShadow.toString()};`,
    `const fillSmallHoles = ${fillSmallHoles.toString()};`,
    `const cutoutFromPixels = ${cutoutFromPixels.toString()};`,
    "onmessage = (e) => {",
    "  const m = e.data;",
    "  try {",
    "    const r = cutoutFromPixels(new Uint8ClampedArray(m.pixels), m.w, m.h, m.opts);",
    "    postMessage({ type: 'done', width: r.width, height: r.height,",
    "      rgba: r.rgba.buffer, alpha: r.alpha.buffer, bg: r.bg,",
    "      alreadyTransparent: r.alreadyTransparent, coverage: r.coverage,",
    "      suggestedTolerance: r.suggestedTolerance, toleranceUsed: r.toleranceUsed },",
    "      [r.rgba.buffer, r.alpha.buffer]);",
    "  } catch (err) {",
    "    postMessage({ type: 'error', message: String(err) });",
    "  }",
    "};",
  ].join("\n");
}

/** Async cutout: worker when available, main thread otherwise.
 *  The caller's pixel buffer is copied before transfer so it is
 *  never detached. Result is identical to cutoutFromPixels. */
export async function cutoutFromPixelsAsync(
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  opts: CutoutOptions,
): Promise<CutoutResult> {
  if (cutoutWorkerFailed || typeof Worker === "undefined") {
    return cutoutFromPixels(pixels, w, h, opts);
  }
  let worker: Worker;
  let url = "";
  try {
    url = URL.createObjectURL(
      new Blob([cutoutWorkerSource()], { type: "text/javascript" }),
    );
    worker = new Worker(url);
  } catch {
    cutoutWorkerFailed = true;
    if (url) URL.revokeObjectURL(url);
    return cutoutFromPixels(pixels, w, h, opts);
  }
  try {
    const copy = new Uint8ClampedArray(pixels);
    const result = await new Promise<CutoutResult>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("cutout worker timeout")),
        30000,
      );
      worker.onmessage = (e: MessageEvent) => {
        clearTimeout(timer);
        const m = e.data as {
          type?: string;
          message?: string;
          width: number;
          height: number;
          rgba: ArrayBuffer;
          alpha: ArrayBuffer;
          bg: [number, number, number];
          alreadyTransparent: boolean;
          coverage: number;
          suggestedTolerance: number;
          toleranceUsed: number;
        };
        if (m.type === "error") {
          reject(new Error(m.message ?? "cutout worker error"));
          return;
        }
        resolve({
          width: m.width,
          height: m.height,
          rgba: new Uint8ClampedArray(m.rgba),
          alpha: new Float32Array(m.alpha),
          bg: m.bg,
          alreadyTransparent: m.alreadyTransparent,
          coverage: m.coverage,
          suggestedTolerance: m.suggestedTolerance,
          toleranceUsed: m.toleranceUsed,
        });
      };
      worker.onerror = () => {
        clearTimeout(timer);
        reject(new Error("cutout worker error"));
      };
      worker.postMessage({ pixels: copy.buffer, w, h, opts }, [copy.buffer]);
    });
    return result;
  } catch {
    // One failure disables the worker for the session (CSP/minifier
    // causes are permanent); the sync path keeps the feature alive.
    cutoutWorkerFailed = true;
    return cutoutFromPixels(pixels, w, h, opts);
  } finally {
    worker.terminate();
    if (url) URL.revokeObjectURL(url);
  }
}
