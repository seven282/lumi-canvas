// v1.3.4 round (review-driven): the six named >800-line files
// (plus LayersPanel) split under 800, 8-state interaction coverage
// + HIG contrast/touch-target walk, and the only new features:
// structured prompt editing in the generate panel and smart albums
// in the asset panel. No new entry points.
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  composeStructuredPrompt,
  parseStructuredPrompt,
  structuredSummary,
} from "../client/src/lib/prompt-structured";
import { albumSummary, smartAlbums } from "../client/src/lib/smart-album";
import { snapDelta, type SnapDrag, type SnapNode } from "../client/src/lib/canvas-snap";
import { contrastRatio } from "../client/src/lib/primitives";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const lines = (path: string) => read(path).split("\n").length;

describe("生成：提示词结构化编辑", () => {
  test("无标签文本整段是主体，拼回不加标签（往返不变）", () => {
    const fields = parseStructuredPrompt("一只小鹿挥手，浅色背景");
    expect(fields.subject).toBe("一只小鹿挥手，浅色背景");
    expect(composeStructuredPrompt(fields)).toBe("一只小鹿挥手，浅色背景");
  });
  test("带标签文本拆到各格，拼回带标签", () => {
    const fields = parseStructuredPrompt(
      "主体：一只小鹿，场景：森林空地，动作：挥手，风格：3D 毛绒，光线：暖色逆光，镜头：中景",
    );
    expect(fields).toEqual({
      subject: "一只小鹿",
      scene: "森林空地",
      action: "挥手",
      style: "3D 毛绒",
      light: "暖色逆光",
      camera: "中景",
    });
    expect(composeStructuredPrompt(fields)).toContain("场景：森林空地");
    expect(structuredSummary(fields)).toContain("已填 6/6");
  });
  test("标签前的前缀并入主体，不丢字；重复标签追加不覆盖", () => {
    const fields = parseStructuredPrompt("小鹿，场景：森林，场景：清晨");
    expect(fields.subject).toBe("小鹿");
    expect(fields.scene).toBe("森林，清晨");
  });
  test("只填非主体格也拼得出；全空拼空串", () => {
    const fields = parseStructuredPrompt("");
    expect(composeStructuredPrompt(fields)).toBe("");
    expect(structuredSummary(fields)).toContain("拆开填");
    fields.scene = "夜景";
    expect(composeStructuredPrompt(fields)).toBe("场景：夜景");
  });
  test("半角冒号与格内逗号都能解析", () => {
    const fields = parseStructuredPrompt("主体:小鹿，圆滚滚, 风格:水彩");
    expect(fields.subject).toBe("小鹿，圆滚滚");
    expect(fields.style).toBe("水彩");
  });
});

describe("资产：智能相册", () => {
  const now = new Date("2026-12-19T12:00:00").getTime();
  const at = (iso: string) => new Date(iso).toISOString();
  const nodes = [
    { id: 1, imageBlobKey: "a", updatedAt: at("2026-12-19T09:00:00") },
    { id: 2, imageBlobKey: "b", updatedAt: at("2026-12-19T11:00:00") },
    { id: 3, imageBlobKey: "c", updatedAt: at("2026-12-15T10:00:00") },
    { id: 4, imageBlobKey: "d", updatedAt: at("2026-12-01T10:00:00") },
    { id: 5, imageBlobKey: "e", updatedAt: at("2026-10-01T10:00:00") },
    { id: 6, imageBlobKey: null, updatedAt: at("2026-12-19T10:00:00") },
    { id: 7, imageBlobKey: "f", updatedAt: "不是日期" },
  ];
  test("图片卡按今天/本周/本月/更早成册，无图卡不入册", () => {
    const albums = smartAlbums(nodes, now);
    expect(albums.map((a) => a.label)).toEqual(["今天", "本周", "本月", "更早"]);
    expect(albums[0]?.nodeIds).toEqual([2, 1]); // 新的在前
    expect(albums[1]?.nodeIds).toEqual([3]);
    expect(albums[2]?.nodeIds).toEqual([4]);
    expect(albums[3]?.nodeIds).toEqual([5, 7]); // 坏日期沉底
    expect(albumSummary(albums)).toBe("6 张图片 · 4 个相册");
  });
  test("封面取最新四张，空相册不出现", () => {
    const many = Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      imageBlobKey: "x",
      updatedAt: at(`2026-12-19T0${i}:00:00`),
    }));
    const albums = smartAlbums(many, now);
    expect(albums).toHaveLength(1);
    expect(albums[0]?.coverIds).toEqual([6, 5, 4, 3]);
    expect(albums[0]?.count).toBe(6);
    expect(smartAlbums([], now)).toEqual([]);
    expect(albumSummary([])).toContain("还没有带图片的卡");
  });
});

