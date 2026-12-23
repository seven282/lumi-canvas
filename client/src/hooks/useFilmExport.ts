// orchestrates; this hook owns the export lifecycle.
import { useMemo, useRef, useState } from "react";
import { fetchRequired } from "../lib/export-fetch";
import { api } from "../api";
import { exportMergedFilm } from "../lib/film-export";
import { buildPreflight } from "../lib/export-preflight";
import { buildAdjacency, linkedFromAdjacency } from "../lib/node-utils";
import { resolveShotMedia, shotRoleOf } from "../lib/shot-media";
import { exportFileName, requestSaveTarget, saveBlob, saveNoticeText } from "../lib/save-file";
import type { CanvasEdge, CanvasNode } from "../lib/types";
import type { ShowNotice } from "../lib/app-shared";

export function useFilmExport(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  boardName: string;
  showNotice: ShowNotice;
  logClient: (action: string, detail: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  // Real video only: no first-frame image is resolved into
  // the export, a clip without video stays 缺失.
  const media = useMemo(
    () => props.shots.map((shot) => resolveShotMedia(shot)),
    [props.shots],
  );
  const preflight = useMemo(() => buildPreflight(props.shots, media), [props.shots, media],);
  const finalNode = props.nodes.find((n) =>
    shotRoleOf(n) === "final" && resolveShotMedia(n).hasVideo) ?? null;
  const finalUrl = finalNode ? resolveShotMedia(finalNode).url : null;

  const openPreflight = () => {
    if (props.shots.length === 0) return;
    setOpen(true);
  };

  const downloadFinal = async () => {
    if (!finalUrl) return;
    const filename = exportFileName(
      props.boardName || "画布", "成片", "mp4");
    // #600: picker inside the click, before the fetch.
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    try {
      const res = await fetchRequired(finalUrl);
      if (!res.ok) throw new Error(`成片读取失败（${res.status}）`);
      const result = await saveBlob(await res.blob(), filename, target);
      props.showNotice(saveNoticeText(result, "已有完整成片"));
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "成片下载失败，请再试一次");
    }
  };

  const exportFilm = async () => {
    if (exporting || !preflight.canExport()) return;
    const filename = exportFileName(
      props.boardName || "画布", "真视频成片", "mp4");
    const target = await requestSaveTarget(filename);
    if (target.kind === "cancelled") {
      props.showNotice(saveNoticeText({ status: "cancelled", filename }));
      return;
    }
    const controller = new AbortController();
    abortRef.current = controller;
    setExporting(true);
    setProgress(0);
    try {
      const adj = buildAdjacency(props.nodes, props.edges);
      const audios = props.shots.flatMap((shot) =>
        linkedFromAdjacency(adj, shot.id, ["audio"]).map((audio) => ({
          id: audio.id, title: audio.title, data: audio.data,
          shotId: shot.id, url: audio.imageUrl,
        })));
      const film = await exportMergedFilm(
        await Promise.all(props.shots.map(async (shot, i) => ({
          id: shot.id, title: shot.title, data: shot.data,
          // Unified resolution; only a key-unresolved shot retries
          // the server URL lookup. No image fallback exists.
          videoUrl: media[i]?.hasVideo ? media[i].url
            : media[i]?.state === "key-unresolved"
              ? (await api.getShotVideoUrl({ nodeId: shot.id })
                  .catch(() => ({ url: "" }))).url || null
              : null,
        }))),
        audios,
        setProgress,
        { signal: controller.signal },
      );
      const actualName = filename.replace(/\.mp4$/, `.${film.ext}`);
      const result = await saveBlob(film.blob, actualName, target);
      props.logClient("合并导出成片",
        `真视频成片 · 真视频 ${film.videoCount} · ${film.totalSec} 秒`);
      props.showNotice(saveNoticeText(result,
        `真视频成片 · 真视频 ${film.videoCount} 镜 · ${film.totalSec} 秒`
        + (film.audioWarnings.length
          ? `；警告：${film.audioWarnings.length} 条音频没混入（${film.audioWarnings.slice(0, 3).join("、")}），成片对应段无声`
          : "")));
      setOpen(false);
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "合并导出失败，请再试一次");
    } finally {
      setExporting(false);
      abortRef.current = null;
    }
  };

  return {
    open, exporting, progress, preflight,
    finalTitle: finalNode?.title ?? null,
    openPreflight, exportFilm, downloadFinal,
    cancelExport: () => abortRef.current?.abort(),
    close: () => { if (!exporting) setOpen(false); },
  };
}
