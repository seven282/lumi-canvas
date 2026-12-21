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
import { Button, IconButton, RowButton } from "../ui/Button";
import { DateField } from "../ui/DateField";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { EmptyState } from "../ui/Feedback";
import { useState } from "react";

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
  // Review 155: each column renders in slices (150, like the
  // asset list) instead of every card at once.
  const [limits, setLimits] = useState<Record<string, number>>({});
  const limitOf = (key: string) => limits[key] ?? 150;
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel size="6xl" column compact maxHeight="88%">
        <DialogHeader
          title={
            <>
              <SquareKanban size={17} className="shrink-0 text-accent" />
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
          <EmptyState compact title="还没有卡片" hint="先加几张。" />
        ) : (
          <div className="scroll-fade-y mt-3 grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto pb-1 sm:grid-cols-3 lg:grid-cols-5">
            {columns.map((column) => (
              <section
                key={column.key}
                aria-label={`${column.label}列，共 ${column.cards.length} 张`}
                className="flex min-w-0 flex-col self-start rounded-card bg-surface-2 p-2"
              >
                <header className={`flex items-center gap-1.5 px-1 pt-0.5 ${column.cards.length ? "pb-2" : "pb-0.5"}`}>
                  <span
                    aria-hidden="true"
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: column.color }}
                  />
                  <span className="flex-1 text-label font-semibold">
                    {column.label}
                  </span>
                  <span className="text-xs tabular-nums text-dim">
                    {column.cards.length}
                  </span>
                  {column.overdueCount > 0 && (
                    <span className="rounded-full bg-danger-soft px-1.5 py-0.5 text-caption font-semibold text-danger">
                      逾期 {column.overdueCount}
                    </span>
                  )}
                </header>
                <ul className="scroll-fade-y flex flex-col gap-1.5 overflow-y-auto">
                  {column.cards.slice(0, limitOf(column.key)).map((node) => {
                    const state = dueState(node.data);
                    const left = kanbanMoveTarget(node.data, -1);
                    const right = kanbanMoveTarget(node.data, 1);
                    return (
                      <li
                        key={node.id}
                        className="rounded-xl bg-surface p-2 shadow-sm"
                      >
                        <RowButton
                          aria-label={`定位到卡片 ${node.title || KIND_META[node.kind].label}`}
                          variant="bare" className="min-w-0 w-full gap-1.5"
                          onClick={() => props.onLocate(node)}
                        >
                          <span className="shrink-0 text-dim">
                            {KIND_META[node.kind].icon}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-label font-medium" title={node.title || KIND_META[node.kind].label} data-i18n-ignore={node.title ? true : undefined}>
                            {node.title || KIND_META[node.kind].label}
                          </span>
                        </RowButton>
                        {dueLabel(node.data) && (
                          <p
                            className="mt-1 text-caption font-semibold"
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
                            <IconButton
                              aria-label={`把 ${node.title || "卡片"} 移到上一状态`}
                              disabled={left === null}
                              variant="surface" size={32} shape="square" className="shrink-0 justify-center"
                              onClick={() =>
                                left !== null && props.onSetStatus(node, left)
                              }
                            >
                              <ChevronLeft size={15} />
                            </IconButton>
                            <DateField
                              ariaLabel={`设置 ${node.title || "卡片"} 的截止日期`}
                              className="min-w-0 flex-1 justify-center"
                              value={dueOf(node.data)}
                              onChange={(v) => props.onSetDue(node, v)}
                            />
                            <IconButton
                              aria-label={`把 ${node.title || "卡片"} 移到下一状态`}
                              disabled={right === null}
                              variant="surface" size={32} shape="square" className="shrink-0 justify-center"
                              onClick={() =>
                                right !== null && props.onSetStatus(node, right)
                              }
                            >
                              <ChevronRight size={15} />
                            </IconButton>
                          </div>
                        )}
                      </li>
                    );
                  })}
                  {column.cards.length > limitOf(column.key) && (
                    <li>
                      <Button variant="ghost" size="sm" className="w-full text-dim hover:text-text"
                        aria-label={`显示更多${column.label}卡片`}
                        onClick={() =>
                          setLimits((prev) => ({
                            ...prev,
                            [column.key]: limitOf(column.key) + 150,
                          }))
                        }
                      >
                        显示更多（已显示 {limitOf(column.key)} / 共 {column.cards.length} 张）
                      </Button>
                    </li>
                  )}
                </ul>
              </section>
            ))}
          </div>
        )}
      </DialogPanel>
    </DialogShell>
  );
}
