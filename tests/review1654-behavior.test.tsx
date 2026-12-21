// v1.6.54 behaviour tests (#345/#346): rendered output and
// pure-state transitions instead of source-string assertions.
// The zoom-menu source test retired into this file + lint
// wiring needles (scripts/lint-ratchets.mjs).
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { ZoomBar } from "../client/src/components/chrome/ZoomBar";
import { LinkifiedText } from "../client/src/components/ui/LinkifiedText";
import { ScrollRow } from "../client/src/components/ui/ScrollRow";
import { reconcileNodes } from "../client/src/lib/node-index";
import { lottiePauseReason } from "../client/src/lib/lottie-playback";
import type { CanvasNode } from "../client/src/lib/types";

const noop = () => {};
const zoomProps = {
  activeBoardId: 1,
  animateViewport: noop,
  bookmarksPresence: { mounted: false, leaving: false },
  closeMenus: noop,
  closePanels: noop,
  fitAll: noop,
  zoomToSelection: noop,
  canRedo: false,
  canUndo: true,
  historyBusy: false,
  redo: noop,
  setShowAssets: noop,
  setShowBookmarks: noop,
  setShowLayers: noop,
  setShowTimeline: noop,
  showBookmarks: false,
  showLayers: false,
  showMinimap: false,
  showNotice: noop,
  showTimeline: false,
  toggleMinimap: noop,
  undo: noop,
  viewport: { x: 0, y: 0, k: 0.5 },
  zoomStep: noop,
  showZoomMenu: true,
  setShowZoomMenu: noop,
};

describe("ZoomBar 比例菜单（行为渲染）", () => {
  test("无 +/- 按钮，比例是菜单触发器", () => {
    const html = renderToString(<ZoomBar {...zoomProps} />);
    expect(html).not.toContain('aria-label="放大"');
    expect(html).not.toContain('aria-label="缩小"');
    expect(html).toContain("打开缩放菜单");
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain("50%");
  });
  test("菜单含100/50/200，适应全部只在相邻图标（review17），当前档有勾", () => {
    const html = renderToString(<ZoomBar {...zoomProps} />);
    expect(html).toContain('aria-label="缩放菜单"');
    expect(html).toContain('aria-label="适应全部卡片"');
    expect(html).not.toContain('aria-label="适应全部"');
    expect(html).toContain('aria-label="缩放到 100%"');
    expect(html).toContain('aria-label="缩放到 50%"');
    expect(html).toContain('aria-label="缩放到 200%"');
    expect(html).toContain("lucide-check");
  });
  test("菜单关闭时不渲染菜单面板", () => {
    const html = renderToString(
      <ZoomBar {...zoomProps} showZoomMenu={false} />,
    );
    expect(html).not.toContain('aria-label="缩放菜单"');
    expect(html).toContain('aria-expanded="false"');
  });
});

const node = (id: number, x = 0): CanvasNode =>
  ({ id, kind: "note", title: `卡${id}`, x, y: 0, w: 100, h: 80 }) as CanvasNode;

describe("reconcileNodes 拖拽增量（#364）", () => {
  const server = [node(1), node(2), node(3)];
  const pending = new Set<number>();
  test("无变化保持数组身份", () => {
    const a = reconcileNodes(null, server, {}, pending);
    const b = reconcileNodes(a, server, a.overrides, pending);
    expect(b).toBe(a);
    expect(b.nodes).toBe(a.nodes);
  });
  test("拖拽一帧只换被拖卡身份，其余保身份", () => {
    const a = reconcileNodes(null, server, {}, pending);
    const b = reconcileNodes(
      a, server, { 2: { x: 50, y: 60, w: 100, h: 80 } }, pending,
    );
    expect(b.nodes).not.toBe(a.nodes);
    expect(b.nodes[0]).toBe(a.nodes[0]);
    expect(b.nodes[2]).toBe(a.nodes[2]);
    expect(b.nodes[1]?.x).toBe(50);
    expect(b.nodes[1]).not.toBe(server[1]);
  });
  test("override 移除后恢复服务端对象身份", () => {
    const a = reconcileNodes(
      null, server, { 2: { x: 50, y: 0, w: 100, h: 80 } }, pending,
    );
    const b = reconcileNodes(a, server, {}, pending);
    expect(b.nodes[1]).toBe(server[1]);
  });
  test("等值 override 不重建数组", () => {
    const a = reconcileNodes(
      null, server, { 2: { x: 50, y: 0, w: 100, h: 80 } }, pending,
    );
    const b = reconcileNodes(
      a, server, { 2: { x: 50, y: 0, w: 100, h: 80 } }, pending,
    );
    expect(b.nodes).toBe(a.nodes);
  });
  test("pending 删除过滤且索引对齐", () => {
    const a = reconcileNodes(null, server, {}, new Set([2]));
    expect(a.nodes.map((n) => n.id)).toEqual([1, 3]);
    const b = reconcileNodes(
      a, server, { 3: { x: 9, y: 0, w: 100, h: 80 } }, a.pending,
    );
    expect(b.nodes[1]?.id).toBe(3);
    expect(b.nodes[1]?.x).toBe(9);
  });
});

describe("LinkifiedText 安全渲染（#352 接线）", () => {
  test("https 链接可打开，javascript: 被拦截为按钮", () => {
    const ok = renderToString(
      <LinkifiedText text="看 https://example.com/a 好" />,
    );
    expect(ok).toContain('href="https://example.com/a"');
    expect(ok).toContain('rel="noopener noreferrer"');
    const bad = renderToString(
      <LinkifiedText text="点 javascript:alert(1) 试" />,
    );
    expect(bad).not.toContain('href="javascript:');
    expect(bad).toContain("已拦截不安全链接");
  });
});

describe("lottiePauseReason（#352 接线）", () => {
  const base = {
    intent: "auto" as const,
    reducedMotion: false,
    pageVisible: true,
    inView: true,
  };
  test("播放中为 null，各暂停原因可区分", () => {
    expect(lottiePauseReason(base)).toBeNull();
    expect(lottiePauseReason({ ...base, intent: "pause" })).toBe("manual");
    expect(lottiePauseReason({ ...base, pageVisible: false })).toBe("hidden");
    expect(lottiePauseReason({ ...base, inView: false })).toBe("offscreen");
    expect(lottiePauseReason({ ...base, reducedMotion: true })).toBe(
      "reduced-motion",
    );
  });
});


describe("ScrollRow 统一横滑（行为渲染）", () => {
  test("箭头与内容同行，初始无溢出时箭头占位隐藏", () => {
    const html = renderToString(
      <ScrollRow label="模板快捷标签">
        <span>芯片一</span>
        <span>芯片二</span>
      </ScrollRow>,
    );
    expect(html).toContain("flex min-w-0 items-center gap-1");
    expect(html).toContain("overflow-x-auto");
    expect(html).toContain("芯片一");
    expect(html).not.toContain("top-1/2");
    expect(html).not.toContain("向左翻页"); // 无溢出不渲染箭头
  });
  test("arrows=false 不渲染箭头（时间线轨道）", () => {
    const html = renderToString(
      <ScrollRow label="时间线" arrows={false}>
        <span>镜1</span>
      </ScrollRow>,
    );
    expect(html).not.toContain("向左滚动");
    expect(html).toContain("镜1");
  });
});
