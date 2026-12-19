// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { type AnimExportFormat, animFileName, animOutputSize, renderAnimatedBlob } from "../../lib/anim-export";
import { ANIM_PRESETS, ANIM_SIZES, ANIM_SPEEDS, type AnimBg, type AnimEasing, type AnimLoop, type AnimSettings, STICKER_SETTINGS, animCssTransform, animLabel, animPresetOf, animProgressAt, animSettingsOf, animSettingsToData, animTransform, cycleSec, exportDurationSec } from "../../lib/animation";
import { parseDurationSeconds, sanitizeFileBase } from "../../lib/core";
import { loadImageElement } from "../../lib/image-tools";
import { LOTTIE_SPEEDS, type LottieLoop, type LottieSettings, buildImageLottie, buildLottieHtmlPage, lottieSettingsOf, lottieSettingsToData, lottieSummaryOf, parseLottieJson } from "../../lib/lottie";
import { requestSaveTarget, saveBlob, saveNoticeText, saveTextFile } from "../../lib/save-file";
import { type CanvasNode } from "../../lib/types";
import { Segmented, Spinner } from "../ui";
import { CirclePlay, Download, Pause, Play, RotateCcw, Upload, Wand2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export interface LottieAnimHandle {
  play: () => void;
  pause: () => void;
  destroy: () => void;
  setSpeed: (n: number) => void;
  setDirection: (d: number) => void;
  addEventListener: (name: string, cb: () => void) => void;
}
export const lottieTextCache = new Map<string, Promise<string>>();
export function fetchLottieText(url: string): Promise<string> {
  let p = lottieTextCache.get(url);
  if (!p) {
    p = fetch(url).then(async (res) => {
      if (!res.ok) throw new Error("fetch failed");
      return res.text();
    });
    p.catch(() => lottieTextCache.delete(url));
    lottieTextCache.set(url, p);
  }
  return p;
}

export function LottiePlayer(props: {
  url: string;
  settings: LottieSettings;
  playing: boolean;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const animRef = useRef<LottieAnimHandle | null>(null);
  const [failed, setFailed] = useState(false);
  const { url } = props;
  const loop = props.settings.loop;
  const speed = props.settings.speed;
  const playing = props.playing;

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void (async () => {
      try {
        const [text, mod] = await Promise.all([
          fetchLottieText(url),
          // Light build: SVG renderer without the expression
          // engine (the full player's eval is refused by the
          // closed-bundle build); shape/mask/keyframe animations
          // — the overwhelming majority — play identically.
          import("lottie-web/build/player/lottie_light"),
        ]);
        if (cancelled || !hostRef.current) return;
        const parsed = parseLottieJson(text);
        if (!parsed.ok) {
          setFailed(true);
          return;
        }
        hostRef.current.textContent = "";
        const anim = mod.default.loadAnimation({
          container: hostRef.current,
          renderer: "svg",
          loop: loop !== "once",
          autoplay: playing,
          // lottie-web mutates the data it is given; hand it a copy.
          animationData: JSON.parse(text) as Record<string, unknown>,
        }) as unknown as LottieAnimHandle;
        anim.setSpeed(speed);
        if (loop === "pingpong") {
          let dir = 1;
          anim.addEventListener("loopComplete", () => {
            dir = -dir;
            anim.setDirection(dir);
            anim.play();
          });
        }
        animRef.current = anim;
      } catch {
        if (!cancelled) setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      animRef.current?.destroy();
      animRef.current = null;
    };
    // speed/playing are applied by the effects below, no remount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, loop]);

  useEffect(() => {
    animRef.current?.setSpeed(speed);
  }, [speed]);
  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (playing) anim.play();
    else anim.pause();
  }, [playing]);

  if (failed) {
    return (
      <div className={`flex items-center justify-center px-3 text-center text-xs text-[var(--dim)] ${props.className ?? ""}`}>
        动画加载失败，点顶栏上传图标重新选文件
      </div>
    );
  }
  return <div ref={hostRef} aria-hidden="true" className={props.className} />;
}

/** Lottie 属性区：大预览 + 播放/速度/循环 + 导出 JSON / HTML
 *  播放页 / 替换文件。Settings autosave with the inspector. */
export function LottieSection(props: {
  node: CanvasNode;
  title: string;
  data: Record<string, string>;
  onPatch: (patch: Record<string, string>) => void;
  onPickLottie: () => void;
  showNotice: (t: string) => void;
}) {
  const s = lottieSettingsOf(props.data);
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [playing, setPlaying] = useState(!reducedMotion);
  const [busy, setBusy] = useState<"json" | "html" | null>(null);
  const patch = (next: LottieSettings) => props.onPatch(lottieSettingsToData(next));
  const checker =
    "repeating-conic-gradient(rgba(128,128,140,0.22) 0% 25%, rgba(128,128,140,0.05) 0% 50%) 0 0 / 18px 18px";

  const runExport = async (format: "json" | "html") => {
    if (busy || !props.node.imageUrl) return;
    const base = sanitizeFileBase(props.title || "Lottie动画", "Lottie动画");
    const filename = `${base}.${format}`;
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setBusy(format);
    try {
      const text = await fetchLottieText(props.node.imageUrl);
      const result =
        format === "json"
          ? await saveTextFile(text, filename, "application/json;charset=utf-8", target)
          : await saveTextFile(
              buildLottieHtmlPage({ title: props.title || "Lottie 动画", animationJson: text, settings: s }),
              filename,
              "text/html;charset=utf-8",
              target,
            );
      props.showNotice(
        saveNoticeText(
          result,
          format === "json"
            ? "Lottie JSON，可直接给 App / Web / 小程序用"
            : "HTML 播放页，动画内嵌、引用 lottie-web 播放器",
        ),
      );
    } catch {
      props.showNotice("导出 Lottie 失败，确认这张卡的动画能播放后再试");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div
        className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[var(--border)]"
        style={{ background: checker }}
      >
        {props.node.imageUrl ? (
          <LottiePlayer
            url={props.node.imageUrl}
            settings={s}
            playing={playing}
            className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center text-xs text-[var(--dim)]">
            <CirclePlay size={22} strokeWidth={1.6} />
            还没上传动画，点下面「上传 Lottie JSON」
          </div>
        )}
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
          {lottieSummaryOf(props.data)}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          aria-label={playing ? "暂停 Lottie 预览" : "播放 Lottie 预览"}
          disabled={!props.node.imageUrl}
          onClick={() => setPlaying((v) => !v)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <span className="min-w-0 flex-1 truncate text-xs text-[var(--dim)]">
          {props.data.fileName || "AE Bodymovin / LottieFiles 导出的 .json"}
          {props.data.lottieW && props.data.lottieH
            ? ` · ${props.data.lottieW}×${props.data.lottieH}`
            : ""}
        </span>
      </div>
      <Segmented
        label="速度"
        value={s.speed}
        options={LOTTIE_SPEEDS.map((v) => ({ value: v, label: `${v}×` }))}
        onChange={(v) => patch({ ...s, speed: v })}
      />
      <Segmented<LottieLoop>
        label="循环"
        value={s.loop}
        options={[
          { value: "loop", label: "循环" },
          { value: "pingpong", label: "往返" },
          { value: "once", label: "单次" },
        ]}
        onChange={(v) => patch({ ...s, loop: v })}
      />
      <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label="导出 Lottie">
        <button
          type="button"
          aria-label="导出 Lottie JSON 文件"
          disabled={!props.node.imageUrl || busy != null}
          onClick={() => void runExport("json")}
          className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
        >
          {busy === "json" ? <Spinner size={14} /> : <Download size={14} />}
          Lottie JSON
        </button>
        <button
          type="button"
          aria-label="导出 HTML 播放页（内嵌动画，引用 lottie-web 播放器）"
          disabled={!props.node.imageUrl || busy != null}
          onClick={() => void runExport("html")}
          className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
        >
          {busy === "html" ? <Spinner size={14} /> : <Download size={14} />}
          HTML 播放页
        </button>
      </div>
      <button
        type="button"
        aria-label={props.node.imageUrl ? "替换 Lottie 动画文件" : "上传 Lottie JSON 动画文件"}
        onClick={props.onPickLottie}
        className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
      >
        <Upload size={15} /> {props.node.imageUrl ? "替换动画文件" : "上传 Lottie JSON"}
      </button>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        画布上自动播放；资产包 ZIP 会把动画收进 lottie/ 文件夹，选中这张卡在导出菜单里也能单独导出。带 AE 表达式的动画在画布上不跑表达式，导出的 JSON 本身完整无损。
      </p>
    </div>
  );
}

/** 图片动画 panel (Jimeng 图生视频 / CapCut 动效 pattern): preset
 *  grid, live preview with play/scrub, duration/speed/loop/intensity,
 *  on-device GIF / animated WebP / MP4 export, and a one-click
 *  sticker recipe for expression cards. Settings live in the card's
 *  data record and autosave with the rest of the inspector. */
export function ImageAnimSection(props: {
  node: CanvasNode;
  title: string;
  data: Record<string, string>;
  onPatch: (patch: Record<string, string>) => void;
  showNotice: (t: string) => void;
}) {
  const s = animSettingsOf(props.data);
  const settingsRef = useRef(s);
  settingsRef.current = s;
  const reducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [playing, setPlaying] = useState(!reducedMotion);
  const [exporting, setExporting] = useState<AnimExportFormat | "lottie" | null>(null);
  const [pct, setPct] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLInputElement | null>(null);
  const timeRef = useRef<HTMLSpanElement | null>(null);
  const elapsedRef = useRef(0);
  const anchorRef = useRef(0);

  const apply = useCallback((elapsed: number) => {
    const st = settingsRef.current;
    const tr = animTransform(st.preset, animProgressAt(elapsed, st), st.intensity, st.easing);
    if (imgRef.current) {
      imgRef.current.style.transform = animCssTransform(tr);
      imgRef.current.style.opacity = String(tr.opacity);
    }
    const period = Math.max(0.1, exportDurationSec(st, "gif"));
    const frac = Math.min(1, Math.max(0, st.loop === "once" ? elapsed / period : (elapsed % period) / period));
    if (fillRef.current) fillRef.current.style.width = `${frac * 100}%`;
    if (sliderRef.current && document.activeElement !== sliderRef.current) {
      sliderRef.current.value = String(Math.round(frac * 1000));
    }
    if (timeRef.current) {
      timeRef.current.textContent = `${(frac * period).toFixed(1)} / ${period.toFixed(1)}秒`;
    }
  }, []);

  useEffect(() => {
    if (!playing || s.preset === "none") {
      apply(elapsedRef.current);
      return;
    }
    let raf = 0;
    anchorRef.current = performance.now() - elapsedRef.current * 1000;
    const tick = (now: number) => {
      const st = settingsRef.current;
      elapsedRef.current = Math.max(0, (now - anchorRef.current) / 1000);
      if (st.loop === "once" && elapsedRef.current >= cycleSec(st)) {
        elapsedRef.current = cycleSec(st);
        apply(elapsedRef.current);
        setPlaying(false);
        return;
      }
      apply(elapsedRef.current);
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, s.preset, apply]);

  // Parameter edits while paused update the preview frame at once.
  useEffect(() => {
    if (!playing) apply(elapsedRef.current);
  });

  const patch = (next: AnimSettings) => props.onPatch(animSettingsToData(next));
  const pickPreset = (key: AnimSettings["preset"]) => {
    const preset = animPresetOf(key);
    patch({ ...s, preset: key, loop: preset.loop, easing: preset.easing });
    elapsedRef.current = 0;
    anchorRef.current = performance.now();
    setPlaying(key !== "none" && !reducedMotion);
  };

  const runExport = async (format: AnimExportFormat, override?: AnimSettings) => {
    const st = override ?? s;
    if (exporting || !props.node.imageUrl) return;
    if (st.preset === "none") {
      props.showNotice("先选一个动画预设，再导出动图");
      return;
    }
    setExporting(format);
    setPct(0);
    try {
      const predicted = animFileName(props.title, st, format === "video" ? "mp4" : format);
      const target = format === "video" ? undefined : await requestSaveTarget(predicted);
      if (target?.kind === "cancelled") {
        props.showNotice(saveNoticeText({ status: "cancelled", filename: predicted }));
        return;
      }
      if (format === "video") props.showNotice("正在录制短片，保持这个页面打开…");
      const { blob, ext } = await renderAnimatedBlob(props.node.imageUrl, st, format, (p) =>
        setPct((prev) => (p === prev ? prev : p)),
      );
      const result = await saveBlob(blob, animFileName(props.title, st, ext), target);
      props.showNotice(
        saveNoticeText(result, `${animLabel(st) ?? ""} · 长边 ${st.size}px`),
      );
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "导出动图失败，请再试一次");
    } finally {
      setExporting(null);
    }
  };

  // Preset -> Lottie JSON: the picture is embedded (resized to the
  // export size) and the preset becomes keyframed transform, the
  // same shape AE Bodymovin exports for App / Web use.
  const runLottieExport = async () => {
    if (exporting || !props.node.imageUrl) return;
    if (s.preset === "none") {
      props.showNotice("先选一个动画预设，再导出 Lottie");
      return;
    }
    const filename = animFileName(props.title, s, "json");
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    setExporting("lottie");
    try {
      const res = await fetch(props.node.imageUrl);
      if (!res.ok) throw new Error("图片读取失败，确认这张卡的图片能打开");
      const objectUrl = URL.createObjectURL(await res.blob());
      try {
        const img = await loadImageElement(objectUrl);
        const { w, h } = animOutputSize(img, s);
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("这个浏览器不支持画布导出");
        if (s.bg !== "transparent") {
          ctx.fillStyle = s.bg === "white" ? "#ffffff" : "#000000";
          ctx.fillRect(0, 0, w, h);
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, w, h);
        const lottie = buildImageLottie(s, {
          name: props.title || "图片动画",
          imageDataUri: canvas.toDataURL("image/png"),
          imageW: w,
          imageH: h,
        });
        const result = await saveTextFile(
          JSON.stringify(lottie),
          filename,
          "application/json;charset=utf-8",
          target,
        );
        props.showNotice(
          saveNoticeText(result, `${animLabel(s) ?? ""} · Lottie JSON，图片内嵌、关键帧驱动`),
        );
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "导出 Lottie 失败，请再试一次");
    } finally {
      setExporting(null);
    }
  };

  const shotDur = props.node.kind === "shot" ? parseDurationSeconds(props.data.duration) : 0;
  const checker =
    "repeating-conic-gradient(rgba(128,128,140,0.22) 0% 25%, rgba(128,128,140,0.05) 0% 50%) 0 0 / 18px 18px";
  return (
    <div>
      <div
        className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-[var(--border)]"
        style={{
          background:
            s.bg === "transparent" ? checker : s.bg === "white" ? "#ffffff" : "#000000",
        }}
      >
        {props.node.imageUrl && (
          <img
            ref={imgRef}
            src={props.node.thumbUrl ?? props.node.imageUrl}
            alt={`${props.title || "图片"}动画预览`}
            className="absolute inset-0 h-full w-full object-contain p-[3%]"
            draggable={false} loading="lazy" decoding="async" />
        )}
        <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white">
          {animLabel(s) ?? "静态图片 · 选预设开始动"}
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          aria-label={playing ? "暂停动画预览" : "播放动画预览"}
          disabled={s.preset === "none"}
          onClick={() => {
            if (!playing && s.loop === "once" && elapsedRef.current >= cycleSec(s)) {
              elapsedRef.current = 0;
            }
            setPlaying((v) => !v);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-40"
        >
          {playing && s.preset !== "none" ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button
          type="button"
          aria-label="从头播放动画预览"
          disabled={s.preset === "none"}
          onClick={() => {
            elapsedRef.current = 0;
            anchorRef.current = performance.now();
            apply(0);
            setPlaying(!reducedMotion);
          }}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] disabled:opacity-40"
        >
          <RotateCcw size={15} />
        </button>
        <div className="relative min-w-0 flex-1">
          <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div ref={fillRef} className="h-full rounded-full bg-[var(--accent)]" style={{ width: "0%" }} />
          </div>
          <input
            ref={sliderRef}
            type="range"
            aria-label="动画预览进度"
            min={0}
            max={1000}
            step={1}
            defaultValue={0}
            disabled={s.preset === "none"}
            onChange={(e) => {
              const period = Math.max(0.1, exportDurationSec(settingsRef.current, "gif"));
              elapsedRef.current = (Number(e.target.value) / 1000) * period;
              setPlaying(false);
              apply(elapsedRef.current);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </div>
        <span ref={timeRef} className="shrink-0 text-[11px] tabular-nums text-[var(--dim)]">
          0.0 / {exportDurationSec(s, "gif").toFixed(1)}秒
        </span>
      </div>

      {(["镜头", "表情"] as const).map((group) => (
        <div key={group} className="mt-3">
          <p className="text-xs font-medium text-[var(--dim)]">
            {group === "镜头" ? "镜头运动" : "表情动效"}
          </p>
          <div
            className={`mt-1.5 grid gap-1.5 ${group === "镜头" ? "grid-cols-5" : "grid-cols-4"}`}
            role="group"
            aria-label={`${group}动画预设`}
          >
            {ANIM_PRESETS.filter((p) => p.group === group).map((p) => (
              <button
                key={p.key}
                type="button"
                aria-label={`动画预设：${p.label}，${p.hint}`}
                aria-pressed={s.preset === p.key}
                title={p.hint}
                onClick={() => pickPreset(p.key)}
                className={`truncate rounded-xl px-1 py-2 text-[13px] font-medium ${
                  s.preset === p.key
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-2)]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      ))}

      <div className="mt-3 flex items-center gap-2">
        <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">时长</span>
        <input
          type="range"
          aria-label="动画单次时长（秒）"
          min={0.4}
          max={6}
          step={0.1}
          value={s.durationSec}
          onChange={(e) => patch({ ...s, durationSec: Number(e.target.value) })}
          className="min-w-0 flex-1"
        />
        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-[var(--dim)]">
          {s.durationSec.toFixed(1)}秒/次
        </span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">幅度</span>
        <input
          type="range"
          aria-label="动画幅度"
          min={0}
          max={100}
          step={1}
          value={Math.round(s.intensity * 100)}
          onChange={(e) => patch({ ...s, intensity: Number(e.target.value) / 100 })}
          className="min-w-0 flex-1"
        />
        <span className="w-16 shrink-0 text-right text-xs tabular-nums text-[var(--dim)]">
          {Math.round(s.intensity * 100)}%
        </span>
      </div>
      <Segmented
        label="速度"
        value={s.speed}
        options={ANIM_SPEEDS.map((v) => ({ value: v, label: `${v}×` }))}
        onChange={(v) => patch({ ...s, speed: v })}
      />
      <Segmented<AnimLoop>
        label="循环"
        value={s.loop}
        options={[
          { value: "loop", label: "循环" },
          { value: "pingpong", label: "往返" },
          { value: "once", label: "单次" },
        ]}
        onChange={(v) => patch({ ...s, loop: v })}
      />
      <Segmented<AnimEasing>
        label="缓动"
        value={s.easing}
        options={[
          { value: "smooth", label: "平滑" },
          { value: "linear", label: "匀速" },
        ]}
        onChange={(v) => patch({ ...s, easing: v })}
      />
      <Segmented<AnimBg>
        label="背景"
        value={s.bg}
        options={[
          { value: "transparent", label: "透明" },
          { value: "white", label: "白色" },
          { value: "black", label: "黑色" },
        ]}
        onChange={(v) => patch({ ...s, bg: v })}
      />
      <Segmented
        label="尺寸"
        value={s.size}
        options={ANIM_SIZES.map((v) => ({ value: v, label: String(v) }))}
        onChange={(v) => patch({ ...s, size: v })}
      />

      {shotDur > 0 && s.preset !== "none" && (
        <p className="mt-2.5 text-xs leading-relaxed text-[var(--dim)]">
          这一镜 {shotDur} 秒，动画单次 {cycleSec(s).toFixed(1)} 秒，时间线预览里和字幕、音频同轨对齐播放。
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label="导出动图">
        {(
          [
            ["gif", "GIF 动图"],
            ["webp", "WebP 动图"],
            ["video", "MP4 短片"],
          ] as [AnimExportFormat, string][]
        ).map(([format, label]) => (
          <button
            key={format}
            type="button"
            aria-label={`导出${label}`}
            disabled={s.preset === "none" || exporting != null}
            onClick={() => void runExport(format)}
            className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
          >
            {exporting === format ? (
              <>
                <Spinner size={14} /> {pct}%
              </>
            ) : (
              <>
                <Download size={14} /> {label}
              </>
            )}
          </button>
        ))}
        <button
          type="button"
          aria-label="导出 Lottie JSON（预设转关键帧，图片内嵌）"
          disabled={s.preset === "none" || exporting != null}
          onClick={() => void runLottieExport()}
          className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface-2)] px-2 py-2.5 text-[13px] font-semibold disabled:opacity-40"
        >
          {exporting === "lottie" ? (
            <Spinner size={14} />
          ) : (
            <CirclePlay size={14} />
          )}
          Lottie JSON
        </button>
      </div>
      <button
        type="button"
        aria-label="一键动态表情包：套用弹跳预设并导出透明 GIF"
        disabled={exporting != null}
        onClick={() => {
          patch(STICKER_SETTINGS);
          elapsedRef.current = 0;
          setPlaying(!reducedMotion);
          void runExport("gif", STICKER_SETTINGS);
        }}
        className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-40"
      >
        <Wand2 size={15} /> 一键动态表情包
        <span className="text-xs font-normal opacity-80">弹跳 · 透明 · 360 GIF</span>
      </button>
      <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
        {s.loop === "once"
          ? "单次模式：GIF / WebP / MP4 / Lottie 都只播一遍。"
          : "GIF / WebP / Lottie 无限循环，MP4 录两遍（本机不支持 MP4 时自动存 WebM）。"}
        选中卡片时画布上也会动，时间线预览自动带上这张图的动画。
      </p>
    </div>
  );
}
