// Generation history strip （生成历史， v1.3.1 split from AiPanels):
// thumbnails, two-up compare, place/apply/frame/delete actions.
// State and mutations stay in the generate panel; this renders.
import { Image as ImageIcon } from "lucide-react";
import type { CanvasNode } from "../../lib/types";
import { Button, ScrollRow } from "../ui";

export interface GenerationItem {
  id: number;
  instruction: string;
  prompt?: string;
  orientation?: string;
  imageUrl: string | null;
  resultNodeId: number | null;
  createdAt: string;
}

export function GenerationHistory(props: {
  generations: GenerationItem[];
  node: CanvasNode;
  selectedGen: GenerationItem | null;
  compareGenIds: number[];
  placePending: boolean;
  applyPending: boolean;
  deletePending: boolean;
  onSelectGen: (id: number | null) => void;
  onToggleCompare: (updater: (prev: number[]) => number[]) => void;
  onPlace: (generationId: number) => void;
  onApply: (generationId: number) => void;
  onDelete: (generationId: number) => void;
  onSetFrame: (key: "firstFrameId" | "lastFrameId", resultNodeId: number) => void;
  /** 生成记录复用 (v1.4.6): refill instruction/orientation/seed. */
  onReuse: (generation: GenerationItem) => void;
}) {
  const { selectedGen } = props;
  return (
    <>
        {props.generations.length > 0 && (
          <div className="mt-3 border-t border-[var(--border)] pt-3">
            <p className="field-label">
              生成历史 · {props.generations.length} 张
            </p>
            <ScrollRow label="生成历史" regionLabel="生成历史" className="mt-2" contentClassName="gap-2 pb-1">
              {props.generations.map((g) => (
                <div key={g.id} className="flex shrink-0 flex-col items-center gap-1">
                <button
                  type="button"
                  aria-label={`查看生成图 ${g.instruction || g.id}`}
                  aria-pressed={selectedGen?.id === g.id}
                  onClick={() =>
                    props.onSelectGen(selectedGen?.id === g.id ? null : g.id)
                  }
                  className={`overflow-hidden rounded-xl ${
                    selectedGen?.id === g.id
                      ? "ring-2 ring-[var(--accent)]"
                      : "ring-1 ring-[var(--border)]"
                  }`}
                >
                  {g.imageUrl ? (
                    <img
                      src={g.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-12 w-12 object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center bg-[var(--surface-2)] text-[var(--dim)]">
                      <ImageIcon size={18} />
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`${props.compareGenIds.includes(g.id) ? "取消对比" : "加入对比"}生成图 ${g.instruction || g.id}`}
                  aria-pressed={props.compareGenIds.includes(g.id)}
                  onClick={() => props.onToggleCompare((prev) =>
                    prev.includes(g.id) ? prev.filter((x) => x !== g.id) : [...prev.slice(-1), g.id],
                  )}
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${props.compareGenIds.includes(g.id) ? "bg-[var(--selection)] text-white" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
                  style={{ minHeight: 0 }}
                >
                  对比
                </button>
                </div>
              ))}
            </ScrollRow>
            {props.compareGenIds.length === 2 && (
              <div aria-label="两张生成图并排对比" className="mt-2 rounded-2xl bg-[var(--surface-2)] p-2">
                <p className="pb-1.5 text-xs font-medium text-[var(--dim)]">并排对比选优</p>
                <div className="grid grid-cols-2 gap-2">
                  {props.compareGenIds.map((gid) => {
                    const g = props.generations.find((x) => x.id === gid);
                    if (!g) return null;
                    return (
                      <figure key={gid} className="min-w-0">
                        {g.imageUrl
                          ? <img src={g.imageUrl} alt={`对比生成图 ${g.instruction || g.id}`} className="h-36 w-full rounded-xl bg-[var(--surface)] object-contain" loading="lazy" decoding="async" />
                          : <div className="flex h-36 items-center justify-center rounded-xl bg-[var(--surface)] text-xs text-[var(--dim)]">图片已失效</div>}
                        <figcaption className="mt-1 truncate text-center text-[11px] text-[var(--dim)]">
                          {g.instruction || "生成图"} · {new Date(g.createdAt).toLocaleDateString("zh-CN")}
                        </figcaption>
                        <div className="mt-1 flex gap-1">
                          <Button variant="surface" size="sm" className="flex-1"  aria-label={`把对比图 ${g.instruction || g.id} 放回画布`}
                            disabled={props.placePending}
                            onClick={() => props.onPlace(g.id)}
                            >
                            放回画布
                          </Button>
                          {(props.node.kind === "character" || props.node.kind === "image") && (
                            <Button variant="primary" size="sm" className="flex-1"  aria-label={`把对比图 ${g.instruction || g.id} 设为本卡图`}
                              disabled={props.applyPending}
                              onClick={() => props.onApply(g.id)}
                              >
                              选这张
                            </Button>
                          )}
                        </div>
                      </figure>
                    );
                  })}
                </div>
              </div>
            )}
            {selectedGen && (
              <div className="mt-2">
                <div className="grid grid-cols-2 gap-2">
                  <figure>
                    {props.node.imageUrl ? (
                      <img
                        src={props.node.thumbUrl ?? props.node.imageUrl}
                        alt="当前卡片图"
                        className="h-24 w-full rounded-xl bg-[var(--surface-2)] object-contain" loading="lazy" decoding="async" />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        本卡暂无图
                      </div>
                    )}
                    <figcaption className="mt-1 text-center text-[11px] text-[var(--dim)]">
                      本卡当前图
                    </figcaption>
                  </figure>
                  <figure>
                    {selectedGen.imageUrl ? (
                      <img
                        src={selectedGen.imageUrl}
                        alt="选中的生成图"
                        className="h-24 w-full rounded-xl bg-[var(--surface-2)] object-contain" loading="lazy" decoding="async" />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-xl bg-[var(--surface-2)] text-xs text-[var(--dim)]">
                        图片已失效
                      </div>
                    )}
                    <figcaption className="mt-1 truncate text-center text-[11px] text-[var(--dim)]">
                      {selectedGen.instruction || "生成图"} ·{" "}
                      {new Date(selectedGen.createdAt).toLocaleDateString(
                        "zh-CN",
                      )}
                    </figcaption>
                  </figure>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="primary" size="sm" className="flex-1"
                    aria-label="复用这条生成记录的参数：要求方向种子填回生成面板"
                    onClick={() => props.onReuse(selectedGen)}
                  >
                    复用参数
                  </Button>
                  <Button variant="ghost" size="sm" className="flex-1"
                    aria-label="把这张生成图放回画布"
                    disabled={props.placePending}
                    onClick={() => props.onPlace(selectedGen.id)}
                  >
                    放回画布
                  </Button>
                  {props.node.kind === "shot" && selectedGen.resultNodeId != null && (
                    <>
                      <Button variant="ghost" size="sm" className="flex-1"
                        aria-label="把这张生成图设为首帧"
                        onClick={() =>
                          void props.onSetFrame(
                            "firstFrameId",
                            selectedGen.resultNodeId as number,
                          )
                        }
                      >
                        设为首帧
                      </Button>
                      <Button variant="ghost" size="sm" className="flex-1"
                        aria-label="把这张生成图设为尾帧"
                        onClick={() =>
                          void props.onSetFrame(
                            "lastFrameId",
                            selectedGen.resultNodeId as number,
                          )
                        }
                      >
                        设为尾帧
                      </Button>
                    </>
                  )}
                  {(props.node.kind === "character" || props.node.kind === "image") && (
                    <Button variant="ghost" size="sm" className="flex-1"
                      aria-label="把这张生成图设为本卡参考图"
                      disabled={props.applyPending}
                      onClick={() => props.onApply(selectedGen.id)}
                    >
                      设为本卡图
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" className="text-[var(--danger)]"
                    aria-label="删除这条生成记录"
                    disabled={props.deletePending}
                    onClick={() => props.onDelete(selectedGen.id)}
                  >
                    删除记录
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
    </>
  );
}
