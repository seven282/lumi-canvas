// v1.6.1 old-WebView compat: navigator.clipboard may be absent
// (older Android WebView / non-secure context). Copy must fall
// back to execCommand and never throw synchronously.
import { describe, expect, test } from "bun:test";
import {
  blobArrayBuffer,
  blobArrayBufferWith,
  blobText,
  blobTextWith,
  browserStorage,
  capturePointer,
  clipboardReaderOf,
  clipboardWriterOf,
  closeQuietly,
  copyTextWith,
  observeResize,
  observeResizeWith,
  readClipboardText,
  requestFullscreenCompat,
  type BlobReaderLike,
} from "../client/src/lib/compat";
import { clearBootCaches } from "../client/src/lib/boot-crash";

/** Run fn with one global stubbed, restoring the descriptor after. */
async function withGlobal<T>(
  name: string,
  value: unknown,
  fn: () => Promise<T> | T,
): Promise<T> {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, {
    value, configurable: true, writable: true,
  });
  try {
    return await fn();
  } finally {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor);
    else Reflect.deleteProperty(globalThis, name);
  }
}

describe("旧 WebView 复制兜底 compat", () => {
  test("clipboard 缺失/畸形时提取为 null，不抛错", () => {
    expect(clipboardWriterOf(undefined)).toBeNull();
    expect(clipboardWriterOf(null)).toBeNull();
    expect(clipboardWriterOf({})).toBeNull();
    expect(clipboardWriterOf({ clipboard: undefined })).toBeNull();
    expect(clipboardWriterOf({ clipboard: {} })).toBeNull();
    expect(clipboardWriterOf({ clipboard: { writeText: "x" } })).toBeNull();
    expect(
      clipboardWriterOf({
        get clipboard() {
          throw new Error("denied");
        },
      }),
    ).toBeNull();
  });

  test("clipboard 存在时绑定 this 调用", async () => {
    const seen: string[] = [];
    const nav = {
      clipboard: {
        marker: "clip",
        writeText(this: { marker: string }, text: string) {
          seen.push(`${this.marker}:${text}`);
          return Promise.resolve();
        },
      },
    };
    const writer = clipboardWriterOf(nav);
    expect(writer).not.toBeNull();
    await writer?.("你好");
    expect(seen).toEqual(["clip:你好"]);
  });

  test("无 clipboard 时走 execCommand 兜底", async () => {
    const copied: string[] = [];
    const ok = await copyTextWith("译文", {
      clipboardWrite: null,
      execCopy: (t) => {
        copied.push(t);
        return true;
      },
    });
    expect(ok).toBe(true);
    expect(copied).toEqual(["译文"]);
  });

  test("clipboard 拒绝（权限/失焦）时降级兜底", async () => {
    const ok = await copyTextWith("x", {
      clipboardWrite: () => Promise.reject(new Error("denied")),
      execCopy: () => true,
    });
    expect(ok).toBe(true);
  });

  test("clipboard 成功时不走兜底；双缺失/双失败返回 false 不抛", async () => {
    let execCalls = 0;
    expect(
      await copyTextWith("x", {
        clipboardWrite: () => Promise.resolve(),
        execCopy: () => {
          execCalls++;
          return true;
        },
      }),
    ).toBe(true);
    expect(execCalls).toBe(0);
    expect(
      await copyTextWith("x", { clipboardWrite: null, execCopy: null }),
    ).toBe(false);
    expect(
      await copyTextWith("x", {
        clipboardWrite: () => Promise.reject(new Error("no")),
        execCopy: () => {
          throw new Error("no");
        },
      }),
    ).toBe(false);
    expect(
      await copyTextWith("x", {
        clipboardWrite: null,
        execCopy: () => false,
      }),
    ).toBe(false);
  });
});

