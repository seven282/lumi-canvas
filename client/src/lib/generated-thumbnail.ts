// Review #437: attach a client-derived thumbnail to an AI
// generated image. Fire-and-forget: the card already shows
// the full image; the thumb only makes later renders cheap.
// A stale imageBlobKey is refused server-side, so a slow
// thumb never lands on a newer picture.
import { api } from "../api";
import { fetchRequired } from "./export-fetch";
import { processImageFile } from "./image-tools";
import type { CanvasNode } from "./types";

export function attachGeneratedThumbnail(
  nodeId: number,
  imageBlobKey: string | null | undefined,
  imageUrl: string | null | undefined,
  onPatch: (patch: Partial<CanvasNode>) => void,
): void {
  if (!imageBlobKey || !imageUrl) return;
  void (async () => {
    try {
      const res = await fetchRequired(imageUrl);
      if (!res.ok) return;
      const blob = await res.blob();
      if (!blob.type.startsWith("image/")) return;
      const file = new File([blob], "generated", { type: blob.type });
      const processed = await processImageFile(file);
      if (!processed.thumbBase64 || !processed.thumbMimeType) return;
      const r = await api.setNodeThumbnail({
        nodeId,
        imageBlobKey,
        thumbBase64: processed.thumbBase64,
        thumbMimeType: processed.thumbMimeType,
      });
      if (r.thumbUrl && r.updatedAt) {
        onPatch({
          thumbUrl: r.thumbUrl,
          thumbBlobKey: r.thumbBlobKey,
          updatedAt: r.updatedAt,
        });
      }
    } catch {
      // Thumbnail is an optimisation; the full image stands.
    }
  })();
}
