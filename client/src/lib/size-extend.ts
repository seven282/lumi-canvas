// Batch template + size extension （批量套版 / 尺寸延展， v1.4.6,
// researched plan batch 4, 稿定式）: one design extended to every
// platform size at once. Each selected card × each picked size
// becomes a copy laid out in a tidy grid right of the selection,
// frame reshaped to the size ratio (area preserved, like
// gen-size), title suffixed with the platform label and
// data.genSize / data.sizePreset recorded so the generate panel
// and exports already speak that size. Optionally the first
// selected card is the 版式源： its colour mark, tags and
// collection are templated onto every copy （批量套版） — originals
// are never touched. Pure plan building; the dialog only collects
// sizes and hands the plan to cloneNodes.

export interface SizeExtendPreset {
  key: string;
  label: string;
  ratio: number;
  genSize: string;
}

export const SIZE_EXTEND_PRESETS: SizeExtendPreset[] = [
  { key: "xiaohongshu", label: "小红书 3:4", ratio: 3 / 4, genSize: "3:4" },
  { key: "douyin", label: "抖音 9:16", ratio: 9 / 16, genSize: "9:16" },
  { key: "square", label: "方图 1:1", ratio: 1, genSize: "1:1" },
  { key: "bilibili", label: "横版 16:9", ratio: 16 / 9, genSize: "16:9" },
  { key: "weibo", label: "横图 4:3", ratio: 4 / 3, genSize: "4:3" },
  { key: "wechat", label: "公众号封面 2.35:1", ratio: 2.35, genSize: "16:9" },
];

export function sizeExtendPreset(key: string): SizeExtendPreset | null {
  return SIZE_EXTEND_PRESETS.find((p) => p.key === key) ?? null;
}

export interface ExtendSource {
  id: number;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  data: Record<string, string>;
}

export interface ExtendCopy {
  sourceId: number;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  data: Record<string, string>;
  presetKey: string;
}

const clampSize = (v: number, lo: number) =>
  Math.round(Math.min(3000, Math.max(lo, v)));

/** Frame for one size: same area as the source, preset ratio. */
export function extendedFrame(
  source: { w: number; h: number },
  preset: SizeExtendPreset,
): { w: number; h: number } {
  const area = Math.max(40 * 24, source.w * source.h);
  const w = clampSize(Math.sqrt(area * preset.ratio), 40);
  const h = clampSize(w / preset.ratio, 24);
  return { w, h };
}

/** Strip a previous size suffix so re-extending does not stack
 *  「· 小红书 3:4 · 抖音 9:16」 titles. */
export function baseTitleOf(title: string): string {
  let base = title.trim();
  for (const preset of SIZE_EXTEND_PRESETS) {
    const suffix = ` · ${preset.label}`;
    if (base.endsWith(suffix)) base = base.slice(0, -suffix.length).trim();
  }
  return base || "未命名";
}

/** Plan every copy: columns = sizes, rows = source cards, grid
 *  starting right of the selection bounding box. Unknown preset
 *  keys are ignored; no sizes or no sources plans nothing.
 *  `templateFromFirst` templates colour/tags/collection from the
 *  first source onto all copies. */
export function sizeExtendPlan(
  sources: ExtendSource[],
  presetKeys: string[],
  opts: { templateFromFirst?: boolean } = {},
): ExtendCopy[] {
  const presets = presetKeys
    .map(sizeExtendPreset)
    .filter((p): p is SizeExtendPreset => p != null);
  if (sources.length === 0 || presets.length === 0) return [];
  const first = sources[0] as ExtendSource;
  const originX = Math.max(...sources.map((s) => s.x + s.w)) + 72;
  const originY = Math.min(...sources.map((s) => s.y));
  const gap = 40;
  const colW = presets.map((preset) =>
    Math.max(...sources.map((s) => extendedFrame(s, preset).w)),
  );
  const rowH = sources.map((s) =>
    Math.max(...presets.map((preset) => extendedFrame(s, preset).h)),
  );
  const copies: ExtendCopy[] = [];
  sources.forEach((source, row) => {
    const y = originY + rowH.slice(0, row).reduce((a, b) => a + b + gap, 0);
    presets.forEach((preset, col) => {
      const frame = extendedFrame(source, preset);
      const x = originX + colW.slice(0, col).reduce((a, b) => a + b + gap, 0);
      const data: Record<string, string> = {
        ...source.data,
        genSize: preset.genSize,
        sizePreset: preset.label,
        extendedFrom: String(source.id),
      };
      let color = source.color;
      if (opts.templateFromFirst) {
        color = first.color;
        if (first.data.tags) data.tags = first.data.tags;
        if (first.data.collection) data.collection = first.data.collection;
      }
      copies.push({
        sourceId: source.id,
        title: `${baseTitleOf(source.title)} · ${preset.label}`.slice(0, 80),
        x: Math.round(x),
        y: Math.round(y),
        w: frame.w,
        h: frame.h,
        color,
        data,
        presetKey: preset.key,
      });
    });
  });
  return copies;
}

export function sizeExtendSummary(
  sourceCount: number,
  presetKeys: string[],
): string {
  const labels = presetKeys
    .map(sizeExtendPreset)
    .filter((p): p is SizeExtendPreset => p != null)
    .map((p) => p.label);
  if (sourceCount === 0 || labels.length === 0) return "先选平台尺寸";
  return `${sourceCount} 张卡 × ${labels.length} 个尺寸（${labels.join("、")}）= ${sourceCount * labels.length} 张副本，排在选区右侧，原卡不动`;
}
