// v1.4.2 round (researched plan): template library integrated
// into the AI chat composer — grouped by referenced card kind
// （图/镜头/UI/提示词/通用）, pick fills the input for editing,
// favourites + recents persist per device. References checked
// before building: Jimeng inspiration-library presets, tldraw
// Make Real selection->AI->write-back, open-source infinite
// canvas prompt libraries.
import { describe, expect, test } from "bun:test";
import { read } from "./source-read";
import {
  CHAT_TEMPLATES,
  parseTemplateIds,
  toggleTemplateFavorite,
} from "../client/src/lib/chat-templates";


describe("对话模板库：目录与分组", () => {
  test("五组齐全，每组至少 6 个模板，id 唯一", () => {
    for (const key of ["image", "shot", "ui", "prompt", "general"]) {
      expect(CHAT_TEMPLATES.filter((t) => t.context === key).length).toBeGreaterThanOrEqual(6);
    }
    const ids = CHAT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of CHAT_TEMPLATES) {
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.text.length).toBeGreaterThan(0);
    }
  });

  test("旧的四个改图快捷标签进了目录（不重复入口）", () => {
    const labels = CHAT_TEMPLATES.filter((t) => t.context === "image").map((t) => t.label);
    for (const label of ["换表情", "加字幕", "换背景", "抠干净"]) {
      expect(labels).toContain(label);
    }
    expect(CHAT_TEMPLATES.find((t) => t.id === "img-subtitle")?.text).toBe("加字幕：");
  });

});

describe("对话模板库：收藏与最近使用", () => {
  test("存储解析去重容错，自定义技能 id 保留", () => {
    expect(parseTemplateIds(null)).toEqual([]);
    expect(parseTemplateIds("")).toEqual([]);
    expect(parseTemplateIds("not json")).toEqual([]);
    expect(parseTemplateIds('{"a":1}')).toEqual([]);
    expect(
      parseTemplateIds('["img-style", "gone", "img-style", 42, "ui-color"]'),
    ).toEqual(["img-style", "gone", "ui-color"]);
  });

  test("收藏开关：加到最前、再点取消", () => {
    expect(toggleTemplateFavorite([], "img-style")).toEqual(["img-style"]);
    expect(toggleTemplateFavorite(["ui-color"], "img-style")).toEqual([
      "img-style",
      "ui-color",
    ]);
    expect(toggleTemplateFavorite(["img-style"], "img-style")).toEqual([]);
    expect(toggleTemplateFavorite(["img-style"], "mine-1")).toEqual(["mine-1", "img-style"]);
  });



});

describe("对话模板库：接线与版本", () => {
  test("对话面板挂模板库，旧写死标签已移除", () => {
    const composer = read("client/src/components/panels/AiChatComposer.tsx");
    expect(composer).toContain("<SkillPickerDialog");
    expect(composer).toContain("ASSISTANT_MODES");
    expect(composer).not.toContain('["换表情", "换一个表情，其他不变"]');
    const library = read(
      "client/src/components/panels/SkillPanel.tsx",
    );
    expect(library).toContain("搜索技能");
    expect(library).toContain("创建技能");
    expect(library).toContain("套用到输入框");
    expect(library).toContain("toggleChatTemplateFavoriteStored");
  });

  test("收藏存本机（prefs 键）", () => {
    const prefs = read("client/src/lib/prefs.ts");
    expect(prefs).toContain("canvas-chat-template-favorites");
  });

  // v1.4.3: read VERSION dynamically instead of pinning the current
  // version in this older round's file (same漏同步 class as the
  // budget pin that turned CI red at v1.4.1).
  test("版本全处一致（以 VERSION 为准）", () => {
    const version = read("VERSION").trim();
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(read("client/src/lib/constants.ts")).toContain(
      `APP_VERSION = "${version}"`,
    );
    expect(read("README.md")).toContain(`version-${version}`);
    expect(read("CHANGELOG.md")).toContain(`## [${version}]`);
    const pkg = JSON.parse(read("package.json")) as {
      version?: string;
      dependencies: Record<string, string>;
    };
    expect(pkg.version ?? version).toBe(version);
    expect(pkg.dependencies.recharts).toBeUndefined();
    expect(pkg.dependencies.zod).toBeUndefined();
  });
});
