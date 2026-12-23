// Inspector: parameters follow the selected object — video /
// subtitle / audio / cut-point — slider + numeric input pairs,
// common actions grouped at the bottom. The tab row is pinned
// above the scroll body so it can never scroll/crop away.
// QC/music/subtitle tools live in the tools dialog.
import { memo } from "react";
import {
  Captions, RefreshCw, Replace, Scissors, Trash2, Volume2,
} from "lucide-react";
import {
  DEFAULT_SUBTITLE_COLOR, SUBTITLE_MIN_BOTTOM_PCT,
  subtitleBottomPct,
} from "../../lib/editor-model";
import { clampRange } from "../../lib/studio";
import { SUBTITLE_SIZES, SUBTITLE_STYLES }
  from "../../lib/timeline-keyframes";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button, ToggleChip } from "../ui/Button";
import { ScrollRow } from "../ui/ScrollRow";
import { ColorInput, Input, Select } from "../ui/Input";
import { Slider } from "../ui/Toggles";
import {
  TRANSITIONS, type EditorClip, type SelType, type StudioAction,
} from "./shared";

function Num(props: { label: string; value: number; min: number;
  max: number; step: number; disabled: boolean;
  onChange: (v: number) => void }) {
  return (
    <label className="flex min-h-8 items-center gap-1.5 u-xs-dim">
      <span className="w-16 shrink-0 truncate whitespace-nowrap"
        title={props.label}>{props.label}</span>
      <Slider dense label={props.label} min={props.min} max={props.max}
        step={props.step} value={props.value}
        disabled={props.disabled} onChange={props.onChange} />
      <Input variant="dense" aria-label={`${props.label}数值`} type="number"
        min={props.min} max={props.max} step={props.step}
        value={props.value} className="w-12 shrink-0 text-center tabular-nums"
        disabled={props.disabled}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)} />
    </label>
  );
}

