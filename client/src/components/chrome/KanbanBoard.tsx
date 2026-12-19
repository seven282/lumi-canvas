// Kanban board dialog （看板视图， v1.3.0): cards grouped by status
// into workflow columns. Move a card with the arrow buttons (writes
// data.status), set its due date inline, or tap the title to jump
// to it on the canvas. Opens only from 顶栏「更多 → 看板视图」.
import { ChevronLeft, ChevronRight, SquareKanban } from "lucide-react";
import { KIND_META } from "../../lib/kind-meta";
import { kanbanColumns, kanbanMoveTarget, kanbanSummary } from "../../lib/kanban";
import { DUE_STATE_COLORS, dueLabel, dueOf, dueState } from "../../lib/card-due";
import type { CardStatusKey } from "../../lib/card-status";
import type { CanvasNode } from "../../lib/types";
import { DateField, DialogHeader, DialogShell } from "../ui";

export function KanbanBoard(props: {
  nodes: CanvasNode[];
  readOnly: boolean;
  onClose: () => void;
  onLocate: (node: CanvasNode) => void;
  onSetStatus: (node: CanvasNode, status: CardStatusKey | "") => void;
  onSetDue: (node: CanvasNode, due: string) => void;
}) {
  const columns = kanbanColumns(props.nodes);
  const summary = kanbanSummary(props.nodes);
  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label="看板视图"
        className="glass-panel dialog-in flex max-h-[88%] w-full max-w-6xl flex-col r-t-xl px-4 pb-safe-offset-4 pt-4 sm:r-xl sm:px-5"
        onClick={(e) => e.stopPropagation()}
      >
        <DialogHeader
          title={
            <>
              <SquareKanban size={18} className="shrink-0 text-[var(--accent)]" />
              看板视图
            </>
          }
          subtitle={
            summary.label +
            (summary.progress !== null ? ` · 完成 ${summary.progress}%` : "")
          }
          onClose={props.onClose}
          closeLabel="关闭看板视图"
        />
        {summary.total === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--dim)]">
            画布上还没有卡片，先加几张卡再来看板。
          </p>
        ) : (
          <div className="scroll-fade-y mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pb-1 sm:grid-cols-3 lg:grid-cols-5">
            {columns.map((column) => (
              <section
                key={column.key}
                aria-label={`${column.label}列，共 ${column.cards.length} 张`}
                className="flex min-w-0 flex-col self-start rounded-2xl bg-[var(--surface-2)] p-2"
              >
                <header className={`flex items-center gap-1.5 px-1 pt-0.5 ${column.cards.length ? "pb-2" : "pb-0.5"}`}>
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: column.color }}
                  />
                  <span className="flex-1 text-[13px] font-semibold">
                    {column.label}
                  </span>
                  <span className="text-xs tabular-nums text-[var(--dim)]">
                    {column.cards.length}
                  </span>
                  {column.overdueCount > 0 && (
                    <span className="rounded-full bg-[var(--danger-soft)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--danger)]">
                      逾期 {column.overdueCount}
                    </span>
                  )}
                </header>
                <ul className="scroll-fade-y flex flex-col gap-1.5 overflow-y-auto">
                  {column.cards.map((node) => {
                    const state = dueState(node.data);
                    const left = kanbanMoveTarget(node.data, -1);
                    const right = kanbanMoveTarget(node.data, 1);
                    return (
                      <li
                        key={node.id}
                        className="rounded-xl bg-[var(--surface)] p-2 shadow-sm"
                      >
                        <button
                          type="button"
                          aria-label={`定位到卡片 ${node.title || KIND_META[node.kind].label}`}
                          className="flex w-full min-w-0 items-center gap-1.5 text-left"
                          onClick={() => props.onLocate(node)}
                        >
                          <span className="shrink-0 text-[var(--dim)]">
                            {KIND_META[node.kind].icon}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium">
                            {node.title || KIND_META[node.kind].label}
                          </span>
                        </button>
                        {dueLabel(node.data) && (
                          <p
                            className="mt-1 text-[11px] font-semibold"
                            style={{
                              color:
                                state === "none"
                                  ? undefined
                                  : DUE_STATE_COLORS[state],
                            }}
                          >
                            {dueLabel(node.data)}
                          </p>
                        )}
                        {!props.readOnly && (
                          <div className="mt-1.5 flex items-center gap-1">
                            <button
                              type="button"
                              aria-label={`把 ${node.title || "卡片"} 移到上一状态`}
                              disabled={left === null}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] disabled:opacity-30"
                              onClick={() =>
                                left !== null && props.onSetStatus(node, left)
                              }
                            >
                              <ChevronLeft size={14} />
                            </button>
                            <DateField
                              ariaLabel={`设置 ${node.title || "卡片"} 的截止日期`}
                              className="min-w-0 flex-1 justify-center"
                              value={dueOf(node.data)}
                              onChange={(v) => props.onSetDue(node, v)}
                            />
                            <button
                              type="button"
                              aria-label={`把 ${node.title || "卡片"} 移到下一状态`}
                              disabled={right === null}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] disabled:opacity-30"
                              onClick={() =>
                                right !== null && props.onSetStatus(node, right)
                              }
                            >
                              <ChevronRight size={14} />
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}

                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </DialogShell>
  );
}
