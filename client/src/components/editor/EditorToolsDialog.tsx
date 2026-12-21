// Tools dialog (v1.6.81): the old embedded timeline panel's QC /
// music / subtitle / smooth / export capabilities, regrouped in
// one large dialog — no second timeline inside the editor.
import { Clapperboard, Plus } from "lucide-react";
import { useState } from "react";
import { clipSeconds } from "../../lib/primitives";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasEdge, CanvasNode, StringMap }
  from "../../lib/types";
import { suggestMusic } from "../../lib/music-suggest";
import { resolveShotMedia, summarizeShotMedia }
  from "../../lib/shot-media";
import { analyzeShotRhythm } from "../../lib/video-rhythm";
import { Button, ToggleChip } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { TextToFilmDialog } from "../panels/TextToFilmDialog";
import { TimelineCheck } from "../panels/TimelineCheck";
import { TimelineDeps } from "../panels/TimelineDeps";
import { TimelineDialogue } from "../panels/TimelineDialogue";
import { EmotionCurve, ExportNamingPicker }
  from "../panels/TimelineInsights";
import { TimelineShotControls } from "../panels/TimelineShotControls";
import { TimelineSmooth } from "../panels/TimelineSmooth";
import { TimelineVoice } from "../panels/TimelineVoice";
import type { EditorTools } from "./shared";