function EditorInspectorInner(props: {
  sel: EditorClip | null; selType: SelType;
  onSelType: (t: SelType) => void; readOnly: boolean; time: number;
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
  onStudioAction: (a: StudioAction, shot?: CanvasNode,
    range?: [number, number]) => void;
  onDeleteClip: (shot: CanvasNode) => void;
  onOpenTools: () => void;
}) {
  const sel = props.sel;
  if (!sel)
    return <p className="p-3 u-xs-dim">
      先在画布建镜头卡，再回来剪辑。</p>;
  const d = sel.shot.data; const ro = props.readOnly;
  const patch = (p: StringMap) => props.onUpdateShotData(sel.shot, p);
  const num = (k: string, fallback: number) =>
    Number(d[k]) || fallback;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 px-2 pt-2">
        <ScrollRow label="属性类型" regionLabel="属性类型" role="group"
          arrows={false} contentClassName="items-center gap-1 [&>*]:shrink-0 [--scroll-fade-left:0px]">
          {([["video", "视频"], ["subtitle", "字幕"], ["audio", "音频"],
            ["trans", "转场"]] as const).map(([k, label]) => (
            <ToggleChip key={k} size="sm" active={props.selType === k}
              aria-pressed={props.selType === k}
              aria-label={`${label}属性`}
              onClick={() => props.onSelType(k)}>{label}</ToggleChip>
          ))}
        </ScrollRow>
        <p className="truncate pt-1.5 u-xs-dim" data-i18n-ignore
          title={`${sel.shot.title || "未命名"} · ${sel.dur} 秒`}>
          片段 {sel.index + 1} · {sel.shot.title || "未命名"} ·
          {" "}{sel.media.hasVideo ? sel.media.label
            : `缺失 · ${sel.media.label}`} · {sel.dur} 秒
          {sel.media.width > 0
            ? ` · ${sel.media.width}×${sel.media.height}` : ""}</p>
      </div>
      <div className="scroll-fade-y flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 pb-2 pt-1 [&>*]:shrink-0">
      {props.selType === "video" && (<>
        <Num label="时长（秒）" value={sel.dur} min={0.5} max={60}
          step={0.1} disabled={ro}
          onChange={(v) => patch({ duration: `${Math.max(0.5, v)} 秒` })} />
        <Num label="入点（秒）" value={num("trimInSec", 0)} min={0}
          max={60} step={0.1} disabled={ro}
          onChange={(v) => patch({ trimInSec: String(v) })} />
        <Num label="出点（秒）"
          value={num("trimInSec", 0) + sel.dur} min={0.5} max={120}
          step={0.1} disabled={ro}
          onChange={(v) => patch({
            duration: `${Math.max(0.5, v - num("trimInSec", 0))} 秒` })} />
        <Num label="速度" value={num("clipSpeed", 1)} min={0.25} max={3}
          step={0.05} disabled={ro}
          onChange={(v) => patch({ clipSpeed: String(v) })} />
        <Num label="画面缩放" value={num("frameScale", 1)} min={0.5}
          max={2} step={0.05} disabled={ro}
          onChange={(v) => patch({ frameScale: String(v) })} />
        <Num label="位置 X%" value={num("frameX", 0)} min={-50} max={50}
          step={1} disabled={ro}
          onChange={(v) => patch({ frameX: String(v) })} />
        <Num label="位置 Y%" value={num("frameY", 0)} min={-50} max={50}
          step={1} disabled={ro}
          onChange={(v) => patch({ frameY: String(v) })} />
        <div className="grid grid-cols-2 gap-1">
          {([["reshoot", "片段重拍", RefreshCw],
            ["replace", "换素材", Replace],
            ["split", "播放头分割", Scissors]] as const)
            .map(([a, label, Icon]) => (
              <Button key={a} size="sm" variant="ghost" disabled={ro}
                aria-label={`${label}：片段 ${sel.index + 1}`}
                onClick={() => props.onStudioAction(a, sel.shot,
                  a === "split"
                    ? clampRange(sel.dur, props.time - sel.start, sel.dur)
                    : undefined)}>
                <Icon size={ICON_SIZE.xs} /> {label}</Button>
            ))}
          <Button size="sm" variant="ghost" disabled={ro}
            aria-label="把当前镜设为参考，不进时间线"
            onClick={() => patch({ shotRole: "reference" })}>
            设为参考</Button>
        </div>
      </>)}
      {props.selType === "subtitle" && (<>
        <Input aria-label="字幕文本" value={sel.subtitle} disabled={ro}
          placeholder="字幕文本"
          onChange={(e) => patch({ subtitleText: e.target.value })} />
        <Num label="字号" value={num("subtitleFontPx", 13)} min={10}
          max={32} step={1} disabled={ro}
          onChange={(v) => patch({ subtitleFontPx: String(v) })} />
        <label className="u-row2 u-xs-dim">
          颜色
          <ColorInput aria-label="字幕颜色"
            value={d.subtitleColor || DEFAULT_SUBTITLE_COLOR} disabled={ro}
            onChange={(e) => patch({ subtitleColor: e.target.value })} />
        </label>
        <Num label="描边" value={num("subtitleOutline", 2)} min={0}
          max={6} step={0.5} disabled={ro}
          onChange={(v) => patch({ subtitleOutline: String(v) })} />
        <Num label="底部位置%" value={subtitleBottomPct(d)}
          min={SUBTITLE_MIN_BOTTOM_PCT} max={60} step={1} disabled={ro}
          onChange={(v) => patch({ subtitleBottomPct: String(v) })} />
        <Num label="出现（秒）" value={num("subtitleStartSec", 0.2)}
          min={0} max={sel.dur} step={0.1} disabled={ro}
          onChange={(v) => patch({ subtitleStartSec: String(v) })} />
        <Num label="消失（秒）" value={num("subtitleEndSec", sel.dur)}
          min={0.1} max={sel.dur + 5} step={0.1} disabled={ro}
          onChange={(v) => patch({ subtitleEndSec: String(v) })} />
        <label className="u-row2 u-xs-dim">
          样式
          <Select aria-label="字幕样式" disabled={ro}
            value={d.subtitleStyle || "classic"}
            onChange={(e) => patch({ subtitleStyle: e.target.value })}>
            {SUBTITLE_STYLES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>))}
          </Select>
          <Select aria-label="字幕字号档" disabled={ro}
            value={d.subtitleSize || "standard"}
            onChange={(e) => patch({ subtitleSize: e.target.value })}>
            {SUBTITLE_SIZES.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>))}
          </Select>
        </label>
        <div className="grid grid-cols-2 gap-1">
          <Button size="sm" variant="ghost" disabled={ro}
            aria-label="智能字幕：按台词生成带时间字幕（非语音识别）"
            onClick={() => props.onStudioAction("smart-subtitles")}>
            <Captions size={ICON_SIZE.xs} /> 智能字幕</Button>
          <Button size="sm" variant="ghost" disabled={ro}
            aria-label="字幕样式一次应用全片"
            onClick={() => props.onStudioAction("subtitle-style")}>
            样式应用全部</Button>
          <Button size="sm" variant="ghost" disabled={ro}
            aria-label="清空本镜字幕后按台词重识别（非语音识别）"
            onClick={() => {
              patch({ subtitleText: "", subtitleOff: "" });
              props.onStudioAction("smart-subtitles", sel.shot);
            }}>清空重识别</Button>
        </div>
      </>)}
      {props.selType === "audio" && (<>
        <p className="u-xs-dim">{sel.audio || "未连音频"}</p>
        <Num label="音量" value={num("audioVolume", 0.8)} min={0} max={1}
          step={0.05} disabled={ro}
          onChange={(v) => patch({ audioVolume: String(v) })} />
        <Num label="淡入（秒）" value={num("audioFadeInSec", 0)} min={0}
          max={5} step={0.1} disabled={ro}
          onChange={(v) => patch({ audioFadeInSec: String(v) })} />
        <Num label="淡出（秒）" value={num("audioFadeOutSec", 0)} min={0}
          max={5} step={0.1} disabled={ro}
          onChange={(v) => patch({ audioFadeOutSec: String(v) })} />
        <ToggleChip size="sm" active={d.audioMuted === "1"}
          aria-pressed={d.audioMuted === "1"} aria-label="片段静音"
          disabled={ro}
          onClick={() => patch({
            audioMuted: d.audioMuted === "1" ? "" : "1" })}>
          静音</ToggleChip>
        <Button size="sm" variant="ghost" disabled={ro}
          aria-label={`分离音频：片段 ${sel.index + 1} 的音频拆成音频卡（非人声伴奏分离）`}
          onClick={() => props.onStudioAction("separate-audio", sel.shot)}>
          <Volume2 size={ICON_SIZE.xs} /> 分离音频卡（非人声分离）</Button>
      </>)}
      {props.selType === "trans" && (<>
        <p className="u-xs-dim">
          切点转场（片段 {sel.index + 1} 前），默认硬切。</p>
        <div className="flex flex-wrap gap-1" role="group"
          aria-label="转场类型">
          {TRANSITIONS.map((v) => (
            <ToggleChip key={v || "cut"} size="sm"
              active={(d.transitionIn ?? "") === v}
              aria-pressed={(d.transitionIn ?? "") === v}
              aria-label={`转场类型 ${v || "硬切"}`} disabled={ro}
              onClick={() => patch({ transitionIn: v })}>
              {v || "硬切"}</ToggleChip>
          ))}
        </div>
        <Num label="转场时长" value={num("transitionDurSec", 0.45)}
          min={0.1} max={2} step={0.05} disabled={ro}
          onChange={(v) => patch({ transitionDurSec: String(v) })} />
        <label className="u-row2 u-xs-dim">
          方向
          <Select aria-label="转场方向" disabled={ro}
            value={d.transitionDir || "center"}
            onChange={(e) => patch({ transitionDir: e.target.value })}>
            <option value="center">居中切点</option>
            <option value="start">始于切点</option>
            <option value="end">终于切点</option>
          </Select>
        </label>
        <label className="u-row2 u-xs-dim">
          缓动
          <Select aria-label="转场缓动" disabled={ro}
            value={d.transitionEase || "ease"}
            onChange={(e) => patch({ transitionEase: e.target.value })}>
            <option value="ease">缓入缓出</option>
            <option value="linear">线性</option>
            <option value="ease-in">缓入</option>
            <option value="ease-out">缓出</option>
          </Select>
        </label>
      </>)}
      <div className="mt-auto grid grid-cols-2 gap-1 border-t border-border pt-2">
        <Button size="sm" variant="ghost" aria-label="打开质检配乐字幕工具"
          onClick={props.onOpenTools}>质检配乐</Button>
        <Button size="sm" variant="dangerSoft" disabled={ro}
          aria-label={`波纹删除片段 ${sel.index + 1}`}
          onClick={() => props.onDeleteClip(sel.shot)}>
          <Trash2 size={ICON_SIZE.xs} /> 波纹删除</Button>
      </div>
      </div>
    </div>
  );
}

// Review17 #572: skip playback-frame re-renders; time is
// quantized to 0.1s by the workspace (keyframe offset only).
export const EditorInspector = memo(EditorInspectorInner, (a, b) =>
  a.sel === b.sel && a.selType === b.selType &&
  a.readOnly === b.readOnly && a.time === b.time);
