// Prototype flow graph + jump check （原型流程图 / 页面跳转检查，
// v1.3.1): every UI board on the canvas is a page, every element
// with linkNodeId is a jump. The graph is built from the boards'
// designs (the editor passes the live design for the current board
// so unsaved jumps count), then checked for broken targets, self
// loops, hidden hotspots, unreachable pages and dead ends.
import type { UiDesign } from "./ui-design";

export interface FlowBoard {
  nodeId: number;
  title: string;
  design: UiDesign;
}

export interface FlowLink {
  fromNodeId: number;
  fromTitle: string;
  elementId: string;
  elementName: string;
  toNodeId: number;
  toTitle: string;
  hidden: boolean;
  broken: boolean;
  selfLoop: boolean;
}

export interface UiFlowReport {
  links: FlowLink[];
  /** BFS depth from the start board; -1 = unreachable. */
  depthOf: Map<number, number>;
  broken: FlowLink[];
  selfLoops: FlowLink[];
  hiddenLinks: FlowLink[];
  unreachable: FlowBoard[];
  deadEnds: FlowBoard[];
  /** Interactive-looking elements with no jump, per start board. */
  unlinkedButtons: { elementId: string; name: string }[];
  summary: string;
  ok: boolean;
}

export function uiFlowReport(
  boards: FlowBoard[],
  startNodeId: number,
): UiFlowReport {
  const titleOf = new Map(boards.map((b) => [b.nodeId, b.title]));
  const links: FlowLink[] = [];
  for (const board of boards) {
    for (const el of board.design.elements) {
      if (el.linkNodeId <= 0) continue;
      links.push({
        fromNodeId: board.nodeId,
        fromTitle: board.title,
        elementId: el.id,
        elementName: el.name || el.text || el.type,
        toNodeId: el.linkNodeId,
        toTitle: titleOf.get(el.linkNodeId) ?? `已删除的画板（${el.linkNodeId}）`,
        hidden: el.hidden,
        broken: !titleOf.has(el.linkNodeId),
        selfLoop: el.linkNodeId === board.nodeId,
      });
    }
  }
  const depthOf = new Map<number, number>(boards.map((b) => [b.nodeId, -1]));
  if (titleOf.has(startNodeId)) {
    depthOf.set(startNodeId, 0);
    const queue = [startNodeId];
    while (queue.length) {
      const cur = queue.shift() as number;
      for (const link of links) {
        if (link.fromNodeId !== cur || link.broken || link.hidden) continue;
        if ((depthOf.get(link.toNodeId) ?? -1) === -1) {
          depthOf.set(link.toNodeId, (depthOf.get(cur) ?? 0) + 1);
          queue.push(link.toNodeId);
        }
      }
    }
  }
  const broken = links.filter((l) => l.broken);
  const selfLoops = links.filter((l) => l.selfLoop);
  const hiddenLinks = links.filter((l) => l.hidden && !l.broken);
  const unreachable = boards.filter(
    (b) => b.nodeId !== startNodeId && (depthOf.get(b.nodeId) ?? -1) === -1,
  );
  const hasOut = new Set(
    links.filter((l) => !l.broken && !l.hidden && !l.selfLoop).map((l) => l.fromNodeId),
  );
  const deadEnds = boards.filter(
    (b) => boards.length > 1 && !hasOut.has(b.nodeId) && (depthOf.get(b.nodeId) ?? -1) >= 0,
  );
  const start = boards.find((b) => b.nodeId === startNodeId);
  const unlinkedButtons = (start?.design.elements ?? [])
    .filter(
      (el) =>
        !el.hidden &&
        el.linkNodeId <= 0 &&
        (el.type === "button" || el.type === "tabs"),
    )
    .map((el) => ({ elementId: el.id, name: el.name || el.text || el.type }));
  const problems =
    broken.length + selfLoops.length + hiddenLinks.length + unreachable.length;
  const summary =
    boards.length <= 1
      ? "只有一张 UI 画板，再建一张并给按钮设跳转，流程图会出现在这里。"
      : links.length === 0
        ? `${boards.length} 张画板还没有任何跳转：选中按钮，在属性里设「点击跳转」。`
        : `${boards.length} 张画板 · ${links.length} 条跳转` +
          (problems
            ? ` · ${problems} 处要修（断链 ${broken.length}、自跳 ${selfLoops.length}、隐藏热点 ${hiddenLinks.length}、到不了 ${unreachable.length}）`
            : " · 跳转都通") +
          (deadEnds.length ? ` · ${deadEnds.length} 张是终点页（无去向）` : "");
  return {
    links, depthOf, broken, selfLoops, hiddenLinks,
    unreachable, deadEnds, unlinkedButtons, summary,
    ok: problems === 0 && links.length > 0,
  };
}

/** Boards grouped by BFS depth for the flow diagram columns. */
export function flowColumns(
  boards: FlowBoard[],
  report: UiFlowReport,
): { depth: number; boards: FlowBoard[] }[] {
  const byDepth = new Map<number, FlowBoard[]>();
  for (const board of boards) {
    const depth = report.depthOf.get(board.nodeId) ?? -1;
    byDepth.set(depth, [...(byDepth.get(depth) ?? []), board]);
  }
  return [...byDepth.entries()]
    .sort((a, b) => (a[0] === -1 ? 1 : b[0] === -1 ? -1 : a[0] - b[0]))
    .map(([depth, list]) => ({ depth, boards: list }));
}
