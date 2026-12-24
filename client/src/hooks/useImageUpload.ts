import { api } from "../api";
import { classifyImportFile, imageUploadProblem } from "../lib/import-files";
import { type PatchBoard, patchOrRefetch } from "../lib/board-patch";
import { processImageFile } from "../lib/image-tools";
import { KIND_META } from "../lib/kind-meta";
import type { UseMutationResult } from "@tanstack/react-query";
import { useCallback, type RefObject } from "react";
import type { ShowNotice, SetSelectedId, InvalidateBoard, RevealSpot } from "../lib/app-shared";

export function useImageUpload(props: {
  activeBoardId: number | null;
  centerWorld: () => { x: number; y: number; };
  fileInputRef: RefObject<HTMLInputElement | null>;
  findFreeSpot: (w: number, h: number, center: { x: number; y: number; }) => { x: number; y: number; };
  invalidateBoard: InvalidateBoard;
  patchBoard: PatchBoard;
  markFreshNode: (id: number) => void;
  revealSpot: RevealSpot;
  setSelectedId: SetSelectedId;
  showNotice: ShowNotice;
  uploadImage: UseMutationResult<{ imageUrl: string; thumbUrl: string | null; imageBlobKey: string; thumbBlobKey: string | null; updatedAt: string; }, Error, { nodeId: number; dataBase64: string; mimeType: string; thumbBase64?: string | undefined; thumbMimeType?: string | undefined; }, unknown>;
  uploadSpotRef: RefObject<{ x: number; y: number; } | null>;
  uploadTargetRef: RefObject<number | null>;
}) {
  const {
    activeBoardId, centerWorld, fileInputRef, findFreeSpot, invalidateBoard, patchBoard, markFreshNode,
    revealSpot, setSelectedId, showNotice, uploadImage, uploadSpotRef, uploadTargetRef,
  } = props;
  const pickImageFor = useCallback(
    (nodeId: number | null) => {
      uploadTargetRef.current = nodeId;
      fileInputRef.current?.click();
    },
    [],
  );

  const onFileChosen = async (
    file: File,
    opts?: { spot?: { x: number; y: number }; quiet?: boolean },
  ): Promise<boolean> => {
    if (classifyImportFile(file.name, file.type) !== "image") {
      if (!opts?.quiet) showNotice("只支持 PNG、JPEG、WebP 或 GIF 图片。");
      return false;
    }
    try {
      const processed = await processImageFile(file);
      const { dataBase64, mimeType } = processed;
      // Reject oversize / renamed files before any card lands;
      // the server checks the same things after creation.
      const problem = imageUploadProblem(dataBase64, mimeType);
      if (problem) {
        if (!opts?.quiet) showNotice(problem, { kind: "error" });
        return false;
      }
      if (processed.note && !opts?.quiet) showNotice(`${processed.note}正在上传…`);
      let target = uploadTargetRef.current;
      if (target == null) {
        if (activeBoardId == null) return false;
        const meta = KIND_META.image;
        const centre = opts?.spot ?? uploadSpotRef.current;
        const spot = centre
          ? { x: centre.x - meta.w / 2, y: centre.y - meta.h / 2 }
          : findFreeSpot(meta.w, meta.h, centerWorld());
        uploadSpotRef.current = null;
        if (!opts?.quiet) revealSpot(spot.x, spot.y, meta.w, meta.h);
        const { node } = await api.createNode({
          boardId: activeBoardId,
          kind: "image",
          title: file.name.replace(/\.[^.]+$/, "").slice(0, 40) || "参考图",
          x: Math.round(spot.x),
          y: Math.round(spot.y),
          w: meta.w,
          h: meta.h,
          color: meta.color,
          data: {},
        });
        target = node.id;
        setSelectedId(node.id);
        markFreshNode(node.id);
        // Card lands locally now; the upload mutation patches its image in when it returns (151).
        patchOrRefetch(patchBoard, invalidateBoard, { nodes: [node] });
      }
      // Await so batch counts are honest: a failed upload is
      // not "imported" (the mutation's onError shows retry).
      try {
        await uploadImage.mutateAsync({
          nodeId: target,
          dataBase64,
          mimeType,
          thumbBase64: processed.thumbBase64,
          thumbMimeType: processed.thumbMimeType,
        });
      } catch {
        return false;
      }
      return true;
    } catch {
      if (!opts?.quiet) showNotice("读取图片失败，请换一张试试");
      return false;
    } finally {
      uploadTargetRef.current = null;
    }
  };

  return { pickImageFor, onFileChosen };
}
