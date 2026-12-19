// Kanban board dialog （看板视图， v1.3.0): cards grouped by status
// into workflow columns. Move a card with the arrow buttons (writes
// data.status), set its due date inline, or tap the title to jump
// to it on the canvas. Opens only from 顶栏「更多 → 看板视图」.
import { ChevronLeft, ChevronRight, SquareKanban, X } from "lucide-react";
import { KIND_META } from "../../lib/kind-meta";
import { kanbanColumns, kanbanMoveTarget, kanbanSummary } from "../../lib/kanban";
import { DUE_STATE_COLORS, dueLabel, dueOf, dueState } from "../../lib/card-due";
import type { CardStatusKey } from "../../lib/card-status";
import type { CanvasNode } from "../../lib/types";
import { DialogShell, IconButton } from "../ui";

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
        className="glass-panel dialog-in flex max-h-[88%] w-full max-w-6xl flex-col rounded-t-[24px] px-4 pb-safe-offset-4 pt-4 sm:rounded-[24px] sm:px-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <SquareKanban size={18} className="shrink-0 text-[var(--accent)]" />
              看板视图
            </h2>
            <p className="mt-0.5 text-xs text-[var(--dim)]">
              {summary.label}
              {summary.progress !== null ? ` · 完成 ${summary.progress}%` : ""}
              。箭头移动状态，点标题定位到画布。
            </p>
          </div>
          <IconButton
            type="button"
            aria-label="关闭看板视图"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>
        {summary.total === 0 ? (
          <p className="py-10 text-center text-sm text-[var(--dim)]">
            画布上还没有卡片，先加几张卡再来看板。
          </p>
        ) : (
          <div className="mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pb-1 sm:grid-cols-3 lg:grid-cols-5">
            {columns.map((column) => (
              <section
                key={column.key}
                aria-label={`${column.label}列，共 ${column.cards.length} 张`}
                className="flex min-w-0 flex-col rounded-2xl bg-[var(--surface-2)] p-2"
              >
                <header className="flex items-center gap-1.5 px-1 pb-2 pt-0.5">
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
                <ul className="flex flex-col gap-1.5 overflow-y-auto">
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
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] disabled:opacity-30"
                              onClick={() =>
                                left !== null && props.onSetStatus(node, left)
                              }
                            >
                              <ChevronLeft size={14} />
                            </button>
                            <input
                              type="date"
                              aria-label={`设置 ${node.title || "卡片"} 的截止日期`}
                              className="min-w-0 flex-1 rounded-lg bg-[var(--surface-2)] px-1.5 py-1 text-[11px] outline-none"
                              value={dueOf(node.data)}
                              onChange={(e) =>
                                props.onSetDue(node, e.target.value)
                              }
                            />
                            <button
                              type="button"
                              aria-label={`把 ${node.title || "卡片"} 移到下一状态`}
                              disabled={right === null}
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] disabled:opacity-30"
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
                  {column.cards.length === 0 && (
                    <li className="hidden px-1 py-3 text-center text-xs text-[var(--dim)] sm:block">
                      没有卡
                    </li>
                  )}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </DialogShell>
  );
}