describe("旧 WebView 新 API 守卫 v1.7.4", () => {
  test("clipboard readText 缺失/部分实现/抛错时提取为 null", () => {
    expect(clipboardReaderOf(undefined)).toBeNull();
    expect(clipboardReaderOf({})).toBeNull();
    expect(clipboardReaderOf({ clipboard: {} })).toBeNull();
    expect(clipboardReaderOf({ clipboard: { readText: "x" } })).toBeNull();
    expect(
      clipboardReaderOf({
        get clipboard() {
          throw new Error("denied");
        },
      }),
    ).toBeNull();
  });

  test("readClipboardText 无 clipboard 返回 null 不崩（旧 .then 崩溃点）", async () => {
    await withGlobal("navigator", {}, async () => {
      expect(await readClipboardText()).toBeNull();
    });
    await withGlobal("navigator", { clipboard: {} }, async () => {
      expect(await readClipboardText()).toBeNull();
    });
  });

  test("readClipboardText 成功/拒绝/非字符串", async () => {
    const seen: string[] = [];
    await withGlobal("navigator", {
      clipboard: {
        marker: "clip",
        readText(this: { marker: string }) {
          seen.push(this.marker);
          return Promise.resolve("你好");
        },
      },
    }, async () => {
      expect(await readClipboardText()).toBe("你好");
    });
    expect(seen).toEqual(["clip"]);
    await withGlobal("navigator", {
      clipboard: { readText: () => Promise.reject(new Error("denied")) },
    }, async () => {
      expect(await readClipboardText()).toBeNull();
    });
    await withGlobal("navigator", {
      clipboard: { readText: () => Promise.resolve(42) },
    }, async () => {
      expect(await readClipboardText()).toBeNull();
    });
  });

  test("capturePointer 容忍 null/缺失/抛错，正常时绑定调用", () => {
    expect(capturePointer(null, 1)).toBe(false);
    expect(capturePointer(undefined, 1)).toBe(false);
    expect(capturePointer({}, 1)).toBe(false);
    expect(capturePointer({ setPointerCapture: "x" }, 1)).toBe(false);
    expect(
      capturePointer(
        { setPointerCapture: () => { throw new Error("released"); } }, 1,
      ),
    ).toBe(false);
    const seen: number[] = [];
    const el = {
      setPointerCapture(this: unknown, id: number) {
        expect(this).toBe(el);
        seen.push(id);
      },
    };
    expect(capturePointer(el, 7)).toBe(true);
    expect(seen).toEqual([7]);
  });

  test("observeResizeWith 有 ResizeObserver 时观察并断开", () => {
    const events: string[] = [];
    class FakeRO {
      constructor(private cb: () => void) {}
      observe(el: unknown) {
        events.push(`observe:${String(el)}`);
        this.cb();
      }
      disconnect() {
        events.push("disconnect");
      }
    }
    let calls = 0;
    const cleanup = observeResizeWith("stage", () => { calls++; }, {
      ResizeObserver: FakeRO,
    });
    expect(calls).toBe(1);
    cleanup();
    expect(events).toEqual(["observe:stage", "disconnect"]);
  });

  test("observeResizeWith 无 ResizeObserver 回退 window resize", () => {
    const listeners = new Map<string, () => void>();
    const env = {
      ResizeObserver: null,
      addEventListener: (type: string, cb: () => void) => {
        listeners.set(type, cb);
      },
      removeEventListener: (type: string) => {
        listeners.delete(type);
      },
    };
    let calls = 0;
    const cleanup = observeResizeWith({}, () => { calls++; }, env);
    expect([...listeners.keys()].sort()).toEqual(
      ["orientationchange", "resize"],
    );
    listeners.get("resize")?.();
    expect(calls).toBe(1);
    cleanup();
    expect(listeners.size).toBe(0);
  });

  test("observeResizeWith 构造抛错回退；双缺失清理为 no-op", () => {
    class BrokenRO {
      constructor() {
        throw new Error("blocked");
      }
      observe() {}
      disconnect() {}
    }
    const listeners = new Map<string, () => void>();
    const cleanup = observeResizeWith({}, () => {}, {
      ResizeObserver: BrokenRO,
      addEventListener: (type, cb) => { listeners.set(type, cb); },
    });
    expect(listeners.has("resize")).toBe(true);
    cleanup();
    expect(() => observeResizeWith({}, () => {}, {})()).not.toThrow();
    // Real globals in this env: no ResizeObserver, no window.
    expect(() => observeResize({} as Element, () => {})()).not.toThrow();
  });

  test("browserStorage getter 抛错/无 window 返回 null", async () => {
    await withGlobal("window", undefined, () => {
      expect(browserStorage()).toBeNull();
    });
    await withGlobal("window", {
      get localStorage() {
        throw new Error("denied");
      },
    }, () => {
      expect(browserStorage()).toBeNull();
    });
    const storage = { getItem: () => null };
    await withGlobal("window", { localStorage: storage }, () => {
      expect(browserStorage()).toBe(storage as unknown as Storage);
    });
    // Present but broken (no getItem): reads as absent.
    await withGlobal("window", { localStorage: {} }, () => {
      expect(browserStorage()).toBeNull();
    });
    await withGlobal("window", { localStorage: null }, () => {
      expect(browserStorage()).toBeNull();
    });
    expect(() => clearBootCaches(null)).not.toThrow();
    expect(() => clearBootCaches(undefined)).not.toThrow();
  });

  test("requestFullscreenCompat 标准/webkit/undefined 返回/拒绝/缺失", async () => {
    expect(await requestFullscreenCompat(null)).toBe(false);
    expect(await requestFullscreenCompat({})).toBe(false);
    expect(
      await requestFullscreenCompat({ requestFullscreen: () => undefined }),
    ).toBe(true);
    expect(
      await requestFullscreenCompat({
        webkitRequestFullscreen: () => undefined,
      }),
    ).toBe(true);
    expect(
      await requestFullscreenCompat({
        requestFullscreen: () => Promise.reject(new Error("denied")),
      }),
    ).toBe(false);
    expect(
      await requestFullscreenCompat({
        requestFullscreen: () => { throw new Error("denied"); },
      }),
    ).toBe(false);
    const el = {
      marker: "stage",
      requestFullscreen(this: { marker: string }) {
        expect(this.marker).toBe("stage");
        return Promise.resolve();
      },
    };
    expect(await requestFullscreenCompat(el)).toBe(true);
  });

  test("blob 读取原生路径", async () => {
    const blob = new Blob(["你好"], { type: "text/plain" });
    expect(await blobText(blob)).toBe("你好");
    const bytes = new Uint8Array(await blobArrayBuffer(blob));
    expect(bytes.length).toBeGreaterThan(0);
  });

  test("blob 无 arrayBuffer/text 时 FileReader 回退", async () => {
    class FakeReader implements BlobReaderLike {
      result: unknown = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsArrayBuffer() {
        this.result = new Uint8Array([1, 2, 3]).buffer;
        this.onload?.();
      }
      readAsText() {
        this.result = "旧版文本";
        this.onload?.();
      }
    }
    const legacy = {
      arrayBuffer: undefined,
      text: undefined,
    } as unknown as Blob;
    const bytes = new Uint8Array(
      await blobArrayBufferWith(legacy, FakeReader),
    );
    expect([...bytes]).toEqual([1, 2, 3]);
    expect(await blobTextWith(legacy, FakeReader)).toBe("旧版文本");
  });

  test("blob 双缺失/reader 失败时拒绝而非同步崩溃", async () => {
    const legacy = {
      arrayBuffer: undefined,
      text: undefined,
    } as unknown as Blob;
    await expect(blobArrayBufferWith(legacy, null)).rejects.toThrow(
      "blob read unsupported",
    );
    await expect(blobTextWith(legacy)).rejects.toThrow(
      "blob read unsupported",
    );
    class ErrorReader implements BlobReaderLike {
      result: unknown = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsArrayBuffer() {
        this.onerror?.();
      }
      readAsText() {
        throw new Error("read refused");
      }
    }
    await expect(blobArrayBufferWith(legacy, ErrorReader)).rejects.toThrow(
      "blob read failed",
    );
    await expect(blobTextWith(legacy, ErrorReader)).rejects.toThrow(
      "read refused",
    );
    class BrokenReader implements BlobReaderLike {
      result: unknown = null;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() {
        throw new Error("reader blocked");
      }
      readAsArrayBuffer() {}
      readAsText() {}
    }
    await expect(blobTextWith(legacy, BrokenReader)).rejects.toThrow(
      "reader blocked",
    );
  });

  test("closeQuietly 容忍 undefined 返回/拒绝/同步抛错/null", async () => {
    await closeQuietly(null);
    await closeQuietly(undefined);
    await closeQuietly({ close: () => undefined });
    await closeQuietly({ close: () => Promise.resolve() });
    await closeQuietly({
      close: () => Promise.reject(new Error("already closed")),
    });
    await closeQuietly({
      close: () => { throw new Error("already closed"); },
    });
  });
});
