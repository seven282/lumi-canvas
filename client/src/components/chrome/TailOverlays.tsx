// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ExportScope } from "../../lib/app-shared";
import { APP_VERSION, APP_RELEASE_NOTE } from "../../lib/core";
import { GlobalSearch } from "../panels/GlobalSearch";
import { OnboardingGuide } from "../panels/OnboardingGuide";
import { Toast, DialogShell, IconButton, type ToastNotice } from "../ui";
import { Keyboard, X } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode } from "../../lib/types";

export function TailOverlays(props: {
  activeBoardId: number | null;
  addNode: (kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie", at?: { x: number; y: number; } | undefined, opts?: { data?: Record<string, string> | undefined; w?: number | undefined; h?: number | undefined; title?: string | undefined; } | undefined) => void;
  batchInputRef: RefObject<HTMLInputElement | null>;
  boards: { id: number; name: string; nodeCount: number; updatedAt: string; }[];
  dismissNotice: () => void;
  exportMarkdown: (scope?: ExportScope | undefined) => Promise<void>;
  finishGuide: () => void;
  fitAll: (animate?: boolean) => void;
  folderInputRef: RefObject<HTMLInputElement | null>;
  guideStep: number;
  handTool: boolean;
  insertFromLibrary: (sourceNodeId: number, at?: { x: number; y: number; } | undefined) => Promise<void>;
  jumpToCard: (boardId: number, nodeId: number) => void;
  nodes: CanvasNode[];
  notice: ToastNotice | null;
  noticeLeaving: boolean;
  opening: boolean;
  pickLottieFor: (nodeId: number | null) => void;
  readOnly: boolean;
  recentCards: { boardId: number; nodeId: number; title: string; kind: "text" | "character" | "image" | "prompt" | "shot" | "note" | "ipadapter" | "instantid" | "frame" | "comment" | "shape" | "audio" | "subject" | "ui" | "lottie"; ts: number; }[];
  selected: CanvasNode | null;
  setBoardId: Dispatch<SetStateAction<number | null>>;
  setConnectFromId: Dispatch<SetStateAction<number | null>>;
  setDataPanel: Dispatch<SetStateAction<"trash" | "activity" | "backup" | "ops" | null>>;
  setGuideStep: Dispatch<SetStateAction<number>>;
  setHandTool: (v: boolean) => void;
  setPrototypeStartId: Dispatch<SetStateAction<number | null>>;
  setSelectedEdgeId: Dispatch<SetStateAction<number | null>>;
  setSelectedId: (id: number | null) => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowGuide: Dispatch<SetStateAction<boolean>>;
  setShowHelp: Dispatch<SetStateAction<boolean>>;
  setShowHistory: Dispatch<SetStateAction<boolean>>;
  setShowLayers: Dispatch<SetStateAction<boolean>>;
  setShowMinimap: Dispatch<SetStateAction<boolean>>;
  setShowSearch: Dispatch<SetStateAction<boolean>>;
  setShowShortcuts: Dispatch<SetStateAction<boolean>>;
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  setShowUiGenerate: Dispatch<SetStateAction<boolean>>;
  setTextToolArmed: Dispatch<SetStateAction<boolean>>;
  setTheme: Dispatch<SetStateAction<"dark" | "light">>;
  showGuide: boolean;
  showMinimap: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showSearch: boolean;
  showShortcuts: boolean;
  smoothMode: boolean;
  theme: "dark" | "light";
  tidyLayout: (mode?: "type" | "grid" | "rows") => void;
  toggleSmoothMode: (on: boolean) => void;
}) {
  const {
    activeBoardId, addNode, batchInputRef, boards, dismissNotice, exportMarkdown,
    finishGuide, fitAll, folderInputRef, guideStep, handTool, insertFromLibrary,
    jumpToCard, nodes, notice, noticeLeaving, opening, pickLottieFor,
    readOnly, recentCards, selected, setBoardId, setConnectFromId, setDataPanel,
    setGuideStep, setHandTool, setPrototypeStartId, setSelectedEdgeId, setSelectedId, setShowAssets,
    setShowGuide, setShowHelp, setShowHistory, setShowLayers, setShowMinimap, setShowSearch,
    setShowShortcuts, setShowTimeline, setShowUiGenerate, setTextToolArmed, setTheme, showGuide,
    showMinimap, showNotice, showSearch, showShortcuts, smoothMode, theme,
    tidyLayout, toggleSmoothMode,
  } = props;
  return (
    <>
        {/* Notice: typed toast, optional 撤销/重试 action */}
        {notice && (
          <Toast notice={notice} leaving={noticeLeaving} onDismiss={dismissNotice} />
        )}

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

        {showShortcuts && (
          <DialogShell onClose={() => setShowShortcuts(false)}>
            <div role="dialog" aria-label="快捷键面板" className="glass-panel dialog-in max-h-[88%] w-full max-w-lg overflow-y-auto rounded-t-[24px] px-5 pb-safe-offset-5 pt-5 sm:rounded-[24px]" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight"><Keyboard size={19} className="text-[var(--accent)]" /> 快捷键</h2>
                <IconButton type="button" aria-label="关闭快捷键面板" onClick={() => setShowShortcuts(false)} variant="plain"><X size={18} /></IconButton>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                {[
                  ["Ctrl / Cmd + K", "全局搜索与命令面板（输入 > 只看命令）"],
                  ["?", "打开 / 关闭本面板"],
                  ["Tab / Shift + Tab", "依次选中下一张 / 上一张卡"],
                  ["Enter", "打开选中卡的属性面板"],
                  ["方向键（Shift 加速）", "移动选中卡 1px / 10px"],
                  ["Ctrl / Cmd + Z / Shift + Z", "撤销 / 重做"],
                  ["Ctrl / Cmd + C / V / D / A", "复制 / 粘贴 / 复制一份 / 全选"],
                  ["Delete / Backspace", "删除选中卡或连线（进回收站）"],
                  ["T", "文字工具，点画布任意位置加字"],
                  ["F", "把选中卡框成一组"],
                  ["+ / - / 0", "放大 / 缩小 / 适应全部"],
                  ["V / H", "选择工具 / 抓手工具（按住拖动画布）"],
                  ["空格 / 中键拖动", "临时抓手，平移画布"],
                  ["Esc", "关闭面板或取消选中"],
                ].map(([key, desc]) => (
                  <div key={key} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-[var(--surface-2)]">
                    <dt className="w-44 shrink-0"><span className="kbd">{key}</span></dt>
                    <dd className="min-w-0 flex-1 text-[var(--dim)]">{desc}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">键盘选中卡后，顶栏、图层方向键和属性面板都可用键盘操作；焦点环在深浅主题下都可见。</p>
            </div>
          </DialogShell>
        )}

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
            commands={[
              { label: "新建 UI 设计画板", keywords: "ui design figma huaban jiemian 设计 界面 画板", run: () => addNode("ui") },
              { label: "原型预览（多画板流程跳转）", keywords: "prototype yuanxing liucheng tiaozhuan 原型 流程 跳转 预览", run: () => {
                const first = selected?.kind === "ui" ? selected : nodes.find((n) => n.kind === "ui");
                if (first) setPrototypeStartId(first.id);
                else showNotice("还没有 UI 画板，先建一张 UI 设计卡");
              } },
              { label: "AI 一句话生成 UI 界面", keywords: "ui ai generate figma jiemian 生成 界面", run: () => setShowUiGenerate(true) },
              { label: "新建主体卡", keywords: "subject zhuti 新建", run: () => addNode("subject") },
              { label: "新建人物卡", keywords: "character renwu 新建", run: () => addNode("character") },
              { label: "新建镜头卡", keywords: "shot jingtou 视频 新建", run: () => addNode("shot") },
              { label: "新建文字卡", keywords: "text wenzi 新建", run: () => addNode("text") },
              { label: "导入 Lottie 动画", keywords: "lottie donghua json bodymovin 动画 导入", run: () => pickLottieFor(null) },
              { label: "打开图层面板", keywords: "layers tuceng", run: () => { setShowAssets(false); setShowTimeline(false); setShowLayers(true); } },
              { label: "打开资产管理", keywords: "assets zichan", run: () => { setShowLayers(false); setShowTimeline(false); setShowAssets(true); } },
              { label: showMinimap ? "关闭小地图" : "打开小地图", keywords: "minimap xiaoditu", run: () => setShowMinimap((v) => !v) },
              { label: theme === "dark" ? "切换浅色主题" : "切换深色主题", keywords: "theme zhuti dark light", run: () => setTheme((t) => (t === "dark" ? "light" : "dark")) },
              { label: "适应全部卡片", keywords: "fit quanbu 缩放", run: () => fitAll() },
              { label: "智能整理布局", keywords: "tidy zhengli 布局", run: () => tidyLayout() },
              { label: "导出 Markdown", keywords: "export daochu markdown", run: () => exportMarkdown() },
              { label: handTool ? "切换到选择工具" : "切换到抓手工具（拖动画布）", keywords: "hand grab pan zhuashou tuodong pingyi 抓手 平移", run: () => { const next = !handTool; setHandTool(next); if (next) { setConnectFromId(null); setTextToolArmed(false); } } },
              { label: "批量导入资产（多选图片/音频/Lottie）", keywords: "batch import piliang daoru 批量 导入 上传", run: () => batchInputRef.current?.click() },
              { label: "导入整个文件夹", keywords: "folder import wenjianjia 文件夹 导入", run: () => folderInputRef.current?.click() },
              { label: "打开时间线", keywords: "timeline shijianxian 时间线 镜头", run: () => { setShowAssets(false); setShowLayers(false); setShowTimeline(true); } },
              { label: "版本历史", keywords: "history versions banben 版本 历史 快照", run: () => setShowHistory(true) },
              { label: "回收站", keywords: "trash huishouzhan 回收站 删除 恢复", run: () => setDataPanel("trash") },
              { label: "运行状态与流畅模式", keywords: "ops perf liuchang 运行 状态 性能 流畅", run: () => setDataPanel("ops") },
              { label: smoothMode ? "关闭流畅模式" : "开启流畅模式（大画布更跟手）", keywords: "smooth liuchang 流畅 性能 卡顿", run: () => toggleSmoothMode(!smoothMode) },
              { label: "三步新手引导", keywords: "guide onboarding yindao 引导 新手", run: () => { setGuideStep(0); setShowGuide(true); } },
              { label: `关于 · 版本 v${APP_VERSION}`, keywords: "about version guanyu banben 关于 版本", run: () => showNotice(`无限画布工作台 v${APP_VERSION} · 本版：${APP_RELEASE_NOTE}`) },
              { label: "快捷键面板", keywords: "shortcuts kuaijiejian keyboard", run: () => setShowShortcuts(true) },
              { label: "使用帮助", keywords: "help bangzhu", run: () => setShowHelp(true) },
            ]}
          />
        )}
    </>
  );
}
