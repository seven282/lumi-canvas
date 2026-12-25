// Playback clock (v1.6.81): the <video> element's currentTime is
// the truth while a real clip plays; a rAF fallback only advances
// image/missing clips. Seek writes video.currentTime directly so
// the preview frame and the playhead never disagree.
import type { IdFn } from "../lib/app-shared";
import { useCallback, useEffect, useRef, useState } from "react";
import type { EditorClip } from "../lib/studio";

export function usePlayback(clips: EditorClip[], total: number,
  onClip: IdFn) {
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const timeRef = useRef(0);
  const clipsRef = useRef(clips); clipsRef.current = clips;
  const onClipRef = useRef(onClip); onClipRef.current = onClip;
  const setT = useCallback((t: number) => {
    timeRef.current = t; setTime(t);
  }, []);
  const clipAt = useCallback((t: number) =>
    clipsRef.current.find((c) => t >= c.start && t < c.start + c.dur) ??
    clipsRef.current[clipsRef.current.length - 1] ?? null, []);
  const seek = useCallback((t: number) => {
    const v = Math.max(0, Math.min(total, t));
    setT(v);
    const clip = clipAt(v);
    if (clip) {
      onClipRef.current(clip.shot.id);
      const el = videoRef.current;
      if (el && clip.media.kind === "video")
        el.currentTime = Math.max(0, v - clip.start);
    }
  }, [total, clipAt, setT]);
  const toggle = useCallback(() => {
    setPlaying((p) => {
      const next = !p;
      if (next && timeRef.current >= total) setT(0);
      const el = videoRef.current;
      if (el) {
        if (next) void el.play().catch(() => {});
        else el.pause();
      }
      return next;
    });
  }, [total, setT]);
  // While playing: sync from the video element when it has one;
  // otherwise advance by rAF delta (image animation clips).
  useEffect(() => {
    if (!playing) return;
    let raf = 0; let last = performance.now();
    const step = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      const clip = clipAt(timeRef.current);
      const el = videoRef.current;
      let next: number;
      if (clip && el && clip.media.kind === "video" &&
          el.readyState >= 1 && !el.paused) {
        next = clip.start + el.currentTime;
        if (el.ended || next >= clip.start + clip.dur - 0.02)
          next = clip.start + clip.dur;
      } else {
        next = timeRef.current + dt;
      }
      if (next >= total) {
        setT(total); setPlaying(false); el?.pause(); return;
      }
      // Review17 #572: emit at 20fps, not per rAF — the exact
      // clock stays in timeRef/video.currentTime; seek, clip
      // change and end always emit immediately.
      const nc0 = clipAt(next);
      if (Math.floor(next * 20) !== Math.floor(timeRef.current * 20) ||
          (nc0 && clip && nc0.shot.id !== clip.shot.id)) setT(next);
      else timeRef.current = next;
      const nc = clipAt(next);
      if (nc && clip && nc.shot.id !== clip.shot.id) {
        onClipRef.current(nc.shot.id);
        // New clip's element mounts next render; play it then.
        requestAnimationFrame(() =>
          void videoRef.current?.play().catch(() => {}));
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, total, clipAt, setT]);
  return { playing, time, seek, toggle, videoRef, setPlaying };
}
