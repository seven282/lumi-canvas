// Editor side panels (v1.7.7): subtitle script, keyframe
// curve, AI edit dialog — contents the panel switcher can
// place in any slot. Split from EditorWorkspace (600 cap).
import { Sparkles } from "lucide-react";
import {
  parseSpeedKeyframes, serializeSpeedKeyframes, SPEED_PRESETS,
} from "../../lib/keyframe-motion";
import { ICON_SIZE } from "../../lib/tokens";
import { wrapSubtitleLines }
  from "../../lib/subtitle-words";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell }
  from "../ui/Dialog";
import { Input } from "../ui/Input";
import { fmt, type EditorClip } from "./shared";

export function ScriptPanel(props: {
  clips: EditorClip[]; readOnly: boolean;
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
}) {
  return (
    <div className="scroll-fade-y flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto bg-surface p-2">
      {props.clips.map((c) => (
        <label key={c.shot.id}
          className="flex items-center gap-1.5 text-xs">
          <span className="w-10 shrink-0 tabular-nums text-dim">
            {fmt(c.start)}</span>
          <Input aria-label={`片段 ${c.index + 1} 字幕稿`}
            title={wrapSubtitleLines(c.subtitle).join(" / ")}
            value={c.subtitle} disabled={props.readOnly}
            placeholder="字幕"
            onChange={(e) => props.onUpdateShotData(c.shot,
              { subtitleText: e.target.value })} />
        </label>
      ))}
      {props.clips.length === 0 && (
        <p className="u-xs-dim">还没有镜头。</p>)}
    </div>
  );
}

export function KeyframePanel(props: {
  sel: EditorClip | null; readOnly: boolean;
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
}) {
  const sel = props.sel;
  if (!sel) return <p className="p-3 u-xs-dim">先建镜头卡。</p>;
  const frames = parseSpeedKeyframes(sel.shot.data.speedKeyframes);
  const pts = (frames.length ? frames
    : [{ t: 0, speed: 1 }, { t: 100, speed: 1 }])
    .map((f) => `${f.t},${34 - (f.speed / 3) * 30}`).join(" ");
  return (
    <div className="scroll-fade-y flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto bg-surface p-2">
      <svg viewBox="0 0 100 36" className="h-16 w-full"
        role="img" aria-label="变速曲线">
        <polyline points={pts} fill="none" stroke="currentColor"
          strokeWidth="1.5" className="text-ed-video" />
        {frames.map((f) => (
          <circle key={f.t} cx={f.t}
            cy={34 - (f.speed / 3) * 30} r="2"
            className="fill-ed-video" />
        ))}
      </svg>
      <div className="flex flex-wrap gap-1" role="group"
        aria-label="速度曲线预设">
        {SPEED_PRESETS.map((p) => (
          <Button key={p.key} size="sm" variant="ghost"
            disabled={props.readOnly}
            aria-label={`速度曲线 ${p.label}`}
            onClick={() => props.onUpdateShotData(sel.shot, {
              speedKeyframes: serializeSpeedKeyframes(p.frames) })}>
            {p.label}</Button>
        ))}
      </div>
      <p className="u-xs-dim">
        属性关键帧在检查器视频页打点；变速曲线导出时生效。</p>
    </div>
  );
}

export function AiEditDialog(props: {
  text: string; busy: boolean; error?: string;
  onText: (v: string) => void; onClose: () => void;
  onRun: () => void; onOpenAi: () => void;
}) {
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel size="md" label="AI 剪辑">
        <DialogHeader title="AI 剪辑" onClose={props.onClose}
          closeLabel="关闭 AI 剪辑"
          subtitle="同命令校验，可撤销" />
        <div className="flex flex-col gap-2 pt-2">
          <Input aria-label="AI 剪辑要求" value={props.text}
            placeholder="如：第 1 镜缩到 2 秒，第 2 镜加速 1.5 倍"
            onChange={(e) => props.onText(e.target.value)} />
          {props.error ? (
            <p role="alert" className="text-xs text-danger">
              {props.error}</p>
          ) : null}
          <div className="flex items-center justify-end gap-1">
            <Sparkles size={ICON_SIZE.sm} className="u-ic-ac"
              aria-hidden="true" />
            <Button size="sm" variant="ghost"
              aria-label="打开 AI 助手"
              onClick={props.onOpenAi}>AI 助手</Button>
            <Button size="sm" variant="ghost"
              onClick={props.onClose}>取消</Button>
            <Button size="sm" variant="primary"
              disabled={props.busy} aria-label="执行 AI 剪辑"
              onClick={props.onRun}>
              {props.busy ? "执行中…" : "执行"}</Button>
          </div>
        </div>
      </DialogPanel>
    </DialogShell>
  );
}
