// Behaviour coverage (review #418): ui primitives + chrome
// capsules rendered for real in their main states — accessible
// names, busy/disabled/pressed states and empty branches, not
// source-string matching.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { Button, DarkBarButton, DarkBarDivider, IconButton, Pressable, RowButton, SwatchButton, TextButton, TileButton, ToggleChip } from "../client/src/components/ui/Button";
import { AdvancedFold, HelpSection, Segmented } from "../client/src/components/ui/Controls";
import { Badge, Divider, EmptyState, FavoriteStar, LoadingState, ProgressBar, SkeletonBlock, SkeletonRows, Spinner, Toast } from "../client/src/components/ui/Feedback";
import { Chip, ChipRow, Field } from "../client/src/components/ui/Form";
import { ColorInput, FileInput, Input, Select, SwatchColorInput, Textarea } from "../client/src/components/ui/Input";
import { LinkifiedText } from "../client/src/components/ui/LinkifiedText";
import { ContextMenuItem, MenuDivider, MenuGroup, MenuItem, MenuPanel } from "../client/src/components/ui/Menu";
import { ScrollRow } from "../client/src/components/ui/ScrollRow";
import { Checkbox, Radio, Slider, Switch } from "../client/src/components/ui/Toggles";
import { DateField } from "../client/src/components/ui/DateField";
import { DialogHeader, DialogPanel, DialogShell } from "../client/src/components/ui/Dialog";
import { AiChatCapsule } from "../client/src/components/chrome/AiChatCapsule";
import { DotGridLayer } from "../client/src/components/chrome/DotGridLayer";
import { PresentationBar } from "../client/src/components/chrome/PresentationBar";
import { SearchNavCapsule } from "../client/src/components/chrome/SearchNavCapsule";
import { ZoomBar } from "../client/src/components/chrome/ZoomBar";
import { CutoutSlider } from "../client/src/components/panels/CutoutSlider";
import { PromptScore } from "../client/src/components/panels/PromptScore";
import { SidePanelHeader } from "../client/src/components/panels/SidePanelHeader";
import type { CanvasNode } from "../client/src/lib/types";

const noop = () => {};
const node = (patch: Partial<CanvasNode>): CanvasNode =>
  ({ id: 1, kind: "image", title: "图", thumbUrl: "t.png", imageUrl: "i.png", ...patch }) as CanvasNode;

describe("ui Button 家族状态", () => {
  test("Button 变体/尺寸/loading 禁用且 aria-busy", () => {
    const html = renderToString(<Button variant="primary" size="sm" loading>生成</Button>);
    expect(html).toContain("ui-btn-primary");
    expect(html).toContain("ui-btn-sm");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("disabled");
    expect(html).toContain("生成");
    for (const v of ["ghost", "surface", "danger", "dangerSoft", "overlay", "glass"] as const) {
      expect(renderToString(<Button variant={v}>x</Button>)).toContain(`ui-btn-${v}`);
    }
  });
  test("IconButton loading 换 spinner、active/filled/dense 类", () => {
    const html = renderToString(
      <IconButton aria-label="导出" variant="toolbar" size={32} active filled loading>x</IconButton>,
    );
    expect(html).toContain('aria-label="导出"');
    expect(html).toContain("ui-icon-dense");
    expect(html).toContain("ui-icon-active");
    expect(html).toContain("animate-spin");
    expect(html).not.toContain(">x<");
    const rail = renderToString(<IconButton aria-label="选择" variant="rail" shape="square">y</IconButton>);
    expect(rail).toContain("tool-rail-btn");
    expect(rail).toContain("ui-icon-square");
  });
  test("DarkBar/Toggle/Row/Swatch/Tile/Text/Pressable", () => {
    expect(renderToString(<DarkBarButton aria-label="复制" iconOnly>c</DarkBarButton>)).toContain('aria-label="复制"');
    expect(renderToString(<DarkBarDivider />)).toContain("dark-bar-divider");
    const chip = renderToString(<ToggleChip active aria-pressed>开</ToggleChip>);
    expect(chip).toContain('aria-pressed="true"');
    expect(renderToString(<RowButton>行</RowButton>)).toContain("行");
    expect(renderToString(<SwatchButton aria-label="橙" style={{ background: "#f60" }} />)).toContain('aria-label="橙"');
    expect(renderToString(<TileButton aria-label="模板">模</TileButton>)).toContain("模");
    expect(renderToString(<TextButton>链接式</TextButton>)).toContain("链接式");
    expect(renderToString(<Pressable aria-label="按">按</Pressable>)).toContain('aria-label="按"');
  });
});

