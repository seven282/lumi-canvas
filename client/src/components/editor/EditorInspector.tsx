// Inspector (v1.7.7 icon chrome): icon tabs follow the
// selected object (clip / subtitle / audio / transition),
// collapsible icon-headed groups, rows are icon + slider +
// value + unit + reset. Dropdowns keep text; numbers stay.
import type { UpdateShotDataFn, NodeFn } from "../../lib/app-shared";
import { memo, useState, type ReactNode } from "react";
import {
  Blend, Captions, ChevronDown, Clapperboard, Diamond,
  Gauge, Mic, MoveHorizontal, MoveVertical, Music,
  RefreshCw, Replace, RotateCcw, Scaling, Scissors,
  Timer, Trash2, Type, Volume2, Wrench,
} from "lucide-react";
import {
  DEFAULT_SUBTITLE_COLOR, SUBTITLE_MIN_BOTTOM_PCT,
  subtitleBottomPct,
} from "../../lib/editor-model";
import {
  parsePropKeyframes, parseSpeedKeyframes,
  removePropKeyframe, serializeSpeedKeyframes, SPEED_PRESETS,
  upsertPropKeyframe, IDENTITY_KF,
} from "../../lib/keyframe-motion";
import { clampRange } from "../../lib/studio";
import { SUBTITLE_SIZES, SUBTITLE_STYLES }
  from "../../lib/timeline-keyframes";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode, StringMap } from "../../lib/types";
import { IconButton, Pressable, ToggleChip } from "../ui/Button";
import { ColorInput, Input, Select } from "../ui/Input";
import { Slider } from "../ui/Toggles";
import {
  TRANSITIONS, TYPE_CLS, type EditorClip, type SelType,
  type StudioAction,
} from "./shared";

function Num(props: { label: string; icon: ReactNode;
  value: number; min: number; max: number; step: number;
  unit?: string; fallback: number; disabled: boolean;
  onChange: (v: number) => void }) {
  return (
    <label className="flex items-center gap-1.5 u-xs-dim"
      data-tooltip-text={props.label}>
      <span className="flex w-5 shrink-0 u-cc" aria-hidden="true">
        {props.icon}</span>
      <Slider dense label={props.label} min={props.min}
        max={props.max} step={props.step} value={props.value}
        disabled={props.disabled} onChange={props.onChange} />
      <Input variant="dense" aria-label={`${props.label}数值`}
        type="number" min={props.min} max={props.max}
        step={props.step} value={props.value}
        className="w-12 shrink-0 text-center tabular-nums"
        disabled={props.disabled}
        onChange={(e) =>
          props.onChange(Number(e.target.value) || 0)} />
      <span className="w-4 shrink-0">{props.unit ?? ""}</span>
      <IconButton size={ICON_SIZE.xl} aria-label={`${props.label}重置`}
        data-tooltip-text={`${props.label}重置`}
        disabled={props.disabled ||
          props.value === props.fallback}
        onClick={() => props.onChange(props.fallback)}>
        <RotateCcw size={ICON_SIZE.badge} /></IconButton>
    </label>
  );
}

function Group(props: { label: string; icon: ReactNode;
  children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section className="rounded-lg bg-ed-well p-1.5">
      <Pressable type="button" aria-expanded={open}
        aria-label={props.label} data-tooltip-text={props.label}
        onClick={() => setOpen(!open)}
        className="flex min-h-7 w-full items-center gap-1.5 px-1 text-left text-dim">
        {props.icon}
        <ChevronDown size={ICON_SIZE.xs} aria-hidden="true"
          style={open ? undefined
            : { transform: "rotate(-90deg)" }} />
      </Pressable>
      {open && (
        <div className="flex flex-col gap-1 pt-1">
          {props.children}</div>
      )}
    </section>
  );
}

