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

export interface FilmExportShot extends PipelineShot {
  imageUrl: string | null;
  /** BYOK generated clip (v1.6.58): preferred over the image
   *  animation for this segment when present. */
  videoUrl?: string | null;
}

const W = 720;
const H = 1280;

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | HTMLVideoElement,
  scale: number,
  dx: number,
) {
  const iw = img instanceof HTMLVideoElement ? img.videoWidth : img.naturalWidth;
  const ih = img instanceof HTMLVideoElement ? img.videoHeight : img.naturalHeight;
  if (!iw || !ih) return;
  const s = Math.max(W / iw, H / ih) * scale;
  const dw = iw * s;
  const dh = ih * s;
  ctx.drawImage(img, (W - dw) / 2 + dx, (H - dh) / 2, dw, dh);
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
    ...streamFn.call(canvas, 30).getVideoTracks(),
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
    const camera = shotById.get(seg.shotId)?.data.camera ?? "";
    const scale = /推近|推/.test(camera)
      ? 1.02 + 0.08 * progress
      : /拉远|拉/.test(camera)
        ? 1.1 - 0.08 * progress
        : 1.04;
    const dx = /晃|摇/.test(camera)
      ? 7 * Math.sin(elapsed * 2 * Math.PI * 6) * (1 - progress * 0.6)
      : 0;
    ctx.fillStyle = "#fff4e2";
    ctx.fillRect(0, 0, W, H);
    const clip = videos.get(seg.shotId);
    if (clip) {
      if (Math.abs(clip.currentTime - local) > 0.35)
        clip.currentTime = Math.min(local, Math.max(0, clip.duration - 0.05));
      if (clip.paused) void clip.play().catch(() => undefined);
      drawCover(ctx, clip, 1, 0);
    } else {
      const img = images.get(seg.shotId);
      if (img) drawCover(ctx, img, scale, dx);
    }
    // Transition into the next segment over the last 0.35s.
    const next = plan.segments[(idx === -1 ? plan.segments.length - 1 : idx) + 1];
    const remain = seg.durationSec - local;
    if (next && remain < 0.35 && seg.transition) {
      const t = 1 - remain / 0.35;
      const nextImg = images.get(next.shotId);
      if (/叠化|匹配/.test(seg.transition) && nextImg) {
        ctx.globalAlpha = t;
        drawCover(ctx, nextImg, 1.04, 0);
        ctx.globalAlpha = 1;
      } else if (/淡|闪白/.test(seg.transition)) {
        ctx.globalAlpha = t;
        ctx.fillStyle = seg.transition.includes("闪白") ? "#ffffff" : "#000000";
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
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