describe("ui Feedback/Controls/Form/Input/Menu", () => {
  test("Feedback 各状态语义", () => {
    expect(renderToString(<Badge tone="accent">3</Badge>)).toContain("3");
    expect(renderToString(<Divider vertical />)).toContain("w-px");
    expect(renderToString(<Spinner />)).toContain('role="status"');
    expect(renderToString(<LoadingState label="加载中" />)).toContain("加载中");
    const bar = renderToString(<ProgressBar pct={50} label="进度" />);
    expect(bar).toContain('role="progressbar"');
    expect(renderToString(<SkeletonRows rows={2} label="骨架" />)).toContain("骨架");
    expect(renderToString(<SkeletonBlock label="块" />)).toContain("块");
    expect(renderToString(<EmptyState title="暂无" hint="先建一张卡" />)).toContain("暂无");
    expect(renderToString(<Toast notice={{ text: "已保存", kind: "success" }} leaving={false} onDismiss={noop} />)).toContain("已保存");
    expect(renderToString(<FavoriteStar filled />)).toContain("svg");
    expect(renderToString(<FavoriteStar filled={false} />)).toContain("svg");
  });
  test("Controls/Form 渲染标签与选中态", () => {
    const seg = renderToString(
      <Segmented label="速度" value="1x" options={[{ value: "1x", label: "1x" }, { value: "2x", label: "2x" }]} onChange={noop} />,
    );
    expect(seg).toContain('aria-label="速度：1x"');
    expect(seg).toContain('aria-pressed="true"');
    expect(renderToString(<AdvancedFold hint="更多参数">内</AdvancedFold>)).toContain("高级设置");
    expect(renderToString(<HelpSection title="帮助" hint="3" open>条</HelpSection>)).toContain("帮助");
    expect(renderToString(<Field label="标题" hint="80字内"><Input aria-label="标题" /></Field>)).toContain("80字内");
    expect(renderToString(<Chip label="全部" pressed onClick={noop} />)).toContain('aria-pressed="true"');
    expect(renderToString(<ChipRow label="筛选"><Chip label="图" pressed={false} onClick={noop} /></ChipRow>)).toContain("筛选");
  });
  test("Input 家族与菜单/滚动行/开关", () => {
    expect(renderToString(<Textarea aria-label="提示词" defaultValue="小鹿" />)).toContain("小鹿");
    expect(renderToString(<Select aria-label="模型"><option value="a">A</option></Select>)).toContain(">A<");
    expect(renderToString(<ColorInput aria-label="颜色" value="#ff6600" onChange={noop} />)).toContain('type="color"');
    expect(renderToString(<SwatchColorInput aria-label="色板" value="#ff6600" onChange={noop} />)).toContain('aria-label="色板"');
    expect(renderToString(<FileInput aria-label="上传" accept="image/*" onChange={noop} />)).toContain('accept="image/*"');
    const menu = renderToString(
      <MenuPanel aria-label="菜单"><MenuGroup><MenuItem onClick={noop}>打开</MenuItem><MenuDivider /><ContextMenuItem label="删除" danger onClick={noop} /></MenuGroup></MenuPanel>,
    );
    expect(menu).toContain("打开");
    expect(menu).toContain("删除");
    expect(renderToString(<ScrollRow label="横滚"><span>一</span><span>二</span></ScrollRow>)).toContain("一");
    expect(renderToString(<Switch checked label="锁定" onChange={noop} />)).toContain('aria-checked="true"');
    expect(renderToString(<Checkbox checked={false} label="含参考" onChange={noop} />)).toContain("含参考");
    expect(renderToString(<Radio checked label="横屏" name="ori" onChange={noop} />)).toContain("横屏");
    expect(renderToString(<Slider label="强度" min={0} max={1} step={0.1} value={0.5} onChange={noop} />)).toContain('type="range"');
    expect(renderToString(<DateField ariaLabel="截止" value="2026-12-25" onChange={noop} />)).toContain("12月25日");
  });
  test("LinkifiedText 只链 http(s)，Dialog 三件套", () => {
    const html = renderToString(<LinkifiedText text="见 https://example.com/a 与 javascript:alert(1)" onBlocked={noop} />);
    expect(html).toContain('href="https://example.com/a"');
    expect(html).not.toContain('href="javascript:');
    const dlg = renderToString(
      <DialogShell onClose={noop}><DialogPanel aria-label="设置"><DialogHeader title="设置" closeLabel="关闭" onClose={noop} />体</DialogPanel></DialogShell>,
    );
    expect(dlg).toContain("设置");
    expect(dlg).toContain("体");
  });
});

