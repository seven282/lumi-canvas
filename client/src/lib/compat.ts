// Old-WebView compatibility fallbacks (v1.6.1). Audit of modern
// APIs in client/src: Intl.Segmenter / structuredClone /
// Array.prototype.at / Object.hasOwn / visualViewport /
// crypto.randomUUID / String.replaceAll / Promise.allSettled are
// not used at all; ResizeObserver and IntersectionObserver are
// already typeof-guarded at every call site; showSaveFilePicker
// is feature-detected in save-file.ts. The one real gap was
// navigator.clipboard: absent on older Android WebViews (and in
// non-secure contexts), where `navigator.clipboard.writeText`
// throws synchronously before any .catch can attach. Every copy
// action now goes through here: async clipboard when present,
// hidden-textarea execCommand otherwise, never throws.

export interface CopyEnv {
  /** Async clipboard writer, or null when unavailable. */
  clipboardWrite: ((text: string) => Promise<void>) | null;
  /** Synchronous legacy copy, or null when unavailable. */
  execCopy: ((text: string) => boolean) | null;
}

/** Extract a bound clipboard writer from a navigator-like value
 *  without assuming `clipboard` exists. */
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

/** Copy via the given environment: clipboard first, legacy
 *  fallback second, false when both are missing/fail. */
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
      typeof navigator === "undefined"
        ? null
        : clipboardWriterOf(navigator),
    execCopy:
      typeof document === "undefined" ||
      typeof document.execCommand !== "function"
        ? null
        : legacyExecCopy,
  };
}

/** Copy text on any WebView generation; resolves false instead
 *  of throwing when no copy path exists. */
export function copyTextCompat(text: string): Promise<boolean> {
  return copyTextWith(text, browserCopyEnv());
}
