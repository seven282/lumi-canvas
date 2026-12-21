// v1.6.69 source-budget round: glossary dead entries removed
// (later duplicates never win, never-hit long sentences gone)
// while first-wins translations and live copy stay intact.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import { glossarySize, translateText } from "../client/src/lib/i18n";

const GLOSSARY_FILES = [
  "client/src/lib/i18n-glossary.ts",
  "client/src/lib/i18n-glossary2.ts",
  "client/src/lib/i18n-glossary3.ts",
  "client/src/lib/i18n-glossary4.ts",
  "client/src/lib/i18n-glossary5.ts",
  "client/src/lib/i18n-glossary6.ts",
];

function glossaryKeys(): string[] {
  const keys: string[] = [];
  for (const file of GLOSSARY_FILES) {
    const body = read(file).split("`")[1] ?? "";
    for (const pair of body.split(/[|\n]/)) {
      const eq = pair.indexOf("=");
      if (eq > 0) keys.push(pair.slice(0, eq).trim());
    }
  }
  return keys.filter(Boolean);
}

describe("源码体积削减 v1.6.69", () => {
  test("词表无重复键（后到重复永不生效，已删除）", () => {
    const keys = glossaryKeys();
    expect(new Set(keys).size).toBe(keys.length);
    expect(glossarySize()).toBe(keys.length);
    expect(glossarySize()).toBeGreaterThan(2000);
  });

  test("去重保留首义：字幕/镜头仍是先到译法", () => {
    expect(translateText("字幕", "en")).toBe("Subtitles");
    expect(translateText("镜头", "en")).toBe("Shot");
  });

  test("从未命中的长句词条已删，仍在用文案翻译不变", () => {
    const keys = glossaryKeys();
    expect(keys).not.toContain(
      "代码审查执行：成片回填/下载安全、快照限流、服务端字段防伪、搜索服务端化、掉帧与布局收尾",
    );
    expect(translateText("回收站", "en")).toBe("Trash");
    expect(translateText("使用帮助", "en")).toBe("Help");
    expect(translateText("导出", "en")).toBe("Export");
  });
});
