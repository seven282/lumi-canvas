// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { duplicateKeeperScore } from "../../lib/reliability";
import { type UseMutationResult } from "@tanstack/react-query";
import { CopyCheck, X } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";
import { type CanvasNode, type CanvasEdge, type DuplicateGroup } from "../../lib/types";
import { diffCardVersions, diffSummary } from "../../lib/asset-compare";
import { Button, IconButton, TileButton, ToggleChip } from "../ui";

export const DuplicateCleanup = memo(function DuplicateCleanup(props: {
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
            className="glass-panel list-in absolute inset-x-3 top-18 z-panel flex max-h-[74%] flex-col r-xl sm:inset-x-auto sm:right-4 sm:top-18 sm:w-90"
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-4 py-3">
              <CopyCheck size={17} className="text-[var(--cat-rose)]" />
              <h2 className="flex-1 text-body font-semibold tracking-tight">
                重复图片
                <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                  {duplicateGroups.length} 组
                </span>
              </h2>
              <IconButton
                aria-label="关闭重复图片面板"
                onClick={() => setDuplicateGroups(null)}
                variant="plain" className="justify-center"
              >
                <X size={17} />
              </IconButton>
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
                    className="mb-3 rounded-card bg-[var(--surface-2)] p-3"
                  >
                    <p className="field-label">
                      第 {gi + 1} 组 · {group.length} 张 · {dupGroup.label} · 相似度 {dupGroup.similarity}% · 点「保留」选合并到哪张
                    </p>
                    {(() => {
                      const keeper = group.find((n) => n.id === keeperId) ?? group[0];
                      if (!keeper) return null;
                      const others = group.filter((n) => n.id !== keeper.id);
                      return (
                        <div aria-label={`第 ${gi + 1} 组版本对比`} className="mt-1.5 space-y-0.5">
                          {others.map((n) => (
                            <p key={n.id} className="text-caption leading-relaxed text-[var(--dim)]">
                              版本对比「{keeper.title || "未命名"}」vs「{n.title || "未命名"}」：{diffSummary(diffCardVersions(keeper, n))}
                            </p>
                          ))}
                        </div>
                      );
                    })()}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {group.map((n) => (
                        <div key={n.id} className="w-19">
                          <TileButton
                            aria-label={`定位到${n.title || "未命名"}`}
                            onClick={() => focusNode(n)}
                            className="w-full rounded-none overflow-visible"
                          >
                            {n.imageUrl && (
                              <img
                                src={n.thumbUrl ?? n.imageUrl}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className={`h-18 w-18 rounded-xl object-cover ${keeperId === n.id ? "ring-2 ring-[var(--accent)]" : ""}`}
                              />
                            )}
                            <span className="mt-1 block truncate text-caption text-[var(--dim)]" title={n.title || "未命名"} data-i18n-ignore={n.title ? true : undefined}>
                              {n.title || "未命名"}
                            </span>
                          </TileButton>
                          <ToggleChip
                            aria-label={`合并时保留「${n.title || "未命名"}」`}
                            aria-pressed={keeperId === n.id}
                            onClick={() => setDuplicateKeeper((prev) => ({ ...prev, [gi]: n.id }))}
                            active={keeperId === n.id} inactive="surface" size="xs" className="w-full mt-1 px-2 py-1 font-semibold text-caption"
                          >
                            {keeperId === n.id ? "保留这张" : "保留"}
                            {suggested?.id === n.id ? " · 推荐" : ""}
                          </ToggleChip>
                        </div>
                      ))}
                    </div>
                    <Button variant="primary" size="sm" className="mt-2.5 w-full"
                      aria-label={`合并第 ${gi + 1} 组重复图片到保留卡`}
                      disabled={duplicateMerging}
                      onClick={() => void mergeDuplicateGroup(group, keeperId ?? group[0]?.id ?? 0)}
                    >
                      {duplicateMerging ? "合并中…" : `合并到保留卡（标签/字段/连线不丢，删其余 ${group.length - 1} 张）`}
                    </Button>
                    <Button variant="surface" size="sm" className="mt-1.5 w-full text-[var(--danger)]"
                      aria-label={`不合并，直接删除第 ${gi + 1} 组其余重复卡`}
                      disabled={duplicateMerging}
                      onClick={() => {
                        const extras = group.filter((n) => n.id !== keeperId).map((n) => n.id);
                        deleteNodes.mutate(extras);
                        setDuplicateGroups((prev) =>
                          prev ? prev.filter((_, i) => i !== gi) : prev,
                        );
                      }}
                    >
                      不合并，直接删其余 {group.length - 1} 张
                    </Button>
                  </div>
                  );
                })
              )}
            </div>
          </aside>
        )}
    </>
  );
}, chromePropsEqual);