type Tab = "qc" | "subtitle" | "smooth" | "export";
export function EditorToolsDialog(props: {
  shots: CanvasNode[]; nodes: CanvasNode[]; edges: CanvasEdge[];
  boardName: string; selectedId: number | null; readOnly: boolean;
  tools: EditorTools;
  onSelect: (id: number) => void;
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
  onExportFilm: () => void;
  showNotice: (msg: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("qc");
  const [showFilm, setShowFilm] = useState(false);
  const durations = props.shots.map((s) => clipSeconds(s.data) || 3);
  const batch = (updates: { shot: CanvasNode; patch: StringMap }[]) =>
    props.tools.onBatchShotData(updates);
  const applyStyle = (key: string) => batch(props.shots.map((s) =>
    ({ shot: s, patch: { subtitleStyle: key } })));
  const applySize = (key: string) => batch(props.shots.map((s) =>
    ({ shot: s, patch: { subtitleSize: key } })));
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="质检配乐字幕工具" size="3xl" scroll maxHeight="92%">
        <DialogHeader title="质检 / 配乐 / 字幕工具"
          subtitle={(() => {
            const sum = summarizeShotMedia(
              props.shots.map((s) => resolveShotMedia(s)));
            return `${props.shots.length} 镜 · 真视频 ${sum.video}` +
              ` · 图片动画 ${sum.image}` +
              (sum.unresolved ? ` · 地址未解析 ${sum.unresolved}` : "") +
              (sum.missing ? ` · 缺失 ${sum.missing}` : "");
          })()}
          onClose={props.onClose} closeLabel="关闭工具" />
        <div className="mt-2 flex flex-wrap gap-1" role="group"
          aria-label="工具分类">
          {([["qc", "质检"], ["subtitle", "字幕"], ["smooth", "流畅"],
            ["export", "导出"]] as const).map(([k, label]) => (
            <ToggleChip key={k} size="sm" active={tab === k}
              aria-pressed={tab === k} aria-label={`工具分类 ${label}`}
              onClick={() => setTab(k)}>{label}</ToggleChip>
          ))}
        </div>
        {tab === "qc" && (<>
          {!props.readOnly && (
            <div className="flex flex-wrap gap-1.5 pt-2" role="group"
              aria-label="镜头生成">
              <Button variant="ghost" size="sm"
                aria-label="逐镜单独生成：已通过的跳过，只重出未检和需修复的镜"
                onClick={props.tools.onGenerateShots}>逐镜生成</Button>
              <Button variant="ghost" size="sm"
                aria-label="图生视频：用自己的视频模型逐镜生成"
                onClick={props.tools.onVideoGenShots}>图生视频</Button>
              <Button variant="ghost" size="sm"
                aria-label="图文成片：文案拆成镜头"
                onClick={() => setShowFilm(true)}>
                <Clapperboard size={ICON_SIZE.xs} /> 图文成片</Button>
              <Button variant="ghost" size="sm"
                aria-label="在时间线末尾新建镜头"
                onClick={props.tools.onAddShot}>
                <Plus size={ICON_SIZE.xs} /> 镜头</Button>
              <Button variant="ghost" size="sm"
                aria-label="预览播放时间线"
                onClick={props.tools.onPreview}>预览播放</Button>
            </div>
          )}
          {props.shots.length >= 2 && (() => {
            const rhythm = analyzeShotRhythm(durations);
            const music = suggestMusic(props.shots, durations);
            const empty = props.shots.filter(
              (s) => !(s.data.sound ?? "").trim());
            return (<>
              <p aria-label="镜头节奏分析"
                className="pt-2 text-xs leading-relaxed text-dim">
                节奏分析：平均 {rhythm.avgSec}s · 中位 {rhythm.medianSec}s
                {" "}· 最长第 {rhythm.longestIndex + 1} 镜 {rhythm.longestSec}s
                {" "}— {rhythm.verdict}</p>
              <div aria-label="配乐建议"
                className="flex flex-wrap items-center gap-2 pt-1 text-xs text-dim">
                <span>配乐建议：{music.mood} · {music.style} ·
                  {" "}{music.bpm} BPM · {music.instruments}
                  （{music.reason}）</span>
                {!props.readOnly && empty.length > 0 && (
                  <Button variant="ghost" size="sm" className="text-accent"
                    aria-label={`把配乐建议写入 ${empty.length} 个还没填音效配乐的镜头`}
                    onClick={() => props.tools.onApplyMusic(
                      empty, music.soundLine)}>
                    写入空缺镜（{empty.length}）</Button>
                )}
              </div>
            </>);
          })()}
          <EmotionCurve shots={props.shots}
            selectedId={props.selectedId}
            onSelect={(s) => props.onSelect(s.id)} />
          <TimelineDeps shots={props.shots} nodes={props.nodes}
            edges={props.edges}
            onSelect={(s) => props.onSelect(s.id)} />
          <TimelineCheck section="check" shots={props.shots}
            boardName={props.boardName} readOnly={props.readOnly}
            onSelect={(s) => props.onSelect(s.id)}
            onUpdateShotData={props.onUpdateShotData}
            showNotice={props.showNotice} />
          {!props.readOnly && props.shots.length > 0 && (
            <TimelineShotControls section="shot" shots={props.shots}
              selectedId={props.selectedId}
              onUpdateShotData={props.onUpdateShotData}
              onApplySubtitleStyle={applyStyle}
              onApplySubtitleSize={applySize}
              onBatchShotData={batch}
              showNotice={props.showNotice} />
          )}
        </>)}
        {tab === "subtitle" && (<>
          <p className="pt-2 text-xs text-dim">
            字幕按台词派生，非语音识别；可批量校对后导出 SRT / ASS。</p>
          <TimelineDialogue shots={props.shots} nodes={props.nodes}
            edges={props.edges} boardName={props.boardName}
            showNotice={props.showNotice} />
          <TimelineVoice shots={props.shots}
            boardName={props.boardName}
            showNotice={props.showNotice} />
          <TimelineCheck section="subtitle" shots={props.shots}
            boardName={props.boardName} readOnly={props.readOnly}
            onSelect={(s) => props.onSelect(s.id)}
            onUpdateShotData={props.onUpdateShotData}
            showNotice={props.showNotice} />
          {!props.readOnly && props.shots.length > 0 && (
            <TimelineShotControls section="subtitle"
              shots={props.shots} selectedId={props.selectedId}
              onUpdateShotData={props.onUpdateShotData}
              onApplySubtitleStyle={applyStyle}
              onApplySubtitleSize={applySize}
              onBatchShotData={batch}
              showNotice={props.showNotice} />
          )}
        </>)}
        {tab === "smooth" && props.shots.length > 0 && (
          <TimelineSmooth shots={props.shots}
            selectedId={props.selectedId} readOnly={props.readOnly}
            onUpdateShotData={props.onUpdateShotData}
            onBatchShotData={batch}
            showNotice={props.showNotice} />
        )}
        {tab === "export" && (<>
          <div className="flex flex-wrap gap-1.5 pt-2" role="group"
            aria-label="导出">
            <Button variant="primary" size="sm"
              aria-label="合并导出成片：先预检逐镜来源，再按所选模式导出"
              onClick={props.onExportFilm}>合并导出成片</Button>
            <Button variant="ghost" size="sm" aria-label="导出字幕 SRT"
              onClick={props.tools.onExportSrt}>字幕 SRT</Button>
            <Button variant="ghost" size="sm"
              aria-label="导出带样式字幕 ASS"
              onClick={props.tools.onExportAss}>字幕 ASS</Button>
            <Button variant="ghost" size="sm" aria-label="导出剪辑清单"
              onClick={props.tools.onExportEditList}>剪辑清单</Button>
            <Button variant="ghost" size="sm"
              aria-label="分镜批量导出 ZIP：分镜表、提示词包、说明和分镜图打包"
              onClick={props.tools.onExportStoryboardBatch}>
              分镜批量导出</Button>
          </div>
          <ExportNamingPicker boardName={props.boardName}
            showNotice={props.showNotice} />
        </>)}
      </DialogPanel>
      {showFilm && (
        <TextToFilmDialog nodes={props.nodes}
          existingShots={props.shots.length}
          onCreate={(segments) => {
            setShowFilm(false);
            props.tools.onCreateFilmShots(segments);
          }}
          onClose={() => setShowFilm(false)} />
      )}
    </DialogShell>
  );
}
