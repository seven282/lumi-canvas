// Image-editor save/patch helpers (review 163 split from
// useImageEditor.ts, which had crossed its 600-line ratchet):
// provenance linking, local cache landing of editor results
// (151), and annotation saving. Behaviour unchanged.
import { api } from "../api";
import { applyNodeEdgePatch } from "../lib/board-patch";
import type { Annotation } from "../lib/image-hash-annotations";
import type { CanvasEdge, CanvasNode } from "../lib/types";
import type { ImageEditorProps } from "../components/panels/ImageEditor";

export function makeEditorPatchers(props: ImageEditorProps) {
  const { node } = props;
  // Link a freshly created card back to its source. Failure is
  // partial success (card exists, provenance link missing), so
  // callers fold it into their closing notice instead of the
  // link silently not existing.
  const linkNewCard = async (
    fromId: number, toId: number, label: string,
  ): Promise<{ linked: boolean; edge: CanvasEdge | null; created: boolean }> => {
    const link = await api
      .createEdge({ boardId: node.boardId, fromId, toId, label })
      .catch(() => null);
    return { linked: link != null, edge: link?.edge ?? null, created: link?.created ?? false };
  };
  // Land an editor result locally (151): created card + its
  // uploaded image + provenance edge in one cache patch.
  const patchCreatedCard = (
    created: CanvasNode,
    uploaded: Awaited<ReturnType<typeof api.uploadImage>> | null,
    link: { edge: CanvasEdge | null; created: boolean },
    extraNodes: CanvasNode[] = [],
    extraEdges: CanvasEdge[] = [],
    extraRev = 0,
  ) => {
    if (!props.patchBoard(
      (old) => applyNodeEdgePatch(old, {
        nodes: [created, ...extraNodes],
        edges: [...(link.edge ? [link.edge] : []), ...extraEdges],
        nodePatches: uploaded
          ? new Map([[created.id, {
              imageUrl: uploaded.imageUrl, thumbUrl: uploaded.thumbUrl,
              imageBlobKey: uploaded.imageBlobKey,
              thumbBlobKey: uploaded.thumbBlobKey,
              updatedAt: uploaded.updatedAt,
            }]])
          : undefined,
      }),
      1 + (uploaded ? 1 : 0) + (link.created ? 1 : 0) + extraRev,
    )) props.invalidate("no-cache-fallback");
  };
  const patchSelfUpload = (
    uploaded: Awaited<ReturnType<typeof api.uploadImage>>,
    extraNodes: CanvasNode[] = [],
    extraEdges: CanvasEdge[] = [],
    extraRev = 0,
  ) => {
    if (!props.patchBoard(
      (old) => applyNodeEdgePatch(old, {
        nodes: extraNodes,
        edges: extraEdges,
        nodePatches: new Map([[node.id, {
          imageUrl: uploaded.imageUrl, thumbUrl: uploaded.thumbUrl,
          imageBlobKey: uploaded.imageBlobKey,
          thumbBlobKey: uploaded.thumbBlobKey,
          updatedAt: uploaded.updatedAt,
        }]]),
      }),
      1 + extraRev,
    )) props.invalidate("no-cache-fallback");
  };
  return { linkNewCard, patchCreatedCard, patchSelfUpload };
}

export type EditorPatchers = ReturnType<typeof makeEditorPatchers>;

// Save annotations onto the card, optionally spawning a linked
// comment card; lands locally in one cache patch (151).
export async function saveEditorAnnotations(deps: {
  props: ImageEditorProps;
  annotations: Annotation[];
  busy: boolean;
  setBusy: (busy: boolean) => void;
  linkNewCard: EditorPatchers["linkNewCard"];
  makeComment: boolean;
}): Promise<void> {
  const { props, annotations, busy, setBusy, linkNewCard, makeComment } = deps;
  const { node } = props;
    if (busy) return;
    setBusy(true);
    try {
      const data = { ...node.data, annotations: JSON.stringify(annotations) };
      const { updatedAt } = await api.updateNode({ id: node.id, data });
      let commentLinked = true;
      let commentCard: CanvasNode | null = null;
      let commentEdge: CanvasEdge | null = null;
      let revDelta = 1;
      if (makeComment && annotations.length > 0) {
        const text = annotations
          .map(
            (a, i) =>
              `${i + 1}. ${a.note.trim() || "圈住的地方要改（位置见图片标注）"}`,
          )
          .join("\n");
        const { node: created } = await api.createNode({
          boardId: node.boardId,
          kind: "comment",
          title: `图片标注：${node.title || "未命名"}`.slice(0, 80),
          x: Math.round(node.x + node.w + 48),
          y: Math.round(node.y),
          w: 256,
          h: 210,
          color: "rose",
          data: { status: "open", text },
        });
        commentCard = created;
        revDelta += 1;
        const link = await linkNewCard(created.id, node.id, "批注");
        commentLinked = link.linked;
        commentEdge = link.edge;
        if (link.created) revDelta += 1;
      }
      if (!props.patchBoard(
        (old) => applyNodeEdgePatch(old, {
          nodes: commentCard ? [commentCard] : [],
          edges: commentEdge ? [commentEdge] : [],
          nodePatches: new Map([[node.id, { data, updatedAt }]]),
        }),
        revDelta,
      )) props.invalidate("no-cache-fallback");
      props.showNotice(
        annotations.length > 0
          ? `已保存 ${annotations.length} 处标注${makeComment ? (commentLinked ? "，批注卡已连上" : "，批注卡已建，但连线没连上，可手动连") : ""}`
          : "标注已清除",
      );
      props.onClose();
    } catch {
      props.showNotice("保存标注失败，请再试一次");
    } finally {
      setBusy(false);
    }}
