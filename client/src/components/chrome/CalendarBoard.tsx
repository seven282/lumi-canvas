// Calendar dialog （日历视图， v1.3.1): deadlines as a month grid.
// Tap a day to list its cards, tap a card to jump to it, change a
// date inline, or give an undated card the selected day. Opens
// only from 顶栏「更多 → 日历视图」or the reminder banner.
import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { KIND_META } from "../../lib/kind-meta";
import {
  calendarMonth,
  calendarSummary,
  monthKeyOf,
  monthLabel,
  shiftMonth,
  undatedCards,
} from "../../lib/card-calendar";
import { DUE_STATE_COLORS, dueLabel, dueOf, dueState, todayKey } from "../../lib/card-due";
import { cardStatusOf } from "../../lib/card-status";
import type { CanvasNode } from "../../lib/types";
import { DialogShell, IconButton } from "../ui";

const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

export function CalendarBoard(props: {
  nodes: CanvasNode[];
  readOnly: boolean;
  onClose: () => void;
  onLocate: (node: CanvasNode) => void;
  onSetDue: (node: CanvasNode, due: string) => void;
}) {
  const today = todayKey();
  const [month, setMonth] = useState(() => monthKeyOf(new Date()));
  const [selectedDay, setSelectedDay] = useState(today);
  const days = calendarMonth(props.nodes, month, today);
  const dayCards = days.find((d) => d.key === selectedDay)?.cards ?? [];
  const undated = undatedCards(props.nodes);
  const row = (node: CanvasNode, action: "date" | "assign") => {
    const state = dueState(node.data, today);
    const status = cardStatusOf(node.data);
    return (
      <li key={node.id} className="flex items-center gap-2 rounded-xl bg-[var(--surface)] p-2 shadow-sm">
        <button
          type="button"
          aria-label={`定位到卡片 ${node.title || KIND_META[node.kind].label}`}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
          onClick={() => props.onLocate(node)}
        >
          <span className="shrink-0 text-[var(--dim)]">{KIND_META[node.kind].icon}</span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">
              {node.title || KIND_META[node.kind].label}
            </span>
            <span className="block text-[11px] text-[var(--dim)]">
              {status ? `${status.label} · ` : ""}
              {dueLabel(node.data, today) || "未排期"}
            </span>
          </span>
          {state !== "none" && (
            <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: DUE_STATE_COLORS[state] }} />
          )}
        </button>
        {!props.readOnly && action === "date" && (
          <input
            type="date"
            aria-label={`改 ${node.title || "卡片"} 的截止日期`}
            className="w-[118px] shrink-0 rounded-lg bg-[var(--surface-2)] px-1.5 py-1 text-[11px] outline-none"
            value={dueOf(node.data)}
            onChange={(e) => props.onSetDue(node, e.target.value)}
          />
        )}
        {!props.readOnly && action === "assign" && (
          <button
            type="button"
            aria-label={`把 ${node.title || "卡片"} 排到 ${selectedDay}`}
            className="shrink-0 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent)]"
            onClick={() => props.onSetDue(node, selectedDay)}
          >
            排到这天
          </button>
        )}
      </li>
    );
  };
  return (
    <DialogShell onClose={props.onClose}>
      <div
        role="dialog"
        aria-label="日历视图"
        className="glass-panel dialog-in flex max-h-[88%] w-full max-w-3xl flex-col rounded-t-[24px] px-4 pb-safe-offset-4 pt-4 sm:rounded-[24px] sm:px-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <CalendarDays size={18} className="shrink-0 text-[var(--accent)]" />
              日历视图
            </h2>
            <p className="mt-0.5 text-xs text-[var(--dim)]">
              {calendarSummary(props.nodes, month, today)}。点日期看当天的卡，点卡名定位。
            </p>
          </div>
          <IconButton type="button" aria-label="关闭日历视图" onClick={props.onClose} variant="plain">
            <X size={18} />
          </IconButton>
        </div>
        <div className="mt-3 flex items-center gap-1.5">
          <button type="button" aria-label="上个月"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)]"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}>
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[92px] text-center text-sm font-semibold" aria-live="polite">
            {monthLabel(month)}
          </span>
          <button type="button" aria-label="下个月"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-2)]"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}>
            <ChevronRight size={16} />
          </button>
          <button type="button" aria-label="回到本月今天"
            className="ml-auto rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--accent)]"
            onClick={() => { setMonth(monthKeyOf(new Date())); setSelectedDay(today); }}>
            今天
          </button>
        </div>
        <div className="mt-2 grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-[var(--dim)]" aria-hidden="true">
          {WEEKDAYS.map((d) => <span key={d} className="py-0.5">周{d}</span>)}
        </div>
        <div className="grid grid-cols-7 gap-1" role="group" aria-label={`${monthLabel(month)}日期`}>
          {days.map((day) => (
            <button
              key={day.key}
              type="button"
              aria-label={`${day.key}${day.isToday ? "，今天" : ""}，${day.cards.length} 张卡${day.overdueCount ? `，${day.overdueCount} 张逾期` : ""}`}
              aria-pressed={selectedDay === day.key}
              onClick={() => setSelectedDay(day.key)}
              className={`flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[13px] ${
                selectedDay === day.key
                  ? "bg-[var(--accent)] font-semibold text-[var(--on-accent)]"
                  : day.isToday
                    ? "bg-[var(--accent-soft)] font-semibold"
                    : "bg-[var(--surface-2)]"
              } ${day.inMonth ? "" : "opacity-40"}`}
            >
              <span className="tabular-nums">{day.day}</span>
              {day.cards.length > 0 && (
                <span className={`text-[10px] leading-none tabular-nums ${
                  day.overdueCount && selectedDay !== day.key ? "font-bold text-[var(--danger)]" : ""
                }`}>
                  {day.cards.length} 张
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto pb-1">
          <h3 className="text-[13px] font-semibold">
            {selectedDay}{selectedDay === today ? "（今天）" : ""} · {dayCards.length} 张
          </h3>
          {dayCards.length === 0 ? (
            <p className="py-2 text-xs text-[var(--dim)]">这天没有截止的卡。</p>
          ) : (
            <ul className="mt-1.5 flex flex-col gap-1.5">{dayCards.map((n) => row(n, "date"))}</ul>
          )}
          {undated.length > 0 && (
            <>
              <h3 className="mt-3 text-[13px] font-semibold">未排期 · {undated.length} 张</h3>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {undated.slice(0, 20).map((n) => row(n, "assign"))}
              </ul>
              {undated.length > 20 && (
                <p className="py-1 text-[11px] text-[var(--dim)]">只列前 20 张，其余在画布上右键设截止日期。</p>
              )}
            </>
          )}
        </div>
      </div>
    </DialogShell>
  );
}
