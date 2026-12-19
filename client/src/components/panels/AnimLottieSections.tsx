// Lottie sections (v1.3.9 review split): player + inspector section,
// split verbatim out of AnimSections.tsx so every source file stays
// under the 700-line cap. AnimSections.tsx re-exports this module;
// existing imports hold.
import { sanitizeFileBase } from "../../lib/core";
import { LOTTIE_SPEEDS, type LottieLoop, type LottieSettings, buildLottieHtmlPage, lottieSettingsOf, lottieSettingsToData, lottieSummaryOf, parseLottieJson } from "../../lib/lottie";
import { requestSaveTarget, saveNoticeText, saveTextFile } from "../../lib/save-file";
import { type CanvasNode } from "../../lib/types";
import { useLottiePlayback } from "../../hooks/useLottiePlayback";
import { Segmented, Spinner } from "../ui";
import { CirclePlay, Download, Pause, Play, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";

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
  // Latest intent, read when the async load lands: a pause from
  // reduced motion / off-screen / background that arrives while
  // the JSON is still loading must not autoplay on arrival.
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const speedRef = useRef(speed);
  speedRef.current = speed;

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
          // Paused loads render the first frame and stay there.
          autoplay: playingRef.current,
          // lottie-web mutates the data it is given; hand it a copy.
          animationData: JSON.parse(text) as Record<string, unknown>,
        }) as unknown as LottieAnimHandle;
        anim.setSpeed(speedRef.current);
        if (!playingRef.current) anim.pause();
        if (loop === "pingpong") {
          let dir = 1;
          anim.addEventListener("loopComplete", () => {
            dir = -dir;
            anim.setDirection(dir);
            if (playingRef.current) anim.play();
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
  // Same autoplay policy as the canvas card (v1.4.2): reduced
  // motion / off-screen / background pause + resume, manual pause
  // stays paused — lib/lottie-playback.ts via useLottiePlayback.
  const { playing, toggle, observeRef } = useLottiePlayback();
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
        ref={observeRef}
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
          onClick={toggle}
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
        画布上自动播放（系统减少动态、卡片移出屏幕或切到后台时自动暂停，手动暂停不会自动恢复）；资产包 ZIP 会把动画收进 lottie/ 文件夹，选中这张卡在导出菜单里也能单独导出。带 AE 表达式的动画在画布上不跑表达式，导出的 JSON 本身完整无损。
      </p>
    </div>
  );
}

