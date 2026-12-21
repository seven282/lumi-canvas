// Smooth tab (v1.6.60): keyframe/bezier/speed editors, PiP/mask
// presets, interp/blur/fps switches, dropped-frame QC. State on
// shot card data via lib/keyframe-motion (export renders same).
import { useMemo, useRef, useState } from "react";
import { Diamond, Gauge, Sparkles, Trash2, Wand2 } from "lucide-react";
import { parseDurationSeconds } from "../../lib/primitives";
import type { CanvasNode } from "../../lib/types";
import {
  BEZIER_PRESETS, EXPORT_FPS, IDENTITY_KF, PIP_TRANSITIONS,
  SPEED_PRESETS, TRANS_ALIGNS, bezierOf, cutOffsetOf,
  exportFpsOf, frameInterpOn, motionBlurOn,
  parsePropKeyframes, parseSpeedKeyframes, pipTransitionOf, pushCapOf,
  removePropKeyframe, samplePropKeyframe, sampleSpeed,
  serializeBezier, serializePropKeyframes,
  serializeSpeedKeyframes, smoothIssues, snapKeyframeT,
  transAlignOf, transDurOf, transFeatherOf,
  upsertPropKeyframe, type Bezier, type PropKeyframe,
} from "../../lib/keyframe-motion";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Form";
import { Slider, Switch } from "../ui/Toggles";
import { ColorInput, Input } from "../ui/Input";
import { CONTENT_CREAM, ICON_SIZE } from "../../lib/tokens";

const PROPS: {
  key: keyof Omit<PropKeyframe, "t">; label: string;
  min: number; max: number; step: number; fmt: (v: number) => string;
}[] = [
  { key: "x", label: "位置 X", min: -180, max: 180, step: 1, fmt: (v) => `${Math.round(v)}` },
  { key: "y", label: "位置 Y", min: -320, max: 320, step: 1, fmt: (v) => `${Math.round(v)}` },
  { key: "scale", label: "缩放", min: 0.5, max: 2, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: "rotate", label: "旋转", min: -45, max: 45, step: 1, fmt: (v) => `${Math.round(v)}°` },
  { key: "opacity", label: "透明度", min: 0, max: 1, step: 0.01, fmt: (v) => `${Math.round(v * 100)}%` },
  { key: "mask", label: "蒙版位置", min: 0, max: 100, step: 1, fmt: (v) => `${Math.round(v)}%` },
];
const MOTION_PRESETS: { label: string; from: Partial<PropKeyframe>; to: Partial<PropKeyframe> }[] = [
  { label: "推近", from: { scale: 1 }, to: { scale: 1.18 } },
  { label: "拉远", from: { scale: 1.18 }, to: { scale: 1 } },
  { label: "左移", from: { x: 40 }, to: { x: -40 } },
  { label: "淡入", from: { opacity: 0 }, to: { opacity: 1 } },
  { label: "叠化缩放", from: { opacity: 0, scale: 1.08 }, to: { opacity: 1, scale: 1 } },
  { label: "蒙版擦除（可选）", from: { mask: 0 }, to: { mask: 100 } },
];

