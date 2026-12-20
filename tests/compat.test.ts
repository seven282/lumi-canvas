// v1.6.1 old-WebView compat: navigator.clipboard may be absent
// (older Android WebView / non-secure context). Copy must fall
// back to execCommand and never throw synchronously.
import { describe, expect, test } from "bun:test";
import {
  clipboardWriterOf,
  copyTextWith,
} from "../client/src/lib/compat";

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
