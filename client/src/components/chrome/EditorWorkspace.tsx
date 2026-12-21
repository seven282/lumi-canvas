// Independent editing workspace (full-screen): materials |
// preview | properties on top, multi-track timeline below.
// The canvas editor card is only a cover entry; the bottom
// timeline button opens this same workspace (one entry).
// Layout logic is our own; no third-party UI assets copied.
import {
  ArrowLeft, Captions, ChevronLeft, ChevronRight, Film,
  Maximize, Pause, Play, Redo2, RefreshCw, Replace, Scissors,
  Sparkles, Undo2, Volume2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { clampRange, editorClips, type StudioAction } from "../../lib/studio";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button, IconButton, Pressable, ToggleChip } from "../ui/Button";
import { Input } from "../ui/Input";
import { Slider } from "../ui/Toggles";
import { ScrollRow } from "../ui/ScrollRow";

const fmt = (s: number) =>
  `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const FILTERS: Record<string, string> = {
  "": "无", warm: "暖阳", cool: "清冷", mono: "黑白", vivid: "鲜艳",
};
const filterCss = (d: StringMap) => {
  const base = { warm: "sepia(.35) saturate(1.2)", cool: "hue-rotate(15deg) saturate(.9)",
    mono: "grayscale(1)", vivid: "saturate(1.5) contrast(1.1)" }[d.filterKey ?? ""] ?? "";
  return `${base} brightness(${d.adjBright || 1}) contrast(${d.adjContrast || 1}) saturate(${d.adjSat || 1})`;
};
type SelType = "video" | "subtitle" | "audio";
type MatTab = "shot" | "media" | "audio" | "text" | "trans" | "filter" | "adjust";

export function EditorWorkspace(props: {
  shots: CanvasNode[]; nodes: CanvasNode[]; boardName: string;
  selectedId: number | null; readOnly: boolean; mutating: boolean;
  canUndo: boolean; canRedo: boolean;
  onUndo: () => void; onRedo: () => void; onClose: () => void;
  onSelect: (id: number) => void;
  onReorder: (ordered: CanvasNode[]) => void;
  onUpdateShotData: (shot: CanvasNode, patch: StringMap) => void;
  onUpdateNodeData: (node: CanvasNode, patch: StringMap) => void;
  onStudioAction: (a: StudioAction, shot?: CanvasNode,
    range?: [number, number]) => void;
  onExport: () => void; onOpenAi: () => void;
  showNotice: (msg: string) => void;
  moreTools: React.ReactNode;
}) {
  const clips = useMemo(() => editorClips(props.shots, props.nodes),
    [props.shots, props.nodes]);
  const total = clips.reduce((s, c) => s + c.dur, 0);
  const [selType, setSelType] = useState<SelType>("video");
  const [matTab, setMatTab] = useState<MatTab>("shot");
  const [drawer, setDrawer] = useState<"" | "mat" | "props">("");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [pxPerSec, setPxPerSec] = useState(56);
  const [snap, setSnap] = useState(true);
  const [safe, setSafe] = useState(false);
  const [aspect, setAspect] = useState("16:9");
  const [volume, setVolume] = useState(0.8);
  const [showMore, setShowMore] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragId = useRef<number | null>(null);
  const sel = clips.find((c) => c.shot.id === props.selectedId) ?? clips[0] ?? null;
  useEffect(() => {
    if (videoRef.current) videoRef.current.volume = volume;
  }, [volume, sel?.shot.id]);
  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => setTime((v) => {
      const next = v + 0.1;
      if (next >= total) { setPlaying(false); return total; }
      const clip = clips.find((c) => next >= c.start && next < c.start + c.dur);
      if (clip && clip.shot.id !== props.selectedId) props.onSelect(clip.shot.id);
      return next;
    }), 100);
    return () => window.clearInterval(t);
  }, [playing, total, clips, props]);
  const seek = (t: number) => {
    let v = Math.max(0, Math.min(total, t));
    if (snap) for (const c of clips)
      if (Math.abs(v - c.start) < 0.15) v = c.start;
    setTime(v);
    const clip = clips.find((c) => v >= c.start && v < c.start + c.dur) ?? clips[clips.length - 1];
    if (clip) props.onSelect(clip.shot.id);
  };
  const pickClip = (id: number, start: number, type: SelType) => {
    setSelType(type); setTime(start); props.onSelect(id);
  };
  const applyMaterial = (node: CanvasNode) => {
    if (!sel || props.readOnly) return;
    if (node.kind === "audio") {
      props.onUpdateNodeData(node, { sourceShotId: String(sel.shot.id) });
      props.showNotice(`音频「${node.title}」已连到片段 ${sel.index + 1}`);
    } else if (node.kind === "text") {
      props.onUpdateShotData(sel.shot, { subtitleText: node.title });
      props.showNotice("文本已设为该片段字幕");
    } else {
      props.onUpdateShotData(sel.shot, { firstFrameId: String(node.id) });
      props.showNotice(`素材「${node.title}」已设为片段 ${sel.index + 1} 首帧`);
    }
  };
  const materials = props.nodes.filter((n) =>
    matTab === "shot" ? n.kind === "shot"
    : matTab === "media" ? ["image", "subject", "character"].includes(n.kind)
    : matTab === "audio" ? n.kind === "audio"
    : matTab === "text" ? n.kind === "text" : false);
  const trackRow = (label: string, type: SelType,
    render: (c: typeof clips[number]) => string, cls: string) => (
    <div className="flex items-stretch gap-1" role="group" aria-label={`${label}轨`}>
      <span className="flex w-10 shrink-0 items-center text-xs text-dim">{label}</span>
      <div className="relative flex w-full">
        {clips.map((c) => (
          <Pressable key={c.shot.id} type="button" draggable={!props.readOnly}
            aria-label={`${label}片段 ${c.index + 1} ${render(c)}`}
            aria-pressed={sel?.shot.id === c.shot.id && selType === type}
            onClick={() => pickClip(c.shot.id, c.start, type)}
            onDragStart={() => { dragId.current = c.shot.id; }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const from = dragId.current;
              if (from == null || from === c.shot.id) return;
              const ordered = [...props.shots];
              const fi = ordered.findIndex((s) => s.id === from);
              const ti = ordered.findIndex((s) => s.id === c.shot.id);
              const [moved] = ordered.splice(fi, 1);
              if (moved) { ordered.splice(ti, 0, moved); props.onReorder(ordered); }
            }}
            style={{ flexGrow: c.dur }}
            className={`relative min-h-11 min-w-11 basis-0 overflow-hidden text-ellipsis whitespace-nowrap rounded-md px-2 text-left text-xs ${cls} ${sel?.shot.id === c.shot.id ? "ring-2 ring-accent" : ""}`}>
            {render(c)}
            {type === "video" && !props.readOnly && (
              <span role="slider" aria-label={`裁剪片段 ${c.index + 1} 右边缘时长`}
                aria-valuemin={0.5} aria-valuemax={60} aria-valuenow={c.dur}
                tabIndex={0}
                className="absolute inset-y-0 right-0 w-3 cursor-ew-resize bg-accent-soft"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  const x0 = e.clientX; const d0 = c.dur;
                  const move = (ev: PointerEvent) => {
                    const d = Math.max(0.5, Math.round((d0 + (ev.clientX - x0) / pxPerSec) * 10) / 10);
                    props.onUpdateShotData(c.shot, { duration: `${d} 秒` });
                  };
                  const up = () => {
                    window.removeEventListener("pointermove", move);
                    window.removeEventListener("pointerup", up);
                  };
                  window.addEventListener("pointermove", move);
                  window.addEventListener("pointerup", up);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                  const d = Math.max(0.5, c.dur + (e.key === "ArrowRight" ? 0.5 : -0.5));
                  props.onUpdateShotData(c.shot, { duration: `${d} 秒` });
                }} />
            )}
          </Pressable>
        ))}
      </div>
    </div>
  );
  const matPanel = (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
      <div className="flex flex-wrap gap-1" role="group" aria-label="素材分类">
        {([["shot", "分镜"], ["media", "视频/图片"], ["audio", "音频"], ["text", "文本"],
          ["trans", "转场"], ["filter", "特效/滤镜"], ["adjust", "调节"]] as const).map(([k, label]) => (
          <ToggleChip key={k} size="sm" aria-pressed={matTab === k}
            aria-label={`素材分类 ${label}`} onClick={() => setMatTab(k)}>{label}</ToggleChip>
        ))}
      </div>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto">
        {matTab === "trans" && sel ? (
          <div className="flex w-[max(364px,calc(var(--px)*var(--total)+44px))] flex-col gap-1">
            {["", "淡入淡出", "叠化", "黑场", "闪白"].map((v) => (
              <Button key={v || "none"} size="sm" variant="ghost"
                aria-label={`转场 ${v || "无"}：加在片段 ${sel.index + 1} 前`}
                disabled={props.readOnly}
                onClick={() => props.onUpdateShotData(sel.shot, { transitionIn: v })}>
                {v || "无转场"}{sel.shot.data.transitionIn === v ? " ✓" : ""}
              </Button>
            ))}
            <p className="text-xs text-dim">转场记录在片段上，导出预检会列出。</p>
          </div>
        ) : matTab === "filter" && sel ? (
          <div className="flex flex-col gap-1">
            {Object.entries(FILTERS).map(([k, label]) => (
              <Button key={k || "none"} size="sm" variant="ghost"
                aria-label={`滤镜 ${label}：片段 ${sel.index + 1}`} disabled={props.readOnly}
                onClick={() => props.onUpdateShotData(sel.shot, { filterKey: k })}>
                {label}{(sel.shot.data.filterKey ?? "") === k ? " ✓" : ""}
              </Button>
            ))}
          </div>
        ) : matTab === "adjust" && sel ? (
          <div className="flex flex-col gap-2 text-xs text-dim">
            {([["adjBright", "亮度"], ["adjContrast", "对比度"], ["adjSat", "饱和度"]] as const).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2">{label}
                <Slider label={`${label}调节`} min={0.5} max={1.5} step={0.05}
                  value={Number(sel.shot.data[k]) || 1}
                  onChange={(v) => props.onUpdateShotData(sel.shot, { [k]: String(v) })} />
              </label>
            ))}
          </div>
        ) : materials.length === 0 ? (
          <p className="text-xs text-dim">这一类还没有素材，先在画布上建卡。</p>
        ) : materials.map((n) => (
          <Pressable key={n.id} type="button" draggable
            aria-label={`素材 ${n.title || n.kind}，点击应用到当前片段，可拖到时间线`}
            onClick={() => n.kind === "shot"
              ? pickClip(n.id, clips.find((c) => c.shot.id === n.id)?.start ?? 0, "video")
              : applyMaterial(n)}
            onDragStart={(e) => e.dataTransfer.setData("text/plain", String(n.id))}
            className="mb-1 flex min-h-11 w-full items-center gap-2 rounded-lg bg-surface-2 px-2 text-left text-xs">
            {(n.thumbUrl ?? n.imageUrl) && (
              <img src={n.thumbUrl ?? n.imageUrl ?? ""} alt="" loading="lazy" decoding="async"
                className="h-8 w-8 shrink-0 rounded object-cover" />
            )}
            <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
              {n.title || n.kind}</span>
          </Pressable>
        ))}
      </div>
    </div>
  );
  const propsPanel = sel ? (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto scroll-fade-y p-2">
      <div className="flex gap-1" role="group" aria-label="属性类型">
        {([["video", "视频"], ["subtitle", "字幕"], ["audio", "音频"]] as const).map(([k, label]) => (
          <ToggleChip key={k} size="sm" aria-pressed={selType === k}
            aria-label={`${label}属性`} onClick={() => setSelType(k)}>{label}</ToggleChip>
        ))}
      </div>
      <p className="text-xs text-dim">片段 {sel.index + 1} · {sel.media.label} · {sel.dur} 秒</p>
      {selType === "video" && (<>
        <label className="flex items-center gap-2 text-xs text-dim">时长（秒）
          <Input aria-label="片段时长秒" type="number" min={0.5} step={0.5} value={sel.dur}
            className="w-20" disabled={props.readOnly}
            onChange={(e) => props.onUpdateShotData(sel.shot,
              { duration: `${Math.max(0.5, Number(e.target.value) || 0.5)} 秒` })} />
        </label>
        {([["reshoot", "片段重拍", RefreshCw], ["replace", "换素材", Replace],
          ["split", "在播放头分割", Scissors]] as const).map(([a, label, Icon]) => (
          <Button key={a} size="sm" variant="ghost" disabled={props.readOnly}
            aria-label={`${label}：片段 ${sel.index + 1}`}
            onClick={() => props.onStudioAction(a, sel.shot,
              a === "split" ? clampRange(sel.dur, time - sel.start, sel.dur) : undefined)}>
            <Icon size={ICON_SIZE.xs} /> {label}
          </Button>
        ))}
      </>)}
      {selType === "subtitle" && (<>
        <Input aria-label="字幕文本" value={sel.subtitle} disabled={props.readOnly}
          placeholder="字幕文本"
          onChange={(e) => props.onUpdateShotData(sel.shot, { subtitleText: e.target.value })} />
        <Button size="sm" variant="ghost" disabled={props.readOnly}
          aria-label="智能字幕：按台词生成带时间字幕（非语音识别）"
          onClick={() => props.onStudioAction("smart-subtitles")}>
          <Captions size={ICON_SIZE.xs} /> 智能字幕（按台词）
        </Button>
        <Button size="sm" variant="ghost" disabled={props.readOnly}
          aria-label="字幕样式一次应用全片"
          onClick={() => props.onStudioAction("subtitle-style")}>字幕样式全片</Button>
      </>)}
      {selType === "audio" && (<>
        <p className="text-xs text-dim">{sel.audio || "未连音频"}</p>
        <label className="flex items-center gap-2 text-xs text-dim">音量
          <Slider label="片段音量" min={0} max={1} step={0.05}
            value={Number(sel.shot.data.audioVolume) || 0.8}
            onChange={(v) => props.onUpdateShotData(sel.shot, { audioVolume: String(v) })} />
        </label>
        <Button size="sm" variant="ghost" disabled={props.readOnly}
          aria-label={`分离音频：片段 ${sel.index + 1} 的音频拆成音频卡（非人声伴奏分离）`}
          onClick={() => props.onStudioAction("separate-audio", sel.shot)}>
          <Volume2 size={ICON_SIZE.xs} /> 分离音频卡
        </Button>
      </>)}
      <Button size="sm" variant="ghost" disabled={props.readOnly}
        aria-label="剪辑结果回流画布成片卡"
        onClick={() => props.onStudioAction("backflow")}>结果回流成片卡</Button>
    </div>
  ) : <p className="p-3 text-xs text-dim">先在画布建镜头卡，再回来剪辑。</p>;
  return (
    <div ref={rootRef} role="dialog" aria-label="独立剪辑工作区"
      style={{ "--px": `${pxPerSec}px`, "--total": total,
        "--t": `${time * pxPerSec}px`,
        "--pv-filter": sel ? filterCss(sel.shot.data) : "none",
      } as React.CSSProperties}
      className="fixed inset-0 z-dialog flex flex-col bg-bg text-text">
      <header className="flex min-h-11 items-center gap-1.5 border-b border-border px-2 py-1">
        <IconButton size={44} aria-label="返回画布（保留位置与选中）" onClick={props.onClose}>
          <ArrowLeft size={ICON_SIZE.md} />
        </IconButton>
        <Film size={ICON_SIZE.sm} className="shrink-0 text-accent" />
        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-label font-medium">
          {props.boardName || "剪辑"} · {clips.length} 镜 · {fmt(total)}
        </span>
        <span className="hidden text-xs text-dim sm:inline" aria-label="保存状态">
          {props.mutating ? "保存中…" : "已保存"}</span>
        <IconButton size={44} aria-label="撤销" disabled={!props.canUndo} onClick={props.onUndo}>
          <Undo2 size={ICON_SIZE.md} /></IconButton>
        <IconButton size={44} aria-label="重做" disabled={!props.canRedo} onClick={props.onRedo}>
          <Redo2 size={ICON_SIZE.md} /></IconButton>
        <Button size="sm" variant="ghost" aria-label="打开 AI 助手剪辑模式" onClick={props.onOpenAi}>
          <Sparkles size={ICON_SIZE.xs} /> AI 助手</Button>
        <Button size="sm" variant="primary" aria-label="导出：先预检逐镜来源" onClick={props.onExport}>
          导出</Button>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <aside aria-label="素材区"
          className={`${drawer === "mat" ? "absolute inset-y-0 left-0 z-panel flex w-64 bg-surface shadow-lg" : "hidden"} min-h-0 flex-col border-r border-border md:flex md:w-56 md:shrink-0`}>
          {matPanel}
        </aside>
        <main className="flex min-w-0 flex-1 flex-col gap-1 p-2">
          <div className={`relative mx-auto flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-card bg-surface-2 ${aspect === "9:16" ? "max-w-90" : aspect === "1:1" ? "max-w-130" : ""}`}>
            <div className="flex max-h-full w-full items-center justify-center [filter:var(--pv-filter)]">
            {sel?.media.kind === "video" && sel.media.url ? (
              <video ref={videoRef} key={sel.shot.id} src={sel.media.url}
                poster={sel.media.poster ?? undefined}
                className="max-h-full w-full object-contain" playsInline preload="metadata"
                aria-label={`预览片段 ${sel.index + 1}`} />
            ) : sel?.media.poster ? (
              <img src={sel.media.poster} alt={`片段 ${sel.index + 1} 预览`}
                className="max-h-full w-full object-contain" loading="lazy" decoding="async" />
            ) : (
              <p className="text-sm text-dim">{clips.length ? "这一镜还没有素材" : "还没有镜头卡"}</p>
            )}
            </div>
            {safe && <span aria-hidden="true"
              className="pointer-events-none absolute inset-[8%] rounded border border-dashed border-accent" />}
            {sel?.subtitle && selType !== "audio" && (
              <span className="absolute inset-x-3 bottom-2 overflow-hidden text-ellipsis whitespace-nowrap rounded-lg bg-surface px-2 py-1 text-center text-xs">
                {sel.subtitle}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <IconButton size={44} aria-label="上一帧" onClick={() => seek(time - 1 / 30)}>
              <ChevronLeft size={ICON_SIZE.md} /></IconButton>
            <IconButton size={44} aria-label={playing ? "暂停预览" : "播放预览"}
              onClick={() => {
                const next = !playing; setPlaying(next);
                if (next && time >= total) setTime(0);
                if (next) void videoRef.current?.play().catch(() => {});
                else videoRef.current?.pause();
              }}>
              {playing ? <Pause size={ICON_SIZE.md} /> : <Play size={ICON_SIZE.md} />}
            </IconButton>
            <IconButton size={44} aria-label="下一帧" onClick={() => seek(time + 1 / 30)}>
              <ChevronRight size={ICON_SIZE.md} /></IconButton>
            <span className="text-xs tabular-nums text-dim">{fmt(time)} / {fmt(total)}</span>
            <label className="flex items-center gap-1 text-xs text-dim">
              <Volume2 size={ICON_SIZE.xs} />
              <Slider label="预览音量" min={0} max={1} step={0.05}
                value={volume} className="w-20" onChange={setVolume} />
            </label>
            <ToggleChip size="sm" aria-pressed={safe} aria-label="安全框"
              onClick={() => setSafe(!safe)}>安全框</ToggleChip>
            {["16:9", "9:16", "1:1"].map((a) => (
              <ToggleChip key={a} size="sm" aria-pressed={aspect === a}
                aria-label={`画幅 ${a}`} onClick={() => setAspect(a)}>{a}</ToggleChip>
            ))}
            <IconButton size={44} aria-label="全屏预览"
              onClick={() => {
                const el = rootRef.current;
                if (el?.requestFullscreen) void el.requestFullscreen().catch(() =>
                  props.showNotice("当前环境不支持全屏"));
                else props.showNotice("当前环境不支持全屏");
              }}>
              <Maximize size={ICON_SIZE.md} /></IconButton>
            <span className="flex gap-1 md:hidden">
              <ToggleChip size="sm" aria-pressed={drawer === "mat"} aria-label="素材抽屉"
                onClick={() => setDrawer(drawer === "mat" ? "" : "mat")}>素材</ToggleChip>
              <ToggleChip size="sm" aria-pressed={drawer === "props"} aria-label="属性抽屉"
                onClick={() => setDrawer(drawer === "props" ? "" : "props")}>属性</ToggleChip>
            </span>
          </div>
        </main>
        <aside aria-label="属性区"
          className={`${drawer === "props" ? "absolute inset-y-0 right-0 z-panel flex w-64 bg-surface shadow-lg" : "hidden"} min-h-0 flex-col border-l border-border md:flex md:w-60 md:shrink-0`}>
          {propsPanel}
        </aside>
      </div>
      <section aria-label="多轨时间线" className="shrink-0 border-t border-border px-2 pb-safe pt-1"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          const node = props.nodes.find((n) => n.id === Number(e.dataTransfer.getData("text/plain")));
          if (node && node.kind !== "shot") applyMaterial(node);
        }}>
        <div className="flex flex-wrap items-center gap-1.5 pb-1">
          <span className="text-xs text-dim">时间线 · {clips.length} 镜 · {fmt(total)}</span>
          <ToggleChip size="sm" aria-pressed={snap} aria-label="吸附片段边界"
            onClick={() => setSnap(!snap)}>吸附</ToggleChip>
          <label className="flex items-center gap-1 text-xs text-dim">缩放
            <Slider label="时间线缩放" min={24} max={140} step={4}
              value={pxPerSec} className="w-24" onChange={setPxPerSec} />
          </label>
          <ToggleChip size="sm" aria-pressed={showMore} aria-label="更多剪辑工具（质检配乐字幕导出）"
            onClick={() => setShowMore(!showMore)}>更多工具</ToggleChip>
        </div>
        {clips.length === 0 ? (
          <p className="pb-2 text-xs text-dim">还没有镜头：返回画布建镜头卡，或用 AI 助手短剧模式拆分镜。</p>
        ) : (
          <ScrollRow label="多轨时间线" regionLabel="多轨时间线轨道" arrows={false} className="pb-1" contentClassName="block">
            <div className="relative ml-11 h-5 w-[max(320px,calc(var(--px)*var(--total)))] cursor-pointer" role="slider"
              aria-label="时间标尺播放头" aria-valuemin={0} aria-valuemax={total}
              aria-valuenow={Math.round(time * 10) / 10} tabIndex={0}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                seek((e.clientX - r.left) / pxPerSec);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") seek(time - 0.5);
                if (e.key === "ArrowRight") seek(time + 0.5);
              }}>
              <span className="flex h-full">
                {clips.map((c) => (
                  <span key={c.shot.id}
                    className="min-w-0 basis-0 overflow-hidden border-l border-border pl-1 text-xs text-dim"
                    style={{ flexGrow: c.dur }}>{fmt(c.start)}</span>
                ))}
              </span>
              <span aria-hidden="true"
                className="absolute left-(--t) top-0 h-full w-0.5 bg-accent" />
            </div>
            <div className="flex flex-col gap-1">
              {trackRow("视频", "video",
                (c) => `${c.index + 1} · ${c.media.label} · ${c.dur}秒${c.shot.data.transitionIn ? ` · ${c.shot.data.transitionIn}` : ""}`,
                "bg-accent-soft text-text")}
              {trackRow("字幕", "subtitle", (c) => c.subtitle || "无字幕", "bg-surface-2 text-text")}
              {trackRow("音频", "audio", (c) => c.audio || "未连音频", "bg-success-soft text-text")}
            </div>
          </ScrollRow>
        )}
        {showMore && <div className="max-h-[38vh] overflow-y-auto scroll-fade-y">{props.moreTools}</div>}
      </section>
    </div>
  );
}
