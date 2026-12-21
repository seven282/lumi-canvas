// Top-bar 更多 menu, view entries （演示 / 看板 / 日历 / 甘特）.
import type { ReactNode } from "react";
import { ICON_SIZE } from "../../lib/tokens";
import { CalendarDays, ChartGantt, Check, Presentation, SquareKanban } from "lucide-react";
import { MenuItem } from "../ui/Menu";
import type { BoardView } from "./BoardDialogs";

export function TopBarViewMenu(props: {
  boardView: BoardView;
  onCloseMenu: () => void;
  onStartPresentation: () => void;
  onOpenKanban: () => void;
  onOpenCalendar: () => void;
  onOpenGantt: () => void;
}) {
  const iconCls = "shrink-0 text-dim";
  const viewItem = (
    view: Exclude<BoardView, null>, label: string, ariaLabel: string,
    hint: string, icon: ReactNode, run: () => void,
  ) => (
    <MenuItem type="button" role="menuitemradio" aria-label={ariaLabel}
      aria-checked={props.boardView === view}
      onClick={() => { props.onCloseMenu(); run(); }}>
      {icon}
      {label}
      {props.boardView === view
        ? <Check size={ICON_SIZE.sm} className="menu-hint" />
        : <span className="menu-hint">{hint}</span>}
    </MenuItem>
  );
  return (
    <>
      <MenuItem type="button" role="menuitem" className="sm:hidden"
        aria-label="演示模式：隐藏工具栏，逐张走卡片"
        onClick={() => { props.onCloseMenu(); props.onStartPresentation(); }}>
        <Presentation size={ICON_SIZE.md} className={iconCls} />
        演示模式
        <span className="menu-hint">逐张走卡</span>
      </MenuItem>
      {viewItem("kanban", "看板视图", "看板视图：按状态分列管理卡片和截止日期",
        "状态分列", <SquareKanban size={ICON_SIZE.md} className={iconCls} />, props.onOpenKanban)}
      {viewItem("calendar", "日历视图", "日历视图：按截止日期看卡片和提醒",
        "截止排期", <CalendarDays size={ICON_SIZE.md} className={iconCls} />, props.onOpenCalendar)}
      {viewItem("gantt", "甘特图", "甘特图：按开始和截止日期看时间条与卡片依赖",
        "排期依赖", <ChartGantt size={ICON_SIZE.md} className={iconCls} />, props.onOpenGantt)}
    </>
  );
}
