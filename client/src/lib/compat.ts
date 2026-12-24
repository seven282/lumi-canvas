// Old-WebView compatibility fallbacks — feature-detect, never UA-sniff.

export interface CopyEnv {
  /** Async clipboard writer, or null when unavailable. */
  clipboardWrite: ((text: string) => Promise<void>) | null;
  /** Synchronous legacy copy, or null when unavailable. */
  execCopy: ((text: string) => boolean) | null;
}

/** Extract a bound clipboard writer from a navigator-like value without assuming `clipboard` exists. */
export function clipboardWriterOf(
  nav: unknown,
): ((text: string) => Promise<void>) | null {
  try {
    const clipboard = (nav as { clipboard?: unknown } | null)?.clipboard as
      | { writeText?: unknown }
      | undefined;
    if (!clipboard || typeof clipboard.writeText !== "function") return null;
    const writeText = clipboard.writeText as (
      text: string,
    ) => Promise<void>;
    return (text) => writeText.call(clipboard, text);
  } catch {
    return null;
  }
}

/** Copy via the given environment: clipboard first, legacy fallback second, false when both are missing/fail. */
export async function copyTextWith(
  text: string,
  env: CopyEnv,
): Promise<boolean> {
  if (env.clipboardWrite) {
    try {
      await env.clipboardWrite(text);
      return true;
    } catch {
      // Permission denied / not focused: fall through to legacy.
    }
  }
  if (env.execCopy) {
    try {
      return env.execCopy(text);
    } catch {
      return false;
    }
  }
  return false;
}

function legacyExecCopy(text: string): boolean {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

/** The real browser environment, each capability probed safely. */
export function browserCopyEnv(): CopyEnv {
  return {
    clipboardWrite:
      typeof navigator === "undefined" ? null : clipboardWriterOf(navigator),
    execCopy:
      typeof document === "undefined" ||
      typeof document.execCommand !== "function"
        ? null
        : legacyExecCopy,
  };
}

/** Copy text on any WebView generation; resolves false instead of throwing when no copy path exists. */
export function copyTextCompat(text: string): Promise<boolean> {
  return copyTextWith(text, browserCopyEnv());
}

/** Extract a bound clipboard reader; clipboard may exist without
 *  readText (partial implementations), so probe the method too. */
export function clipboardReaderOf(
  nav: unknown,
): (() => Promise<string>) | null {
  try {
    const clipboard = (nav as { clipboard?: unknown } | null)?.clipboard as
      | { readText?: unknown }
      | undefined;
    if (!clipboard || typeof clipboard.readText !== "function") return null;
    const readText = clipboard.readText as () => Promise<string>;
    return () => readText.call(clipboard);
  } catch {
    return null;
  }
}

/** Read clipboard text; null when unavailable or denied (never
 *  throws — `navigator.clipboard?.readText().then(...)` crashed
 *  on the `.then` when clipboard itself was absent). */
export async function readClipboardText(): Promise<string | null> {
  const read =
    typeof navigator === "undefined" ? null : clipboardReaderOf(navigator);
  if (!read) return null;
  try {
    const text = await read();
    return typeof text === "string" ? text : null;
  } catch {
    return null;
  }
}

/** setPointerCapture throws NotFoundError for an inactive pointer
 *  (released/synthetic) on some WebViews; a drag must survive it. */
export function capturePointer(
  el: { setPointerCapture?: unknown } | null | undefined,
  pointerId: number,
): boolean {
  try {
    if (!el || typeof el.setPointerCapture !== "function") return false;
    (el.setPointerCapture as (id: number) => void).call(el, pointerId);
    return true;
  } catch {
    return false;
  }
}

export interface ResizeEnv {
  ResizeObserver?:
    | (new (cb: () => void) => {
        observe(el: unknown): void;
        disconnect(): void;
      })
    | null;
  addEventListener?: (type: string, cb: () => void) => void;
  removeEventListener?: (type: string, cb: () => void) => void;
}

/** Observe element size: ResizeObserver where present, window
 *  resize/orientationchange otherwise. Returns the cleanup. */
export function observeResizeWith(
  el: unknown,
  cb: () => void,
  env: ResizeEnv,
): () => void {
  const RO = env.ResizeObserver;
  if (typeof RO === "function") {
    try {
      const ro = new RO(cb);
      ro.observe(el);
      return () => {
        try {
          ro.disconnect();
        } catch {
          /* already gone */
        }
      };
    } catch {
      /* constructor/observe refused: window fallback below */
    }
  }
  if (typeof env.addEventListener === "function") {
    env.addEventListener("resize", cb);
    env.addEventListener("orientationchange", cb);
    return () => {
      env.removeEventListener?.("resize", cb);
      env.removeEventListener?.("orientationchange", cb);
    };
  }
  return () => {};
}

/** observeResizeWith against the real browser globals. */
export function observeResize(el: Element, cb: () => void): () => void {
  return observeResizeWith(el, cb, {
    ResizeObserver:
      (globalThis as { ResizeObserver?: ResizeEnv["ResizeObserver"] })
        .ResizeObserver ?? null,
    addEventListener:
      typeof window === "undefined"
        ? undefined
        : window.addEventListener.bind(window),
    removeEventListener:
      typeof window === "undefined"
        ? undefined
        : window.removeEventListener.bind(window),
  });
}

/** localStorage itself: the getter throws in sandboxed frames /
 *  storage-disabled WebViews, before any getItem try/catch runs. */
export function browserStorage(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    const storage = window.localStorage;
    // A present-but-broken storage object (sandboxed frame,
    // storage-disabled WebView) must read as absent, not crash
    // on the first getItem.
    return storage && typeof storage.getItem === "function"
      ? storage : null;
  } catch {
    return null;
  }
}

