// UI icon library + spacing ruler （图标库 / 间距标尺).

export interface UiIconEntry {
  name: string;
  label: string;
  group: string;
}

export const UI_ICON_LIBRARY: UiIconEntry[] = ([["home","首页","导航"], ["grid","发现","导航"], ["message","消息","导航"], ["user","我的","导航"], ["search","搜索","导航"], ["chevron","箭头","导航"], ["layout","布局","导航"], ["bell","通知","常用"], ["settings","设置","常用"], ["plus","添加","常用"], ["check","完成","常用"], ["star","收藏","常用"], ["heart","喜欢","常用"], ["share","分享","常用"], ["download","下载","常用"], ["camera","相机","媒体"], ["image","图片","媒体"], ["video","视频","媒体"], ["music","音乐","媒体"], ["play","播放","媒体"], ["folder","文件夹","文件"], ["file","文件","文件"], ["inbox","收件箱","文件"], ["calendar","日历","生活"], ["clock","时钟","生活"], ["map-pin","定位","生活"], ["shopping-bag","购物","生活"], ["chart","图表","数据"], ["activity","动态","数据"], ["zap","快捷","数据"], ["shield","安全","数据"], ["moon","深色","数据"]] as [string,string,string][]).map(([name,label,group])=>({name,label,group}));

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
  /** True when every measured gap is a whole multiple of the theme spacing step (the ruler's pass mark). */
  onScale: boolean;
}

/** Measure the selected element's spacing: frame offsets plus the nearest overlapping neighbour on each side. */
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
  const gaps = [left, right, above, below].filter((g): g is number => g != null,);
  const safeStep = step > 0 ? step : 8;
  const onScale = [selected.x, selected.y, ...gaps].every((v) => Math.round(v) % safeStep === 0,);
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
