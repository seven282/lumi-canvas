// Independent editing workspace (full-screen, five fixed
// zones): top bar | media pool | program monitor | inspector |
// full-width timeline. Side panels are narrow and collapsible,
// the monitor fills the middle, the timeline keeps a fixed
// height; every zone closes with min-h/min-w-0 + overflow
// hidden so no zone can spill over another. Layout logic only
// (pool / monitor / inspector / timeline separation, as in
// open-source editors); original implementation, no foreign
// code/UI/copy. Components live in components/editor/.
import {
  ArrowLeft, Film, PanelLeft, PanelRight, Redo2, Sparkles, Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePlayback } from "../../hooks/usePlayback";
import {
  deriveProjectAspect, snapPoints, snapTime, type AspectKey,
} from "../../lib/editor-model";
import { clampRange, editorClips, type StudioAction }
  from "../../lib/studio";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasEdge, CanvasNode, StringMap }
  from "../../lib/types";
import { EditorInspector } from "../editor/EditorInspector";
import { EditorTimeline } from "../editor/EditorTimeline";
import { EditorToolsDialog } from "../editor/EditorToolsDialog";
import { MediaPool } from "../editor/MediaPool";
import { ProgramMonitor } from "../editor/ProgramMonitor";
import {
  fmt, type EditorTools, type FitMode, type SelType,
} from "../editor/shared";
import { Button, IconButton, ToggleChip } from "../ui/Button";
import { useDialogKeyboard } from "../ui/Dialog";

