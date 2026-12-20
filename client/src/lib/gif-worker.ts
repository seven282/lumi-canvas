// Inline Blob-worker attempt for GIF encoding (perf review item 20):
// the streaming encoder (anim-encode) is serialised into a Blob
// worker so palette/LZW work leaves the main thread. The platform
// bundle may minify identifiers or CSP may block blob workers, so
// creation is probed with a real init round-trip and ANY failure
// returns null — callers then run the same encoder on the main
// thread with per-frame yields. Never throws to the caller.
import { lzwEncode, medianCutPalette } from "./anim-encode";
import { createGifEncoder } from "./gif-stream";

export interface GifWorkerEncoder {
  addFrame: (
    rgba: Uint8ClampedArray,
    delayMs: number,
  ) => Promise<void>;
  finish: () => Promise<Uint8Array>;
  dispose: () => void;
}

let probeFailed = false;

function workerSource(): string {
  return [
    `const medianCutPalette = ${medianCutPalette.toString()};`,
    `const lzwEncode = ${lzwEncode.toString()};`,
    `const createGifEncoder = ${createGifEncoder.toString()};`,
    "let enc = null;",
    "onmessage = (e) => {",
    "  const m = e.data;",
    "  try {",
    "    if (m.type === 'init') {",
    "      enc = createGifEncoder({ width: m.width, height: m.height,",
    "        loop: m.loop, sampleFrames: m.samples.map((b) => new Uint8ClampedArray(b)) });",
    "      postMessage({ type: 'ready' });",
    "    } else if (m.type === 'frame') {",
    "      enc.addFrame(new Uint8ClampedArray(m.rgba), m.delayMs);",
    "      postMessage({ type: 'frame-done' });",
    "    } else if (m.type === 'finish') {",
    "      const out = enc.finish();",
    "      postMessage({ type: 'done', bytes: out.buffer }, [out.buffer]);",
    "    }",
    "  } catch (err) {",
    "    postMessage({ type: 'error', message: String(err) });",
    "  }",
    "};",
  ].join("\n");
}

/** Returns null when workers are unavailable/blocked (the common
 *  old-WebView case) — caller falls back to main-thread encoding. */
export async function createGifWorkerEncoder(opts: {
  width: number;
  height: number;
  loop: boolean;
  sampleFrames: Uint8ClampedArray[];
}): Promise<GifWorkerEncoder | null> {
  if (probeFailed || typeof Worker === "undefined") return null;
  let worker: Worker;
  let url = "";
  try {
    url = URL.createObjectURL(
      new Blob([workerSource()], { type: "text/javascript" }),
    );
    worker = new Worker(url);
  } catch {
    probeFailed = true;
    if (url) URL.revokeObjectURL(url);
    return null;
  }
  const waitFor = (type: string, timeoutMs: number) =>
    new Promise<MessageEvent>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error("gif worker timeout"));
      }, timeoutMs);
      const onMsg = (e: MessageEvent) => {
        const data = e.data as { type?: string; message?: string };
        if (data.type === "error") {
          cleanup();
          reject(new Error(data.message ?? "gif worker error"));
        } else if (data.type === type) {
          cleanup();
          resolve(e);
        }
      };
      const onErr = () => {
        cleanup();
        reject(new Error("gif worker failed to start"));
      };
      const cleanup = () => {
        clearTimeout(timer);
        worker.removeEventListener("message", onMsg);
        worker.removeEventListener("error", onErr);
      };
      worker.addEventListener("message", onMsg);
      worker.addEventListener("error", onErr);
    });
  const dispose = () => {
    try {
      worker.terminate();
    } catch {
      /* already gone */
    }
    URL.revokeObjectURL(url);
  };
  try {
    // Copies: the caller still needs its sample frames for the
    // main-thread fallback path.
    const samples = opts.sampleFrames.map(
      (f) => new Uint8ClampedArray(f).buffer,
    );
    worker.postMessage(
      {
        type: "init",
        width: opts.width,
        height: opts.height,
        loop: opts.loop,
        samples,
      },
      samples,
    );
    await waitFor("ready", 2500);
  } catch {
    probeFailed = true;
    dispose();
    return null;
  }
  return {
    async addFrame(rgba, delayMs) {
      const copy = new Uint8ClampedArray(rgba);
      worker.postMessage(
        { type: "frame", rgba: copy.buffer, delayMs },
        [copy.buffer],
      );
      // Ack per frame: the producer never queues unbounded RGBA
      // buffers into the worker (that would re-create the memory
      // problem this path exists to avoid).
      await waitFor("frame-done", 30000);
    },
    async finish() {
      worker.postMessage({ type: "finish" });
      const e = await waitFor("done", 30000);
      const bytes = new Uint8Array(
        (e.data as { bytes: ArrayBuffer }).bytes,
      );
      dispose();
      return bytes;
    },
    dispose,
  };
}
