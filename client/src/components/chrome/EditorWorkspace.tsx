// Independent editing workspace (v1.7.7): icon-only chrome,
// adjustable layout (draggable dividers, panel switcher,
// presets, remembered locally; phones keep stack+drawers),
// edits dispatched through the command layer so UI and AI
// share validation. Layout is view state, never in undo.
import type { UpdateShotDataFn, OnBatchShotDataFn, NoticeFn, IdFn } from "../../lib/app-shared";
import {
  ArrowLeft, Captions, Check, Clapperboard, Diamond, Download,
  Film, LayoutGrid, PanelLeft, PanelRight, RotateCcw, Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePlayback } from "../../hooks/usePlayback";
import { useEditorAi } from "../../hooks/useEditorAi";
import { browserStorage, requestFullscreenCompat }
  from "../../lib/compat";
import {
  clipDocsOf, runEditCommand, TRANSITION_CMD,
  type CommandSource, type EditCommand,
} from "../../lib/editor-commands";
import {
  clampLayout, DEFAULT_LAYOUT, LAYOUT_KEY, parseLayout,
  presetLayout, serializeLayout, switchPanel,
  type EditorLayout, type LayoutPreset, type PanelContent,
} from "../../lib/editor-layout";
import {
  deriveProjectAspect, snapPoints, snapTime, type AspectKey,
} from "../../lib/editor-model";
import { parseDurationSeconds } from "../../lib/duration";
import { clampRange, editorClips, type StudioAction }
  from "../../lib/studio";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasEdge, CanvasNode, StringMap }
  from "../../lib/types";
import { EditorInspector } from "../editor/EditorInspector";
import { EditorTimeline } from "../editor/EditorTimeline";
import { EditorToolsDialog } from "../editor/EditorToolsDialog";
import { MediaPool } from "../editor/MediaPool";
import { AiEditDialog, KeyframePanel, ScriptPanel }
  from "../editor/EditorPanels";
import { ProgramMonitor } from "../editor/ProgramMonitor";
import {
  fmt, type EditorTools, type FitMode, type ProxyQuality,
  type SelType,
} from "../editor/shared";
import { IconButton } from "../ui/Button";
import { useDialogKeyboard } from "../ui/Dialog";
import { MenuItem, MenuPanel } from "../ui/Menu";

const PANEL_META: [PanelContent, string, typeof Film][] = [
  ["pool", "素材", Film], ["preview", "预览", Clapperboard],
  ["inspector", "检查器", LayoutGrid],
  ["keyframe", "关键帧", Diamond], ["script", "字幕稿", Captions],
  ["timeline", "时间线", Film],
];
const PRESETS: [LayoutPreset, string][] = [
  ["edit", "剪辑布局"], ["subtitle", "字幕布局"],
  ["keyframe", "关键帧布局"],
];