export function TimelineSmooth(props: {
  shots: CanvasNode[];
  selectedId: number | null;
  readOnly: boolean;
  onUpdateShotData: (shot: CanvasNode, patch: Record<string, string>) => void;
  onBatchShotData: (updates: { shot: CanvasNode; patch: Record<string, string> }[]) => void;
  showNotice: (t: string) => void;
}) {
  const shot = props.shots.find((s) => s.id === props.selectedId) ?? props.shots[0];
  const [playhead, setPlayhead] = useState(0);
  const [draft, setDraft] = useState<Omit<PropKeyframe, "t"> | null>(null);
  const [speedDraft, setSpeedDraft] = useState(1);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const issues = useMemo(() => smoothIssues(props.shots), [props.shots]);
  if (!shot) return null;
  const data = shot.data;
  const frames = parsePropKeyframes(data.propKeyframes);
  const speedFrames = parseSpeedKeyframes(data.speedKeyframes);
  const bezier = bezierOf(data);
  const dur = parseDurationSeconds(data.duration) || 3;
  const snap = data.kfSnap !== "0";
  const t = snapKeyframeT(playhead, dur, exportFpsOf(data), snap);
  const current = draft ?? samplePropKeyframe(frames, t, bezier);
  const hasAtT = frames.some((f) => f.t === t);
  const patch = (p: Record<string, string>) => props.onUpdateShotData(shot, p);
  const seek = (v: number) => { setPlayhead(v); setDraft(null); };
  const dragHandle = (which: "p1" | "p2") => (e: React.PointerEvent) => {
    const svg = svgRef.current;
    if (!svg || props.readOnly) return;
    const move = (ev: PointerEvent) => {
      const rect = svg.getBoundingClientRect();
      const x = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
      const y = Math.min(1.5, Math.max(-0.5, 1 - (ev.clientY - rect.top) / rect.height));
      const next: Bezier = which === "p1"
        ? { ...bezier, x1: x, y1: y }
        : { ...bezier, x2: x, y2: y };
      patch({ bezier: serializeBezier(next), keyframeEasing: "custom" });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    e.preventDefault();
  };
  const W = 200;
  const H = 120;
  const px = (x: number) => x * W;
  const py = (y: number) => (1 - y) * H;
  return (
    <div className="space-y-3 px-3.5 pb-2 pt-1" aria-label="关键帧与流畅">
      <p className="truncate text-xs text-dim" title={shot.title || "未命名镜头"}>
        当前镜：<span className="font-medium text-text">{shot.title || "未命名镜头"}</span>
        （点下方轨道卡切换镜头）
      </p>
      {!props.readOnly && (
        <>
          <div className="wrap-row" role="group" aria-label="动效预设（一键首尾关键帧）">
            <span className="ui-label">动效预设</span>
            {MOTION_PRESETS.map((preset) => (
              <Chip key={preset.label} label={preset.label} pressed={false}
                ariaLabel={`动效预设：${preset.label}（写入 0% 与 100% 属性关键帧）`}
                onClick={() => {
                  patch({
                    propKeyframes: serializePropKeyframes([
                      { t: 0, ...IDENTITY_KF, ...preset.from },
                      { t: 100, ...IDENTITY_KF, ...preset.to },
                    ]),
                  });
                  setDraft(null);
                  props.showNotice(`已写入「${preset.label}」首尾关键帧，合并导出按贝塞尔缓动渲染`);
                }} />
            ))}
          </div>
          <div aria-label="属性关键帧编辑">
            <div className="flex items-center gap-2">
              <Diamond size={ICON_SIZE.xs} className="shrink-0 text-accent" />
              <span className="ui-label shrink-0">关键帧位置 {t}%</span>
              <Slider label="关键帧位置百分比" value={playhead} min={0} max={100} step={1}
                onChange={seek} />
              <Button variant="primary" size="sm" className="shrink-0"
                aria-label={`在 ${t}% 打属性关键帧`}
                onClick={() => {
                  patch({ propKeyframes: upsertPropKeyframe(data.propKeyframes, { t, ...current }) });
                  props.showNotice(`已在 ${t}% 打关键帧${snap && (t === 0 || t === 100) ? "（已吸附切点）" : ""}`);
                }}>
                ◆ 打点
              </Button>
              {hasAtT && (
                <Button variant="ghost" size="sm" className="shrink-0"
                  aria-label={`删除 ${t}% 关键帧`}
                  onClick={() => { patch({ propKeyframes: removePropKeyframe(data.propKeyframes, t) }); setDraft(null); }}>
                  <Trash2 size={ICON_SIZE.xs} /> 删除
                </Button>
              )}
            </div>
            {frames.length > 0 && (
              <div className="wrap-row pt-1" role="group" aria-label="已有属性关键帧">
                {frames.map((f) => (
                  <Chip key={f.t} label={`◆ ${f.t}%`} pressed={f.t === t}
                    ariaLabel={`定位到 ${f.t}% 属性关键帧`}
                    onClick={() => seek(f.t)} />
                ))}
              </div>
            )}
            <div className="grid gap-x-4 gap-y-1 pt-1 sm:grid-cols-2">
              {PROPS.map((prop) => (
                <label key={prop.key} className="flex items-center gap-2 text-xs text-dim">
                  <span className="w-14 shrink-0">{prop.label}</span>
                  <Slider label={`${prop.label}（${t}% 处）`} value={current[prop.key]}
                    min={prop.min} max={prop.max} step={prop.step}
                    onChange={(v) => setDraft({ ...current, [prop.key]: v })} />
                  <span className="w-10 shrink-0 text-right tabular-nums text-text">
                    {prop.fmt(current[prop.key])}
                  </span>
                </label>
              ))}
            </div>
            <p className="pt-0.5 text-xs text-dim">拖滑杆改值，点「打点」写入该位置；两点之间按下方贝塞尔曲线插值。</p>
          </div>
          <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
            <div aria-label="缓动贝塞尔曲线编辑">
              <p className="ui-label pb-1">缓动曲线（拖手柄）</p>
              <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="h-28 w-44 touch-none rounded-xl bg-surface-2"
                role="img" aria-label={`贝塞尔缓动曲线 ${serializeBezier(bezier)}`}>
                <line x1="0" y1={H} x2={W} y2="0" stroke="var(--border)" strokeDasharray="4 4" />
                <path d={`M 0 ${H} C ${px(bezier.x1)} ${py(bezier.y1)}, ${px(bezier.x2)} ${py(bezier.y2)}, ${W} 0`}
                  fill="none" stroke="var(--accent)" strokeWidth="2.5" />
                <line x1="0" y1={H} x2={px(bezier.x1)} y2={py(bezier.y1)} stroke="var(--dim)" strokeWidth="1" />
                <line x1={W} y1="0" x2={px(bezier.x2)} y2={py(bezier.y2)} stroke="var(--dim)" strokeWidth="1" />
                <circle cx={px(bezier.x1)} cy={py(bezier.y1)} r="9" fill="var(--accent)"
                  className="cursor-grab" onPointerDown={dragHandle("p1")}>
                  <title>缓入手柄</title>
                </circle>
                <circle cx={px(bezier.x2)} cy={py(bezier.y2)} r="9" fill="var(--selection)"
                  className="cursor-grab" onPointerDown={dragHandle("p2")}>
                  <title>缓出手柄</title>
                </circle>
              </svg>
              <div className="wrap-row pt-1" role="group" aria-label="缓动曲线预设">
                {BEZIER_PRESETS.map((preset) => (
                  <Chip key={preset.key} label={preset.label}
                    pressed={serializeBezier(bezier) === serializeBezier(preset.bezier)}
                    ariaLabel={`缓动预设：${preset.label}`}
                    onClick={() => patch({ bezier: serializeBezier(preset.bezier), keyframeEasing: preset.key })} />
                ))}
              </div>
            </div>
            <div className="min-w-52 flex-1" aria-label="速度关键帧曲线变速">
              <p className="ui-label flex items-center gap-1 pb-1">
                <Gauge size={ICON_SIZE.xs} className="text-accent" /> 速度曲线（当前 {sampleSpeed(speedFrames, t).toFixed(2)}×）
              </p>
              <div className="wrap-row" role="group" aria-label="速度曲线预设">
                {SPEED_PRESETS.map((preset) => (
                  <Chip key={preset.key} label={preset.label}
                    pressed={serializeSpeedKeyframes(speedFrames) === serializeSpeedKeyframes(preset.frames)}
                    ariaLabel={`速度预设：${preset.label}`}
                    onClick={() => patch({ speedKeyframes: serializeSpeedKeyframes(preset.frames) })} />
                ))}
              </div>
              <div className="flex items-center gap-2 pt-1.5">
                <span className="shrink-0 text-xs text-dim">{t}% 速度</span>
                <Slider label={`${t}% 处速度倍率`} value={speedDraft} min={0.25} max={3} step={0.05}
                  onChange={setSpeedDraft} />
                <span className="w-12 shrink-0 text-right text-xs tabular-nums">{speedDraft.toFixed(2)}×</span>
                <Button variant="ghost" size="sm" className="shrink-0"
                  aria-label={`在 ${t}% 打速度关键帧 ${speedDraft.toFixed(2)} 倍`}
                  onClick={() => patch({
                    speedKeyframes: serializeSpeedKeyframes([
                      ...speedFrames.filter((f) => f.t !== Math.round(t)),
                      { t: Math.round(t), speed: speedDraft },
                    ]),
                  })}>
                  ◆ 速度点
                </Button>
              </div>
              {speedFrames.length > 0 && (
                <div className="wrap-row pt-1" role="group" aria-label="已有速度关键帧">
                  {speedFrames.map((f) => (
                    <Chip key={f.t} label={`${f.t}% ×${f.speed}`} pressed={f.t === Math.round(t)}
                      ariaLabel={`删除 ${f.t}% 速度关键帧（×${f.speed}）`}
                      onClick={() => patch({
                        speedKeyframes: serializeSpeedKeyframes(speedFrames.filter((x) => x.t !== f.t)),
                      })} />
                  ))}
                </div>
              )}
              <p className="pt-0.5 text-xs text-dim">点速度点删除；变速过渡拉 S 形，建议至少 10 帧。</p>
            </div>
          </div>
          <div className="wrap-row" role="group" aria-label="切点转场预设">
            <span className="ui-label">切点转场</span>
            {PIP_TRANSITIONS.map((preset) => (
              <Chip key={preset.key} label={preset.label}
                pressed={pipTransitionOf(data) === preset.key}
                ariaLabel={`转场预设：${preset.label}`}
                onClick={() => patch({ pipTransition: preset.key })} />
            ))}
          </div>
          <div className="space-y-1" aria-label="转场微调">
            <div className="flex items-center gap-2">
              <span className="ui-label shrink-0">转场时长</span>
              <Slider label="转场时长秒" value={transDurOf(data)}
                min={0.1} max={2} step={0.05}
                onChange={(v) => patch({ transDur: v.toFixed(2) })} />
              <Input aria-label="转场时长毫秒" type="number"
                className="w-20 shrink-0" min={100} max={2000} step={50}
                value={Math.round(transDurOf(data) * 1000)}
                onChange={(e) => {
                  const ms = Number(e.target.value);
                  if (Number.isFinite(ms))
                    patch({ transDur: String(Math.min(2, Math.max(0.1, ms / 1000))) });
                }} />
              <span className="text-xs text-dim">ms</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="ui-label shrink-0">羽化</span>
              <Slider label="转场羽化百分比"
                value={Math.round((transFeatherOf(data) ?? 0.18) * 100)}
                min={0} max={50} step={1}
                onChange={(v) => patch({ transFeather: String(Math.round(v)) })} />
              <span className="text-xs text-dim">
                {Math.round((transFeatherOf(data) ?? 0.18) * 100)}%
              </span>
              <span className="ui-label shrink-0">切点偏移</span>
              <Slider label="切点偏移秒" value={cutOffsetOf(data)}
                min={-1} max={1} step={0.05}
                onChange={(v) => patch({ cutOffset: v.toFixed(2) })} />
              <span className="text-xs text-dim">
                {cutOffsetOf(data).toFixed(2)}s
              </span>
            </div>
            <div className="wrap-row" role="group" aria-label="转场对齐">
              <span className="ui-label">对齐</span>
              {TRANS_ALIGNS.map((a) => (
                <Chip key={a.key} label={a.label}
                  pressed={transAlignOf(data) === a.key}
                  ariaLabel={`转场对齐：${a.label}`}
                  onClick={() => patch({ transAlign: a.key })} />
              ))}
              <Button variant="ghost" size="sm"
                aria-label="默认转场应用全部"
                onClick={() => {
                  const fix = {
                    pipTransition: pipTransitionOf(data),
                    transDur: data.transDur ?? "",
                    transAlign: transAlignOf(data),
                    transFeather: data.transFeather ?? "",
                  };
                  props.onBatchShotData(props.shots.map((s) => ({
                    shot: s, patch: fix,
                  })));
                  props.showNotice("已将当前转场应用全部镜头");
                }}>
                默认转场应用全部
              </Button>
            </div>
          </div>
          <div className="flex items-center gap-2" aria-label="防变形">
            <span className="ui-label shrink-0">推近上限</span>
            <Slider label="运镜推近上限百分比" value={pushCapOf(data)}
              min={0} max={15} step={1}
              onChange={(v) => patch({ pushCap: String(Math.round(v)) })} />
            <span className="text-xs text-dim">{pushCapOf(data)}%</span>
            <span className="ui-label shrink-0">背景色</span>
            <ColorInput aria-label="背景色"
              value={/^#[0-9a-f]{6}$/i.test(data.bgColor ?? "")
                ? data.bgColor : CONTENT_CREAM}
              onChange={(e) => patch({ bgColor: e.target.value })} />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="流畅开关">
            {([
              ["补帧", frameInterpOn(data), (v: boolean) => patch({ frameInterp: v ? "1" : "" })],
              ["运动模糊", motionBlurOn(data), (v: boolean) => patch({ motionBlur: v ? "1" : "" })],
              ["吸附切点", snap, (v: boolean) => patch({ kfSnap: v ? "1" : "0" })],
            ] as const).map(([label, checked, onChange]) => (
              <span key={label} className="flex items-center gap-1 text-xs text-text">
                {label}
                <Switch label={label} checked={checked} onChange={onChange} />
              </span>
            ))}
            <div className="wrap-row" role="group" aria-label="导出帧率">
              <span className="ui-label">导出帧率</span>
              {EXPORT_FPS.map((fps) => (
                <Chip key={fps} label={`${fps}fps`} pressed={exportFpsOf(data) === fps}
                  ariaLabel={`导出帧率 ${fps}fps`}
                  onClick={() => patch({ exportFps: String(fps) })} />
              ))}
            </div>
          </div>
          <p className="text-xs leading-relaxed text-dim">
            补帧：导出按所选帧率采样并做帧混合插值；运动模糊：快速运动时叠加 180° 快门拖影。两者在合并导出成片时生效。
          </p>
        </>
      )}
      <div aria-label="掉帧质检" className="rounded-xl bg-surface-2 px-3 py-2">
        <p className="flex flex-wrap items-center gap-2 text-xs">
          <Sparkles size={ICON_SIZE.xs} className="shrink-0 text-accent" />
          <span className="min-w-0 flex-1">
            掉帧质检：{issues.length === 0
              ? "全部镜头流畅设置齐全，未发现掉帧风险"
              : `${issues.length} 处风险（补帧/运动模糊/变速过渡/帧率/切点锚帧）`}
          </span>
          {!props.readOnly && issues.length > 0 && (
            <Button variant="primary" size="sm" className="shrink-0"
              aria-label="一键修复全部掉帧风险"
              onClick={() => {
                const byShot = new Map<number, Record<string, string>>();
                for (const issue of issues) {
                  byShot.set(issue.shotId, { ...byShot.get(issue.shotId), ...issue.fix });
                }
                props.onBatchShotData(
                  [...byShot.entries()].flatMap(([id, fix]) => {
                    const target = props.shots.find((s) => s.id === id);
                    return target ? [{ shot: target, patch: fix }] : [];
                  }),
                );
                props.showNotice(`已修复 ${issues.length} 处掉帧风险`);
              }}>
              <Wand2 size={ICON_SIZE.xs} /> 一键修复
            </Button>
          )}
        </p>
        {issues.length > 0 && (
          <ul className="space-y-0.5 pt-1 text-xs text-dim">
            {issues.slice(0, 8).map((issue, i) => (
              <li key={i} className="truncate" title={issue.label}>· {issue.label}</li>
            ))}
            {issues.length > 8 && <li>· 其余 {issues.length - 8} 处一键修复一并处理</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
