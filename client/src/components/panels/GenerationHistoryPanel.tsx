// Asset history tab (#496): every generation on this board,
// cross-card, newest first. Locate jumps to the source/result
// card when it still exists; restore places the image back as a
// new card even after the original was deleted.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { History, LocateFixed, Undo2 } from "lucide-react";
import { api } from "../../api";
import { ICON_SIZE } from "../../lib/tokens";
import type { CanvasNode } from "../../lib/types";
import { Button, IconButton } from "../ui/Button";
import { EmptyState, SkeletonRows } from "../ui/Feedback";
import { AssetsHeader } from "./BoardMenu";

export function GenerationHistoryPanel(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects" | "history";
  onTabChange: (tab: "list" | "library" | "subjects" | "history") => void;
  boardId: number | null;
  nodes: CanvasNode[];
  readOnly: boolean;
  onFocus: (node: CanvasNode) => void;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [limit, setLimit] = useState(60);
  const [error, setError] = useState("");
  const query = useQuery({
    queryKey: ["board-generations", props.boardId, limit],
    queryFn: () => api.listBoardGenerations({ boardId: props.boardId ?? 0, limit }),
    enabled: props.boardId != null,
    retry: 1,
  });
  const restore = useMutation({
    mutationFn: (generationId: number) =>
      api.placeGeneration({ generationId, x: 160, y: 160 }),
    onSuccess: async ({ node }) => {
      setError("");
      await queryClient.invalidateQueries({ queryKey: ["board", props.boardId] });
      props.onFocus(node as CanvasNode);
    },
    onError: (e) => setError(e instanceof Error ? e.message : "恢复失败，请再试一次"),
  });
  const items = query.data?.generations ?? [];
  const total = query.data?.total ?? items.length;
  const byId = new Map(props.nodes.map((n) => [n.id, n]));
  return (
    <aside
      aria-label="生成历史"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-panel flex h-full w-full shrink-0 flex-col border-r border-border bg-surface sm:w-85`}
    >
      <AssetsHeader tab={props.tab} onTabChange={props.onTabChange}
        countLabel={total ? `共 ${total} 条` : ""} onClose={props.onClose} />
      <div className="min-h-0 flex-1 overflow-y-auto scroll-fade-y p-3">
        {query.isPending ? (
          <SkeletonRows rows={4} label="读取生成历史中" />
        ) : query.isError ? (
          <EmptyState compact title="生成历史没读出来" hint="记录还在，可能是网络问题。"
            actionLabel="重新读取" actionAriaLabel="重新读取生成历史"
            onAction={() => void query.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState compact title="还没有生成记录"
            hint="在卡片上生成图片后，历史会出现在这里，删掉卡片也能恢复。" />
        ) : (
          <ul className="flex flex-col gap-2">
            {items.map((g) => {
              const target = (g.resultNodeId != null ? byId.get(g.resultNodeId) : undefined)
                ?? (g.sourceNodeId != null ? byId.get(g.sourceNodeId) : undefined);
              return (
                <li key={g.id} className="flex items-center gap-2 rounded-card bg-surface-2 p-2">
                  {(g.thumbUrl ?? g.imageUrl) ? (
                    <img src={(g.thumbUrl ?? g.imageUrl) as string} alt="" loading="lazy" decoding="async"
                      className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface text-dim">
                      <History size={ICON_SIZE.md} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-label" title={g.instruction || "生成图"} data-tooltip-text={g.instruction || "生成图"}>
                      {g.instruction || "生成图"}
                    </span>
                    <span className="block text-caption text-dim">
                      {new Date(g.createdAt).toLocaleString()}
                      {target ? "" : " · 原卡已删，可恢复"}
                    </span>
                  </span>
                  {target && (
                    <IconButton size={44} aria-label={`定位生成图 ${g.instruction || g.id}`}
                      onClick={() => props.onFocus(target)}>
                      <LocateFixed size={ICON_SIZE.md} />
                    </IconButton>
                  )}
                  <IconButton size={44} disabled={props.readOnly || restore.isPending}
                    aria-label={`恢复生成图到画布 ${g.instruction || g.id}`}
                    onClick={() => restore.mutate(g.id)}>
                    <Undo2 size={ICON_SIZE.md} />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
        {error && <p role="alert" className="mt-2 text-label text-danger">{error}</p>}
        {items.length < total && (
          <Button variant="ghost" size="sm" className="mt-3 w-full"
            aria-label="加载更多生成历史" onClick={() => setLimit((v) => v + 60)}>
            加载更多（已显示 {items.length} / 共 {total}）
          </Button>
        )}
      </div>
    </aside>
  );
}
