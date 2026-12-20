// v1.5.3–1.5.8 deep-review batches: data safety, performance,
// atomicity/state, entry slimming, a11y, tooltip preference.
// Source guards pin the fixes so they cannot silently regress.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { boardStateKey } from "../client/src/lib/app-shared";
import { cardLayersOf, parseOverlayLayers } from "../client/src/lib/card-layers";
import {
  TOOLTIP_DELAY_MS,
  readTooltipPref,
  shouldShowHoverTooltip,
  writeTooltipPref,
} from "../client/src/lib/tooltip";
import type { CanvasNode } from "../client/src/lib/types";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function node(patch: Partial<CanvasNode>): CanvasNode {
  return {
    id: 1, boardId: 1, kind: "image", title: "卡", x: 0, y: 0,
    w: 200, h: 200, z: 1, color: "orange", data: {},
    imageUrl: null, thumbUrl: null, imageBlobKey: null,
    thumbBlobKey: null, updatedAt: "2026-12-19T00:00:00.000Z",
    ...patch,
  } as CanvasNode;
}

describe("1.5.3 数据安全", () => {
  test("blob 删除只剩 shared 一处，且查全部引用面", () => {
    const shared = read("server/src/shared-blobs.ts");
    expect(shared).toContain("isBlobReferenced");
    for (const table of ["nodes", "cardTemplates", "generations", "snapshots", "trashItems"]) {
      expect(shared).toContain(`schema.${table}`);
    }
    const media = read("server/src/actions/media.ts");
    expect(media).not.toContain("blobs.delete");
    expect(media).toContain("deleteBlobIfUnreferenced");
  });
  test("整板 payload 上限 5000/10000，不再 500 卡恢复必失败", () => {
    for (const f of ["boards", "nodes", "ops-trash"]) {
      const src = read(`server/src/actions/${f}.ts`);
      expect(src).not.toMatch(/z\.array\([^)]*\)\.max\(500\)/);
      expect(src).toContain("MAX_BOARD_NODES");
    }
    expect(read("server/src/shared-blobs.ts")).toContain("MAX_BOARD_NODES = 5000");
  });
});

describe("1.5.4 性能", () => {
  test("boardStateKey：同内容同键、改字段异键、z 不影响", () => {
    const a = node({ data: { prompt: "小鹿" } });
    const b = node({ data: { prompt: "小鹿" }, z: 99 });
    const c = node({ data: { prompt: "别的" } });
    expect(boardStateKey({ nodes: [a], edges: [] })).toBe(
      boardStateKey({ nodes: [b], edges: [] }),
    );
    expect(boardStateKey({ nodes: [a], edges: [] })).not.toBe(
      boardStateKey({ nodes: [c], edges: [] }),
    );
    expect(read("client/src/lib/app-shared.ts")).not.toContain(
      "JSON.stringify({\n    nodes:",
    );
  });
  test("图层解析缓存：同字符串返回同一引用", () => {
    const data = { layers: "[]", layerState: "{}", layerOrder: "[]" };
    const n = { kind: "image", data, imageBlobKey: "k" } as never;
    expect(cardLayersOf(n)).toBe(cardLayersOf(n));
    expect(parseOverlayLayers(data)).toBe(parseOverlayLayers(data));
  });
  test("连线障碍只算一次，不再每条边过滤全画布", () => {
    const src = read("client/src/hooks/useCanvasDerived.ts");
    expect(src).toContain("edgeObstacles");
    expect(src).not.toContain("n.id !== a.id && n.id !== b.id");
  });
});

describe("1.5.5 非原子/状态", () => {
  test("导入/克隆/回收站恢复/连线插入走原子批写", () => {
    expect(read("server/src/actions/boards.ts")).toContain("nextBoardId");
    expect(read("server/src/actions/nodes-clone.ts")).toContain("insertNodeOnEdge");
    expect(read("server/src/actions/ops-trash.ts")).toContain("Atomic restore");
    expect(read("client/src/hooks/useCanvasDerived.ts")).toContain(
      "api.insertNodeOnEdge",
    );
  });
  test("Esc 取消文字编辑不提交；只读右键不弹菜单；中文组字守卫", () => {
    const text = read("client/src/components/canvas/cards/TextCardBody.tsx");
    expect(text).toContain("onCancelText");
    expect(text).toContain("cancelledRef");
    expect(read("client/src/components/chrome/CanvasWorld.tsx")).toContain(
      "Read-only: select only",
    );
    expect(read("client/src/components/chrome/CanvasEdgeLayer.tsx")).toContain(
      "if (readOnly)",
    );
    expect(read("client/src/components/panels/GlobalSearch.tsx")).toContain(
      "isComposing",
    );
  });
});

describe("1.5.6 入口精简", () => {
  test("时间线导出手机可达；AI 与属性/生成面板互斥", () => {
    const tl = read("client/src/components/panels/TimelinePanel.tsx");
    expect(tl).not.toContain("hidden shrink-0");
    expect(tl).toContain("flex-wrap");
    expect(read("client/src/hooks/useWorkspaceData.ts")).toContain(
      "One right-side panel at a time",
    );
  });
});

describe("1.5.7 无障碍", () => {
  test("卡片键盘可选中/打开，焦点环可见", () => {
    const card = read("client/src/components/canvas/NodeCard.tsx");
    expect(card).toContain("onSelectCard");
    expect(card).toContain("aria-pressed");
    expect(card).toContain("focus-visible:ring-2");
  });
});

describe("1.5.8 工具提示偏好", () => {
  test("偏好默认开、读写往返、触屏不触发、延迟统一", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    expect(readTooltipPref(storage)).toBe(true);
    writeTooltipPref(storage, false);
    expect(readTooltipPref(storage)).toBe(false);
    writeTooltipPref(storage, true);
    expect(readTooltipPref(storage)).toBe(true);
    expect(TOOLTIP_DELAY_MS).toBe(450);
    expect(shouldShowHoverTooltip({ enabled: true, pointerType: "mouse" })).toBe(true);
    expect(shouldShowHoverTooltip({ enabled: true, pointerType: "touch" })).toBe(false);
    expect(shouldShowHoverTooltip({ enabled: false, pointerType: "mouse" })).toBe(false);
  });
  test("设置入口在更多菜单，CSS 延迟与偏好/触屏规则齐全", () => {
    expect(read("client/src/components/chrome/TopBarMoreMenu.tsx")).toContain(
      "显示工具提示",
    );
    const css = read("client/src/styles/chrome.css");
    expect(css).toContain('data-tooltips="off"');
    expect(css).toContain("transition-delay: var(--delay-tooltip)");
    expect(read("client/src/styles/tokens.css")).toContain("--delay-tooltip: 450ms");
    expect(css).toContain("@media (hover: hover)"); // touch never shows hover tips (item 30)
    expect(css).toContain(":focus-visible .tool-tip");
  });
});
