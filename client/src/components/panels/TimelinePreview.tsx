// Timeline preview + subject panel (v1.4.0 split from
// TimelinePanel.tsx): re-exported by TimelinePanel.tsx.
import { api } from "../../api";
import { animCssTransform, animLabel, animProgressAt, animSettingsOf, animTransform } from "../../lib/animation";
import { clamp, parseDurationSeconds } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { linkedOfKind, shotImageNode, shotSeqLabel, shotThumbUrl } from "../../lib/node-utils";
import { type CanvasEdge, type CanvasNode } from "../../lib/types";
import { parseVolumeDb } from "../../lib/video";
import { SafeImage } from "../canvas/SafeImage";
import { Input } from "../ui";
import { AssetsHeader } from "./BoardMenu";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Clapperboard, Fingerprint, Pause, Play, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

/** Timeline preview: plays shots in order — image, subtitle, linked audio. */
export function TimelinePreview(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  onSelect: (shot: CanvasNode) => void;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const shot = props.shots[Math.min(index, props.shots.length - 1)];
  const shotDur = shot ? clamp(parseDurationSeconds(shot.data.duration) || 3, 2, 10) : 3;
  useEffect(() => { setElapsed(0); }, [index]);
  useEffect(() => {
    if (!playing || !shot) return;
    const t = window.setInterval(() => setElapsed((v) => v + 0.1), 100);
    return () => window.clearInterval(t);
  }, [playing, shot]);
  useEffect(() => {
    if (elapsed < shotDur) return;
    if (index < props.shots.length - 1) setIndex(index + 1);
    else setPlaying(false);
  }, [elapsed, shotDur, index, props.shots.length]);
  const linkedAudio = shot ? linkedOfKind(props.nodes, props.edges, shot.id, ["audio"]).find((a) => a.imageUrl) : undefined;
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const db = parseVolumeDb(linkedAudio?.data.volume);
    el.volume = db == null ? 1 : clamp(Math.pow(10, db / 20), 0, 1);
    if (playing) void el.play().catch(() => undefined);
    else el.pause();
  }, [playing, index, linkedAudio?.id, linkedAudio?.data.volume]);
  if (!shot) return null;
  const thumb = shotThumbUrl(shot, props.nodes, props.edges);
  const animSrc = shotImageNode(shot, props.nodes, props.edges);
  const animSettings = animSrc ? animSettingsOf(animSrc.data) : null;
  const animTr =
    animSettings && animSettings.preset !== "none"
      ? animTransform(
          animSettings.preset,
          animProgressAt(elapsed, animSettings),
          animSettings.intensity,
          animSettings.easing,
        )
      : null;
  const subjects = linkedOfKind(props.nodes, props.edges, shot.id, ["subject", "character"]);
  return (
    <div role="dialog" aria-modal="true" aria-label="时间线预览" className="absolute inset-0 z-50 flex flex-col bg-black/92 backdrop-blur-sm">
      <div className="flex items-center gap-2 px-4 pt-safe-offset-3 text-white">
        <p className="flex-1 truncate text-sm font-semibold">
          镜 {shotSeqLabel(shot, index)} · {shot.title || "未命名镜头"}
          <span className="ml-2 text-xs font-normal text-white/60">{index + 1}/{props.shots.length}{subjects.length ? ` · ${subjects.map((x) => x.title || "主体").join("、")}` : ""}{index < props.shots.length - 1 ? ` · 转场 ${shot.data.transition || "硬切"}` : ""}</span>
        </p>
        <button type="button" aria-label="定位到当前镜头卡" onClick={() => { props.onSelect(shot); props.onClose(); }} className="shrink-0 rounded-full bg-white/12 px-3 py-1.5 text-xs font-medium">定位到卡</button>
        <button type="button" aria-label="关闭时间线预览" onClick={props.onClose} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/12">
          <X size={17} />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 px-4 py-3">
        {thumb ? (
          <img
            src={thumb}
            alt={`${shot.title || "镜头"}预览图`}
            className="absolute inset-0 m-auto max-h-full max-w-full rounded-2xl object-contain"
            style={
              animTr
                ? {
                    transform: animCssTransform(animTr),
                    opacity: animTr.opacity,
                    transition: "transform 100ms linear, opacity 100ms linear",
                  }
                : undefined
            } loading="lazy" decoding="async" />
        ) : (
          <div className="flex h-full items-center justify-center text-white/50"><Clapperboard size={44} /></div>
        )}
        {(shot.data.dialogue ?? "").trim() && (
          <p className="absolute inset-x-4 bottom-5 mx-auto w-fit max-w-[92%] rounded-xl bg-black/65 px-4 py-2 text-center text-base font-semibold leading-snug text-white">
            {shot.data.dialogue}
          </p>
        )}
      </div>
      <div className="px-4 pb-safe-offset-4">
        <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-100" style={{ width: `${clamp((elapsed / shotDur) * 100, 0, 100)}%` }} />
        </div>
        <div className="mt-3 flex items-center justify-center gap-2">
          <button type="button" aria-label="上一镜" disabled={index === 0} onClick={() => setIndex(Math.max(0, index - 1))} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35">
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            aria-label={playing ? "暂停预览" : "播放预览"}
            onClick={() => {
              if (!playing && index === props.shots.length - 1 && elapsed >= shotDur) { setIndex(0); setElapsed(0); }
              setPlaying((v) => !v);
            }}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)]"
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button type="button" aria-label="下一镜" disabled={index >= props.shots.length - 1} onClick={() => setIndex(Math.min(props.shots.length - 1, index + 1))} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/12 text-white disabled:opacity-35">
            <ChevronRight size={18} />
          </button>
          <span className="ml-2 text-xs tabular-nums text-white/60">{shot.data.duration || `${shotDur} 秒`}{animSettings && animLabel(animSettings) ? ` · 动画 ${animLabel(animSettings)}` : ""}{linkedAudio ? ` · 音频「${linkedAudio.title || "音频"}」` : ""}</span>
        </div>
      </div>
      {linkedAudio?.imageUrl && <audio key={linkedAudio.id} ref={audioRef} src={linkedAudio.imageUrl} preload="auto" />}
    </div>
  );
}

