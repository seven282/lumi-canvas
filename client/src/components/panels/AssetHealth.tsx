// Project health + smart cover + status filter （项目健康度 /
// 智能封面 / 状态筛选， v1.2.9 split from AssetPanels): health is
// one explainable score over the cleanup signals, the cover row
// recommends image cards with reasons and remembers the pick, and
// status chips filter the list by workflow state.
import { useState } from "react";
import { HeartPulse, Image as ImageIcon } from "lucide-react";
import type { CanvasEdge, CanvasNode } from "../../lib/types";
import { tagsOf } from "../../lib/node-utils";
import { projectHealth, smartCoverCandidates } from "../../lib/project-health";
import { cardStatusCounts, type CardStatusKey } from "../../lib/card-status";
import { readBoardCover, writeBoardCover } from "../../lib/prefs";

export type StatusFilter = CardStatusKey | "none" | null;

export function AssetHealth(props: {
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  boardId: number | null;
  statusFilter: StatusFilter;
  onStatusFilter: (next: StatusFilter) => void;
  onFocus: (node: CanvasNode) => void;
}) {
  const health = projectHealth(props.nodes, props.edges, (n) =>
    tagsOf(n as CanvasNode),
  );
  const covers = smartCoverCandidates(props.nodes, props.edges, (n) =>
    tagsOf(n as CanvasNode),
  );
  const [coverId, setCoverId] = useState<number | null>(() =>
    readBoardCover(props.boardId),
  );
  const coverNode =
    props.nodes.find((n) => n.id === coverId && n.imageUrl) ??
    props.nodes.find((n) => n.id === covers[0]?.nodeId) ??
    null;
  const coverReason = covers.find((c) => c.nodeId === coverNode?.id);
  const counts = cardStatusCounts(props.nodes);
  const barColor =
    health.score >= 75
      ? "var(--success, #30d158)"
      : health.score >= 55
        ? "#ff9f0a"
        : "#ff453a";
  return (
    <div className="w-full space-y-2">
      <div
        className="rounded-2xl bg-[var(--surface-2)] px-3 py-2"
        role="group"
        aria-label={`项目健康度 ${health.score} 分，${health.grade}`}
      >
        <p className="flex items-center gap-1.5 text-xs font-semibold">
          <HeartPulse size={13} className="shrink-0 text-[var(--accent)]" />
          项目健康度 {health.score} 分 · {health.grade}
          {health.progress != null && (
            <span className="font-normal text-[var(--dim)]">
              状态完成 {Math.round(health.progress * 100)}%
            </span>
          )}
        </p>
        <div
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--surface)]"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${health.score}%`, background: barColor }}
          />
        </div>
        <p className="pt-1 text-[11px] leading-relaxed text-[var(--dim)]">
          {health.total === 0
            ? "空项目，先加几张卡。"
            : health.issues.length === 0
              ? "没有未命名、空内容或孤立卡，资产很整齐。"
              : health.issues
                  .map((i) => `${i.label} ${i.count}`)
                  .join(" · ")}
        </p>
      </div>
      {coverNode?.imageUrl && (
        <div
          className="flex items-center gap-2.5 rounded-2xl bg-[var(--surface-2)] px-3 py-2"
          role="group"
          aria-label="智能封面"
        >
          <img
            src={coverNode.thumbUrl ?? coverNode.imageUrl}
            alt={`项目封面：${coverNode.title || "未命名"}`}
            loading="lazy"
            decoding="async"
            className="h-11 w-14 shrink-0 rounded-lg object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 truncate text-xs font-semibold">
              <ImageIcon size={12} className="shrink-0 text-[var(--accent)]" />
              {coverId === coverNode.id ? "项目封面" : "智能封面推荐"}：
              {coverNode.title || "未命名"}
            </p>
            <p className="truncate text-[11px] text-[var(--dim)]">
              {coverReason?.reasons.join(" · ") ?? "你选定的封面"}
            </p>
          </div>
          <button
            type="button"
            aria-label={`定位到封面卡「${coverNode.title || "未命名"}」`}
            onClick={() => props.onFocus(coverNode)}
            className="shrink-0 rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--accent)]"
          >
            定位
          </button>
          {coverId !== coverNode.id && (
            <button
              type="button"
              aria-label="把推荐图设为项目封面"
              onClick={() => {
                writeBoardCover(props.boardId, coverNode.id);
                setCoverId(coverNode.id);
              }}
              className="shrink-0 rounded-full bg-[var(--accent)] px-2.5 py-1 text-xs font-semibold text-[var(--on-accent)]"
            >
              设为封面
            </button>
          )}
        </div>
      )}
      <div
        className="flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="按卡片状态筛选"
      >
        <span className="text-[11px] font-medium text-[var(--dim)]">状态</span>
        {counts.map((entry) => (
          <button
            key={entry.key}
            type="button"
            aria-label={`只看${entry.label}的卡，共 ${entry.count} 张`}
            aria-pressed={props.statusFilter === entry.key}
            disabled={entry.count === 0}
            onClick={() =>
              props.onStatusFilter(
                props.statusFilter === entry.key ? null : entry.key,
              )
            }
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium disabled:opacity-40 ${
              props.statusFilter === entry.key
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "bg-[var(--surface-2)] text-[var(--dim)]"
            }`}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 rounded-full"
              style={{ background: entry.color }}
            />
            {entry.label} {entry.count}
          </button>
        ))}
      </div>
    </div>
  );
}
