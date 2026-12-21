// v1.4.2 round (researched plan): template library integrated
// into the AI chat composer — grouped by referenced card kind
// （图/镜头/UI/提示词/通用）, pick fills the input for editing,
// favourites + recents persist per device. References checked
// before building: Jimeng inspiration-library presets, tldraw
// Make Real selection->AI->write-back, open-source infinite
// canvas prompt libraries.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  CHAT_TEMPLATES,
  CHAT_TEMPLATE_CONTEXTS,
  chatTemplateContextOf,
  parseTemplateIds,
  pushTemplateRecent,
  quickTemplates,
  resolveTemplates,
  templateById,
  templatesForContext,
  toggleTemplateFavorite,
} from "../client/src/lib/chat-templates";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("对话模板库：目录与分组", () => {
  test("五组齐全，每组至少 6 个模板，id 唯一", () => {
    expect(CHAT_TEMPLATE_CONTEXTS.map((c) => c.key)).toEqual([
      "image",
      "shot",
      "ui",
      "prompt",
      "general",
    ]);
    for (const c of CHAT_TEMPLATE_CONTEXTS) {
      expect(templatesForContext(c.key).length).toBeGreaterThanOrEqual(6);
    }
    const ids = CHAT_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of CHAT_TEMPLATES) {
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.text.length).toBeGreaterThan(0);
    }
  });

  test("旧的四个改图快捷标签进了目录（不重复入口）", () => {
    const labels = templatesForContext("image").map((t) => t.label);
    for (const label of ["换表情", "加字幕", "换背景", "抠干净"]) {
      expect(labels).toContain(label);
    }
    expect(templateById("img-subtitle")?.text).toBe("加字幕：");
    expect(templateById("no-such-id")).toBeNull();
  });

  test("按引用卡类型选组：图片引用优先，其次单选卡类型", () => {
    expect(chatTemplateContextOf("shot", true)).toBe("image");
    expect(chatTemplateContextOf(null, true)).toBe("image");
    for (const kind of ["image", "character", "subject", "ipadapter", "instantid"]) {
      expect(chatTemplateContextOf(kind, false)).toBe("image");
    }
    expect(chatTemplateContextOf("shot", false)).toBe("shot");
    expect(chatTemplateContextOf("ui", false)).toBe("ui");
    for (const kind of ["prompt", "text", "note", "comment"]) {
      expect(chatTemplateContextOf(kind, false)).toBe("prompt");
    }
    for (const kind of ["frame", "shape", "audio", "lottie"]) {
      expect(chatTemplateContextOf(kind, false)).toBe("general");
    }
    expect(chatTemplateContextOf(null, false)).toBe("general");
  });
});

describe("对话模板库：收藏与最近使用", () => {
  test("存储解析只留已知 id、去重、容错", () => {
    expect(parseTemplateIds(null)).toEqual([]);
    expect(parseTemplateIds("")).toEqual([]);
    expect(parseTemplateIds("not json")).toEqual([]);
    expect(parseTemplateIds('{"a":1}')).toEqual([]);
    expect(
      parseTemplateIds('["img-style", "gone", "img-style", 42, "ui-color"]'),
    ).toEqual(["img-style", "ui-color"]);
  });

  test("收藏开关：加到最前、再点取消、未知 id 不动", () => {
    expect(toggleTemplateFavorite([], "img-style")).toEqual(["img-style"]);
    expect(toggleTemplateFavorite(["ui-color"], "img-style")).toEqual([
      "img-style",
      "ui-color",
    ]);
    expect(toggleTemplateFavorite(["img-style"], "img-style")).toEqual([]);
    expect(toggleTemplateFavorite(["img-style"], "gone")).toEqual(["img-style"]);
  });

  test("最近使用：最新在前、去重、封顶、未知 id 不动", () => {
    expect(pushTemplateRecent([], "img-style")).toEqual(["img-style"]);
    expect(pushTemplateRecent(["ui-color", "img-style"], "img-style")).toEqual([
      "img-style",
      "ui-color",
    ]);
    const many = [
      "img-style",
      "ui-color",
      "shot-size",
      "prompt-trim",
      "gen-idea",
      "img-variant",
    ];
    expect(pushTemplateRecent(many, "ui-dark")).toEqual([
      "ui-dark",
      ...many.slice(0, 5),
    ]);
    expect(pushTemplateRecent(many, "ui-dark", 0)).toEqual([]);
    expect(pushTemplateRecent(["img-style"], "gone")).toEqual(["img-style"]);
  });

  test("resolveTemplates 跳过未知 id", () => {
    expect(resolveTemplates(["img-style", "gone"]).map((t) => t.id)).toEqual([
      "img-style",
    ]);
    expect(resolveTemplates([])).toEqual([]);
  });

  test("快捷标签：收藏 > 最近 > 当前组，去重封顶", () => {
    const quick = quickTemplates("shot", ["ui-color"], ["img-style"]);
    expect(quick.map((t) => t.id)).toEqual([
      "ui-color",
      "img-style",
      "shot-size",
      "shot-camera",
      "shot-dialogue",
    ]);
    // 收藏与当前组重叠时只出现一次
    const deduped = quickTemplates("image", ["img-expression"], []);
    expect(deduped.filter((t) => t.id === "img-expression")).toHaveLength(1);
    expect(quickTemplates("general", [], [], 0)).toEqual([]);
    expect(quickTemplates("general", [], [], 3)).toHaveLength(3);
  });
});

describe("对话模板库：接线与版本", () => {
  test("对话面板挂模板库，旧写死标签已移除", () => {
    const composer = read("client/src/components/panels/AiChatComposer.tsx");
    expect(composer).toContain("<ChatTemplateLibrary");
    expect(composer).toContain("chatTemplateContextOf(");
    expect(composer).not.toContain('["换表情", "换一个表情，其他不变"]');
    const library = read(
      "client/src/components/panels/ChatTemplateLibrary.tsx",
    );
    expect(library).toContain("打开模板库");
    expect(library).toContain("最近使用");
    expect(library).toContain("recordChatTemplateUse");
    expect(library).toContain("toggleChatTemplateFavoriteStored");
  });

  test("收藏/最近存本机（prefs 键）", () => {
    const prefs = read("client/src/lib/prefs.ts");
    expect(prefs).toContain("canvas-chat-template-favorites");
    expect(prefs).toContain("canvas-chat-template-recents");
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
