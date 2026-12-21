// External-link safety policy (v1.3.5, lib/link-safety):
// allowlist, blocked schemes, obfuscation, protocol-relative
// normalisation, relative links, and text segmentation.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import {
  classifyLink,
  isOpenableLink,
  splitLinkSegments,
} from "../client/src/lib/link-safety";

describe("allowed schemes open directly", () => {
  test("https/http/mailto/tel, case-insensitive scheme", () => {
    expect(classifyLink("https://example.com/a?b=1")).toEqual({
      kind: "external",
      href: "https://example.com/a?b=1",
      scheme: "https",
    });
    expect(classifyLink("HTTP://Example.com").kind).toBe("external");
    expect(classifyLink("HTTP://Example.com").href).toBe("http://Example.com");
    expect(classifyLink("mailto:lumi@example.com").kind).toBe("external");
    expect(classifyLink("tel:+86-138-0000-0000").kind).toBe("external");
    expect(isOpenableLink("https://example.com")).toBe(true);
  });
  test("allowed scheme with nothing after it is blocked", () => {
    expect(classifyLink("https:").kind).toBe("blocked");
    expect(classifyLink("https://").kind).toBe("blocked");
    expect(classifyLink("mailto:").kind).toBe("blocked");
  });
});

describe("dangerous and unknown schemes are blocked", () => {
  test("javascript/data/vbscript/file/blob/about/custom app scheme", () => {
    for (const raw of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "blob:https://example.com/1234",
      "about:config",
      "weixin://dl/business",
      "intent://scan#Intent;scheme=zxing;end",
    ]) {
      expect(classifyLink(raw).kind).toBe("blocked");
      expect(classifyLink(raw).href).toBeNull();
      expect(isOpenableLink(raw)).toBe(false);
    }
  });
  test("whitespace / control-char obfuscation", () => {
    expect(classifyLink("java\tscript:alert(1)").kind).toBe("blocked");
    expect(classifyLink("java\nscript:alert(1)").kind).toBe("blocked");
    expect(classifyLink("  javascript:alert(1)").kind).toBe("blocked");
    expect(classifyLink("\u0001\u0002javascript:alert(1)").kind).toBe("blocked");
    expect(classifyLink("java script:alert(1)").kind).toBe("blocked");
    expect(classifyLink("\t data:text/html;base64,PHNjcmlwdD4=").kind).toBe(
      "blocked",
    );
  });
});

describe("protocol-relative and relative links", () => {
  test("//host is pinned to https, backslash variants too", () => {
    expect(classifyLink("//example.com/x")).toEqual({
      kind: "external",
      href: "https://example.com/x",
      scheme: "https",
    });
    expect(classifyLink("\\\\example.com/x").href).toBe(
      "https://example.com/x",
    );
    expect(classifyLink("\\/example.com").href).toBe("https://example.com");
    expect(classifyLink("//").kind).toBe("blocked");
  });
  test("relative paths, queries and anchors pass through", () => {
    for (const raw of ["#section", "/boards/1", "./note", "../up", "?q=1", "notes/page"]) {
      expect(classifyLink(raw)).toEqual({
        kind: "relative",
        href: raw,
        scheme: null,
      });
      expect(isOpenableLink(raw)).toBe(true);
    }
  });
  test("empty values", () => {
    for (const raw of ["", "   ", null, undefined]) {
      expect(classifyLink(raw).kind).toBe("empty");
      expect(isOpenableLink(raw)).toBe(false);
    }
  });
});

describe("splitLinkSegments", () => {
  test("bare https and www links, trailing CJK punctuation stays text", () => {
    const segs = splitLinkSegments("参考 https://example.com/a，还有 www.example.org/b。");
    expect(segs).toEqual([
      { type: "text", text: "参考 " },
      { type: "link", text: "https://example.com/a", href: "https://example.com/a", kind: "external" },
      { type: "text", text: "，还有 " },
      { type: "link", text: "www.example.org/b", href: "https://www.example.org/b", kind: "external" },
      { type: "text", text: "。" },
    ]);
  });
  test("dangerous scheme in text becomes a blocked segment", () => {
    const segs = splitLinkSegments("点我 javascript:alert(1) 试试");
    const link = segs.find((s) => s.type === "link");
    expect(link).toEqual({
      type: "link",
      text: "javascript:alert(1)",
      href: null,
      kind: "blocked",
    });
    const obfuscated = splitLinkSegments("java\tscript:alert(1)");
    expect(obfuscated[0]).toMatchObject({ type: "link", kind: "blocked" });
  });
  test("markdown links keep the label and judge the URL", () => {
    expect(splitLinkSegments("[官网](https://example.com)")[0]).toEqual({
      type: "link",
      text: "官网",
      href: "https://example.com",
      kind: "external",
    });
    expect(splitLinkSegments("[点我](javascript:alert(1))")[0]).toMatchObject({
      type: "link",
      text: "点我",
      kind: "blocked",
      href: null,
    });
  });
  test("unknown custom scheme with // becomes a blocked segment", () => {
    for (const raw of ["weixin://dl/business", "intent://scan#Intent;scheme=zxing;end", "ftp://example.com/f"]) {
      const link = splitLinkSegments(`打开 ${raw} 看`).find((s) => s.type === "link");
      expect(link).toMatchObject({ type: "link", kind: "blocked", href: null });
    }
    // Bare word:value in prompt text is not a link.
    expect(splitLinkSegments("style:cinematic, ratio:16:9")).toEqual([
      { type: "text", text: "style:cinematic, ratio:16:9" },
    ]);
  });
  test("mailto/tel linkify; plain text and times do not", () => {
    const segs = splitLinkSegments("邮箱 mailto:lumi@example.com 电话 tel:+8613800000000");
    expect(segs.filter((s) => s.type === "link")).toHaveLength(2);
    expect(splitLinkSegments("下午 12:30 开会，没有链接")).toEqual([
      { type: "text", text: "下午 12:30 开会，没有链接" },
    ]);
    expect(splitLinkSegments("")).toEqual([{ type: "text", text: "" }]);
  });
  test("balanced parens stay in the URL, sentence parens do not", () => {
    const wiki = splitLinkSegments("见 https://example.com/wiki/A_(b) 页");
    expect(wiki.find((s) => s.type === "link")).toMatchObject({
      text: "https://example.com/wiki/A_(b)",
    });
    const wrapped = splitLinkSegments("(https://example.com/a)");
    expect(wrapped.find((s) => s.type === "link")).toMatchObject({
      text: "https://example.com/a",
    });
  });
});

describe("source guard: one opening path", () => {
  test("no window.open anywhere; _blank only in LinkifiedText", async () => {
    const { readdirSync } = await import("node:fs");
    const { join } = await import("node:path");
    const root = join(import.meta.dir, "..", "client", "src");
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
      );
    for (const file of walk(root)) {
      if (!/\.(ts|tsx)$/.test(file)) continue;
      const src = read(file.slice(file.indexOf("client/src/")));
      expect(src.includes("window.open")).toBe(false);
      if (!file.endsWith("LinkifiedText.tsx")) {
        expect(src.includes('"_blank"')).toBe(false);
      }
    }
  });
});
