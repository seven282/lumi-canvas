// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { duplicateKeeperScore } from "../../lib/core";
import { type UseMutationResult } from "@tanstack/react-query";
import { CopyCheck, X } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type CanvasNode, type CanvasEdge, type DuplicateGroup } from "../../lib/types";
import { diffCardVersions, diffSummary } from "../../lib/asset-compare";

export function DuplicateCleanup(props: {
  deleteNodes: UseMutationResult<{ deleted: number; }, Error, number[], unknown>;
  duplicateGroups: DuplicateGroup[] | null;
  duplicateKeeper: Record<number, number>;
  duplicateMerging: boolean;
  edges: CanvasEdge[];
  focusNode: (node: CanvasNode) => void;
  mergeDuplicateGroup: (group: CanvasNode[], keeperId: number) => Promise<void>;
  setDuplicateGroups: Dispatch<SetStateAction<DuplicateGroup[] | null>>;
  setDuplicateKeeper: Dispatch<SetStateAction<Record<number, number>>>;
}) {
  const {
    deleteNodes, duplicateGroups, duplicateKeeper, duplicateMerging, edges, focusNode,
    mergeDuplicateGroup, setDuplicateGroups, setDuplicateKeeper,
  } = props;
  return (
    <>
        {/* Duplicate-image cleanup */}
        {duplicateGroups != null && (
          <aside
            aria-label="重复图片检测结果"
            className="glass-panel list-in absolute inset-x-3 top-[72px] z-40 flex max-h-[74%] flex-col r-xl sm:inset-x-auto sm:right-4 sm:top-[72px] sm:w-[360px]"
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
              <CopyCheck size={17} className="text-[#fb7185]" />
              <h2 className="flex-1 text-[15px] font-semibold tracking-tight">
                重复图片
                <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                  {duplicateGroups.length} 组
                </span>
              </h2>
              <button
                type="button"
                aria-label="关闭重复图片面板"
                onClick={() => setDuplicateGroups(null)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
              >
                <X size={17} />
              </button>
            </div>
            <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-3 py-3">
              {duplicateGroups.length === 0 ? (
                <p className="px-2 py-6 text-center text-sm leading-relaxed text-[var(--dim)]">
                  没有发现重复图片，画布很干净。
                </p>
              ) : (
                duplicateGroups.map((dupGroup, gi) => {
                  const group = dupGroup.nodes;
                  // Precomputed once per group render instead of
                  // scanning every edge for every card in the sort.
                  const edgeCounts = new Map<number, number>();
                  for (const e of edges) {
                    edgeCounts.set(e.fromId, (edgeCounts.get(e.fromId) ?? 0) + 1);
                    if (e.toId !== e.fromId)
                      edgeCounts.set(e.toId, (edgeCounts.get(e.toId) ?? 0) + 1);
                  }
                  const edgeCountOf = (id: number) => edgeCounts.get(id) ?? 0;
                  const suggested = [...group].sort((a, b) =>
                    duplicateKeeperScore({ title: b.title, data: b.data, edgeCount: edgeCountOf(b.id) }) -
                    duplicateKeeperScore({ title: a.title, data: a.data, edgeCount: edgeCountOf(a.id) }),
                  )[0];
                  const keeperId = duplicateKeeper[gi] ?? suggested?.id ?? group[0]?.id;
                  return (
                  <div
                    key={gi}
                    className="mb-3 rounded-2xl bg-[var(--surface-2)] p-3"
                  >
                    <p className="text-xs font-medium text-[var(--dim)]">
                      第 {gi + 1} 组 · {group.length} 张 · {dupGroup.label} · 相似度 {dupGroup.similarity}% · 点「保留」选合并到哪张
                    </p>
                    {(() => {
                      const keeper = group.find((n) => n.id === keeperId) ?? group[0];
                      if (!keeper) return null;
                      const others = group.filter((n) => n.id !== keeper.id);
                      return (
                        <div aria-label={`第 ${gi + 1} 组版本对比`} className="mt-1.5 space-y-0.5">
                          {others.map((n) => (
                            <p key={n.id} className="text-[11px] leading-relaxed text-[var(--dim)]">
                              版本对比「{keeper.title || "未命名"}」vs「{n.title || "未命名"}」：{diffSummary(diffCardVersions(keeper, n))}
                            </p>
                          ))}
                        </div>
                      );
                    })()}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.map((n) => (
                        <div key={n.id} className="w-[76px]">
                          <button
                            type="button"
                            aria-label={`定位到${n.title || "未命名"}`}
                            onClick={() => focusNode(n)}
                            className="block w-full text-left"
                          >
                            {n.imageUrl && (
                              <img
                                src={n.thumbUrl ?? n.imageUrl}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className={`h-[72px] w-[72px] rounded-xl object-cover ${keeperId === n.id ? "ring-2 ring-[var(--accent)]" : ""}`}
                              />
                            )}
                            <span className="mt-1 block truncate text-[11px] text-[var(--dim)]">
                              {n.title || "未命名"}
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-label={`合并时保留「${n.title || "未命名"}」`}
                            aria-pressed={keeperId === n.id}
                            onClick={() => setDuplicateKeeper((prev) => ({ ...prev, [gi]: n.id }))}
                            className={`mt-1 w-full rounded-full px-2 py-1 text-[11px] font-semibold ${keeperId === n.id ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}
                            style={{ minHeight: 0 }}
                          >
                            {keeperId === n.id ? "保留这张" : "保留"}
                            {suggested?.id === n.id ? " · 推荐" : ""}
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label={`合并第 ${gi + 1} 组重复图片到保留卡`}
                      disabled={duplicateMerging}
                      onClick={() => void mergeDuplicateGroup(group, keeperId ?? group[0]?.id ?? 0)}
                      className="mt-2.5 w-full rounded-full bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--on-accent)] disabled:opacity-50"
                    >
                      {duplicateMerging ? "合并中…" : `合并到保留卡（标签/字段/连线不丢，删其余 ${group.length - 1} 张）`}
                    </button>
                    <button
                      type="button"
                      aria-label={`不合并，直接删除第 ${gi + 1} 组其余重复卡`}
                      disabled={duplicateMerging}
                      onClick={() => {
                        const extras = group.filter((n) => n.id !== keeperId).map((n) => n.id);
                        deleteNodes.mutate(extras);
                        setDuplicateGroups((prev) =>
                          prev ? prev.filter((_, i) => i !== gi) : prev,
                        );
                      }}
                      className="mt-1.5 w-full rounded-full bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--danger)] disabled:opacity-50"
                    >
                      不合并，直接删其余 {group.length - 1} 张
                    </button>
                  </div>
                  );
                })
              )}
            </div>
          </aside>
        )}
    </>
  );
}
