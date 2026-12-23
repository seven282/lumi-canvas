import { memo, useState, type RefObject } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import type { ExportScope, ShowNotice, AddNodeFn, SetSelectedId, SetIdState, SetBoolState, Setter, VoidFn } from "../../lib/app-shared";
import { APP_VERSION, APP_RELEASE_NOTE } from "../../lib/constants";
import { GlobalSearch } from "../panels/GlobalSearch";
import { OnboardingGuide } from "../panels/OnboardingGuide";
import { Toast, type ToastNotice } from "../ui/Feedback";
import { Button, TextButton } from "../ui/Button";
import { ShortcutPanel } from "./ShortcutPanel";
import { nextGridDensity, type GridDensity } from "../../lib/shortcuts";
import { nextCanvasBg } from "../../lib/canvas-appearance";
import type { CanvasNode } from "../../lib/types";

export const TailOverlays = memo(function TailOverlays(props: {
  activeBoardId: number | null;
  addNode: AddNodeFn;
  batchInputRef: RefObject<HTMLInputElement | null>;
  boards: { id: number; name: string; nodeCount: number; rev: number; updatedAt: string; }[];
  dismissNotice: VoidFn;
  exportMarkdown: (scope?: ExportScope | undefined) => Promise<void>;
  finishGuide: VoidFn;
  fitAll: (animate?: boolean) => void;
  zoomToSelection: VoidFn;
  folderInputRef: RefObject<HTMLInputElement | null>;
  guideStep: number;
  handTool: boolean;
  insertFromLibrary: (sourceNodeId: number, at?: { x: number; y: number; } | undefined) => Promise<void>;
  jumpToCard: (boardId: number, nodeId: number, box?: Pick<CanvasNode, "x" | "y" | "w" | "h">) => void;
  nodes: CanvasNode[];
  notice: ToastNotice | null;
  noticeLeaving: boolean;
  opening: boolean;
  pickLottieFor: (nodeId: number | null) => void;
  readOnly: boolean;
  recentCards: { boardId: number; nodeId: number; title: string; kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie"; ts: number; }[];
  selected: CanvasNode | null;
  setBoardId: SetIdState;
  setConnectFromId: SetIdState;
  setDataPanel: Setter<"trash" | "activity" | "backup" | "ops" | null>;
  setGuideStep: Setter<number>;
  setHandTool: (v: boolean) => void;
  setPrototypeStartId: SetIdState;
  setSelectedEdgeId: SetIdState;
  setSelectedId: SetSelectedId;
  setShowAssets: SetBoolState;
  setShowGuide: SetBoolState;
  setShowHelp: SetBoolState;
  setShowHistory: SetBoolState;
  setShowLayers: SetBoolState;
  setShowMinimap: SetBoolState;
  setShowSearch: SetBoolState;
  setShowShortcuts: SetBoolState;
  setShowTimeline: SetBoolState;
  setShowUiGenerate: SetBoolState;
  setTextToolArmed: SetBoolState;
  setTheme: Setter<"dark" | "light">;
  showGuide: boolean;
  showMinimap: boolean;
  showNotice: ShowNotice;
  showSearch: boolean;
  showShortcuts: boolean;
  smoothMode: boolean;
  theme: "dark" | "light";
  gridDensity: GridDensity;
  setGridDensity: (density: GridDensity) => void;
  canvasBg: string;
  setCanvasBg: (key: string) => void;
  tidyLayout: (mode?: "type" | "grid" | "rows") => void;
  toggleSmoothMode: (on: boolean) => void;
  /** AI sheet open: guide hint moves top-centre, never covered. */
  aiOpen?: boolean;
}) {
  const {
    activeBoardId, addNode, batchInputRef, boards, dismissNotice, exportMarkdown,
    finishGuide, fitAll, zoomToSelection, folderInputRef, guideStep, handTool, insertFromLibrary,
    jumpToCard, nodes, notice, noticeLeaving, opening, pickLottieFor,
    readOnly, recentCards, selected, setBoardId, setConnectFromId, setDataPanel,
    setGuideStep, setHandTool, setPrototypeStartId, setSelectedEdgeId, setSelectedId, setShowAssets,
    setShowGuide, setShowHelp, setShowHistory, setShowLayers, setShowMinimap, setShowSearch,
    setShowShortcuts, setShowTimeline, setShowUiGenerate, setTextToolArmed, setTheme, showGuide,
    showMinimap, showNotice, showSearch, showShortcuts, smoothMode, theme, gridDensity, setGridDensity, canvasBg, setCanvasBg,
    tidyLayout, toggleSmoothMode,
  } = props;
  // opens on click (empty canvas / help keep their entries).
  const [guideHint, setGuideHint] = useState(() => {
    try { return window.localStorage.getItem("canvas-guide-v1") !== "done"; }
    catch { return false; }
  });
  const dismissGuideHint = () => { setGuideHint(false); finishGuide(); };
  return (
    <>
        {guideHint && !opening && !showGuide && (
          <div role="status" className={`glass-panel absolute left-1/2 flex w-fit max-w-gutter -translate-x-1/2 items-center gap-2 rounded-full py-1.5 pl-4 pr-1.5 text-sm shadow-xl ${props.aiOpen ? "top-20 z-dialog" : "bottom-24 z-banner"}`}>
            <span className="whitespace-nowrap">第一次来？三步上手</span>
            <Button variant="primary" size="sm" aria-label="看三步新手引导"
              onClick={() => { setGuideHint(false); setGuideStep(0); setShowGuide(true); }}>
              看引导
            </Button>
            <TextButton tone="dim" size="sm" aria-label="关闭新手提示" onClick={dismissGuideHint}>知道了</TextButton>
          </div>
        )}
        {/* Notice: typed toast, optional 撤销/重试 action */}
        {notice && (<Toast notice={notice} leaving={noticeLeaving} onDismiss={dismissNotice} />)}

        {/* Onboarding guide */}
        {showGuide && !opening && (
          <OnboardingGuide
            step={guideStep}
            onStep={setGuideStep}
            onSkip={finishGuide}
            onFinish={finishGuide}
            onCreateCharacter={() => {
              finishGuide();
              if (!readOnly) addNode("character");
            }}
          />
        )}

        {showShortcuts && (<ShortcutPanel onClose={() => setShowShortcuts(false)} showNotice={showNotice} />)}

        {/* Global search palette */}
        {showSearch && (
          <GlobalSearch
            nodes={nodes}
            boards={boards}
            activeBoardId={activeBoardId}
            recent={recentCards}
            readOnly={readOnly}
            onClose={() => setShowSearch(false)}
            onJump={jumpToCard}
            onSwitchBoard={(id) => {
              setShowSearch(false);
              setBoardId(id);
              setSelectedId(null);
              setSelectedEdgeId(null);
              setConnectFromId(null);
            }}
            onInsert={(id) => {
              setShowSearch(false);
              void insertFromLibrary(id);
            }}
            // Read-only gate (v1.7.3 audit): mutating commands leave
            // the palette entirely, matching the hidden left rail /
            // top-bar tidy entries; view/copy commands stay.
            commands={([
              { mutating: true, label: "新建 UI 设计画板", keywords: "ui design figma huaban jiemian 设计 界面 画板", run: () => addNode("ui") },
              { label: "原型预览（多画板流程跳转）", keywords: "prototype yuanxing liucheng tiaozhuan 原型 流程 跳转 预览", run: () => {
                const first = selected?.kind === "ui" ? selected : nodes.find((n) => n.kind === "ui");
                if (first) setPrototypeStartId(first.id);
                else showNotice("先建一张 UI 设计卡");
              } },
              { mutating: true, label: "AI 一句话生成 UI 界面", keywords: "ui ai generate figma jiemian 生成 界面", run: () => setShowUiGenerate(true) },
              { mutating: true, label: "新建主体卡", keywords: "subject zhuti 新建", run: () => addNode("subject") },
              { mutating: true, label: "新建人物卡", keywords: "character renwu 新建", run: () => addNode("character") },
              { mutating: true, label: "新建镜头卡", keywords: "shot jingtou 视频 新建", run: () => addNode("shot") },
              { mutating: true, label: "新建文字卡", keywords: "text wenzi 新建", run: () => addNode("text") },
              { mutating: true, label: "导入 Lottie 动画", keywords: "lottie donghua json bodymovin 动画 导入", run: () => pickLottieFor(null) },
              { label: "打开图层面板", keywords: "layers tuceng", run: () => { setShowAssets(false); setShowTimeline(false); setShowLayers(true); } },
              { label: "打开资产管理", keywords: "assets zichan", run: () => { setShowLayers(false); setShowTimeline(false); setShowAssets(true); } },
              { label: showMinimap ? "关闭小地图" : "打开小地图", keywords: "minimap xiaoditu", run: () => setShowMinimap((v) => !v) },
              { label: theme === "dark" ? "切换浅色主题" : "切换深色主题", keywords: "theme zhuti dark light", run: () => setTheme((t) => (t === "dark" ? "light" : "dark")) },
              { label: "适应全部卡片", keywords: "fit quanbu 缩放", run: () => fitAll() },
              { label: "缩放至选区", keywords: "zoom selection xuanqu xuanzhong suofang shift+2 缩放 选区 选中", run: () => zoomToSelection() },
              { mutating: true, label: "智能整理布局", keywords: "tidy zhengli 布局", run: () => tidyLayout() },
              { label: "导出 Markdown", keywords: "export daochu markdown", run: () => exportMarkdown() },
              { label: handTool ? "切换到选择工具" : "切换到抓手工具（拖动画布）", keywords: "hand grab pan zhuashou tuodong pingyi 抓手 平移", run: () => { const next = !handTool; setHandTool(next); if (next) { setConnectFromId(null); setTextToolArmed(false); } } },
              { mutating: true, label: "批量导入资产（多选图片/音频/Lottie）", keywords: "batch import piliang daoru 批量 导入 上传", run: () => batchInputRef.current?.click() },
              { mutating: true, label: "导入整个文件夹", keywords: "folder import wenjianjia 文件夹 导入", run: () => folderInputRef.current?.click() },
              { label: "打开时间线", keywords: "timeline shijianxian 时间线 镜头", run: () => { setShowAssets(false); setShowLayers(false); setShowTimeline(true); } },
              { label: "版本历史", keywords: "history versions banben 版本 历史 快照", run: () => setShowHistory(true) },
              { label: "回收站", keywords: "trash huishouzhan 回收站 删除 恢复", run: () => setDataPanel("trash") },
              { label: "运行状态与流畅模式", keywords: "ops perf liuchang 运行 状态 性能 流畅", run: () => setDataPanel("ops") },
              { label: smoothMode ? "关闭流畅模式" : "开启流畅模式（大画布更跟手）", keywords: "smooth liuchang 流畅 性能 卡顿", run: () => toggleSmoothMode(!smoothMode) },
              { label: "三步新手引导", keywords: "guide onboarding yindao 引导 新手", run: () => { setGuideStep(0); setShowGuide(true); } },
              { label: `关于 · 版本 v${APP_VERSION}`, keywords: "about version guanyu banben 关于 版本", run: () => showNotice(`无限画布工作台 v${APP_VERSION} · 本版：${APP_RELEASE_NOTE}`) },
              { label: "快捷键面板（可改绑工具键）", keywords: "shortcuts kuaijiejian keyboard gaibang 改绑 自定义", run: () => setShowShortcuts(true) },
              { label: "切换画布网格密度", keywords: "grid wangge midu dianzhen 网格 密度 点阵", run: () => { const next = nextGridDensity(gridDensity); setGridDensity(next); showNotice(`画布网格：${next === "off" ? "关闭" : next === "dense" ? "细密" : next === "sparse" ? "稀疏" : "标准"}`); } },
              { label: "切换画布背景色", keywords: "background beijingse huabu yanse 背景色 画布 颜色", run: () => { const next = nextCanvasBg(canvasBg); setCanvasBg(next.key); showNotice(`画布背景：${next.label}`); } },
              { label: "使用帮助", keywords: "help bangzhu", run: () => setShowHelp(true) },
            ] as { label: string; keywords: string; run: () => void; mutating?: boolean }[]).filter((c) => !readOnly || !c.mutating)}
          />
        )}
    </>
  );
}, chromePropsEqual);