/** Subject library （主体库）: every subject/character across projects,
 *  insert into this canvas or reference straight onto the selected shot. */
export function SubjectPanel(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  readOnly: boolean;
  selectedShotTitle: string | null;
  onInsert: (id: number) => void;
  onInsertAndLink: (id: number) => void;
  onCreateSubject: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const library = useQuery({ queryKey: ["library"], queryFn: () => api.listLibrary({}) });
  const items = (library.data?.items ?? []).filter(
    (it) =>
      (it.kind === "subject" || it.kind === "character") &&
      (!query.trim() || it.title.toLowerCase().includes(query.trim().toLowerCase()) || it.summary.toLowerCase().includes(query.trim().toLowerCase())),
  );
  return (
    <aside
      aria-label="主体库"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader tab={props.tab} onTabChange={props.onTabChange} countLabel={`${items.length} 个主体`} onClose={props.onClose} />
      <div className="flex items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 text-[var(--dim)]" style={{ transform: "translateY(-50%)" }} />
          <Input
            aria-label="搜索主体"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索主体…"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!props.readOnly && (
          <button type="button" aria-label="新建主体卡" onClick={props.onCreateSubject} className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]">
            <Plus size={13} /> 主体
          </button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {library.isPending && <p className="px-2 py-6 text-center text-sm text-[var(--dim)]">加载主体库…</p>}
        {!library.isPending && items.length === 0 && (
          <p className="px-3 py-8 text-center text-sm leading-relaxed text-[var(--dim)]">
            还没有主体。建一张主体卡，挂多张参考图、写一致性提示词，镜头引用后生成自动带上。
          </p>
        )}
        {items.map((it) => (
          <div key={it.id} className="mb-1.5 flex items-center gap-2.5 rounded-2xl bg-[var(--surface-2)] p-2">
            {it.imageUrl ? (
              <SafeImage src={it.imageUrl} alt="" compact className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Fingerprint size={22} /></span>
            )}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{it.title || "未命名主体"}</span>
              <span className="block truncate text-xs text-[var(--dim)]">{it.boardName} · {KIND_META[it.kind].label}</span>
              <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-[var(--dim)]">{it.summary || "还没写外观/提示词"}</span>
            </span>
            {!props.readOnly && (
              <span className="flex shrink-0 flex-col gap-1">
                <button type="button" aria-label={`把主体「${it.title || "未命名"}」放入当前画布`} onClick={() => props.onInsert(it.id)} className="rounded-full bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium">
                  放入画布
                </button>
                {props.selectedShotTitle && (
                  <button type="button" aria-label={`把主体「${it.title || "未命名"}」引用到当前镜头`} onClick={() => props.onInsertAndLink(it.id)} className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--on-accent)]">
                    引用到镜头
                  </button>
                )}
              </span>
            )}
          </div>
        ))}
      </div>
      {props.selectedShotTitle && (
        <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs text-[var(--dim)]">
          当前镜头「{props.selectedShotTitle}」：点「引用到镜头」直接连上，生成自动带主体提示词。
        </p>
      )}
    </aside>
  );
}

/** Card-search navigation state, owned by the canvas so it
 *  outlives the asset panel (see the floating capsule). */
