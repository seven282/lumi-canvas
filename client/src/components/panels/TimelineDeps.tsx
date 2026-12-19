// Shot dependency graph + final-cut checklist （镜头依赖图 /
// 成片检查清单， v1.3.0) in the timeline dock: two folds under the
// dialogue stats. Dependencies come from canvas edges; the
// checklist auto-evaluates and tapping a failing item locates the
// first shot to fix.
import { useState } from "react";
import { CheckCircle2, ChevronDown, CircleAlert, Network } from "lucide-react";
import { parseDurationSeconds } from "../../lib/core";
import { shotDependencyGraph } from "../../lib/shot-deps";
import { finalChecklist } from "../../lib/final-checklist";
import { shotImageNode } from "../../lib/node-utils";
import type { CanvasEdge, CanvasNode } from "../../lib/types";

function Fold(props: {
  label: string;
  summary: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="px-3.5 pt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${open ? "收起" : "展开"}${props.label}`}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-1.5 py-1 text-left text-xs font-medium text-[var(--dim)]"
      >
        <Network size={13} className="shrink-0" />
        {props.label}
        <span className="min-w-0 flex-1 truncate font-normal">
          {props.summary}
        </span>
        <ChevronDown size={14} className="chevron-rotate shrink-0" />
      </button>
      {open && <div className="pb-1.5">{props.children}</div>}
    </div>
  );
}

export function TimelineDeps(props: {
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  onSelect: (shot: CanvasNode) => void;
}) {
  if (props.shots.length === 0) return null;
  const graph = shotDependencyGraph(props.shots, props.nodes, props.edges);
  const checklist = finalChecklist(
    props.shots.map((shot) => ({
      id: shot.id,
      title: shot.title,
      data: shot.data,
      hasImage: shotImageNode(shot, props.nodes, props.edges) !== null,
      durationSec: parseDurationSeconds(shot.data.duration),
    })),
  );
  const shotById = new Map(props.shots.map((s) => [s.id, s]));
  return (
    <>
      <Fold label="镜头依赖图" summary={graph.summary}>
        <ul className="flex flex-col gap-1">
          {graph.rows.map((row) => (
            <li
              key={row.shotId}
              className="flex flex-wrap items-center gap-1 text-xs leading-relaxed"
            >
              <button
                type="button"
                aria-label={`定位到镜头 ${row.index + 1} ${row.title}`}
                className="shrink-0 font-semibold text-[var(--accent)]"
                onClick={() => {
                  const shot = shotById.get(row.shotId);
                  if (shot) props.onSelect(shot);
                }}
              >
                镜{row.index + 1} {row.title}
              </button>
              <span aria-hidden="true" className="text-[var(--dim)]">→</span>
              {row.dependsOn.length === 0 ? (
                <span className="text-[var(--danger)]">没连任何卡</span>
              ) : (
                row.dependsOn.map((dep) => (
                  <span
                    key={dep.nodeId}
                    className="rounded-full bg-[var(--surface-2)] px-2 py-0.5"
                  >
                    {dep.kindLabel}·{dep.title}
                    {dep.label ? `（${dep.label}）` : ""}
                  </span>
                ))
              )}
              {row.gaps.length > 0 && row.dependsOn.length > 0 && (
                <span className="font-medium text-[var(--warning)]">
                  {row.gaps.join("；")}
                </span>
              )}
            </li>
          ))}
        </ul>
        {graph.shared.length > 0 && (
          <p className="pt-1.5 text-xs leading-relaxed text-[var(--dim)]">
            共用素材：
            {graph.shared
              .map((s) => `${s.title}（${s.shotCount} 镜共用）`)
              .join("、")}
            。改一张共用素材会影响这些镜头。
          </p>
        )}
      </Fold>
      <Fold label="成片检查清单" summary={checklist.verdict}>
        <ul className="flex flex-col gap-1">
          {checklist.items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                disabled={item.pass || item.firstBadShotId === null}
                aria-label={
                  item.pass
                    ? `${item.label}：已通过`
                    : `${item.label}：${item.detail}，点按定位到要修的镜头`
                }
                className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-xs leading-relaxed enabled:hover:bg-[var(--surface-2)] disabled:cursor-default"
                onClick={() => {
                  const shot =
                    item.firstBadShotId !== null
                      ? shotById.get(item.firstBadShotId)
                      : undefined;
                  if (shot) props.onSelect(shot);
                }}
              >
                {item.pass ? (
                  <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
                ) : (
                  <CircleAlert size={14} className="shrink-0 text-[var(--warning)]" />
                )}
                <span className="shrink-0 font-semibold">{item.label}</span>
                <span className="min-w-0 flex-1 text-[var(--dim)]">
                  {item.detail}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Fold>
    </>
  );
}
