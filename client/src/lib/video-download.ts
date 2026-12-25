// Card-face video download: a shot/final card with real video
// downloads that single clip (the merged film is produced
// outside the canvas; no in-canvas merge export).
import { fetchRequired } from "./export-fetch";
import {
  cancelledNotice, exportFileName, requestSaveTarget, saveBlob,
  saveNoticeText,
} from "./save-file";
import type { CanvasNode } from "./types";

export async function downloadShotVideo(
  node: CanvasNode,
  url: string,
  showNotice: (text: string) => void,
): Promise<void> {
  const isFinal = node.data.finalFilm === "1" ||
    node.data.shotRole === "final";
  const filename = exportFileName(
    node.title || "画布", isFinal ? "成片" : "镜头视频", "mp4");
  // Save picker inside the click, before the fetch.
  const target = await requestSaveTarget(filename);
  if (target.kind === "cancelled") {
    showNotice(cancelledNotice(filename));
    return;
  }
  try {
    const res = await fetchRequired(url);
    if (!res.ok) throw new Error(`视频读取失败（${res.status}）`);
    const result = await saveBlob(await res.blob(), filename, target);
    showNotice(saveNoticeText(result, isFinal ? "完整成片" : "单镜真视频"));
  } catch (e) {
    showNotice(e instanceof Error ? e.message : "视频下载失败，请再试一次");
  }
}
