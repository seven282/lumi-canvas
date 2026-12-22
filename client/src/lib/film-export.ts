// WebAudio, record MP4/WebM. Plan math: lib/shot-pipeline.ts.
import { loadImageElement } from "./image-hash-annotations";
import { fetchRequired } from "./export-fetch";
import { mapWithConcurrency } from "./canvas-png-scale";
import { planFilmExport, type PipelineAudio, type PipelineShot } from "./shot-pipeline";
import { bezierOf, cutOffsetOf, exportFpsOf, frameInterpOn, handleOf, motionBlurOn, parsePropKeyframes, parseSpeedKeyframes, pipPlanAt, pipTransitionOf, pushCapOf, remapSpeedProgress, samplePropKeyframe, transAlignOf, transFeatherOf, type PipTransition } from "./keyframe-motion";

export interface FilmExportShot extends PipelineShot {
  imageUrl: string | null;
  /** BYOK generated clip: preferred over the image animation for this segment when present. */
  videoUrl?: string | null;
}

const W = 720;
const H = 1280;

interface LayerTransform {
  dx?: number; dy?: number; rotate?: number; opacity?: number; mask?: number;
}
function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLVideoElement,
  scale: number,
  dx: number,
  tr: LayerTransform = {},
) {
  const iw = img instanceof HTMLVideoElement ? img.videoWidth : img.naturalWidth;
  const ih = img instanceof HTMLVideoElement ? img.videoHeight : img.naturalHeight;
  if (!iw || !ih) return;
  const s = Math.max(W / iw, H / ih) * scale;
  const dw = iw * s;
  const dh = ih * s;
  ctx.save();
  if (tr.mask != null && tr.mask < 100) {
    ctx.beginPath();
    ctx.rect(0, 0, (W * tr.mask) / 100, H);
    ctx.clip();
  }
  ctx.globalAlpha *= tr.opacity ?? 1;
  ctx.translate(W / 2 + dx + (tr.dx ?? 0), H / 2 + (tr.dy ?? 0));
  if (tr.rotate) ctx.rotate((tr.rotate * Math.PI) / 180);
  ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}

function drawSubtitle(ctx: CanvasRenderingContext2D, text: string) {
  if (!text) return;
  ctx.font = "600 44px sans-serif";
  const tw = ctx.measureText(text).width;
  const x = (W - tw) / 2;
  const y = H - 190;
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = "#3c2a1c";
  ctx.beginPath();
  ctx.roundRect(x - 28, y - 18, tw + 56, 84, 34);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#fffaf0";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + 24);
}

export interface FilmExportOptions {
  /** video: every shot must be a real clip. image: ignore clips. mixed: clips where present, image fallback listed
   *  in preflight. A clip that fails to load is an error naming the shot in video/mixed — never a silent swap. */
  mode?: "video" | "image" | "mixed";
  signal?: AbortSignal;
}

