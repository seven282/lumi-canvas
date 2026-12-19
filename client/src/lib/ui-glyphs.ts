// UI icon library + spacing ruler （图标库 / 间距标尺， v1.2.4).
// The library names are the single source for what an icon element
// can show: UiPreview maps each name to a Lucide glyph, the editor
// inserts/replaces from this list, and exports carry the name.
// The ruler measures a selected element's gaps to its neighbours
// and to the frame edges, in theme-space steps, so spacing is
// checked against the design's own scale instead of eyeballed.

export interface UiIconEntry {
  name: string;
  label: string;
  group: string;
}

export const UI_ICON_LIBRARY: UiIconEntry[] = [
  { name: "home", label: "首页", group: "导航" },
  { name: "grid", label: "发现", group: "导航" },
  { name: "message", label: "消息", group: "导航" },
  { name: "user", label: "我的", group: "导航" },
  { name: "search", label: "搜索", group: "导航" },
  { name: "chevron", label: "箭头", group: "导航" },
  { name: "layout", label: "布局", group: "导航" },
  { name: "bell", label: "通知", group: "常用" },
  { name: "settings", label: "设置", group: "常用" },
  { name: "plus", label: "添加", group: "常用" },
  { name: "check", label: "完成", group: "常用" },
  { name: "star", label: "收藏", group: "常用" },
  { name: "heart", label: "喜欢", group: "常用" },
  { name: "share", label: "分享", group: "常用" },
  { name: "download", label: "下载", group: "常用" },
  { name: "camera", label: "相机", group: "媒体" },
  { name: "image", label: "图片", group: "媒体" },
  { name: "video", label: "视频", group: "媒体" },
  { name: "music", label: "音乐", group: "媒体" },
  { name: "play", label: "播放", group: "媒体" },
  { name: "folder", label: "文件夹", group: "文件" },
  { name: "file", label: "文件", group: "文件" },
  { name: "inbox", label: "收件箱", group: "文件" },
  { name: "calendar", label: "日历", group: "生活" },
  { name: "clock", label: "时钟", group: "生活" },
  { name: "map-pin", label: "定位", group: "生活" },
  { name: "shopping-bag", label: "购物", group: "生活" },
  { name: "chart", label: "图表", group: "数据" },
  { name: "activity", label: "动态", group: "数据" },
  { name: "zap", label: "快捷", group: "数据" },
  { name: "shield", label: "安全", group: "数据" },
  { name: "moon", label: "深色", group: "数据" },
];

export function iconGroups(): { group: string; icons: UiIconEntry[] }[] {
  const groups: { group: string; icons: UiIconEntry[] }[] = [];
  for (const entry of UI_ICON_LIBRARY) {
    const bucket = groups.find((g) => g.group === entry.group);
    if (bucket) bucket.icons.push(entry);
    else groups.push({ group: entry.group, icons: [entry] });
  }
  return groups;
}

export interface RectLike {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  hidden?: boolean;
}

export interface GapMeasure {
  /** Distance to the frame's left / top edge. */
  frameLeft: number;
  frameTop: number;
  /** Nearest neighbour gap on each side, null when none that way. */
  left: number | null;
  right: number | null;
  above: number | null;
  below: number | null;
  /** Smallest neighbour gap overall, null when isolated. */
  nearest: number | null;
  /** True when every measured gap is a whole multiple of the
   *  theme spacing step (the ruler's pass mark). */
  onScale: boolean;
}

/** Measure the selected element's spacing: frame offsets plus the
 *  nearest overlapping neighbour on each side. */
export function measureGaps(
  selected: RectLike,
  elements: RectLike[],
  step: number,
): GapMeasure {
  let left: number | null = null;
  let right: number | null = null;
  let above: number | null = null;
  let below: number | null = null;
  for (const el of elements) {
    if (el.id === selected.id || el.hidden) continue;
    const vOverlap =
      el.y < selected.y + selected.h && el.y + el.h > selected.y;
    const hOverlap =
      el.x < selected.x + selected.w && el.x + el.w > selected.x;
    if (vOverlap) {
      const gapLeft = selected.x - (el.x + el.w);
      if (gapLeft >= 0) left = left == null ? gapLeft : Math.min(left, gapLeft);
      const gapRight = el.x - (selected.x + selected.w);
      if (gapRight >= 0) right = right == null ? gapRight : Math.min(right, gapRight);
    }
    if (hOverlap) {
      const gapAbove = selected.y - (el.y + el.h);
      if (gapAbove >= 0) above = above == null ? gapAbove : Math.min(above, gapAbove);
      const gapBelow = el.y - (selected.y + selected.h);
      if (gapBelow >= 0) below = below == null ? gapBelow : Math.min(below, gapBelow);
    }
  }
  const gaps = [left, right, above, below].filter(
    (g): g is number => g != null,
  );
  const safeStep = step > 0 ? step : 8;
  const onScale = [selected.x, selected.y, ...gaps].every(
    (v) => Math.round(v) % safeStep === 0,
  );
  return {
    frameLeft: Math.round(selected.x),
    frameTop: Math.round(selected.y),
    left: left == null ? null : Math.round(left),
    right: right == null ? null : Math.round(right),
    above: above == null ? null : Math.round(above),
    below: below == null ? null : Math.round(below),
    nearest: gaps.length ? Math.round(Math.min(...gaps)) : null,
    onScale,
  };
}

/** Snap a coordinate to the nearest spacing step. */
export function snapToStep(value: number, step: number): number {
  const safeStep = step > 0 ? step : 8;
  return Math.round(value / safeStep) * safeStep;
}