export function EditorWorkspace(props: {
  shots: CanvasNode[]; nodes: CanvasNode[]; edges: CanvasEdge[];
  boardName: string; editorNode: CanvasNode | null;
  selectedId: number | null; readOnly: boolean; mutating: boolean;
  canUndo: boolean; canRedo: boolean;
  onUndo: () => void; onRedo: () => void; onClose: () => void;
  onSelect: (id: number) => void;
  onReorder: (ordered: CanvasNode[]) => void;
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
  onUpdateNodeData: (node: CanvasNode, patch: StringMap) => void;
  onBatchShotData: (u: { shot: CanvasNode; patch: StringMap }[]) => void;
  onStudioAction: (a: StudioAction, shot?: CanvasNode,
    range?: [number, number]) => void;
  onExport: () => void; onOpenAi: () => void; aiOpen?: boolean;
  showNotice: (msg: string) => void;
  tools: EditorTools;
}) {
  const clips = useMemo(() => editorClips(props.shots, props.nodes),
    [props.shots, props.nodes]);
  const total = clips.reduce((s, c) => s + c.dur, 0);
  const [selType, setSelType] = useState<SelType>("video");
  const [drawer, setDrawer] = useState<"" | "mat" | "props">("");
  const [collapsed, setCollapsed] = useState({ mat: false, props: false });
  const [px, setPx] = useState(56);
  const [snap, setSnap] = useState(true);
  const [link, setLink] = useState(true);
  const [safe, setSafe] = useState(false);
  const [fit, setFit] = useState<FitMode>("contain");
  const [volume, setVolume] = useState(0.8);
  const [showTools, setShowTools] = useState(false);
  const [previewNode, setPreviewNode] = useState<CanvasNode | null>(null);
  // AI sheet lives outside this dialog: pause the trap while
  // it is open so Tab is not pulled back into the editor.
  const rootRef = useDialogKeyboard(props.onClose,
    { enabled: !props.aiOpen, skipRestoreWhenDisabled: true });
  const sel = clips.find((c) => c.shot.id === props.selectedId) ??
    clips[0] ?? null;
  const aspect = useMemo(() => deriveProjectAspect(
    props.editorNode?.data ?? null, props.shots, props.nodes),
    [props.editorNode, props.shots, props.nodes]);
  // Persist the derived aspect on the editor card once, so the
  // project frame is stable even if shots change later.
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
  const applyMaterial = (node: CanvasNode) => {
    if (!sel || props.readOnly) return;
    if (node.kind === "audio") {
      props.onUpdateNodeData(node, { sourceShotId: String(sel.shot.id) });
      props.showNotice(`音频「${node.title}」已连到片段 ${sel.index + 1}`);
    } else if (node.kind === "text") {
      props.onUpdateShotData(sel.shot, { subtitleText: node.title });
      props.showNotice("文本已设为该片段字幕");
    } else if (node.kind === "shot") {
      props.showNotice("分镜素材已在时间线上，拖动片段排序");
    } else {
      // Images stay in the canvas asset area: never applied
      // into the editor, never backfilled as a clip/final.
      props.showNotice("图片留在画布资产区，不进剪辑");
    }
  };
  const linkedUpdate = (shot: CanvasNode, patch: StringMap) => {
    if (link && patch.duration) {
      const dur = Number.parseFloat(patch.duration) || 0;
      const end = Number(shot.data.subtitleEndSec);
      if (end > dur) patch = { ...patch, subtitleEndSec: String(dur) };
    }
    props.onUpdateShotData(shot, patch);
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
  const asideCls = (side: "mat" | "props") =>
    `${drawer === side
      ? `absolute inset-y-0 ${side === "mat" ? "left-0" : "right-0"} z-panel flex w-72 max-w-[85vw] bg-surface shadow-lg`
      : "hidden"} min-h-0 min-w-0 flex-col overflow-hidden ` +
    (collapsed[side] ? "md:hidden " : "md:flex md:shrink-0 ") +
    (side === "mat" ? "border-r border-border md:w-52"
      : "border-l border-border md:w-60");
  return (
    <div ref={rootRef} role="dialog" aria-modal="true" tabIndex={-1} aria-label="独立剪辑工作区"
      className="fixed inset-0 z-dialog flex flex-col overflow-hidden bg-bg text-text">
      <header className="flex min-h-11 shrink-0 items-center gap-1.5 overflow-hidden border-b border-border px-2 py-1">
        <IconButton size={44} aria-label="返回画布（保留位置与选中）"
          onClick={props.onClose}>
          <ArrowLeft size={ICON_SIZE.md} /></IconButton>
        <Film size={ICON_SIZE.sm} className="u-ic-ac" />
        <span className="u-mf truncate text-label font-medium" title={`${props.boardName || "剪辑"} · ${clips.length} 镜`}>
          {props.boardName || "剪辑"} · {clips.length} 镜 · {fmt(total)}
          {" "}· {aspect.key}
        </span>
        <span className="hidden u-xs-dim sm:inline"
          aria-label="保存状态">
          {props.mutating ? "保存中…" : "已保存"}</span>
        <IconButton size={44} aria-label="撤销"
          disabled={!props.canUndo} onClick={props.onUndo}>
          <Undo2 size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44} aria-label="重做"
          disabled={!props.canRedo} onClick={props.onRedo}>
          <Redo2 size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44} className="hidden md:inline-flex"
          aria-label={collapsed.mat ? "展开素材区" : "折叠素材区"}
          aria-pressed={collapsed.mat}
          onClick={() => setCollapsed(
            { ...collapsed, mat: !collapsed.mat })}>
          <PanelLeft size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44} className="hidden md:inline-flex"
          aria-label={collapsed.props ? "展开属性区" : "折叠属性区"}
          aria-pressed={collapsed.props}
          onClick={() => setCollapsed(
            { ...collapsed, props: !collapsed.props })}>
          <PanelRight size={ICON_SIZE.md} /></IconButton>
        <Button size="sm" variant="ghost"
          aria-label="打开 AI 助手剪辑模式" onClick={props.onOpenAi}>
          <Sparkles size={ICON_SIZE.xs} /> AI 助手</Button>
        <Button size="sm" variant="primary"
          aria-label="导出：先预检逐镜来源" onClick={props.onExport}>
          导出</Button>
      </header>
      <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <aside aria-label="素材区" className={asideCls("mat")}>
          <MediaPool nodes={props.nodes} sel={sel} clips={clips}
            readOnly={props.readOnly}
            onPreviewNode={setPreviewNode}
            onApply={applyMaterial}
            onPickClip={(id, start) => pickClip(id, start, "video")}
            onUpdateShotData={props.onUpdateShotData} />
        </aside>
        <div className="flex min-h-0 min-w-0 u-mf flex-col overflow-hidden">
          <ProgramMonitor sel={sel} previewNode={previewNode}
            aspect={aspect} fit={fit} onFit={setFit}
            onAspect={onAspect} safe={safe}
            onSafe={() => setSafe(!safe)}
            playing={pb.playing} time={pb.time} total={total}
            onToggle={() => { setPreviewNode(null); pb.toggle(); }}
            onSeek={seek} volume={volume} onVolume={setVolume}
            videoRef={pb.videoRef} readOnly={props.readOnly}
            onFullscreen={() => {
              const el = rootRef.current;
              if (el?.requestFullscreen)
                void el.requestFullscreen().catch(() =>
                  props.showNotice("当前环境不支持全屏"));
              else props.showNotice("当前环境不支持全屏");
            }} />
          <span className="flex gap-1 px-2 pb-1 md:hidden">
            <ToggleChip size="sm" active={drawer === "mat"}
              aria-pressed={drawer === "mat"} aria-label="素材抽屉"
              onClick={() => setDrawer(drawer === "mat" ? "" : "mat")}>
              素材</ToggleChip>
            <ToggleChip size="sm" active={drawer === "props"}
              aria-pressed={drawer === "props"} aria-label="属性抽屉"
              onClick={() =>
                setDrawer(drawer === "props" ? "" : "props")}>
              属性</ToggleChip>
          </span>
        </div>
        <aside aria-label="属性区" className={asideCls("props")}>
          <EditorInspector sel={sel} selType={selType}
            onSelType={setSelType} readOnly={props.readOnly}
            time={Math.round(pb.time * 10) / 10}
            onUpdateShotData={props.onUpdateShotData}
            onStudioAction={props.onStudioAction}
            onDeleteClip={props.tools.onDeleteClip}
            onOpenTools={() => setShowTools(true)} />
        </aside>
      </div>
      <EditorTimeline clips={clips} nodes={props.nodes} total={total}
        time={pb.time} selId={sel?.shot.id ?? null} selType={selType}
        readOnly={props.readOnly} px={px} onPx={setPx}
        snap={snap} onSnap={() => setSnap(!snap)}
        link={link} onLink={() => setLink(!link)}
        onSeek={seek} onPick={pickClip}
        onReorder={props.onReorder} shots={props.shots}
        onUpdateShotData={linkedUpdate}
        onBatchShotData={props.onBatchShotData}
        onSplit={splitAtPlayhead}
        onDeleteClip={props.tools.onDeleteClip}
        onDropNode={(id) => {
          const node = props.nodes.find((n) => n.id === id);
          if (node) applyMaterial(node);
        }}
        onTransition={(c) => pickClip(c.shot.id, c.start, "trans")} />
      {showTools && (
        <EditorToolsDialog shots={props.shots} nodes={props.nodes}
          edges={props.edges} boardName={props.boardName}
          selectedId={props.selectedId} readOnly={props.readOnly}
          tools={props.tools} onSelect={props.onSelect}
          onUpdateShotData={props.onUpdateShotData}
          onExportFilm={props.onExport}
          showNotice={props.showNotice}
          onClose={() => setShowTools(false)} />
      )}
    </div>
  );
}
