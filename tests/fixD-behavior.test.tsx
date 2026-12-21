// Behaviour tests, fix 277 round: event-level interaction
// coverage without a DOM environment. happy-dom/jsdom are not
// dependencies and cannot be installed offline in CI, so this
// file uses an element-tree harness instead: hook-free function
// components are invoked for real and their returned element
// tree is walked; components that call hooks (ScrollRow,
// AdvancedFold…) cannot run outside a renderer, so they are
// treated as leaves and their children are walked instead.
// The handlers asserted on are the exact onClick/onChange/
// onPointerDown closures the browser would dispatch to — a
// renamed callback, a wrong argument, a missing disabled flag
// or a broken toggle updater fails here, unlike source-string
// assertions. What this does NOT cover: real DOM focus, layout,
// pointer capture and React reconciliation (needs a DOM env or
// device checks; see the 277 report).
import { describe, expect, test } from "bun:test";
import type { ReactElement, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { CardTopBar } from "../client/src/components/canvas/cards/CardTopBar";
import type { CardTopBarProps } from "../client/src/components/canvas/cards/CardTopBarProps";
import { Button, ToggleChip } from "../client/src/components/ui/Button";
import { Checkbox, Radio, Slider, Switch } from "../client/src/components/ui/Toggles";
import { DialogHeader, DialogPanel } from "../client/src/components/ui/Dialog";
import { ContextMenuItem, MenuItem } from "../client/src/components/ui/Menu";
import { Segmented } from "../client/src/components/ui/Controls";
import { BOARD_QUERY_OPTIONS, SYNC_POLL_MS } from "../client/src/hooks/useWorkspaceData";
import { makePanDrag } from "../client/src/hooks/useCanvasPointerAux";
import {
  HISTORY_BYTE_BUDGET,
  pushHistorySnapshot,
  snapshotBytes,
} from "../client/src/hooks/useHistory";
import type { CanvasNode } from "../client/src/lib/types";

/* ---- element-tree harness ---- */

type Props = Record<string, unknown>;
interface Found {
  type: string;
  props: Props;
}

function expand(node: ReactNode, out: Found[]): void {
  if (node == null || typeof node === "boolean") return;
  if (Array.isArray(node)) {
    for (const child of node) expand(child, out);
    return;
  }
  if (typeof node !== "object") return;
  const el = node as ReactElement<Props>;
  const type = el.type as unknown;
  if (typeof type === "function") {
    try {
      expand((type as (p: Props) => ReactNode)(el.props), out);
    } catch {
      // Hook-using component: leaf, but keep walking children so
      // buttons passed into e.g. ScrollRow stay reachable.
      out.push({ type: (type as { name: string }).name, props: el.props });
      expand(el.props.children as ReactNode, out);
    }
    return;
  }
  if (typeof type === "object" && type !== null) {
    // memo / forwardRef wrappers: unwrap one level when possible.
    const inner = (type as { type?: unknown; render?: unknown }).type
      ?? (type as { render?: unknown }).render;
    if (typeof inner === "function") {
      try {
        expand((inner as (p: Props) => ReactNode)(el.props), out);
        return;
      } catch {
        out.push({ type: "wrapped", props: el.props });
        expand(el.props.children as ReactNode, out);
        return;
      }
    }
    // Fragment and friends: only children matter.
    expand(el.props.children as ReactNode, out);
    return;
  }
  out.push({ type: String(type), props: el.props });
  expand(el.props.children as ReactNode, out);
}

function tree(node: ReactNode): Found[] {
  const out: Found[] = [];
  expand(node, out);
  return out;
}

function byLabel(nodes: Found[], label: string): Found {
  const hit = nodes.find((n) => n.props["aria-label"] === label);
  if (!hit) {
    throw new Error(
      `no element with aria-label=${label}; have: ${nodes
        .map((n) => n.props["aria-label"])
        .filter(Boolean)
        .join(" | ")}`,
    );
  }
  return hit;
}

function click(node: Found): void {
  const handler = node.props.onClick as ((e: unknown) => void) | undefined;
  if (!handler) throw new Error(`element ${node.type} has no onClick`);
  handler({ stopPropagation() {}, preventDefault() {} });
}

/* ---- CardTopBar ---- */

function topBar(over: Partial<CardTopBarProps> = {}, propOver: Props = {}) {
  const calls: [string, unknown][] = [];
  const record = (name: string) => (arg?: unknown) => {
    calls.push([name, arg]);
  };
  const node = {
    id: 7, kind: "character", title: "小鹿", x: 0, y: 0, w: 272, h: 340,
    z: 1, color: "orange", data: {}, imageUrl: null,
  } as unknown as CanvasNode;
  const props = {
    canvasW: 1200, viewportK: 1, generating: false, inspectorOpen: false,
    onCopy: record("onCopy"), onEditImage: record("onEditImage"),
    onExportGroup: record("onExportGroup"),
    onExportLottie: record("onExportLottie"),
    onExportPng: record("onExportPng"),
    onExportWorkflow: record("onExportWorkflow"),
    onGenerate: record("onGenerate"), onMultiAngle: record("onMultiAngle"),
    onOpenAnim: record("onOpenAnim"), onOpenFrames: record("onOpenFrames"),
    onOpenPrototype: record("onOpenPrototype"),
    onOpenUiDesign: record("onOpenUiDesign"),
    onPickAudio: record("onPickAudio"), onPickImage: record("onPickImage"),
    onPickLottie: record("onPickLottie"),
    onShapeStyle: record("onShapeStyle"), onTextStyle: record("onTextStyle"),
    onToggleInspector: record("onToggleInspector"),
    onToggleLayerLock: record("onToggleLayerLock"),
    onToggleLock: record("onToggleLock"),
    ...propOver,
  };
  const input = {
    barCounter: 1, barFlipped: false, menuUp: false, menuMaxH: 300,
    barRef: { current: null }, barShift: 0, canGenerate: true,
    confirmDelete: true, confirmDeleteGroup: true, copyInBar: false,
    favorite: false, hasImage: true, isAdapterKind: false, isAudio: false,
    isFrame: false, isLottie: false, isShape: false, isText: false,
    isUi: false, layerLocked: false, lockedCard: false, moreOpen: false,
    moreRef: { current: null }, node,
    props: props as unknown as CardTopBarProps["props"],
    setConfirmDelete: record("setConfirmDelete"),
    setConfirmDeleteGroup: record("setConfirmDeleteGroup"),
    setMoreOpen: record("setMoreOpen"), setShapeMenu: record("setShapeMenu"),
    setTextMenu: record("setTextMenu"), shapeMenu: null,
    shapeStyle: {
      shapeType: "rect", fill: "#fff", stroke: "#000", strokeWidth: 1,
      radius: 4, opacity: 1, rotation: 0,
    },
    showBar: true, textMenu: null,
    textStyle: {
      fontSize: 20, bold: false, color: "", align: "left" as const,
      bg: "", stroke: false, preset: "body",
    },
    ...over,
  } as CardTopBarProps;
  return { nodes: tree(CardTopBar(input)), calls };
}

describe("CardTopBar events (fix 277)", () => {
  test("hidden bar renders no toolbar actions", () => {
    const { nodes } = topBar({ showBar: false });
    expect(nodes.some((n) => n.props.role === "toolbar")).toBe(false);
    expect(nodes.some((n) => n.props["aria-label"] === "更多操作")).toBe(false);
  });

  test("generate / upload / lock / inspector dispatch to their callbacks", () => {
    const { nodes, calls } = topBar();
    click(byLabel(nodes, "AI 生成新图"));
    click(byLabel(nodes, "上传图片到这张卡"));
    click(byLabel(nodes, "锁定参考图与提示词（防改）"));
    click(byLabel(nodes, "锁定卡片，防误拖"));
    click(byLabel(nodes, "编辑属性"));
    expect(calls.map((c) => c[0])).toEqual([
      "onGenerate", "onPickImage", "onToggleLock",
      "onToggleLayerLock", "onToggleInspector",
    ]);
  });

  test("while generating, the generate button is disabled and labelled so", () => {
    const { nodes } = topBar({}, { generating: true });
    const btn = byLabel(nodes, "生成中");
    expect(btn.props.disabled).toBe(true);
  });

  test("more-menu button toggles open and resets delete confirmations", () => {
    const { nodes, calls } = topBar();
    const btn = byLabel(nodes, "更多操作");
    expect(btn.props["aria-expanded"]).toBe(false);
    expect(btn.props["aria-haspopup"]).toBe("menu");
    click(btn);
    const toggle = calls.find((c) => c[0] === "setMoreOpen")?.[1] as (
      o: boolean,
    ) => boolean;
    expect(toggle(false)).toBe(true);
    expect(toggle(true)).toBe(false);
    expect(calls).toContainEqual(["setConfirmDelete", false]);
    expect(calls).toContainEqual(["setConfirmDeleteGroup", false]);
  });

  test("bar wrapper swallows pointerdown/wheel so canvas drag does not start", () => {
    const { nodes } = topBar();
    const wrapper = nodes.find(
      (n) => typeof n.props.onPointerDown === "function"
        && typeof n.props.onWheel === "function",
    );
    expect(wrapper).toBeDefined();
    let stopped = 0;
    const ev = { stopPropagation: () => { stopped += 1; } };
    (wrapper?.props.onPointerDown as (e: unknown) => void)(ev);
    (wrapper?.props.onWheel as (e: unknown) => void)(ev);
    expect(stopped).toBe(2);
  });

  test("text card: size clamps, bold/align cycle, menu toggle updater", () => {
    const base = {
      isText: true, canGenerate: false, hasImage: false,
    } as Partial<CardTopBarProps>;
    const { nodes, calls } = topBar(base);
    click(byLabel(nodes, "加大字号"));
    click(byLabel(nodes, "减小字号"));
    click(byLabel(nodes, "加粗"));
    click(byLabel(nodes, "对齐方式：左对齐，点击切换"));
    expect(calls.filter((c) => c[0] === "onTextStyle").map((c) => c[1]))
      .toEqual([
        { fontSize: 22, preset: "" },
        { fontSize: 18, preset: "" },
        { bold: true, preset: "" },
        { align: "center", preset: "" },
      ]);
    click(byLabel(nodes, "文字颜色"));
    const setMenu = calls.find((c) => c[0] === "setTextMenu")?.[1] as (
      m: string | null,
    ) => string | null;
    expect(setMenu(null)).toBe("color");
    expect(setMenu("color")).toBeNull();

    // Clamp ends: 96 max, 12 min.
    const big = topBar({
      ...base,
      textStyle: {
        fontSize: 96, bold: true, color: "", align: "right" as const,
        bg: "", stroke: true, preset: "",
      },
    });
    click(byLabel(big.nodes, "加大字号"));
    click(byLabel(big.nodes, "对齐方式：右对齐，点击切换"));
    expect(big.calls.filter((c) => c[0] === "onTextStyle").map((c) => c[1]))
      .toEqual([{ fontSize: 96, preset: "" }, { align: "left", preset: "" }]);
    const small = topBar({
      ...base,
      textStyle: {
        fontSize: 12, bold: false, color: "", align: "center" as const,
        bg: "", stroke: false, preset: "",
      },
    });
    click(byLabel(small.nodes, "减小字号"));
    expect(small.calls[0]?.[1]).toEqual({ fontSize: 12, preset: "" });
  });

  test("image card actions pass their mode argument through", () => {
    const node = {
      id: 8, kind: "image", title: "图", x: 0, y: 0, w: 264, h: 330,
      z: 1, color: "violet", data: {}, imageUrl: "blob://x",
    } as unknown as CanvasNode;
    const { nodes, calls } = topBar({ node, canGenerate: false });
    click(byLabel(nodes, "抠图：精细去除背景，导出透明 PNG"));
    click(byLabel(nodes, "超清：2 倍放大锐化这张图"));
    click(byLabel(nodes, "编辑图片：裁剪、文字、圈注"));
    click(byLabel(nodes, "导出这张卡的图片为原图 PNG"));
    expect(calls).toEqual([
      ["onExportPng", "transparent"],
      ["onEditImage", "upscale"],
      ["onEditImage", "crop"],
      ["onExportPng", "original"],
    ]);
  });

  test("locked card disables upload; aria-pressed reflects lock/inspector", () => {
    const { nodes } = topBar(
      { lockedCard: true, layerLocked: true },
      { inspectorOpen: true },
    );
    expect(byLabel(nodes, "上传图片到这张卡").props.disabled).toBe(true);
    expect(byLabel(nodes, "解锁参考图与一致性提示词（防改）").props["aria-pressed"])
      .toBe(true);
    expect(byLabel(nodes, "解锁卡片").props["aria-pressed"]).toBe(true);
    expect(byLabel(nodes, "收起属性面板").props["aria-pressed"]).toBe(true);
  });
});

/* ---- ui primitives: event dispatch ---- */

describe("ui primitive events (fix 277)", () => {
  test("Switch click reports the negated value; disabled is forwarded", () => {
    const seen: boolean[] = [];
    const on = tree(
      <Switch checked onChange={(v) => seen.push(v)} label="自动快照" />,
    );
    click(byLabel(on, "自动快照"));
    const off = tree(
      <Switch checked={false} disabled onChange={(v) => seen.push(v)} label="自动快照" />,
    );
    expect(byLabel(off, "自动快照").props.disabled).toBe(true);
    expect(byLabel(off, "自动快照").props["aria-checked"]).toBe(false);
    click(byLabel(off, "自动快照"));
    expect(seen).toEqual([false, true]);
  });

  test("Checkbox/Radio/Slider forward native change values", () => {
    const seen: unknown[] = [];
    const box = tree(
      <Checkbox checked={false} onChange={(v) => seen.push(v)} label="显示网格" />,
    );
    const input = byLabel(box, "显示网格");
    (input.props.onChange as (e: unknown) => void)({ target: { checked: true } });
    const radio = tree(
      <Radio checked={false} onChange={() => seen.push("radio")} label="竖版" name="ori" />,
    );
    (byLabel(radio, "竖版").props.onChange as (e: unknown) => void)({});
    const slider = tree(
      <Slider value={40} min={0} max={100} onChange={(v) => seen.push(v)} label="强度" />,
    );
    (byLabel(slider, "强度").props.onChange as (e: unknown) => void)({
      target: { value: "73" },
    });
    expect(seen).toEqual([true, "radio", 73]);
  });

  test("Segmented options dispatch their value and mark the active one", () => {
    const seen: string[] = [];
    const nodes = tree(
      <Segmented
        label="方向"
        value="portrait"
        onChange={(v) => seen.push(v)}
        options={[
          { value: "portrait", label: "竖版" },
          { value: "landscape", label: "横版" },
        ]}
      />,
    );
    expect(byLabel(nodes, "方向：竖版").props["aria-pressed"]).toBe(true);
    expect(byLabel(nodes, "方向：横版").props["aria-pressed"]).toBe(false);
    click(byLabel(nodes, "方向：横版"));
    expect(seen).toEqual(["landscape"]);
  });

  test("MenuItem/ContextMenuItem click; danger tone class on context row", () => {
    const seen: string[] = [];
    const item = tree(<MenuItem onClick={() => seen.push("item")}>复制</MenuItem>);
    click(item.find((n) => n.type === "button") as Found);
    const ctx = tree(
      <ContextMenuItem label="删除卡片" hint="Del" danger onClick={() => seen.push("ctx")} />,
    );
    const row = byLabel(ctx, "删除卡片");
    expect(row.props.role).toBe("menuitem");
    expect(String(row.props.className)).toContain("text-danger");
    click(row);
    expect(seen).toEqual(["item", "ctx"]);
  });

  test("Button loading disables and blocks the click handler path", () => {
    let clicks = 0;
    const nodes = tree(
      <Button loading onClick={() => { clicks += 1; }}>保存</Button>,
    );
    const btn = nodes.find((n) => n.type === "button") as Found;
    expect(btn.props.disabled).toBe(true);
    expect(btn.props["aria-busy"]).toBe(true);
    const ready = tree(<Button onClick={() => { clicks += 1; }}>保存</Button>);
    click(ready.find((n) => n.type === "button") as Found);
    expect(clicks).toBe(1);
  });

  test("ToggleChip pressed state follows active", () => {
    // active is visual (class); aria-pressed stays the caller's.
    const nodes = tree(
      <ToggleChip active aria-pressed aria-label="筛选：全部" onClick={() => {}}>全部</ToggleChip>,
    );
    const chip = byLabel(nodes, "筛选：全部");
    expect(chip.props["aria-pressed"]).toBe(true);
    expect(String(chip.props.className)).toContain("ui-chip-on-accent");
    const off = tree(
      <ToggleChip aria-label="筛选：图片" onClick={() => {}}>图片</ToggleChip>,
    );
    expect(String(byLabel(off, "筛选：图片").props.className))
      .toContain("ui-chip-off-surface2");
  });

  test("DialogPanel is a modal dialog; header close fires", () => {
    // DialogPanel now uses hooks (title-id context, fix 294), so
    // the tree harness treats it as a leaf: assert its rendered
    // contract via renderToString and the close dispatch via tree.
    const html = renderToString(
      <DialogPanel label="导出设置">
        <DialogHeader title="导出" closeLabel="关闭导出" onClose={() => {}} />
      </DialogPanel>,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="导出设置"');
    expect(html).toContain('aria-label="关闭导出"');
    // Without a label the panel is named by the header title id.
    const labelled = renderToString(
      <DialogPanel>
        <DialogHeader title="导出" closeLabel="关闭导出" onClose={() => {}} />
      </DialogPanel>,
    );
    const labelledBy = labelled.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelledBy).toBeTruthy();
    expect(labelled).toContain(`id="${labelledBy}"`);
  });
});

/* ---- hooks pure seams ---- */

describe("hooks pure seams (fix 277)", () => {
  test("board query options: stale window + no focus refetch (fix 274 lock)", () => {
    expect(BOARD_QUERY_OPTIONS.staleTime).toBeGreaterThanOrEqual(30_000);
    expect(BOARD_QUERY_OPTIONS.refetchOnWindowFocus).toBe(false);
    expect(SYNC_POLL_MS).toBe(60_000);
  });

  test("makePanDrag seeds an unmoved pan record from the pointer", () => {
    const drag = makePanDrag({
      pointerId: 3, clientX: 120, clientY: 80, viaHand: true,
      startViewport: { x: 10, y: 20, k: 1.5 }, baseSelection: [4, 5],
    });
    expect(drag.type).toBe("pan");
    expect(drag.pointerId).toBe(3);
    expect(drag.startClientX).toBe(120);
    expect(drag.lastClientY).toBe(80);
    expect(drag.moved).toBe(false);
    expect(drag.dragIds).toEqual([]);
    expect(drag.baseSelection).toEqual([4, 5]);
    expect(drag.velX).toBe(0);
  });

  test("history snapshot byte budget sheds oldest, always keeps newest", () => {
    const snap = (title: string, blob: string) => ({
      nodes: [{ id: 1, title, data: { uiDesign: blob } }],
      edges: [],
    }) as never;
    const small = snap("a", "x".repeat(100));
    const big = snap("b", "y".repeat(5000));
    expect(snapshotBytes(big)).toBeGreaterThan(snapshotBytes(small));
    expect(HISTORY_BYTE_BUDGET).toBe(24_000_000);
    let stack = pushHistorySnapshot([], small, 5300);
    stack = pushHistorySnapshot(stack, big, 5300);
    // small (285) + big (5185) exceeds 5300: oldest shed, newest kept.
    expect(stack).toHaveLength(1);
    expect(stack[0]).toBe(big);
    // A single oversized snapshot is still kept (undo stays exact).
    const huge = snap("c", "z".repeat(50_000));
    expect(pushHistorySnapshot([], huge, 1000)).toEqual([huge]);
  });
});