/** Fullscreen with the webkit prefix and pre-Promise returns:
 *  resolves whether it engaged, never throws or rejects. */
export async function requestFullscreenCompat(
  el: unknown,
): Promise<boolean> {
  try {
    const target = el as {
      requestFullscreen?: unknown;
      webkitRequestFullscreen?: unknown;
    } | null;
    const fn =
      typeof target?.requestFullscreen === "function"
        ? target.requestFullscreen
        : typeof target?.webkitRequestFullscreen === "function"
          ? target.webkitRequestFullscreen
          : null;
    if (!fn) return false;
    await (fn as () => unknown).call(target);
    return true;
  } catch {
    return false;
  }
}

export interface BlobReaderLike {
  result: unknown;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  readAsArrayBuffer(blob: Blob): void;
  readAsText(blob: Blob): void;
}
export type BlobReaderCtor = new () => BlobReaderLike;

function blobViaReader<T>(
  ctor: BlobReaderCtor | null | undefined,
  start: (reader: BlobReaderLike) => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (typeof ctor !== "function") {
      reject(new Error("blob read unsupported"));
      return;
    }
    let reader: BlobReaderLike;
    try {
      reader = new ctor();
    } catch (e) {
      reject(e instanceof Error ? e : new Error("blob read failed"));
      return;
    }
    reader.onload = () => resolve(reader.result as T);
    reader.onerror = () => reject(new Error("blob read failed"));
    try {
      start(reader);
    } catch (e) {
      reject(e instanceof Error ? e : new Error("blob read failed"));
    }
  });
}

/** Blob.arrayBuffer (Chrome 76+) with a FileReader fallback, so
 *  import/export keeps working on older WebViews. */
export async function blobArrayBufferWith(
  blob: Blob,
  ctor?: BlobReaderCtor | null,
): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === "function") return blob.arrayBuffer();
  return blobViaReader<ArrayBuffer>(ctor, (r) => r.readAsArrayBuffer(blob));
}

/** Blob.text (Chrome 76+) with a FileReader fallback. */
export async function blobTextWith(
  blob: Blob,
  ctor?: BlobReaderCtor | null,
): Promise<string> {
  if (typeof blob.text === "function") return blob.text();
  return blobViaReader<string>(ctor, (r) => r.readAsText(blob));
}

function defaultReaderCtor(): BlobReaderCtor | null {
  return (
    (globalThis as { FileReader?: BlobReaderCtor }).FileReader ?? null
  );
}

export function blobArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  return blobArrayBufferWith(blob, defaultReaderCtor());
}

export function blobText(blob: Blob): Promise<string> {
  return blobTextWith(blob, defaultReaderCtor());
}

/** AudioContext.close() returns undefined on prefixed/old
 *  implementations, so `.close().catch(...)` could throw after a
 *  successful export; teardown is best-effort either way. */
export async function closeQuietly(
  ctx: { close: () => unknown } | null | undefined,
): Promise<void> {
  try {
    await ctx?.close();
  } catch {
    /* teardown best-effort */
  }
}

/** Word segmentation where the WebView supports it (v1.7.7
 *  subtitle words); null on old Android so callers fall back
 *  to punctuation/character chunking instead of crashing. */
export function wordSegments(text: string): string[] | null {
  try {
    const ctor = Reflect.get(Intl, "Segmenter") as
      (new (locale: string, opts: { granularity: string }) =>
        { segment(t: string): Iterable<{ segment: string }> })
      | undefined;
    if (!ctor) return null;
    const seg = new ctor("zh", { granularity: "word" });
    return [...seg.segment(text)].map((s) => s.segment);
  } catch {
    return null;
  }
}