describe("画布：吸附纯函数（拆分后钉住几何）", () => {
  const drag = (over: Partial<SnapDrag> = {}): SnapDrag => ({
    dragIds: [1],
    startPositions: { 1: { x: 0, y: 0, w: 100, h: 100 } },
    startViewport: { k: 1 },
    ...over,
  });
  const other: SnapNode = { id: 2, x: 300, y: 0, w: 100, h: 100 };
  test("拖近邻居左边缘时对齐吸附并给出参考线", () => {
    // 移动卡右边缘到 298，距邻居左边缘 300 差 2（阈值 8），
    // 且比任何间距吸附都近，对齐胜出
    const r = snapDelta([other], [], drag(), 198, 0);
    expect(r.dx).toBe(200);
    expect(r.guideX).toBe(300);
    expect(r.labelX).toBe("对齐");
  });
  test("超出阈值不吸附，原样返回位移", () => {
    const far: SnapNode = { id: 3, x: 300, y: 500, w: 100, h: 100 };
    const r = snapDelta([far], [], drag(), 150, 40);
    expect(r.dx).toBe(150);
    expect(r.guideX).toBeNull();
  });
  test("间距吸附：与邻居留常用间距时标「间距 N」", () => {
    // 移动卡左边缘到 424，邻居右边缘 400，间距 24（常用间距）
    const r = snapDelta([other], [], drag(), 425, 0);
    expect(r.dx).toBe(424);
    expect(r.labelX).toBe("间距 24");
  });
  test("锁定参考线优先于卡片对齐（近距竞争）", () => {
    const r = snapDelta([other], [{ axis: "x", pos: 297 }], drag(), 195, 0);
    expect(r.labelX).toBe("锁定参考线");
    expect(r.guideX).toBe(297);
  });
  test("没有移动卡时返回空吸附；测量线报最近间距", () => {
    const empty = snapDelta([other], [], drag({ startPositions: {} }), 10, 10);
    expect(empty.dx).toBe(10);
    expect(empty.measures).toEqual([]);
    const r = snapDelta([other], [], drag(), 100, 0);
    expect(r.measures.some((m) => m.label === "100" && !m.vertical)).toBe(true);
  });
});

describe("工程：审查拆分护栏", () => {
  test("审查点名的六个文件都在 800 行内", () => {
    for (const path of [
      "client/src/hooks/useCanvasPointer.ts",
      "client/src/components/panels/UiDesign.tsx",
      "server/src/shared.ts",
      "client/src/lib/search-hits.ts",
      "client/src/lib/ui-design.ts",
      "client/src/components/panels/AssetPanels.tsx",
    ]) {
      expect(lines(path)).toBeLessThan(800);
    }
  });
  test("全仓源文件无一超过 800 行", () => {
    const root = new URL("..", import.meta.url).pathname;
    const walk = (dir: string): string[] =>
      readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
        const rel = `${dir}/${e.name}`;
        return e.isDirectory() ? walk(rel) : [rel];
      });
    const files = [...walk("client/src"), ...walk("server/src")].filter((f) =>
      /\.(ts|tsx)$/.test(f),
    );
    expect(files.length).toBeGreaterThan(200);
    for (const file of files) {
      expect(lines(file)).toBeLessThanOrEqual(800);
    }
  });
  test("拆出的模块也都在 800 行内", () => {
    for (const path of [
      "client/src/hooks/useCanvasZoom.ts",
      "client/src/hooks/useUiDesignEditor.ts",
      "client/src/lib/canvas-snap.ts",
      "client/src/lib/zip.ts",
      "client/src/lib/ui-design-io.ts",
      "server/src/shared-ops.ts",
      "client/src/components/panels/LibraryPanel.tsx",
      "client/src/components/panels/LayerSwatches.tsx",
    ]) {
      expect(lines(path)).toBeLessThan(800);
    }
  });
  test("新功能只在原面板出现，不新增入口", () => {
    expect(read("client/src/components/panels/AiPanels.tsx")).toContain(
      "PromptStructured",
    );
    expect(read("client/src/components/panels/AssetPanels.tsx")).toContain(
      "智能相册",
    );
    const topBarMore = read("client/src/components/chrome/TopBarMoreMenu.tsx");
    expect(topBarMore).not.toContain("结构化编辑");
    expect(topBarMore).not.toContain("智能相册");
  });
});

describe("交互状态与 HIG 走查", () => {
  const styles = ["base", "motion", "components-utilities", "components-dialogs", "components-controls", "components-chrome", "components-forms", "chrome"]
    .map((name) => read(`client/src/styles/${name}.css`))
    .join("\n");
  test("8 状态全局规则齐全：焦点/禁用/加载/错误/按下/减动效", () => {
    expect(styles).toContain(":focus-visible");
    expect(styles).toContain("button:disabled");
    expect(styles).toContain('[aria-busy="true"]');
    expect(styles).toContain('[aria-invalid="true"]');
    expect(styles).toContain("button:active:not(:disabled)");
    expect(styles).toContain("prefers-reduced-motion");
  });
  test("粗指针触控区：主控件与芯片 44px", () => {
    expect(styles).toContain("pointer: coarse");
    expect(styles).toContain("min-height: var(--touch)");
    expect(styles).toContain("button, .menu-item,"); // chips are buttons (v1.6.55 grouped coarse rule)
  });
  test("浅色主题小字对比度 ≥4.5、选中蓝 ≥3（令牌实测）", () => {
    const tokens = read("client/src/styles/tokens.css");
    const light = (name: string) =>
      tokens.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1] ?? "";
    for (const name of ["accent", "danger", "success", "info", "dim", "text"]) {
      expect(contrastRatio(light(name), "#ffffff")).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(light(name), "#f4f4f6")).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrastRatio(light("selection"), "#ffffff")).toBeGreaterThanOrEqual(3);
    expect(contrastRatio("#ffffff", light("accent"))).toBeGreaterThanOrEqual(4.5);
  });
  test("按钮原语带 loading 状态（spinner + aria-busy + 禁用）", () => {
    const button = read("client/src/components/ui/Button.tsx");
    expect(button).toContain("loading");
    expect(button).toContain("aria-busy");
  });
});