export function EditorWorkspace(props: {
  shots: CanvasNode[]; nodes: CanvasNode[]; edges: CanvasEdge[];
  boardName: string; editorNode: CanvasNode | null;
  selectedId: number | null; readOnly: boolean; mutating: boolean;
  canUndo: boolean; canRedo: boolean;
  onUndo: () => void; onRedo: () => void; onClose: () => void;
  onSelect: IdFn;
  onReorder: (ordered: CanvasNode[]) => void;
  onUpdateShotData: UpdateShotDataFn;
  onUpdateNodeData: (node: CanvasNode, patch: StringMap) => void;
  onBatchShotData: OnBatchShotDataFn;
  onStudioAction: (a: StudioAction, shot?: CanvasNode,
    range?: [number, number]) => void;
  onExport: () => void; onOpenAi: () => void; aiOpen?: boolean;
  showNotice: NoticeFn;
  tools: EditorTools;
}) {
  const clips = useMemo(() => editorClips(props.shots, props.nodes),
    [props.shots, props.nodes]);
  const total = clips.reduce((s, c) => s + c.dur, 0);
  const [selType, setSelType] = useState<SelType>("video");
  const [drawer, setDrawer] = useState<"" | "mat" | "props">("");
  const [layout, setLayoutState] = useState<EditorLayout>(() =>
    parseLayout(browserStorage()?.getItem(LAYOUT_KEY) ?? null));
  const setLayout = (next: EditorLayout) => {
    const clamped = clampLayout(next);
    setLayoutState(clamped);
    try {
      browserStorage()?.setItem(LAYOUT_KEY,
        serializeLayout(clamped));
    } catch { /* view state only */ }
  };
  const [px, setPx] = useState(56);
  const [snap, setSnap] = useState(true);
  const [link, setLink] = useState(true);
  const [safe, setSafe] = useState(false);
  const [fit, setFit] = useState<FitMode>("contain");
  const [volume, setVolume] = useState(0.8);
  const [showTools, setShowTools] = useState(false);
  const [previewNode, setPreviewNode] = useState<CanvasNode | null>(null);
  const [tryAnim, setTryAnim] = useState("");
  const [proxy, setProxy] = useState<ProxyQuality>(() =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(pointer: coarse)").matches
      ? "half" : "full");
  const [menu, setMenu] = useState<"" | "layout" | "left" |
    "right" | "center">("");
  const [center, setCenter] = useState<PanelContent>("preview");
  const rootRef = useDialogKeyboard(props.onClose,
    { enabled: !props.aiOpen, skipRestoreWhenDisabled: true });
  const sel = clips.find((c) => c.shot.id === props.selectedId) ??
    clips[0] ?? null;
  const aspect = useMemo(() => deriveProjectAspect(
    props.editorNode?.data ?? null, props.shots, props.nodes),
    [props.editorNode, props.shots, props.nodes]);
  const persistedRef = useRef("");
  useEffect(() => {
    const ed = props.editorNode;
    if (!ed || props.readOnly || ed.data.projectAspect) return;
    if (aspect.source === "default") return;
    const key = `${ed.id}:${aspect.key}`;
    if (persistedRef.current === key) return;
    persistedRef.current = key;
    props.onUpdateNodeData(ed, { projectAspect: aspect.key });
  }, [aspect, props]);
  const pb = usePlayback(clips, total, props.onSelect);
  const { videoRef } = pb;
  useEffect(() => {
    const el = videoRef.current;
    if (el) {
      el.volume = sel?.shot.data.audioMuted === "1" ? 0
        : volume * (Number(sel?.shot.data.audioVolume) || 0.8) / 0.8;
      el.playbackRate = Number(sel?.shot.data.clipSpeed) || 1;
    }
  }, [volume, sel, videoRef]);
  const seek = (t: number) => {
    let v = Math.max(0, Math.min(total, t));
    if (snap) v = snapTime(v, snapPoints(clips, pb.time));
    setPreviewNode(null);
    pb.seek(v);
  };
  const pickClip = (id: number, start: number, type: SelType) => {
    setSelType(type); setPreviewNode(null);
    pb.seek(start); props.onSelect(id);
  };
  /** One command = one batch = one undo step; rejection and
   *  no-change never touch the document. */
  const dispatch = (cmd: EditCommand,
    source: CommandSource = "ui"): boolean => {
    if (props.readOnly) return false;
    const result = runEditCommand(clipDocsOf(props.shots), cmd,
      source);
    if (!result.ok) {
      props.showNotice(result.reason);
      return false;
    }
    if (result.noop) return true;
    props.onBatchShotData(result.updates.flatMap((u) => {
      const shot = props.shots.find((s) => s.id === u.id);
      return shot ? [{ shot, patch: u.patch }] : [];
    }));
    return true;
  };
  /** Route inspector/pool patches through the command layer. */
  const updateShot = (shot: CanvasNode, patch: StringMap) => {
    if (patch.duration !== undefined &&
        Object.keys(patch).length === 1) {
      dispatch({ type: "trim", clipId: shot.id,
        durSec: parseDurationSeconds(patch.duration) });
    } else if (patch.clipSpeed !== undefined) {
      dispatch({ type: "speed", clipId: shot.id,
        speed: Number(patch.clipSpeed) });
    } else if (Object.keys(patch).some((k) =>
        k.startsWith("subtitle"))) {
      dispatch({ type: "subtitle", clipId: shot.id, patch });
    } else if (Object.keys(patch).some((k) =>
        k.startsWith("transit" + "ion"))) {
      dispatch({ type: TRANSITION_CMD, clipId: shot.id, patch });
    } else {
      dispatch({ type: "patch", clipId: shot.id, patch });
    }
  };
  const { aiOpen, setAiOpen, aiText, setAiText, aiBusy, aiError,
    onSpeech, runAiEdit } = useEditorAi({
    shots: props.shots, sel, editorNode: props.editorNode,
    readOnly: props.readOnly, dispatch, updateShot,
    showNotice: props.showNotice });
  const applyMaterial = (node: CanvasNode) => {
    if (!sel || props.readOnly) return;
    if (node.kind === "audio") {
      props.onUpdateNodeData(node, { sourceShotId: String(sel.shot.id) });
      props.showNotice(`音频「${node.title}」已连到片段 ${sel.index + 1}`);
    } else if (node.kind === "text") {
      updateShot(sel.shot, { subtitleText: node.title });
      props.showNotice("文本已设为该片段字幕");
    } else if (node.kind === "shot") {
      props.showNotice("分镜素材已在时间线上，拖动片段排序");
    } else {
      props.showNotice("图片留在画布资产区，不进剪辑");
    }
  };
  const splitAtPlayhead = () => {
    if (!sel || props.readOnly) return;
    props.onStudioAction("split", sel.shot,
      clampRange(sel.dur, pb.time - sel.start, sel.dur));
  };
  const onAspect = (k: AspectKey) => {
    if (props.editorNode && !props.readOnly)
      props.onUpdateNodeData(props.editorNode, { projectAspect: k });
    else props.showNotice(`画幅 ${k}（只读，未保存）`);
  };
  const dragDivider = (axis: "poolW" | "inspectorW" |
    "timelineH", e: React.PointerEvent) => {
    e.preventDefault();
    const start = e.clientX; const startY = e.clientY;
    const base = layout[axis];
    const move = (ev: PointerEvent) => {
      const delta = axis === "timelineH"
        ? startY - ev.clientY
        : axis === "poolW" ? ev.clientX - start
          : start - ev.clientX;
      setLayout({ ...layout, [axis]: base + delta });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const panelSwitcher = (slot: "left" | "right" | "center",
    current: PanelContent) => (
    <span className="relative shrink-0">
      <IconButton size={28} aria-label="切换面板内容"
        data-tooltip-text="切换面板内容"
        aria-expanded={menu === slot}
        onClick={() => setMenu(menu === slot ? "" : slot)}>
        <LayoutGrid size={ICON_SIZE.xs} /></IconButton>
      {menu === slot && (
        <MenuPanel className="absolute right-0 top-full z-menu">
          {PANEL_META.map(([key, label, Icon]) => (
            <MenuItem key={key}
              aria-label={`面板显示 ${label}`}
              onClick={() => {
                setMenu("");
                if (slot === "center") setCenter(key);
                else setLayout(switchPanel(layout, slot, key));
              }}>
              <Icon size={ICON_SIZE.xs} /> {label}
              {current === key && <Check size={ICON_SIZE.xs} />}
            </MenuItem>
          ))}
        </MenuPanel>
      )}
    </span>
  );
  const scriptPanel = (
    <ScriptPanel clips={clips} readOnly={props.readOnly}
      onUpdateShotData={updateShot} />
  );
  const keyframePanel = (
    <KeyframePanel sel={sel} readOnly={props.readOnly}
      onUpdateShotData={updateShot} />
  );
  const poolPanel = (
    <MediaPool nodes={props.nodes} sel={sel} clips={clips}
      readOnly={props.readOnly}
      onPreviewNode={setPreviewNode}
      onApply={applyMaterial}
      onPickClip={(id, start) => pickClip(id, start, "video")}
      onUpdateShotData={updateShot}
      onTryAnim={setTryAnim} />
  );
  const inspectorPanel = (
    <EditorInspector sel={sel} selType={selType}
      onSelType={setSelType} readOnly={props.readOnly}
      time={Math.round(pb.time * 10) / 10}
      onUpdateShotData={updateShot}
      onStudioAction={props.onStudioAction}
      onDeleteClip={props.tools.onDeleteClip}
      onOpenTools={() => setShowTools(true)}
      onSpeech={(k) => void onSpeech(k)} />
  );
  const previewPanel = (
    <ProgramMonitor sel={sel} previewNode={previewNode}
      aspect={aspect} fit={fit} onFit={setFit}
      onAspect={onAspect} safe={safe}
      onSafe={() => setSafe(!safe)}
      playing={pb.playing} time={pb.time} total={total}
      onToggle={() => { setPreviewNode(null); pb.toggle(); }}
      onSeek={seek} volume={volume} onVolume={setVolume}
      videoRef={pb.videoRef} readOnly={props.readOnly}
      proxy={proxy} onProxy={setProxy} tryAnim={tryAnim}
      onFullscreen={() => {
        void requestFullscreenCompat(rootRef.current).then((ok) => {
          if (!ok) props.showNotice("当前环境不支持全屏");
        });
      }} />
  );
  const timelineEl = (height?: number) => (
    <EditorTimeline clips={clips} nodes={props.nodes} total={total}
        time={pb.time} selId={sel?.shot.id ?? null} selType={selType}
        readOnly={props.readOnly} px={px} onPx={setPx}
        snap={snap} onSnap={() => setSnap(!snap)}
        link={link} onLink={() => setLink(!link)}
        onSeek={seek} onPick={pickClip}
        onReorder={(ordered) => {
          const moved = ordered.find((s, i) =>
            props.shots[i]?.id !== s.id);
          if (moved && dispatch({ type: "move",
            clipId: moved.id,
            toIndex: ordered.findIndex((s) => s.id === moved.id) }))
            return;
          props.onReorder(ordered);
        }}
        shots={props.shots}
        onUpdateShotData={updateShot}
        onBatchShotData={props.onBatchShotData}
        onSplit={splitAtPlayhead}
        onDeleteClip={props.tools.onDeleteClip}
        onDropNode={(id) => {
          const node = props.nodes.find((n) => n.id === id);
          if (node) applyMaterial(node);
        }}
        onTransition={(c) => pickClip(c.shot.id, c.start, "trans")}
        canUndo={props.canUndo} canRedo={props.canRedo}
        onUndo={props.onUndo} onRedo={props.onRedo}
        onAddClip={props.tools.onAddShot}
        height={height} />
  );
  const contentOf = (c: PanelContent) =>
    c === "pool" ? poolPanel : c === "inspector" ? inspectorPanel
      : c === "script" ? scriptPanel
        : c === "keyframe" ? keyframePanel
          : c === "timeline" ? timelineEl() : previewPanel;
  const asideCls = (side: "mat" | "props") =>
    `${drawer === side
      ? `absolute inset-y-0 ${side === "mat" ? "left-0" : "right-0"} z-panel flex w-72 bg-surface shadow-lg`
      : "hidden"} min-h-0 min-w-0 flex-col overflow-hidden ` +
    ((side === "mat" ? layout.poolCollapsed
      : layout.inspectorCollapsed)
      ? "md:hidden " : "md:flex md:shrink-0 ");
  return (
    <div ref={rootRef} role="dialog" aria-modal="true" tabIndex={-1}
      aria-label="独立剪辑工作区"
      className="fixed inset-0 z-dialog flex flex-col overflow-hidden bg-bg text-text">
      <header className="flex min-h-11 shrink-0 items-center gap-1 overflow-hidden border-b border-border bg-surface px-2 py-1">
        <IconButton size={44} aria-label="返回画布（保留位置与选中）"
          data-tooltip-text="返回画布" onClick={props.onClose}>
          <ArrowLeft size={ICON_SIZE.md} /></IconButton>
        <Film size={ICON_SIZE.sm} className="u-ic-ac" />
        <span className="u-mf truncate text-label font-medium"
          data-i18n-ignore
          title={`${props.boardName || "剪辑"} · ${clips.length} 镜`}>
          {props.boardName || "剪辑"} · {clips.length} · {fmt(total)}
          {" "}· {aspect.key}
        </span>
        <span aria-label="保存状态" data-tooltip-text={
          props.mutating ? "保存中" : "已保存"}
          className={`h-2 w-2 shrink-0 rounded-full ${props.mutating ? "bg-warning" : "bg-success"}`} />
        <span className="relative shrink-0">
          <IconButton size={36} aria-label="布局"
            data-tooltip-text="布局" aria-expanded={menu === "layout"}
            onClick={() =>
              setMenu(menu === "layout" ? "" : "layout")}>
            <LayoutGrid size={ICON_SIZE.sm} /></IconButton>
          {menu === "layout" && (
            <MenuPanel className="absolute right-0 top-full z-menu">
              {PRESETS.map(([key, label]) => (
                <MenuItem key={key} aria-label={label}
                  onClick={() => {
                    setLayout(presetLayout(key));
                    setCenter("preview");
                    setMenu("");
                  }}>
                  <LayoutGrid size={ICON_SIZE.xs} /> {label}
                  {layout.preset === key &&
                    <Check size={ICON_SIZE.xs} />}
                </MenuItem>
              ))}
              <MenuItem aria-label="恢复默认布局"
                onClick={() => {
                  setLayout({ ...DEFAULT_LAYOUT });
                  setCenter("preview");
                  setMenu("");
                }}>
                <RotateCcw size={ICON_SIZE.xs} /> 恢复默认布局
              </MenuItem>
            </MenuPanel>
          )}
        </span>
        <IconButton size={36} className="hidden md:inline-flex"
          aria-label={layout.poolCollapsed
            ? "展开素材区" : "折叠素材区"}
          data-tooltip-text={layout.poolCollapsed
            ? "展开素材区" : "折叠素材区"}
          aria-pressed={layout.poolCollapsed}
          onClick={() => setLayout({ ...layout,
            poolCollapsed: !layout.poolCollapsed })}>
          <PanelLeft size={ICON_SIZE.sm} /></IconButton>
        <IconButton size={36} className="hidden md:inline-flex"
          aria-label={layout.inspectorCollapsed
            ? "展开属性区" : "折叠属性区"}
          data-tooltip-text={layout.inspectorCollapsed
            ? "展开属性区" : "折叠属性区"}
          aria-pressed={layout.inspectorCollapsed}
          onClick={() => setLayout({ ...layout,
            inspectorCollapsed: !layout.inspectorCollapsed })}>
          <PanelRight size={ICON_SIZE.sm} /></IconButton>
        <IconButton size={36} aria-label="打开 AI 助手剪辑模式"
          data-tooltip-text="AI 剪辑" onClick={() => setAiOpen(true)}>
          <Sparkles size={ICON_SIZE.sm} /></IconButton>
        <IconButton size={36} filled
          aria-label="导出：先预检逐镜来源"
          data-tooltip-text="导出" onClick={props.onExport}>
          <Download size={ICON_SIZE.sm} /></IconButton>
      </header>
      <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <aside aria-label="素材区" className={asideCls("mat")}
          style={{ width: layout.poolW }}>
          <div className="hidden shrink-0 items-center justify-end px-1 pt-1 md:flex">
            {panelSwitcher("left", layout.left)}
          </div>
          {drawer === "mat" ? poolPanel : contentOf(layout.left)}
        </aside>
        <span role="separator" aria-label="拖动调整素材区宽度"
          aria-orientation="vertical" tabIndex={0}
          className="hidden w-1.5 shrink-0 cursor-col-resize bg-border md:block"
          onPointerDown={(e) => dragDivider("poolW", e)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight")
              setLayout({ ...layout, poolW: layout.poolW +
                (e.key === "ArrowRight" ? 8 : -8) });
          }} />
        <div className="flex min-h-0 min-w-0 u-mf flex-col overflow-hidden">
          <div className="hidden shrink-0 items-center justify-end px-1 pt-1 md:flex">
            {panelSwitcher("center", center)}
          </div>
          {contentOf(center)}
          <span className="flex gap-1 px-2 pb-1 md:hidden">
            <IconButton size={44} active={drawer === "mat"}
              aria-pressed={drawer === "mat"} aria-label="素材抽屉"
              data-tooltip-text="素材"
              onClick={() => setDrawer(drawer === "mat" ? "" : "mat")}>
              <Film size={ICON_SIZE.md} /></IconButton>
            <IconButton size={44} active={drawer === "props"}
              aria-pressed={drawer === "props"} aria-label="属性抽屉"
              data-tooltip-text="属性"
              onClick={() =>
                setDrawer(drawer === "props" ? "" : "props")}>
              <LayoutGrid size={ICON_SIZE.md} /></IconButton>
          </span>
        </div>
        <span role="separator" aria-label="拖动调整属性区宽度"
          aria-orientation="vertical" tabIndex={0}
          className="hidden w-1.5 shrink-0 cursor-col-resize bg-border md:block"
          onPointerDown={(e) => dragDivider("inspectorW", e)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight")
              setLayout({ ...layout, inspectorW: layout.inspectorW +
                (e.key === "ArrowLeft" ? 8 : -8) });
          }} />
        <aside aria-label="属性区" className={asideCls("props")}
          style={{ width: layout.inspectorW }}>
          <div className="hidden shrink-0 items-center justify-end px-1 pt-1 md:flex">
            {panelSwitcher("right", layout.right)}
          </div>
          {drawer === "props" ? inspectorPanel
            : contentOf(layout.right)}
        </aside>
      </div>
      <span role="separator" aria-label="拖动调整时间线高度"
        aria-orientation="horizontal" tabIndex={0}
        className="hidden h-1.5 shrink-0 cursor-row-resize bg-border md:block"
        onPointerDown={(e) => dragDivider("timelineH", e)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowDown")
            setLayout({ ...layout, timelineH: layout.timelineH +
              (e.key === "ArrowUp" ? 8 : -8) });
        }} />
      {timelineEl(layout.timelineH)}
      {aiOpen && (
        <AiEditDialog text={aiText} busy={aiBusy} error={aiError}
          onText={setAiText} onClose={() => setAiOpen(false)}
          onRun={() => void runAiEdit()}
          onOpenAi={() => { setAiOpen(false); props.onOpenAi(); }} />
      )}
      {showTools && (
        <EditorToolsDialog shots={props.shots} nodes={props.nodes}
          edges={props.edges} boardName={props.boardName}
          selectedId={props.selectedId} readOnly={props.readOnly}
          tools={props.tools} onSelect={props.onSelect}
          onUpdateShotData={updateShot}
          onExportFilm={props.onExport}
          showNotice={props.showNotice}
          onClose={() => setShowTools(false)} />
      )}
    </div>
  );
}
