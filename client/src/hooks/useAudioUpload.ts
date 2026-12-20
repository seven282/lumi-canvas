// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../api";
import { KIND_META } from "../lib/kind-meta";
import { formatDuration } from "../lib/node-utils";
import { applyNodeEdgePatch, type PatchBoard } from "../lib/board-patch";
import { type CanvasNode } from "../lib/types";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { useCallback, type RefObject } from "react";

export function useAudioUpload(props: {
  activeBoardId: number | null;
  audioInputRef: RefObject<HTMLInputElement | null>;
  audioTargetRef: RefObject<number | null>;
  centerWorld: () => { x: number; y: number; };
  findFreeSpot: (w: number, h: number, center: { x: number; y: number; }) => { x: number; y: number; };
  invalidateBoard: (reason: string) => void;
  patchBoard: PatchBoard;
  markFreshNode: (id: number) => void;
  revealSpot: (x: number, y: number, w: number, h: number) => void;
  setSelectedId: (id: number | null) => void;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
}) {
  const {
    activeBoardId, audioInputRef, audioTargetRef, centerWorld, findFreeSpot, invalidateBoard, patchBoard,
    markFreshNode, revealSpot, setSelectedId, showNotice,
  } = props;
  const pickAudioFor = useCallback((nodeId: number | null) => {
    audioTargetRef.current = nodeId;
    audioInputRef.current?.click();
  }, []);

  const onAudioChosen = useCallback(
    async (
      file: File,
      opts?: { spot?: { x: number; y: number }; quiet?: boolean },
    ): Promise<boolean> => {
      if (!file.type.startsWith("audio/") && !/\.(mp3|wav|m4a|ogg|aac|flac|webm)$/i.test(file.name)) {
        if (!opts?.quiet) showNotice("请选择音频文件（MP3、WAV、M4A、OGG 等）");
        return false;
      }
      if (file.size > 20 * 1024 * 1024) {
        if (!opts?.quiet) showNotice("音频太大了，请选 20MB 以内的文件");
        return false;
      }
      try {
        // Duration + waveform peaks decoded locally; fall back to
        // metadata-only when the browser cannot decode the codec.
        let durationSec = 0;
        let waveform = "";
        try {
          const buf = await file.arrayBuffer();
          const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AC) {
            const ac = new AC();
            const decoded = await ac.decodeAudioData(buf.slice(0));
            durationSec = decoded.duration;
            const ch = decoded.getChannelData(0);
            const buckets = 56;
            const per = Math.max(1, Math.floor(ch.length / buckets));
            const peaks: number[] = [];
            for (let i = 0; i < buckets; i++) {
              let max = 0;
              for (let j = i * per; j < Math.min(ch.length, (i + 1) * per); j += Math.max(1, Math.floor(per / 64))) {
                max = Math.max(max, Math.abs(ch[j] ?? 0));
              }
              peaks.push(Math.max(4, Math.round(max * 100)));
            }
            waveform = peaks.join(",");
            void ac.close().catch(() => undefined); // best-effort context teardown; peaks already extracted
          }
        } catch {
          /* waveform is best-effort */
        }
        if (!durationSec) {
          durationSec = await new Promise<number>((resolve) => {
            const el = document.createElement("audio");
            el.preload = "metadata";
            el.onloadedmetadata = () => resolve(Number.isFinite(el.duration) ? el.duration : 0);
            el.onerror = () => resolve(0);
            el.src = URL.createObjectURL(file);
          });
        }
        let target = audioTargetRef.current;
        let created: CanvasNode | null = null;
        if (target == null) {
          if (activeBoardId == null) return false;
          const meta = KIND_META.audio;
          const spot = opts?.spot
            ? { x: opts.spot.x - meta.w / 2, y: opts.spot.y - meta.h / 2 }
            : findFreeSpot(meta.w, meta.h, centerWorld());
          if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, meta.h);
          const { node } = await api.createNode({
            boardId: activeBoardId,
            kind: "audio",
            title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "音频",
            x: Math.round(spot.x),
            y: Math.round(spot.y),
            w: meta.w,
            h: meta.h,
            color: meta.color,
            data: { category: "配音" },
          });
          target = node.id;
          created = node;
          setSelectedId(node.id);
          markFreshNode(node.id);
        }
        const { dataBase64, mimeType } = await fileToBase64(file);
        // Some Android pickers report no MIME type; infer from the
        // extension so the server's magic-byte check sees the truth.
        const extMime: Record<string, string> = {
          mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
          ogg: "audio/ogg", aac: "audio/aac", flac: "audio/flac",
          webm: "audio/webm",
        };
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        const uploaded = await api.uploadAudio({
          nodeId: target,
          dataBase64,
          mimeType: mimeType || file.type || extMime[ext] || "audio/mpeg",
          fileName: file.name.slice(0, 120),
          durationSec: durationSec ? durationSec.toFixed(1) : "",
          waveform,
        });
        const patched = patchBoard(
          (old) => applyNodeEdgePatch(old, {
            nodes: created ? [created] : [],
            nodePatches: new Map([[target, {
              imageUrl: uploaded.audioUrl, thumbUrl: null,
              imageBlobKey: uploaded.imageBlobKey, thumbBlobKey: null,
              updatedAt: uploaded.updatedAt, data: uploaded.data,
            }]]),
          }),
          created ? 2 : 1,
        );
        if (!patched) invalidateBoard("no-cache-fallback");
        if (!opts?.quiet) showNotice(durationSec ? `音频已上传 · ${formatDuration(durationSec)}` : "音频已上传");
        return true;
      } catch (e) {
        if (!opts?.quiet) showNotice(e instanceof Error ? e.message : "上传音频失败，请再试一次", { kind: "error" });
        return false;
      } finally {
        audioTargetRef.current = null;
      }
    },
    [activeBoardId, centerWorld, findFreeSpot, invalidateBoard, patchBoard, markFreshNode, revealSpot, setSelectedId, showNotice],
  );

  return { pickAudioFor, onAudioChosen };
}
