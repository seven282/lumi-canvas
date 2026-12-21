// Merged-film export (v1.6.57): render the timeline's shots
// segment by segment on a canvas — per-shot camera move from
// the shot card, transition into the next segment, dialogue
// subtitle pill — while linked audio cards (配乐/音效/配音）
// mix through WebAudio at their planned gain/fades, and record
// the combined stream (MP4 where supported, WebM otherwise).
// Plan math lives in lib/shot-pipeline.ts (pure, tested).
import { loadImageElement } from "./image-hash-annotations";
import {
  planFilmExport,
  type PipelineAudio,
  type PipelineShot,
} from "./shot-pipeline";
import {
  bezierOf, exportFpsOf, frameInterpOn, motionBlurOn,
  parsePropKeyframes, parseSpeedKeyframes, pipPlanAt,
  pipTransitionOf, remapSpeedProgress, samplePropKeyframe,
  TRANSITION_SEC, type PipTransition,
} from "./keyframe-motion";

export interface FilmExportShot extends PipelineShot {
  imageUrl: string | null;
  /** BYOK generated clip (v1.6.58): preferred over the image
   *  animation for this segment when present. */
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

export async function exportMergedFilm(
  shots: FilmExportShot[],
  audios: PipelineAudio[],
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; ext: string; totalSec: number }> {
  const plan = planFilmExport(shots, audios);
  if (plan.segments.length === 0) throw new Error("还没有镜头卡，先建镜头再合并导出");
  const images = new Map<number, HTMLImageElement>();
  for (const shot of shots) {
    if (!shot.imageUrl) continue;
    const res = await fetch(shot.imageUrl);
    if (!res.ok) continue;
    const url = URL.createObjectURL(await res.blob());
    try {
      images.set(shot.id, await loadImageElement(url));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  // Generated clips: one muted <video> per shot that has one,
  // played in sync with its segment (image animation remains
  // the fallback for shots without a clip).
  const videos = new Map<number, HTMLVideoElement>();
  for (const shot of shots) {
    if (!shot.videoUrl) continue;
    try {
      const res = await fetch(shot.videoUrl);
      if (!res.ok) continue;
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      video.src = URL.createObjectURL(await res.blob());
      await new Promise<void>((resolve) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => resolve();
        setTimeout(resolve, 4000);
      });
      if (video.videoWidth) videos.set(shot.id, video);
    } catch {
      // Unreadable clip: fall back to the image animation.
    }
  }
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
  // Audio mix: decode each linked clip, schedule at its aligned
  // start with gain + fades into the recording stream.
  let audioCtx: AudioContext | null = null;
  const tracks: MediaStreamTrack[] = [
    ...streamFn.call(canvas, Math.max(...shots.map((x) => exportFpsOf(x.data)), 30)).getVideoTracks(),
  ];
  if (plan.audioClips.length > 0 && typeof AudioContext !== "undefined") {
    audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();
    tracks.push(...dest.stream.getAudioTracks());
    for (const clip of plan.audioClips) {
      try {
        const res = await fetch(clip.url);
        if (!res.ok) continue;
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
          gain.gain.setValueAtTime(
            level,
            Math.max(t0, tEnd - clip.fadeOutSec),
          );
          gain.gain.linearRampToValueAtTime(0, tEnd);
        }
        source.connect(gain).connect(dest);
        source.start(t0);
      } catch {
        // One unreadable clip must not sink the whole export.
      }
    }
  }
  const mime =
    ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(
      (m) => MediaRecorder.isTypeSupported(m),
    ) ?? "";
  if (!mime) throw new Error("这个浏览器不支持录制成片，换 Chrome/Edge 再试");
  const recorder = new MediaRecorder(new MediaStream(tracks), {
    mimeType: mime,
    videoBitsPerSecond: 6_000_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  const stopped = new Promise<void>((resolve) => {
    recorder.onstop = () => resolve();
  });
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
    const idx = plan.segments.findIndex(
      (s) => elapsed < s.startSec + s.durationSec,
    );
    const seg = plan.segments[idx === -1 ? plan.segments.length - 1 : idx];
    if (!seg) return;
    const local = Math.min(
      seg.durationSec,
      Math.max(0, elapsed - seg.startSec),
    );
    const progress = seg.durationSec > 0 ? local / seg.durationSec : 1;
    const segData = shotById.get(seg.shotId)?.data ?? {};
    const bezier = bezierOf(segData);
    const propFrames = parsePropKeyframes(segData.propKeyframes);
    // Speed curve remaps source time; property keyframes run
    // on output time so the authored move keeps its timing.
    const sourceProgress = remapSpeedProgress(
      parseSpeedKeyframes(segData.speedKeyframes), progress,
    );
    const kf = samplePropKeyframe(propFrames, progress * 100, bezier);
    const camera = segData.camera ?? "";
    const scale = (/推近|推/.test(camera)
      ? 1.02 + 0.08 * sourceProgress
      : /拉远|拉/.test(camera)
        ? 1.1 - 0.08 * sourceProgress
        : 1.04) * kf.scale;
    const dx = /晃|摇/.test(camera)
      ? 7 * Math.sin(elapsed * 2 * Math.PI * 6) * (1 - progress * 0.6)
      : 0;
    ctx.fillStyle = "#fff4e2";
    ctx.fillRect(0, 0, W, H);
    const clip = videos.get(seg.shotId);
    const img = images.get(seg.shotId);
    const source = clip ?? img;
    const drawSource = (tr: LayerTransform, atScale: number) => {
      if (!source) return;
      drawCover(ctx, source, clip ? kf.scale : atScale, dx, tr);
    };
    if (clip) {
      const clipLocal = sourceProgress * seg.durationSec;
      if (Math.abs(clip.currentTime - clipLocal) > 0.35)
        clip.currentTime = Math.min(clipLocal, Math.max(0, clip.duration - 0.05));
      if (clip.paused) void clip.play().catch(() => undefined);
    }
    // Motion blur (180° shutter): ghost copies along the
    // keyframed path behind the current transform.
    if (motionBlurOn(segData) && source && propFrames.length > 1) {
      for (const back of [0.03, 0.015]) {
        const ghost = samplePropKeyframe(
          propFrames, Math.max(0, progress - back) * 100, bezier,
        );
        drawSource(
          { dx: ghost.x, dy: ghost.y, rotate: ghost.rotate,
            opacity: ghost.opacity * 0.16, mask: ghost.mask },
          scale * (ghost.scale / Math.max(kf.scale, 0.01)),
        );
      }
    }
    drawSource(
      { dx: kf.x, dy: kf.y, rotate: kf.rotate, opacity: kf.opacity, mask: kf.mask },
      scale,
    );
    // Transition into the next segment (v1.6.62 去翻页感）:
    // default dissolve+zoom or circle diffusion over a short
    // 0.25s with wide feather; directional linear/diagonal
    // wipes only when explicitly chosen. Hard cut (explicit,
    // crossfadeSec 0 and no PiP preset) joins with no blend.
    const next = plan.segments[(idx === -1 ? plan.segments.length - 1 : idx) + 1];
    const remain = seg.durationSec - local;
    const chosen = pipTransitionOf(segData);
    const pip: PipTransition = chosen !== "none" ? chosen
      : /圆形/.test(seg.transition) ? "mask-circle"
      : /线性擦除/.test(seg.transition) ? "mask-linear"
      : "none";
    const fadeSec = seg.crossfadeSec > 0
      ? Math.min(seg.crossfadeSec, TRANSITION_SEC)
      : TRANSITION_SEC;
    if (next && remain < fadeSec && (seg.crossfadeSec > 0 || pip !== "none")) {
      const t = 1 - remain / fadeSec;
      const nextImg = images.get(next.shotId);
      const nextClip = videos.get(next.shotId);
      const nextSource = nextClip ?? nextImg;
      if (!/淡|闪白|甩镜|遮挡/.test(seg.transition) && nextSource) {
        // Next-shot layer over the current shot: dissolve+zoom
        // by default, feathered circle/mask when chosen.
        const plan2 = pipPlanAt(pip, t, bezier);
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
        ctx.globalAlpha = t;
        ctx.fillStyle = seg.transition.includes("闪白") ? "#ffffff" : "#000000";
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    }
    // Frame interpolation: blend the previous rendered frame
    // under the current one (frame-mix) at the export fps, so
    // fast moves gain in-between steps instead of juddering.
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
    drawSubtitle(ctx, seg.subtitle);
  };
  drawAt(0);
  recorder.start(200);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = (performance.now() - start) / 1000;
      drawAt(elapsed);
      onProgress?.(
        Math.min(100, Math.round((elapsed / plan.totalSec) * 100)),
      );
      if (elapsed >= plan.totalSec) resolve();
      else window.requestAnimationFrame(tick);
    };
    window.requestAnimationFrame(tick);
  });
  recorder.stop();
  await stopped;
  for (const video of videos.values()) video.pause();
  if (audioCtx) await audioCtx.close().catch(() => undefined);
  return {
    blob: new Blob(chunks, { type: mime.split(";")[0] }),
    ext: mime.includes("mp4") ? "mp4" : "webm",
    totalSec: plan.totalSec,
  };
}
