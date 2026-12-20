// Prototype flow diagram + jump check （原型流程图 / 页面跳转检查，
// v1.3.1): in the UI editor's 走查 tab. Columns are BFS depth from
// the current board; problem links are named and, for elements on
// this board, tappable to select the element and fix it.
import { ArrowRight, Route } from "lucide-react";
import type { UiDesign } from "../../lib/ui-design";
import { flowColumns, uiFlowReport, type FlowBoard } from "../../lib/ui-flow";
import { ScrollRow, RowButton } from "../ui";

export function UiFlowCheck(props: {
  design: UiDesign;
  nodeId: number;
  title: string;
  flowTargets: { nodeId: number; title: string; design: UiDesign }[];
  onSelectElement: (elementId: string) => void;
}) {
  const boards: FlowBoard[] = [
    { nodeId: props.nodeId, title: props.title || "当前画板", design: props.design },
    ...props.flowTargets,
  ];
  const report = uiFlowReport(boards, props.nodeId);
  const columns = flowColumns(boards, report);
  const outOf = (nodeId: number) =>
    report.links.filter((l) => l.fromNodeId === nodeId);
  return (
    <section aria-label="原型流程图与页面跳转检查" className="rounded-card bg-[var(--surface-2)] p-3">
      <h3 className="flex items-center gap-1.5 text-label font-semibold">
        <Route size={15} className="text-[var(--accent)]" />
        原型流程图 · 跳转检查
      </h3>
      <p className="mt-1 text-xs leading-relaxed text-[var(--dim)]">{report.summary}</p>
      {boards.length > 1 && (
        <ScrollRow label="流程图" regionLabel="流程图：按跳转层级分列" className="mt-2" contentClassName="items-start gap-1.5 pb-1">
          {columns.map((col, i) => (
            <div key={col.depth} className="flex shrink-0 items-start gap-1.5">
              {i > 0 && <ArrowRight size={15} className="mt-3 shrink-0 text-[var(--dim)]" />}
              <div className="flex w-33 flex-col gap-1.5">
                <p className="text-caption font-medium text-[var(--dim)]">
                  {col.depth === -1 ? "到不了" : col.depth === 0 ? "当前页" : `第 ${col.depth} 跳`}
                </p>
                {col.boards.map((board) => (
                  <div
                    key={board.nodeId}
                    className={`rounded-xl p-2 text-xs ${
                      board.nodeId === props.nodeId
                        ? "bg-[var(--accent-soft)] font-semibold"
                        : col.depth === -1
                          ? "bg-[var(--danger-soft)]"
                          : "bg-[var(--surface)]"
                    }`}
                  >
                    <p className="truncate" title={board.title || "UI 画板"} data-i18n-ignore={board.title ? true : undefined}>{board.title || "UI 画板"}</p>
                    {outOf(board.nodeId).map((link) => (
                      <p key={link.elementId} className="mt-0.5 truncate text-caption font-normal text-[var(--dim)]" title={`${link.elementName} → ${link.toTitle}${link.broken ? "（断链）" : link.selfLoop ? "（自跳）" : link.hidden ? "（隐藏）" : ""}`}>
                        {link.elementName} → {link.toTitle}
                        {link.broken ? "（断链）" : link.selfLoop ? "（自跳）" : link.hidden ? "（隐藏）" : ""}
                      </p>
                    ))}
                    {outOf(board.nodeId).length === 0 && (
                      <p className="mt-0.5 text-caption font-normal text-[var(--dim)]">无去向</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </ScrollRow>
      )}
      {(report.broken.length > 0 || report.selfLoops.length > 0 || report.hiddenLinks.length > 0) && (
        <div className="mt-2 space-y-1">
          {[...report.broken, ...report.selfLoops, ...report.hiddenLinks].map((link) => {
            const fixable = link.fromNodeId === props.nodeId;
            const label = `${link.fromTitle} 的「${link.elementName}」${
              link.broken ? "跳到已删除的画板" : link.selfLoop ? "跳回自己" : "是隐藏元素，预览里点不到"
            }`;
            return fixable ? (
              <RowButton
                key={`${link.fromNodeId}-${link.elementId}`}
                aria-label={`定位要修的元素：${label}`}
                onClick={() => props.onSelectElement(link.elementId)}
                variant="surface" size="sm" className="w-full rounded-xl px-2.5 py-1.5 text-xs text-[var(--danger)]"
              >
                {label}，点这里选中它改
              </RowButton>
            ) : (
              <p key={`${link.fromNodeId}-${link.elementId}`} className="rounded-xl bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--danger)]">
                {label}
              </p>
            );
          })}
        </div>
      )}
      {report.unlinkedButtons.length > 0 && boards.length > 1 && (
        <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
          本页还有 {report.unlinkedButtons.length} 个按钮/标签没设跳转：
          {report.unlinkedButtons.slice(0, 4).map((b) => b.name).join("、")}
          {report.unlinkedButtons.length > 4 ? "…" : ""}。选中它在属性里设「点击跳转」。
        </p>
      )}
    </section>
  );
}
