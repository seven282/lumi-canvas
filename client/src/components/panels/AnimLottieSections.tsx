// Lottie sections: player + inspector section,
import { sanitizeFileBase } from "../../lib/primitives";
import { Badge } from "../ui/Feedback";
import { ICON_SIZE } from "../../lib/tokens";
import { fetchRequired } from "../../lib/export-fetch";
import { LOTTIE_SPEEDS, type LottieLoop, type LottieSettings, buildLottieHtmlPage, lottieSettingsOf, lottieSettingsToData, lottieSummaryOf, parseLottieJson } from "../../lib/lottie";
import { requestSaveTarget, saveNoticeText, saveTextFile } from "../../lib/save-file";
import type { CanvasNode, StringMap } from "../../lib/types";
import { useLottiePlayback } from "../../hooks/useLottiePlayback";
import { loadLottiePlayer } from "../../lib/lottie-player";
import { Button, IconButton } from "../ui/Button";
import { Segmented } from "../ui/Controls";
import { CirclePlay, Download, Pause, Play, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ShowNotice, VoidFn } from "../../lib/app-shared";

export interface LottieAnimHandle {
  play: VoidFn;
  pause: VoidFn;
  destroy: VoidFn;
  setSpeed: (n: number) => void;
  setDirection: (d: number) => void;
  addEventListener: (name: string, cb: VoidFn) => void;
}
const LOTTIE_CACHE_MAX = 24;
export const lottieTextCache = new Map<string, Promise<string>>();
export function fetchLottieText(url: string): Promise<string> {
  let p = lottieTextCache.get(url);
  if (p) { // LRU touch (#485): unbounded cache pinned every JSON.
    lottieTextCache.delete(url); lottieTextCache.set(url, p);
    return p;
  }
  p = fetchRequired(url).then(async (res) => { if (!res.ok) throw new Error("fetch failed"); return res.text(); });
  p.catch(() => lottieTextCache.delete(url));
  lottieTextCache.set(url, p);
  while (lottieTextCache.size > LOTTIE_CACHE_MAX) {
    const oldest = lottieTextCache.keys().next().value;
    if (oldest == null) break;
    lottieTextCache.delete(oldest);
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
  // arrives while the JSON is still loading must not autoplay on arrival.
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    void (async () => {
      try {
        const [text, player] = await Promise.all([
          fetchLottieText(url),
          // Player loads on demand from CDN (lib/lottie-player): the single-file platform bundle inlines dynamic
          // import(), so bundling lottie-web taxed every open.
          loadLottiePlayer(),
        ]);
        if (cancelled || !hostRef.current) return;
        const parsed = parseLottieJson(text);
        if (!parsed.ok) {
          setFailed(true);
          return;
        }
        hostRef.current.textContent = "";
        const anim = player.loadAnimation({
          container: hostRef.current,
          renderer: "svg",
          loop: loop !== "once",
          // Paused loads render the first frame and stay there.
          autoplay: playingRef.current,
          // lottie-web mutates the data it is given; hand it a copy.
          animationData: parsed.data,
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
  }, [url, loop]);

  useEffect(() => { animRef.current?.setSpeed(speed); }, [speed]);
  useEffect(() => {
    const anim = animRef.current;
    if (!anim) return;
    if (playing) anim.play();
    else anim.pause();
  }, [playing]);

  if (failed) {
    return (
      <div className={`flex items-center justify-center px-3 text-center text-xs text-dim ${props.className ?? ""}`}>
        动画加载失败，点顶栏上传图标重新选文件
      </div>
    );
  }
  return <div ref={hostRef} aria-hidden="true" className={props.className} />;
}

/** Lottie 属性区：大预览 + 播放/速度/循环 + 导出 JSON / HTML 播放页 / 替换文件。Settings autosave with the inspector. */
export function LottieSection(props: {
  node: CanvasNode;
  title: string;
  data: StringMap;
  onPatch: (patch: StringMap) => void;
  onPickLottie: VoidFn;
  showNotice: ShowNotice;
}) {
  const s = lottieSettingsOf(props.data);
  // stays paused — lib/lottie-playback.ts via useLottiePlayback.
  const { playing, toggle, observeRef } = useLottiePlayback();
  const [busy, setBusy] = useState<"json" | "html" | null>(null);
  const patch = (next: LottieSettings) => props.onPatch(lottieSettingsToData(next));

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
      props.showNotice("导出失败，确认动画可播");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <div
        ref={observeRef}
        className="checkerboard relative aspect-[4/3] overflow-hidden rounded-card border border-border"
      >
        {props.node.imageUrl ? (
          <LottiePlayer
            url={props.node.imageUrl}
            settings={s}
            playing={playing}
            className="absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center text-xs text-dim">
            <CirclePlay size={ICON_SIZE.lg} strokeWidth={1.6} />
            还没上传动画，点下面「上传 Lottie JSON」
          </div>
        )}
        <Badge tone="overlay" className="absolute left-2 top-2">
          {lottieSummaryOf(props.data)}
        </Badge>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <IconButton
          aria-label={playing ? "暂停 Lottie 预览" : "播放 Lottie 预览"}
          disabled={!props.node.imageUrl}
          onClick={toggle}
          variant="accent" className="shrink-0 justify-center"
        >
          {playing ? <Pause size={ICON_SIZE.sm} /> : <Play size={ICON_SIZE.sm} />}
        </IconButton>
        <span className="min-w-0 flex-1 truncate text-xs text-dim" title={props.data.fileName || "AE Bodymovin / LottieFiles 导出的 .json"} data-tooltip-text={props.data.fileName || "AE Bodymovin / LottieFiles 导出的 .json"}>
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
        options={([["loop","循环"],["pingpong","往返"],["once","单次"]] as const).map(([value,label])=>({value,label}))}
        onChange={(v) => patch({ ...s, loop: v })}
      />
      <div className="mt-3 grid grid-cols-2 gap-1.5" role="group" aria-label="导出 Lottie">
        <Button variant="ghost" size="sm" className="gap-1"
          aria-label="导出 Lottie JSON 文件"
          disabled={!props.node.imageUrl || busy != null}
          onClick={() => void runExport("json")} loading={busy === "json"}
        >
          <Download size={ICON_SIZE.sm} />
          Lottie JSON
        </Button>
        <Button variant="ghost" size="sm" className="gap-1"
          aria-label="导出 HTML 播放页（内嵌动画，引用 lottie-web 播放器）"
          disabled={!props.node.imageUrl || busy != null}
          onClick={() => void runExport("html")} loading={busy === "html"}
        >
          <Download size={ICON_SIZE.sm} />
          HTML 播放页
        </Button>
      </div>
      <Button variant="primary" className="mt-1.5 w-full"
        aria-label={props.node.imageUrl ? "替换 Lottie 动画文件" : "上传 Lottie JSON 动画文件"}
        onClick={props.onPickLottie}
      >
        <Upload size={ICON_SIZE.sm} /> {props.node.imageUrl ? "替换动画文件" : "上传 Lottie JSON"}
      </Button>
      <p className="ui-hint-mt2">
        画布上自动播放；导出 JSON 完整无损，表达式不在画布运行。
      </p>
    </div>
  );
}