function EditorInspectorInner(props: {
  sel: EditorClip | null; selType: SelType;
  onSelType: (t: SelType) => void; readOnly: boolean; time: number;
  onUpdateShotData: UpdateShotDataFn;
  onStudioAction: (a: StudioAction, shot?: CanvasNode,
    range?: [number, number]) => void;
  onDeleteClip: NodeFn;
  onOpenTools: () => void;
  /** BYOK speech entry: "asr" auto-subtitles / "tts" voice. */
  onSpeech?: (kind: "asr" | "tts") => void;
}) {
  const sel = props.sel;
  if (!sel)
    return <p className="p-3 u-xs-dim">
      先在画布建镜头卡，再回来剪辑。</p>;
  const d = sel.shot.data; const ro = props.readOnly;
  const patch = (p: StringMap) => props.onUpdateShotData(sel.shot, p);
  const num = (k: string, fallback: number) =>
    Number(d[k]) || fallback;
  const ic = (Icon: typeof Timer) =>
    <Icon size={ICON_SIZE.xs} />;
  const speedFrames = parseSpeedKeyframes(d.speedKeyframes);
  const propFrames = parsePropKeyframes(d.propKeyframes);
  const playPct = sel.dur > 0
    ? Math.round(((props.time - sel.start) / sel.dur) * 100) : 0;
  const curvePts = (speedFrames.length
    ? speedFrames : [{ t: 0, speed: 1 }, { t: 100, speed: 1 }])
    .map((f) => `${f.t},${34 - (f.speed / 3) * 30}`).join(" ");
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface">
      <div className="shrink-0 px-2 pt-2">
        <div role="group" aria-label="属性类型"
          className="flex items-center gap-0.5">
          {([["video", "视频", Clapperboard],
            ["subtitle", "字幕", Captions],
            ["audio", "音频", Music],
            ["trans", "转场", Blend]] as const)
            .map(([k, label, Icon]) => (
              <IconButton key={k} size={36}
                active={props.selType === k}
                aria-pressed={props.selType === k}
                aria-label={`${label}属性`}
                data-tooltip-text={`${label}属性`}
                className={TYPE_CLS[k]}
                onClick={() => props.onSelType(k)}>
                <Icon size={ICON_SIZE.sm} /></IconButton>
            ))}
        </div>
        <p className="truncate pt-1.5 u-xs-dim" data-i18n-ignore
          title={`${sel.shot.title || "未命名"} · ${sel.dur} 秒`}>
          片段 {sel.index + 1} · {sel.shot.title || "未命名"} ·
          {" "}{sel.media.hasVideo ? sel.media.label
            : `缺失 · ${sel.media.label}`} · {sel.dur} 秒
          {sel.media.width > 0
            ? ` · ${sel.media.width}×${sel.media.height}` : ""}</p>
      </div>
      <div className="scroll-fade-y flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto px-2 pb-2 pt-1 u-kids0">
      {props.selType === "video" && (<>
        <Group label="时长与速度" icon={ic(Timer)}>
          <Num label="时长（秒）" icon={ic(Timer)} value={sel.dur}
            min={0.5} max={60} step={0.1} unit="s" fallback={3}
            disabled={ro}
            onChange={(v) =>
              patch({ duration: `${Math.max(0.5, v)} 秒` })} />
          <Num label="入点（秒）" icon={ic(Scissors)}
            value={num("trimInSec", 0)} min={0} max={60} step={0.1}
            unit="s" fallback={0} disabled={ro}
            onChange={(v) => patch({ trimInSec: String(v) })} />
          <Num label="出点（秒）" icon={ic(Scissors)}
            value={num("trimInSec", 0) + sel.dur} min={0.5}
            max={120} step={0.1} unit="s" fallback={sel.dur}
            disabled={ro}
            onChange={(v) => patch({
              duration:
                `${Math.max(0.5, v - num("trimInSec", 0))} 秒` })} />
          <Num label="速度" icon={ic(Gauge)}
            value={num("clipSpeed", 1)} min={0.25} max={3}
            step={0.05} unit="×" fallback={1} disabled={ro}
            onChange={(v) => patch({ clipSpeed: String(v) })} />
        </Group>
        <Group label="画面" icon={ic(Scaling)}>
          <Num label="画面缩放" icon={ic(Scaling)}
            value={num("frameScale", 1)} min={0.5} max={2}
            step={0.05} unit="×" fallback={1} disabled={ro}
            onChange={(v) => patch({ frameScale: String(v) })} />
          <Num label="位置 X%" icon={ic(MoveHorizontal)}
            value={num("frameX", 0)} min={-50} max={50} step={1}
            unit="%" fallback={0} disabled={ro}
            onChange={(v) => patch({ frameX: String(v) })} />
          <Num label="位置 Y%" icon={ic(MoveVertical)}
            value={num("frameY", 0)} min={-50} max={50} step={1}
            unit="%" fallback={0} disabled={ro}
            onChange={(v) => patch({ frameY: String(v) })} />
        </Group>
        <Group label="关键帧与变速曲线" icon={ic(Diamond)}>
          <svg viewBox="0 0 100 36" className="h-9 w-full"
            role="img" aria-label="变速曲线">
            <polyline points={curvePts} fill="none"
              stroke="currentColor" strokeWidth="1.5"
              className="text-ed-video" />
            {speedFrames.map((f) => (
              <circle key={f.t} cx={f.t}
                cy={34 - (f.speed / 3) * 30} r="2"
                className="fill-ed-video" />
            ))}
          </svg>
          <div className="flex items-center gap-0.5" role="group"
            aria-label="速度曲线预设">
            {SPEED_PRESETS.map((p) => (
              <IconButton key={p.key} size={28} disabled={ro}
                aria-label={`速度曲线 ${p.label}`}
                data-tooltip-text={`速度曲线 ${p.label}`}
                onClick={() => patch({
                  speedKeyframes:
                    serializeSpeedKeyframes(p.frames) })}>
                <Gauge size={ICON_SIZE.xs} /></IconButton>
            ))}
            <span className="u-mf" />
            <IconButton size={28} disabled={ro}
              aria-label="在播放头打关键帧"
              data-tooltip-text="在播放头打关键帧"
              onClick={() => patch({
                propKeyframes: upsertPropKeyframe(
                  d.propKeyframes,
                  { t: Math.min(100, Math.max(0, playPct)),
                    ...IDENTITY_KF,
                    scale: num("frameScale", 1) }) })}>
              <Diamond size={ICON_SIZE.xs} /></IconButton>
          </div>
          {propFrames.length > 0 && (
            <div className="flex flex-wrap gap-0.5" role="group"
              aria-label="属性关键帧">
              {propFrames.map((f) => (
                <ToggleChip key={f.t} size="xs" disabled={ro}
                  aria-label={`删除 ${f.t}% 关键帧`}
                  data-tooltip-text={`删除 ${f.t}% 关键帧`}
                  onClick={() => patch({
                    propKeyframes:
                      removePropKeyframe(d.propKeyframes, f.t) })}>
                  {f.t}%</ToggleChip>
              ))}
            </div>
          )}
        </Group>
        <div className="grid grid-cols-4 gap-1">
          {([["reshoot", "片段重拍", RefreshCw],
            ["replace", "换素材", Replace],
            ["split", "播放头分割", Scissors]] as const)
            .map(([a, label, Icon]) => (
              <IconButton key={a} size={36} disabled={ro}
                aria-label={`${label}：片段 ${sel.index + 1}`}
                data-tooltip-text={label}
                onClick={() => props.onStudioAction(a, sel.shot,
                  a === "split"
                    ? clampRange(sel.dur, props.time - sel.start,
                        sel.dur)
                    : undefined)}>
                <Icon size={ICON_SIZE.sm} /></IconButton>
            ))}
          <IconButton size={36} disabled={ro}
            aria-label="把当前镜设为参考，不进时间线"
            data-tooltip-text="设为参考"
            onClick={() => patch({ shotRole: "reference" })}>
            <Clapperboard size={ICON_SIZE.sm} /></IconButton>
        </div>
      </>)}
      {props.selType === "subtitle" && (<>
        <Input aria-label="字幕文本" value={sel.subtitle} disabled={ro}
          placeholder="字幕文本"
          onChange={(e) => patch({ subtitleText: e.target.value })} />
        <Group label="字幕样式" icon={ic(Type)}>
          <Num label="字号" icon={ic(Type)}
            value={num("subtitleFontPx", 13)} min={10} max={32}
            step={1} unit="px" fallback={13} disabled={ro}
            onChange={(v) =>
              patch({ subtitleFontPx: String(v) })} />
          <label className="u-row2 u-xs-dim"
            data-tooltip-text="字幕颜色">
            <Type size={ICON_SIZE.xs} aria-hidden="true" />
            <ColorInput aria-label="字幕颜色"
              value={d.subtitleColor || DEFAULT_SUBTITLE_COLOR}
              disabled={ro}
              onChange={(e) =>
                patch({ subtitleColor: e.target.value })} />
          </label>
          <Num label="描边" icon={ic(Type)}
            value={num("subtitleOutline", 2)} min={0} max={6}
            step={0.5} unit="px" fallback={2} disabled={ro}
            onChange={(v) =>
              patch({ subtitleOutline: String(v) })} />
          <Num label="底部位置%" icon={ic(MoveVertical)}
            value={subtitleBottomPct(d)}
            min={SUBTITLE_MIN_BOTTOM_PCT} max={60} step={1}
            unit="%" fallback={8} disabled={ro}
            onChange={(v) =>
              patch({ subtitleBottomPct: String(v) })} />
          <label className="u-row2 u-xs-dim">
            <Select aria-label="字幕样式" disabled={ro}
              value={d.subtitleStyle || "classic"}
              onChange={(e) =>
                patch({ subtitleStyle: e.target.value })}>
              {SUBTITLE_STYLES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}</option>))}
            </Select>
            <Select aria-label="字幕字号档" disabled={ro}
              value={d.subtitleSize || "standard"}
              onChange={(e) =>
                patch({ subtitleSize: e.target.value })}>
              {SUBTITLE_SIZES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}</option>))}
            </Select>
          </label>
        </Group>
        <Group label="字幕时间" icon={ic(Timer)}>
          <Num label="出现（秒）" icon={ic(Timer)}
            value={num("subtitleStartSec", 0.2)} min={0}
            max={sel.dur} step={0.1} unit="s" fallback={0.2}
            disabled={ro}
            onChange={(v) =>
              patch({ subtitleStartSec: String(v) })} />
          <Num label="消失（秒）" icon={ic(Timer)}
            value={num("subtitleEndSec", sel.dur)} min={0.1}
            max={sel.dur + 5} step={0.1} unit="s"
            fallback={sel.dur} disabled={ro}
            onChange={(v) =>
              patch({ subtitleEndSec: String(v) })} />
        </Group>
        <div className="grid grid-cols-4 gap-1">
          <IconButton size={36} disabled={ro}
            aria-label="智能字幕：按台词生成带时间字幕（非语音识别）"
            data-tooltip-text="智能字幕（按台词）"
            onClick={() => props.onStudioAction("smart-subtitles")}>
            <Captions size={ICON_SIZE.sm} /></IconButton>
          <IconButton size={36} disabled={ro}
            aria-label="自动字幕：用自己的模型接口识别（需配置）"
            data-tooltip-text="自动字幕（自己的模型）"
            onClick={() => props.onSpeech?.("asr")}>
            <Mic size={ICON_SIZE.sm} /></IconButton>
          <IconButton size={36} disabled={ro}
            aria-label="字幕样式一次应用全片"
            data-tooltip-text="样式应用全部"
            onClick={() => props.onStudioAction("subtitle-style")}>
            <Type size={ICON_SIZE.sm} /></IconButton>
          <IconButton size={36} disabled={ro}
            aria-label="清空本镜字幕后按台词重识别（非语音识别）"
            data-tooltip-text="清空重识别"
            onClick={() => {
              patch({ subtitleText: "", subtitleOff: "" });
              props.onStudioAction("smart-subtitles", sel.shot);
            }}>
            <RotateCcw size={ICON_SIZE.sm} /></IconButton>
        </div>
      </>)}
      {props.selType === "audio" && (<>
        <p className="truncate u-xs-dim" data-i18n-ignore
          title={sel.audio || "未连音频"}>
          {sel.audio || "未连音频"}</p>
        <Group label="音频" icon={ic(Volume2)}>
          <Num label="音量" icon={ic(Volume2)}
            value={num("audioVolume", 0.8)} min={0} max={1}
            step={0.05} fallback={0.8} disabled={ro}
            onChange={(v) => patch({ audioVolume: String(v) })} />
          <Num label="淡入（秒）" icon={ic(Timer)}
            value={num("audioFadeInSec", 0)} min={0} max={5}
            step={0.1} unit="s" fallback={0} disabled={ro}
            onChange={(v) =>
              patch({ audioFadeInSec: String(v) })} />
          <Num label="淡出（秒）" icon={ic(Timer)}
            value={num("audioFadeOutSec", 0)} min={0} max={5}
            step={0.1} unit="s" fallback={0} disabled={ro}
            onChange={(v) =>
              patch({ audioFadeOutSec: String(v) })} />
        </Group>
        <div className="grid grid-cols-4 gap-1">
          <IconButton size={36} active={d.audioMuted === "1"}
            aria-pressed={d.audioMuted === "1"} aria-label="片段静音"
            data-tooltip-text="片段静音" disabled={ro}
            onClick={() => patch({
              audioMuted: d.audioMuted === "1" ? "" : "1" })}>
            <Volume2 size={ICON_SIZE.sm} /></IconButton>
          <IconButton size={36} disabled={ro}
            aria-label={`分离音频：片段 ${sel.index + 1} 的音频拆成音频卡（非人声伴奏分离）`}
            data-tooltip-text="分离音频卡"
            onClick={() =>
              props.onStudioAction("separate-audio", sel.shot)}>
            <Music size={ICON_SIZE.sm} /></IconButton>
          <IconButton size={36} disabled={ro}
            aria-label="配音合成：用自己的模型接口生成（需配置）"
            data-tooltip-text="配音合成（自己的模型）"
            onClick={() => props.onSpeech?.("tts")}>
            <Mic size={ICON_SIZE.sm} /></IconButton>
        </div>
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
        <Group label="转场参数" icon={ic(Blend)}>
          <Num label="转场时长" icon={ic(Timer)}
            value={num("transitionDurSec", 0.45)} min={0.1}
            max={2} step={0.05} unit="s" fallback={0.45}
            disabled={ro}
            onChange={(v) =>
              patch({ transitionDurSec: String(v) })} />
          <label className="u-row2 u-xs-dim">
            <Select aria-label="转场方向" disabled={ro}
              value={d.transitionDir || "center"}
              onChange={(e) =>
                patch({ transitionDir: e.target.value })}>
              <option value="center">居中切点</option>
              <option value="start">始于切点</option>
              <option value="end">终于切点</option>
            </Select>
            <Select aria-label="转场缓动" disabled={ro}
              value={d.transitionEase || "ease"}
              onChange={(e) =>
                patch({ transitionEase: e.target.value })}>
              <option value="ease">缓入缓出</option>
              <option value="linear">线性</option>
              <option value="ease-in">缓入</option>
              <option value="ease-out">缓出</option>
            </Select>
          </label>
        </Group>
      </>)}
      <div className="mt-auto flex items-center gap-1 border-t border-border pt-2">
        <IconButton size={36} aria-label="打开质检配乐字幕工具"
          data-tooltip-text="质检配乐"
          onClick={props.onOpenTools}>
          <Wrench size={ICON_SIZE.sm} /></IconButton>
        <span className="u-mf" />
        <IconButton size={36} disabled={ro}
          aria-label={`波纹删除片段 ${sel.index + 1}`}
          data-tooltip-text="波纹删除"
          onClick={() => props.onDeleteClip(sel.shot)}>
          <Trash2 size={ICON_SIZE.sm} /></IconButton>
      </div>
      </div>
    </div>
  );
}

export const EditorInspector = memo(EditorInspectorInner, (a, b) =>
  a.sel === b.sel && a.selType === b.selType &&
  a.readOnly === b.readOnly && a.time === b.time);