export async function exportMergedFilm(
  shots: FilmExportShot[],
  audios: PipelineAudio[],
  onProgress?: (pct: number) => void,
  opts: FilmExportOptions = {},
): Promise<{ blob: Blob; ext: string; totalSec: number;
  videoCount: number; imageCount: number; audioWarnings: string[] }> {
  const mode = opts.mode ?? "mixed";
  const checkAbort = () => {
    if (opts.signal?.aborted) throw new Error("导出已取消");
  };
  const plan = planFilmExport(shots, audios);
  if (plan.segments.length === 0) throw new Error("还没有镜头卡，先建镜头再合并导出");
  if (mode === "video") {
    const missing = shots.filter((x) => !x.videoUrl);
    if (missing.length > 0)
      throw new Error(
        `真视频成片缺 ${missing.length} 镜：${missing.map((x) => x.title || "未命名镜头").join("、")}，先逐镜生成再导出`);
  }
  const images = new Map<number, HTMLImageElement>();
  // v1.6.91: shots sharing a first frame decode it once.
  const byUrl = new Map<string, HTMLImageElement>();
  for (const shot of shots) {
    checkAbort();
    const needsImage = mode === "image" || !shot.videoUrl;
    if (!needsImage) continue;
    if (!shot.imageUrl)
      throw new Error(`「${shot.title || "未命名镜头"}」没有首帧图，无法导出这一镜`);
    const cached = byUrl.get(shot.imageUrl);
    if (cached) {
      images.set(shot.id, cached);
      continue;
    }
    const res = await fetchRequired(shot.imageUrl);
    if (!res.ok)
      throw new Error(`「${shot.title || "未命名镜头"}」首帧图读取失败（${res.status}），刷新画布再试`);
    const url = URL.createObjectURL(await res.blob());
    try {
      const img = await loadImageElement(url);
      byUrl.set(shot.imageUrl, img);
      images.set(shot.id, img);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const videos = new Map<number, HTMLVideoElement>();
  const allVideoEls: HTMLVideoElement[] = [];
  const videoUrls: string[] = [];
  // #535 full release: pause + drop src + load() forces the decoder
  // to free buffers; revoking alone left elements holding blobs.
  const releaseVideos = () => {
    for (const video of allVideoEls) {
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch { /* element already detached */ }
    }
    videos.clear();
    allVideoEls.length = 0;
    for (const u of videoUrls) URL.revokeObjectURL(u);
    videoUrls.length = 0;
  };
  if (mode !== "image") {
    // #535 prefetch at most 3 clips at once (was serial fetch+decode
    // per shot); failures keep shot order for the error message.
    const clipShots = shots.filter((s) => s.videoUrl);
    const results = await mapWithConcurrency(clipShots, 3, async (shot) => {
      try {
        checkAbort();
        const res = await fetchRequired(shot.videoUrl, { signal: opts.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const video = document.createElement("video");
        allVideoEls.push(video);
        video.muted = true;
        video.playsInline = true;
        video.preload = "auto";
        const objectUrl = URL.createObjectURL(await res.blob());
        videoUrls.push(objectUrl);
        video.src = objectUrl;
        await new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error("读取超时")), 8000);
          video.onloadeddata = () => { clearTimeout(timer); resolve(); };
          video.onerror = () => { clearTimeout(timer); reject(new Error("解码失败")); };
        });
        if (!video.videoWidth) throw new Error("解码失败");
        return { shot, video, error: null as Error | null };
      } catch (e) {
        return { shot, video: null, error: e instanceof Error ? e : new Error("未知错误") };
      }
    });
    for (const r of results) if (r.video) videos.set(r.shot.id, r.video);
    const failed = results.find((r) => r.error);
    if (failed) {
      releaseVideos();
      if (opts.signal?.aborted || failed.error?.message === "导出已取消")
        throw new Error("导出已取消");
      throw new Error(
        `「${failed.shot.title || "未命名镜头"}」真视频读取失败（${failed.error?.message ?? "未知错误"}），未用图片替代；只重出这一镜再导出`);
    }
  }
  // #535 every exit below (unsupported recorder, abort, success)
  // releases the clip elements and their ObjectURLs.
  try {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("这个浏览器不支持画布导出");
  const streamFn = (canvas as HTMLCanvasElement & {
    captureStream?: (fps: number) => MediaStream;
  }).captureStream;
  if (!streamFn || typeof MediaRecorder === "undefined") {
    throw new Error("这个浏览器不支持录制成片，换 Chrome/Edge 再试");
  }
  let audioCtx: AudioContext | null = null;
  const tracks: MediaStreamTrack[] = [
    ...streamFn.call(canvas, Math.max(...shots.map((x) => exportFpsOf(x.data)), 30)).getVideoTracks(),
  ];
  // Review18 #587: audio failures are explicit warnings in the
  // result, never a silent mute behind a success notice.
  const audioWarnings: string[] = [];
  if (plan.audioClips.length > 0 && typeof AudioContext === "undefined")
    audioWarnings.push(...plan.audioClips.map((c) => c.title || "音频"));
  if (plan.audioClips.length > 0 && typeof AudioContext !== "undefined") {
    audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();
    tracks.push(...dest.stream.getAudioTracks());
    for (const clip of plan.audioClips) {
      try {
        const res = await fetchRequired(clip.url);
        if (!res.ok) { audioWarnings.push(clip.title || "音频"); continue; }
        const buffer = await audioCtx.decodeAudioData(await res.arrayBuffer());
        const source = audioCtx.createBufferSource();
        source.buffer = buffer;
        const gain = audioCtx.createGain();
        const level = Math.pow(10, clip.gainDb / 20);
        const t0 = audioCtx.currentTime + clip.startSec;
        const tEnd = t0 + buffer.duration;
        gain.gain.setValueAtTime(clip.fadeInSec > 0 ? 0 : level, t0);
        if (clip.fadeInSec > 0) {
          gain.gain.linearRampToValueAtTime(level, t0 + clip.fadeInSec);
        }
        if (clip.fadeOutSec > 0) {
          gain.gain.setValueAtTime(level, Math.max(t0, tEnd - clip.fadeOutSec),);
          gain.gain.linearRampToValueAtTime(0, tEnd);
        }
        source.connect(gain).connect(dest);
        source.start(t0);
      } catch {
        // One unreadable clip must not sink the whole export,
        // but it is named in the result warnings (#587).
        audioWarnings.push(clip.title || "音频");
      }
    }
  }
  const mime =
    ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(
      (m) => MediaRecorder.isTypeSupported(m),
    ) ?? "";
  if (!mime) throw new Error("这个浏览器不支持录制成片，换 Chrome/Edge 再试");
  const recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: 6_000_000, });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
  const stopped = new Promise<void>((resolve) => { recorder.onstop = () => resolve(); });
  const shotById = new Map(shots.map((s) => [s.id, s]));
  const layer = document.createElement("canvas");
  layer.width = W;
  layer.height = H;
  const layerCtx = layer.getContext("2d");
  const prevFrame = document.createElement("canvas");
  prevFrame.width = W;
  prevFrame.height = H;
  const prevCtx = prevFrame.getContext("2d");
  let hasPrev = false;
  const drawAt = (elapsed: number) => {
    const idx = plan.segments.findIndex((s) => elapsed < s.startSec + s.durationSec,);
    const seg = plan.segments[idx === -1 ? plan.segments.length - 1 : idx];
    if (!seg) return;
    const local = Math.min(seg.durationSec, Math.max(0, elapsed - seg.startSec),);
    const progress = seg.durationSec > 0 ? local / seg.durationSec : 1;
    const segData = shotById.get(seg.shotId)?.data ?? {};
    const bezier = bezierOf(segData);
    const propFrames = parsePropKeyframes(segData.propKeyframes);
    const sourceProgress = remapSpeedProgress(parseSpeedKeyframes(segData.speedKeyframes), progress,);
    const kf = samplePropKeyframe(propFrames, progress * 100, bezier);
    const camera = segData.camera ?? "";
    const push = pushCapOf(segData) / 100;
    const scale = (/推近|推/.test(camera)
      ? 1 + push * sourceProgress
      : /拉远|拉/.test(camera) ? 1 + push - push * sourceProgress : 1.04) * kf.scale;
    const dx = /晃|摇/.test(camera) ? 7 * Math.sin(elapsed * 2 * Math.PI * 6) * (1 - progress * 0.6) : 0;
    ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(segData.bgColor ?? "")
      ? segData.bgColor! : "#fff4e2";
    ctx.fillRect(0, 0, W, H);
    const clip = videos.get(seg.shotId);
    const img = images.get(seg.shotId);
    const source = clip ?? img;
    const drawSource = (tr: LayerTransform, atScale: number) => {
      if (!source) return;
      drawCover(ctx, source, clip ? kf.scale : atScale, dx, tr);
    };
    if (clip) {
      // Redundant-frame handles trim the usable source window.
      const head = handleOf(segData, "headHandle");
      const tail = handleOf(segData, "tailHandle");
      const clipLocal = head + sourceProgress *
        Math.max(0.1, seg.durationSec - head - tail);
      if (Math.abs(clip.currentTime - clipLocal) > 0.35)
        clip.currentTime = Math.min(clipLocal, Math.max(0, clip.duration - 0.05));
      if (clip.paused) void clip.play().catch(() => undefined);
    }
    // Motion blur (180° shutter): ghost copies along the keyframed path behind the current transform.
    if (motionBlurOn(segData) && source && propFrames.length > 1) {
      for (const back of [0.03, 0.015]) {
        const ghost = samplePropKeyframe(propFrames, Math.max(0, progress - back) * 100, bezier,);
        drawSource(
          { dx: ghost.x, dy: ghost.y, rotate: ghost.rotate,
            opacity: ghost.opacity * 0.16, mask: ghost.mask },
          scale * (ghost.scale / Math.max(kf.scale, 0.01)),
        );
      }
    }
    // over it with weight 1-e, so brightness never peaks mid-join. Circle/mask opt-in; hard cut joins unblended.
    const next = plan.segments[(idx === -1 ? plan.segments.length - 1 : idx) + 1];
    const remain = seg.durationSec - local;
    const chosen = pipTransitionOf(segData);
    const pip: PipTransition = segData.pipTransition ? chosen
      : /圆形/.test(seg.transition) ? "mask-circle"
      : /线性擦除/.test(seg.transition) ? "mask-linear"
      : /交叉溶解/.test(seg.transition) ? "cross"
      : /叠化/.test(seg.transition) ? "dissolve"
      : "cut";
    const fadeSec = pip === "cut" ? 0 : seg.crossfadeSec;
    const align = transAlignOf(segData);
    const outWin = align === "start" ? 0
      : align === "center" ? fadeSec / 2 : fadeSec;
    const remainEff = remain + cutOffsetOf(segData);
    const joining = next && fadeSec > 0 && outWin > 0 &&
      remainEff < outWin;
    const nextClip = joining ? videos.get(next.shotId) : undefined;
    const nextSource = joining
      ? nextClip ?? images.get(next.shotId) : undefined;
    const rawPlan = joining
      ? pipPlanAt(pip, align === "center" ? (outWin - remainEff) / fadeSec : 1 - remainEff / fadeSec, bezier)
      : null;
    const featherOverride = transFeatherOf(segData);
    const plan2 = rawPlan && featherOverride !== null
      ? { ...rawPlan, feather: featherOverride } : rawPlan;
    const dissolving = Boolean(plan2 && nextSource && pip === "cross" && !/淡|闪白|甩镜|遮挡/.test(seg.transition));
    if (dissolving && plan2 && nextSource) {
      drawCover(ctx, nextSource, plan2.scale * (nextClip ? 1 : 1.04), 0);
    }
    drawSource(
      { dx: kf.x, dy: kf.y, rotate: kf.rotate,
        opacity: kf.opacity * (dissolving && plan2 ? 1 - plan2.opacity : 1),
        mask: kf.mask },
      scale,
    );
    if (joining && plan2 && !dissolving) {
      if (!/淡|闪白|甩镜|遮挡/.test(seg.transition) && nextSource) {
        if (plan2.maskKind === "none" || !layerCtx) {
          drawCover(ctx, nextSource, plan2.scale * (nextClip ? 1 : 1.04), 0,
            { opacity: plan2.opacity });
        } else {
          layerCtx.clearRect(0, 0, W, H);
          drawCover(layerCtx, nextSource, nextClip ? 1 : 1.04, 0);
          layerCtx.globalCompositeOperation = "destination-in";
          const feather = plan2.feather;
          if (plan2.maskKind === "circle") {
            const r = plan2.maskPos * Math.hypot(W, H) * 0.8;
            const grad = layerCtx.createRadialGradient(W / 2, H / 2, Math.max(0, r * (1 - feather * 2)), W / 2, H / 2, Math.max(1, r));
            grad.addColorStop(0, "#000");
            grad.addColorStop(1, "transparent");
            layerCtx.fillStyle = grad;
          } else {
            const diag = plan2.maskKind === "diagonal";
            const edge = plan2.maskPos * (diag ? W + H * 0.4 : W);
            const grad = diag
              ? layerCtx.createLinearGradient(edge - W * feather - H * 0.4, 0, edge, H)
              : layerCtx.createLinearGradient(edge - W * feather, 0, edge, 0);
            grad.addColorStop(0, "#000");
            grad.addColorStop(1, "transparent");
            layerCtx.fillStyle = grad;
          }
          layerCtx.fillRect(0, 0, W, H);
          layerCtx.globalCompositeOperation = "source-over";
          ctx.drawImage(layer, 0, 0);
        }
      } else if (/淡|闪白/.test(seg.transition)) {
        ctx.globalAlpha = plan2.opacity;
        ctx.fillStyle = seg.transition.includes("闪白") ? "#ffffff" : "#000000";
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    }
    // Incoming half of a start/centre-aligned join: previous
    // shot fades out over this one (dissolve/cross/PiP kinds).
    const prevSeg = plan.segments[(idx === -1
      ? plan.segments.length - 1 : idx) - 1];
    if (prevSeg && prevSeg.crossfadeSec > 0) {
      const prevData = shotById.get(prevSeg.shotId)?.data ?? {};
      const prevAlign = transAlignOf(prevData);
      const inWin = prevAlign === "start" ? prevSeg.crossfadeSec
        : prevAlign === "center" ? prevSeg.crossfadeSec / 2 : 0;
      const prevPip = pipTransitionOf(prevData);
      if (inWin > 0 && local < inWin && prevPip !== "cut") {
        const pIn = prevAlign === "start" ? local / prevSeg.crossfadeSec : 0.5 + local / prevSeg.crossfadeSec;
        const inPlan = pipPlanAt(prevPip, pIn, bezierOf(prevData));
        const prevSource = videos.get(prevSeg.shotId) ??
          images.get(prevSeg.shotId);
        if (prevSource && inPlan.maskKind === "none") {
          drawCover(ctx, prevSource, 1.04, 0,
            { opacity: 1 - inPlan.opacity });
        }
      }
    }
    // so fast moves gain in-between steps instead of juddering.
    if (frameInterpOn(segData) && prevCtx) {
      if (hasPrev) {
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.drawImage(prevFrame, 0, 0);
        ctx.restore();
      }
      prevCtx.clearRect(0, 0, W, H);
      prevCtx.drawImage(canvas, 0, 0);
      hasPrev = true;
    }
    // Subtitle follows the cut offset: previous line holds until the shifted boundary, then this segment's line.
    const prevForSub = plan.segments[(idx === -1
      ? plan.segments.length - 1 : idx) - 1];
    drawSubtitle(ctx, local < seg.subtitleShiftSec && prevForSub
      ? prevForSub.subtitle : seg.subtitle);
  };
  drawAt(0);
  recorder.start(200);
  try {
  const start = performance.now();
  await new Promise<void>((resolve, reject) => {
    const tick = () => {
      if (opts.signal?.aborted) {
        reject(new Error("导出已取消"));
        return;
      }
      const elapsed = (performance.now() - start) / 1000;
      drawAt(elapsed);
      onProgress?.(Math.min(100, Math.round((elapsed / plan.totalSec) * 100)),);
      if (elapsed >= plan.totalSec) resolve();
      else window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  });
  } finally {
    if (recorder.state !== "inactive") recorder.stop();
    await stopped;
  }
  if (audioCtx) await audioCtx.close().catch(() => undefined);
  return {
    blob: new Blob(chunks, { type: mime.split(";")[0] }),
    ext: mime.includes("mp4") ? "mp4" : "webm",
    totalSec: plan.totalSec,
    videoCount: videos.size,
    imageCount: shots.length - videos.size,
    audioWarnings,
  };
  } finally {
    releaseVideos();
  }
}
