import { ChartGantt, Diamond, Link2, X } from "lucide-react";
import { serializeDeps } from "../../lib/card-deps";
import { depIndexOf } from "../../lib/card-deps-index";
import { ganttModel, ganttRangeLabel, startOf } from "../../lib/card-gantt";
import { criticalPath, isMilestone, milestonePatch, milestoneState } from "../../lib/card-critical";
import { dueOf, todayKey } from "../../lib/card-due";
import { cardStatusOf } from "../../lib/card-status";
import { KIND_META } from "../../lib/kind-meta";
import type { CanvasNode, StringMap } from "../../lib/types";
import { Button, IconButton, ICON_BUTTON_DENSE, RowButton, TextButton, ToggleChip } from "../ui/Button";
import { DateField } from "../ui/DateField";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { Badge, EmptyState } from "../ui/Feedback";
import { Input } from "../ui/Input";
import { useMemo, useState } from "react";
import type { ShowNotice, NodeFn } from "../../lib/app-shared";
import { ICON_SIZE } from "../../lib/tokens";

export function GanttBoard(props: {
  nodes: CanvasNode[];
  readOnly: boolean;
  onClose: () => void;
  onLocate: NodeFn;
  onSetData: (node: CanvasNode, patch: StringMap) => void;
  showNotice: ShowNotice;
}) {
  const today = todayKey();
  const model = ganttModel(props.nodes, today);
  // render in slices like the asset list (150) and answer every row's dependency questions from one index.
  const [visibleLimit, setVisibleLimit] = useState(150);
  // #614: new board starts from the first slice; cap 600 rows.
  const boardKey = props.nodes[0]?.boardId ?? 0;
  const [limitKey, setLimitKey] = useState(boardKey);
  if (limitKey !== boardKey) { setLimitKey(boardKey); setVisibleLimit(150); }
  // 474: picker mounts per clicked row only (search, ≤50), not rows×cards.
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [pickerQuery, setPickerQuery] = useState("");
  const depIndex = useMemo(() => depIndexOf(props.nodes), [props.nodes]);
  const visibleRows = model.rows.slice(0, visibleLimit);
  const critical = criticalPath(props.nodes);
  const milestones = milestoneState(props.nodes, today);
  const titleOf = (node: CanvasNode) => node.title || KIND_META[node.kind].label;
  const dateInput = (node: CanvasNode, field: "start" | "due", value: string) => (
    <span className="flex items-center gap-1 u-xs-dim">
      {field === "start" ? "开始" : "截止"}
      <DateField
        ariaLabel={`改 ${titleOf(node)} 的${field === "start" ? "开始" : "截止"}日期`}
        value={value}
        onChange={(v) => props.onSetData(node, { [field]: v })}
      />
    </span>
  );
  // — the empty state below says the next step in one line.
  const subtitle = [
    model.rows.length && model.summary,
    critical.ids.size && critical.summary,
    milestones.milestones.length && milestones.summary,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel size="3xl" column compact maxHeight="88%">
        <DialogHeader
          title={
            <>
              <ChartGantt size={ICON_SIZE.md} className="u-ic-ac" />
              甘特图
            </>
          }
          subtitle={subtitle || undefined}
          onClose={props.onClose}
          closeLabel="关闭甘特图"
        />
        <div className="scroll-fade-y mt-3 min-h-0 flex-1 overflow-y-auto pb-1">
          {model.rows.length === 0 ? (
            <EmptyState compact title="还没有排期的卡" hint="先设截止日期。" />
          ) : (
            <>
              <div className="flex justify-between text-xs tabular-nums text-dim" aria-hidden="true">
                <span>{model.rangeStart}</span>
                <span>今天 {today}</span>
                <span>{model.rangeEnd}</span>
              </div>
              <ul className="mt-1.5 flex flex-col gap-2">
                {visibleRows.map((row) => {
                  const node = row.card;
                  const status = cardStatusOf(node.data);
                  const dep = depIndex.stateOf(node);
                  const waiting = depIndex.dependentsOf(node.id);
                  const candidates = depIndex.candidatesFor(node);
                  const barColor = row.done
                    ? "var(--success)"
                    : row.overdue
                      ? "var(--danger)"
                      : (status?.color ?? "var(--accent)");
                  return (
                    <li key={node.id} className="rounded-card bg-surface p-2.5 shadow-sm">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <RowButton
                          aria-label={`定位到卡片 ${titleOf(node)}`}
                          variant="bare" className="min-w-0 gap-1.5"
                          onClick={() => props.onLocate(node)}
                        >
                          <span className="u-ic-dim">{KIND_META[node.kind].icon}</span>
                          <span className="max-w-45 truncate text-label font-medium" title={titleOf(node)} data-tooltip-text={titleOf(node)} data-i18n-ignore={node.title ? true : undefined}>{titleOf(node)}</span>
                        </RowButton>
                        <span className="ui-num-dim">
                          {ganttRangeLabel(row)}
                          {status ? ` · ${status.label}` : ""}
                          {row.overdue ? " · 已逾期" : ""}
                        </span>
                        {dep.blocked && (
                          <Badge tone="warning">
                            被「{dep.blockers.map(titleOf).join("、")}」挡住
                          </Badge>
                        )}
                        {waiting.length > 0 && (<span className="u-xs-dim"> {waiting.length} 张卡等它 </span>)}
                        {critical.ids.has(node.id) && (
                          <Badge tone="danger">
                            关键路径
                          </Badge>
                        )}
                        {isMilestone(node.data) && (
                          <Badge tone="accent" className="gap-0.5">
                            <Diamond size={ICON_SIZE.badge} aria-hidden="true" />
                            里程碑{row.done ? " · 已达成" : row.overdue ? " · 已逾期" : ""}
                          </Badge>
                        )}
                      </div>
                      <div
                        className={`relative mt-1.5 h-4 rounded-full bg-surface-2 ${critical.ids.has(node.id) ? "ring-1 ring-danger" : ""}`}
                        role="img"
                        aria-label={`${titleOf(node)} ${ganttRangeLabel(row)}，进度 ${Math.round(row.progress * 100)}%`}
                      >
                        {model.todayPct != null && (
                          <span aria-hidden="true" className="absolute -top-0.5 h-5 w-px bg-danger opacity-70" style={{ left: `${model.todayPct}%` }} />
                        )}
                        <span
                          aria-hidden="true"
                          className="absolute top-0 h-4 overflow-hidden rounded-full opacity-35"
                          style={{ left: `${row.leftPct}%`, width: `${row.widthPct}%`, background: barColor }}
                        />
                        <span
                          aria-hidden="true"
                          className="absolute top-0 h-4 rounded-full"
                          style={{
                            left: `${row.leftPct}%`,
                            width: `${row.widthPct * row.progress}%`,
                            background: barColor,
                          }}
                        />
                      </div>
                      {!props.readOnly && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                          {dateInput(node, "start", startOf(node.data))}
                          {dateInput(node, "due", dueOf(node.data))}
                          <ToggleChip
                            aria-label={`${isMilestone(node.data) ? "取消" : "标记"} ${titleOf(node)} 为里程碑`}
                            aria-pressed={isMilestone(node.data)}
                            active={isMilestone(node.data)} tone="accentSoft" size="xs" className="gap-1 px-2 py-1 text-caption"
                            onClick={() =>
                              props.onSetData(node, milestonePatch(!isMilestone(node.data)))
                            }
                          >
                            <Diamond size={ICON_SIZE.badge} aria-hidden="true" />
                            里程碑
                          </ToggleChip>
                          <span className="flex flex-wrap items-center gap-1">
                            <Link2 size={ICON_SIZE.xs} className="u-ic-dim" aria-hidden="true" />
                            {dep.deps.map((d) => (
                              <span key={d.id} className="flex items-center gap-0.5 rounded-full bg-surface-2 py-0.5 pl-2 pr-1 text-caption">
                                先做「{titleOf(d)}」
                                <IconButton
                                  aria-label={`移除 ${titleOf(node)} 对 ${titleOf(d)} 的依赖`}
                                  size={ICON_BUTTON_DENSE} className="justify-center"
                                  onClick={() =>
                                    props.onSetData(node, {
                                      dependsOn: serializeDeps(dep.deps.filter((x) => x.id !== d.id).map((x) => x.id)),
                                    })
                                  }
                                >
                                  <X size={ICON_SIZE.badge} />
                                </IconButton>
                              </span>
                            ))}
                            {dep.missingIds.length > 0 && (
                              <span className="text-xs text-danger">
                                {dep.missingIds.length} 个前置卡已删除
                                <TextButton
                                  aria-label={`清理 ${titleOf(node)} 已删除的前置依赖`}
                                  tone="accent" size="sm" className="ml-1 text-accent"
                                  onClick={() =>
                                    props.onSetData(node, { dependsOn: serializeDeps(dep.deps.map((x) => x.id)) })
                                  }
                                >
                                  清理
                                </TextButton>
                              </span>
                            )}
                            {candidates.length > 0 && pickerFor !== node.id && (
                              <TextButton
                                aria-label={`给 ${titleOf(node)} 添加前置依赖卡`}
                                tone="accent" size="sm"
                                className="rounded-full bg-surface-2 px-2 py-1 text-xs"
                                onClick={() => { setPickerFor(node.id); setPickerQuery(""); }}
                              >
                                + 前置卡
                              </TextButton>
                            )}
                            {candidates.length > 0 && pickerFor === node.id && (
                              <span className="flex max-w-55 flex-col gap-1">
                                <Input
                                  variant="compact" autoFocus
                                  aria-label={`搜索 ${titleOf(node)} 的前置依赖卡`}
                                  placeholder="搜索前置卡"
                                  value={pickerQuery}
                                  onChange={(e) => setPickerQuery(e.target.value)}
                                />
                                <span className="flex max-h-40 flex-col overflow-y-auto scroll-fade-y">
                                  {candidates.filter((c) => titleOf(c).includes(pickerQuery.trim())).slice(0, 50).map((c) => (
                                      <RowButton
                                        key={c.id} variant="bare"
                                        aria-label={`把 ${titleOf(c)} 设为 ${titleOf(node)} 的前置卡`}
                                        className="truncate px-2 py-1 text-left text-xs" title={titleOf(c)}
                                        onClick={() => {
                                          setPickerFor(null);
                                          props.onSetData(node, { dependsOn: serializeDeps([...dep.deps.map((x) => x.id), c.id]) });
                                          props.showNotice(`「${titleOf(node)}」要等「${titleOf(c)}」完成后再做`);
                                        }}
                                      >
                                        {titleOf(c)}
                                      </RowButton>
                                    ))}
                                </span>
                              </span>
                            )}
                          </span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {model.rows.length > visibleLimit && visibleLimit < 600 && (
                <Button variant="ghost" size="sm" className="mt-2 w-full text-dim hover:text-text"
                  aria-label="显示更多甘特行"
                  onClick={() => setVisibleLimit((v) => Math.min(600, v + 150))}
                >
                  显示更多（已显示 {visibleLimit} / 共 {model.rows.length} 张）
                </Button>
              )}
            </>
          )}
          {model.unscheduled.length > 0 && (
            <>
              <h3 className="mt-3 text-label font-semibold">未排期 · {model.unscheduled.length} 张</h3>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {model.unscheduled.slice(0, 20).map((node) => (
                  <li key={node.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-surface px-2.5 py-1.5 shadow-sm">
                    <RowButton
                      aria-label={`定位到卡片 ${titleOf(node)}`}
                      variant="bare" className="flex-1 min-w-0 gap-1.5"
                      onClick={() => props.onLocate(node)}
                    >
                      <span className="u-ic-dim">{KIND_META[node.kind].icon}</span>
                      <span className="truncate text-label font-medium" title={titleOf(node)} data-tooltip-text={titleOf(node)} data-i18n-ignore={node.title ? true : undefined}>{titleOf(node)}</span>
                    </RowButton>
                    {!props.readOnly && dateInput(node, "due", "")}
                  </li>
                ))}
              </ul>
              {model.unscheduled.length > 20 && (<p className="py-1 u-xs-dim">只列前 20 张，其余在日历视图排期。</p>)}
            </>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}