describe("chrome 胶囊行为", () => {
  test("AiChatCapsule 无引用/带引用/已打开隐藏", () => {
    expect(renderToString(<AiChatCapsule openPanel={null} selectedImageRefs={[]} setShowAiChat={noop} showAiChat={false} />)).toContain("AI助手");
    const withRefs = renderToString(
      <AiChatCapsule openPanel={null} selectedImageRefs={[node({}), node({ id: 2 })]} setShowAiChat={noop} showAiChat={false} />,
    );
    expect(withRefs).toContain("已选中 2 张图");
    expect(renderToString(<AiChatCapsule openPanel={null} selectedImageRefs={[]} setShowAiChat={noop} showAiChat />)).toBe("");
  });
  test("SearchNavCapsule 命中计数与隐藏分支", () => {
    const nav = { boardId: 1, query: "小鹿", hitIds: [3, 5, 7], currentId: 5 };
    const html = renderToString(
      <SearchNavCapsule activeBoardId={1} assetsPresence={{ mounted: false, leaving: false }} cardSearchNav={nav} setCardSearchNav={noop} stepCardSearch={noop} />,
    );
    expect(html).toContain("小鹿");
    expect(html).toContain("2/3");
    expect(renderToString(
      <SearchNavCapsule activeBoardId={2} assetsPresence={{ mounted: false, leaving: false }} cardSearchNav={nav} setCardSearchNav={noop} stepCardSearch={noop} />,
    )).toBe("");
  });
  test("PresentationBar 进度与标题，DotGridLayer 点阵", () => {
    const html = renderToString(<PresentationBar index={1} total={4} title="镜头2" onStep={noop} onExit={noop} />);
    expect(html).toContain("镜头2");
    expect(html).toContain('aria-label="上一张"');
    expect(renderToString(<DotGridLayer viewport={{ x: 0, y: 0, k: 1 }} spacing={24} dot="#333" panning={false} />)).toContain("canvas-dots");
  });
  test("ZoomBar 百分比/撤销禁用/缩放菜单展开", () => {
    const base = {
      activeBoardId: 1, animateViewport: noop, bookmarksPresence: { mounted: false, leaving: false },
      closeMenus: noop, closePanels: noop, fitAll: noop, zoomToSelection: noop,
      canRedo: false, canUndo: false, historyBusy: false, redo: noop,
      setShowAssets: noop, setShowBookmarks: noop, setShowLayers: noop, setShowTimeline: noop,
      showBookmarks: false, showLayers: false, showMinimap: true, showNotice: noop,
      showTimeline: false, toggleMinimap: noop, undo: noop,
      viewport: { x: 0, y: 0, k: 0.43 }, zoomStep: noop,
      showZoomMenu: false, setShowZoomMenu: noop,
    };
    const html = renderToString(<ZoomBar {...base} />);
    expect(html).toContain("43%");
    expect(html).toContain('aria-label="撤销"');
    const menu = renderToString(<ZoomBar {...base} showZoomMenu canUndo />);
    expect(menu).toContain("适应全部");
    expect(menu).toContain("100%");
    // v1.6.82 coexistence: assistant open never hides the bar;
    // it raises above the sheet's reserved strip instead.
    const bar = renderToString(<ZoomBar {...base} onOpenAi={noop} />);
    expect(bar).toContain('aria-label="AI助手"');
    expect(bar).toContain('aria-label="底栏更多"');
    const co = renderToString(<ZoomBar {...base} aiOpen />);
    expect(co).toMatch(/43%/);
    expect(co).toMatch(/z-dialog/);
  });
  test("panels 小组件：SidePanelHeader/PromptScore/CutoutSlider", () => {
    expect(renderToString(<SidePanelHeader icon={<span>i</span>} title="属性" subtitle="镜头卡" onClose={noop} closeLabel="关闭属性" />)).toContain("属性");
    expect(renderToString(<PromptScore text="" />)).toBe("");
    expect(renderToString(<PromptScore text="奶油色毛绒小鹿，圆脸，草地阳光，缓推镜头" />)).toContain("提示词");
    expect(renderToString(<CutoutSlider label="容差" valueLabel="32" min={0} max={100} step={1} value={32} onChange={noop} />)).toContain("容差");
  });
});
