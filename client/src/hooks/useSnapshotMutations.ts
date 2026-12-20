// Snapshot list + create/restore/delete mutations (v1.6.34
// split from useBoardMutations for the file-size gate).
import { api } from "../api";
import { useMutation, useQuery, type QueryClient, type UseQueryResult } from "@tanstack/react-query";
import type { BoardData } from "../lib/types";
import { fetchAllPages } from "../lib/paging";

export function useSnapshotMutations(props: {
  activeBoardId: number | null;
  boardQuery: UseQueryResult<BoardData, Error>;
  invalidateBoard: (reason: string) => void;
  queryClient: QueryClient;
  setConnectFromId: (id: number | null) => void;
  setSelectedEdgeId: (id: number | null) => void;
  setSelectedId: (id: number | null) => void;
  showError: (text: string, retry: () => void) => void;
  showHistory: boolean;
  showNotice: (text: string) => void;
}) {
  const {
    activeBoardId, boardQuery, invalidateBoard, queryClient,
    setConnectFromId, setSelectedEdgeId, setSelectedId,
    showError, showHistory, showNotice,
  } = props;
  const snapshotsQuery = useQuery({
    queryKey: ["snapshots", activeBoardId],
    // Fix 276: retention keeps up to ~100 snapshots but the
    // default page was 80, hiding the oldest manual versions.
    queryFn: async () => {
      const { items, total } = await fetchAllPages(async (limit, offset) => {
        const page = await api.listSnapshots({
          boardId: activeBoardId ?? 0, limit, offset,
        });
        return { items: page.snapshots, total: page.total };
      });
      return { snapshots: items, total };
    },
    enabled: showHistory && activeBoardId != null,
    retry: 1,
  });
  const invalidateSnapshots = () =>
    void queryClient.invalidateQueries({
      queryKey: ["snapshots", activeBoardId],
    });
  const createSnapshot = useMutation({
    mutationFn: (name: string) =>
      api.createSnapshot({
        boardId: activeBoardId ?? 0,
        name,
        kind: "manual",
        minIntervalMinutes: 0,
      }),
    onSuccess: () => {
      showNotice("版本已保存");
      invalidateSnapshots();
    },
    onError: (_e, name) =>
      showError("保存版本失败", () => createSnapshot.mutate(name)),
  });
  const restoreSnapshot = useMutation({
    // expectedRev is required server-side (review 132): without a
    // loaded rev, refresh the board first instead of skipping CAS.
    mutationFn: async (id: number) => {
      const rev = boardQuery.data?.rev
        ?? (await boardQuery.refetch()).data?.rev;
      if (rev == null) throw new Error("画布还没加载完，等它打开后再恢复版本。");
      return api.restoreSnapshot({ id, expectedRev: rev });
    },
    onSuccess: ({ nodeCount, droppedNodes, droppedEdges }) => {
      setSelectedId(null);
      setSelectedEdgeId(null);
      setConnectFromId(null);
      const dropped = droppedNodes + droppedEdges;
      showNotice(
        `已恢复到这个版本（${nodeCount} 张卡），恢复前的状态也自动备份了` +
          (dropped > 0 ? `；有 ${dropped} 条损坏记录没能恢复` : ""),
      );
      // Retained full refetch (151): snapshot restore replaces
      // the whole board server-side.
      invalidateBoard("snapshot-restore");
      invalidateSnapshots();
    },
    onError: (e, id) =>
      showError(e instanceof Error ? e.message : "恢复失败", () =>
        restoreSnapshot.mutate(id),
      ),
  });
  const deleteSnapshot = useMutation({
    mutationFn: (id: number) => api.deleteSnapshot({ id }),
    onSuccess: ({ deleted }) => {
      // Honest result (item 104): already gone elsewhere is
      // not a successful delete.
      showNotice(deleted ? "版本已删除" : "这个版本已不存在，可能已在其他设备删除");
      invalidateSnapshots();
    },
    onError: (_e, id) =>
      showError("删除版本失败", () => deleteSnapshot.mutate(id)),
  });
  return { snapshotsQuery, createSnapshot, restoreSnapshot, deleteSnapshot };
}
