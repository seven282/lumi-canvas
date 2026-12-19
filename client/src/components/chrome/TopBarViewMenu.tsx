// Top-bar 更多 menu, view entries （演示 / 看板 / 日历， v1.3.1 split
// from TopBar): the three ways to look at the same cards without
// editing them. One entry each, no duplicates elsewhere.
import type { ReactNode } from "react";
import { CalendarDays, ChartGantt, Presentation, SquareKanban } from "lucide-react";
import { MenuItem } from "../ui";

export function TopBarViewMenu(props: {
  onCloseMenu: () => void;
  onStartPresentation: () => void;
  onOpenKanban: () => void;
  onOpenCalendar: () => void;
  onOpenGantt: () => void;
}) {
  const item = (
    label: string,
    ariaLabel: string,
    hint: string,
    icon: ReactNode,
    run: () => void,
  ) => (
    <MenuItem
      type="button"
      role="menuitem"
      aria-label={ariaLabel}
      onClick={() => {
        props.onCloseMenu();
        run();
      }}
    >
      {icon}
      {label}
      <span className="menu-hint">{hint}</span>
    </MenuItem>
  );
  const iconCls = "shrink-0 text-[var(--dim)]";
  return (
    <>
      {item(
        "演示模式",
        "演示模式：隐藏工具栏，逐张走卡片",
        "逐张走卡",
        <Presentation size={17} className={iconCls} />,
        props.onStartPresentation,
      )}
      {item(
        "看板视图",
        "看板视图：按状态分列管理卡片和截止日期",
        "状态分列",
        <SquareKanban size={17} className={iconCls} />,
        props.onOpenKanban,
      )}
      {item(
        "日历视图",
        "日历视图：按截止日期看卡片和提醒",
        "截止排期",
        <CalendarDays size={17} className={iconCls} />,
        props.onOpenCalendar,
      )}
      {item(
        "甘特图",
        "甘特图：按开始和截止日期看时间条与卡片依赖",
        "排期依赖",
        <ChartGantt size={17} className={iconCls} />,
        props.onOpenGantt,
      )}
    </>
  );
}
