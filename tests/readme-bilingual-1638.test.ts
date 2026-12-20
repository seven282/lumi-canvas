// v1.6.38: bilingual README guard. README.md (Chinese) and
// README.en.md (English) mirror each other in structure and
// facts; check-version.mjs gates badges/action counts/links,
// this test guards the section skeleton and the honesty facts
// a future round could quietly drop from one language only.
import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";

const read = (path: string) =>
  readFile(new URL(`../${path}`, import.meta.url), "utf8");

describe("bilingual README (v1.6.38)", () => {
  test("both READMEs carry the same section skeleton", async () => {
    const zh = await read("README.md");
    const en = await read("README.en.md");
    for (const heading of [
      "## 功能总览",
      "## 快速开始",
      "## 架构",
      "## 工程化",
      "## 文档索引",
      "## 贡献",
      "## 安全",
      "## 许可证",
    ]) {
      expect(zh).toContain(heading);
    }
    for (const heading of [
      "## Features",
      "## Quick start",
      "## Architecture",
      "## Engineering",
      "## Documentation",
      "## Contributing",
      "## Security",
      "## License",
    ]) {
      expect(en).toContain(heading);
    }
    // Language switch at the top of both.
    expect(zh.slice(0, 400)).toContain("](README.en.md)");
    expect(en.slice(0, 400)).toContain("](README.md)");
  });

  test("key facts agree in both languages", async () => {
    const zh = await read("README.md");
    const en = await read("README.en.md");
    const version = (await read("VERSION")).trim();
    expect(zh).toContain(`badge/version-${version}-`);
    expect(en).toContain(`badge/version-${version}-`);
    // Dual license stated in both, never "private project".
    for (const text of [zh, en]) {
      expect(text).toContain("AGPL-3.0-only");
      expect(text).toContain("LICENSE-COMMERCIAL.md");
      expect(text).not.toContain("私有个人项目");
    }
    // Generation honesty survives translation: reference images
    // become text, faces cannot be locked.
    expect(zh).toContain("不能锁脸");
    expect(en).toContain("faces cannot be");
    expect(en).toContain("locked");
    // Docs index covers the three docs the old README missed.
    for (const doc of ["docs/I18N.md", "docs/MIGRATIONS.md", "docs/E2E.md"]) {
      expect(zh).toContain(doc);
      expect(en).toContain(doc);
    }
  });

  test("check-version gates the English README too", async () => {
    const gate = await read("scripts/check-version.mjs");
    expect(gate).toContain("README.en.md");
    expect(gate).toContain("carries at 100");
  });
});
