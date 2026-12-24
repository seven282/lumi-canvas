import { api } from "../api";
import { KIND_META } from "../lib/kind-meta";
import { audioFamilyOfMime, audioUploadProblem, classifyImportFile, IMPORT_AUDIO_MAX_BYTES } from "../lib/import-files";
import { formatDuration } from "../lib/node-utils";
import { blobArrayBuffer, closeQuietly } from "../lib/compat";
import { applyNodeEdgePatch, type PatchBoard } from "../lib/board-patch";
import type { CanvasNode, StringMap } from "../lib/types";
import { fileToBase64 } from "@hatch/space-sdk/client";
import { useCallback, type RefObject } from "react";
import type { ShowNotice, SetSelectedId, InvalidateBoard, RevealSpot } from "../lib/app-shared";

export function useAudioUpload(props: {
  activeBoardId: number | null;
  audioInputRef: RefObject<HTMLInputElement | null>;
  audioTargetRef: RefObject<number | null>;
  centerWorld: () => { x: number; y: number; };
  findFreeSpot: (w: number, h: number, center: { x: number; y: number; }) => { x: number; y: number; };
  invalidateBoard: InvalidateBoard;
  patchBoard: PatchBoard;
  markFreshNode: (id: number) => void;
  revealSpot: RevealSpot;
  setSelectedId: SetSelectedId;
  showNotice: ShowNotice;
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
      if (classifyImportFile(file.name, file.type) !== "audio") {
        if (!opts?.quiet) showNotice("请选择音频文件（MP3、WAV、M4A、OGG 等）");
        return false;
      }
      if (file.size > IMPORT_AUDIO_MAX_BYTES) {
        if (!opts?.quiet) showNotice("音频太大了，请选 20MB 以内的文件");
        return false;
      }
      try {
        // Duration + waveform peaks decoded locally; fall back to
        // metadata-only when the browser cannot decode the codec.
        let durationSec = 0;
        let waveform = "";
        try {
          const buf = await blobArrayBuffer(file);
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
            void closeQuietly(ac); // best-effort teardown; peaks already extracted
          }
        } catch {
          /* waveform is best-effort */
        }
        if (!durationSec) {
          durationSec = await new Promise<number>((resolve) => {
            const el = document.createElement("audio");
            el.preload = "metadata";
            const objectUrl = URL.createObjectURL(file);
            const done = (v: number) => { URL.revokeObjectURL(objectUrl); resolve(v); }; // #535
            el.onloadedmetadata = () => done(Number.isFinite(el.duration) ? el.duration : 0);
            el.onerror = () => done(0);
            el.src = objectUrl;
          });
        }
        // Magic-byte guard before any card lands (renamed
        // files used to leave an empty audio card behind).
        const extMime: StringMap = {
          mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4",
          ogg: "audio/ogg", aac: "audio/aac", flac: "audio/flac",
          webm: "audio/webm",
        };
        const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
        // A picker MIME outside the audio families (video/webm
        // for a webm voice note) falls back to the extension so
        // the magic check sees a declarable type.
        const declaredMime = audioFamilyOfMime(file.type)
          ? file.type
          : extMime[ext] || file.type || "audio/mpeg";
        const head = new Uint8Array(await blobArrayBuffer(file.slice(0, 16)));
        const problem = audioUploadProblem(head, declaredMime);
        if (problem) {
          if (!opts?.quiet) showNotice(problem, { kind: "error" });
          return false;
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
        const uploaded = await api.uploadAudio({
          nodeId: target,
          dataBase64,
          mimeType: audioFamilyOfMime(mimeType) ? mimeType : declaredMime,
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
