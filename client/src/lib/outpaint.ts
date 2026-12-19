// Batch outpaint presets （批量扩图预设， v1.3.0): extend the picture
// beyond its frame in a chosen direction. Each preset is one clear
// instruction + output orientation, run through the generation
// queue with the card's own image as reference.

export interface OutpaintPreset {
  key: string;
  label: string;
  hint: string;
  orientation: "portrait" | "square" | "landscape";
  instruction: string;
}

const KEEP =
  "保持原图主体、角色长相、画风和光线完全不变，不要重绘主体，不要加文字水印";

export const OUTPAINT_PRESETS: OutpaintPreset[] = [
  {
    key: "around",
    label: "四周扩图",
    hint: "画面向外延展一圈",
    orientation: "square",
    instruction: `向四周扩图：把画面向上下左右自然延展，补全被裁掉的背景和环境，${KEEP}`,
  },
  {
    key: "left-right",
    label: "左右扩成横版",
    hint: "扩成 16:9 横版",
    orientation: "landscape",
    instruction: `向左右两侧扩图成横版宽幅：横向延展场景，主体保持原位大小，${KEEP}`,
  },
  {
    key: "up-down",
    label: "上下扩成竖版",
    hint: "扩成 9:16 竖版",
    orientation: "portrait",
    instruction: `向上下扩图成竖版：上方补天空或环境、下方补地面，主体保持原位大小，${KEEP}`,
  },
  {
    key: "top",
    label: "只向上扩",
    hint: "头顶留白补环境",
    orientation: "portrait",
    instruction: `只向上扩图：补全头顶上方的环境和留白，下半部分原样保留，${KEEP}`,
  },
  {
    key: "bottom",
    label: "只向下扩",
    hint: "补全下半身/地面",
    orientation: "portrait",
    instruction: `只向下扩图：补全下方被裁掉的身体、地面和影子，上半部分原样保留，${KEEP}`,
  },
];

export function outpaintPresetOf(key: string): OutpaintPreset | null {
  return OUTPAINT_PRESETS.find((p) => p.key === key) ?? null;
}

export interface OutpaintJob {
  key: string;
  nodeId: number;
  title: string;
  instruction: string;
  orientation: OutpaintPreset["orientation"];
  titleOverride: string;
}

/** One job per target card for the chosen preset. */
export function outpaintJobs(
  targets: { id: number; title: string }[],
  presetKey: string,
): OutpaintJob[] {
  const preset = outpaintPresetOf(presetKey);
  if (!preset) return [];
  return targets.map((node) => {
    const base = node.title.trim() || "未命名";
    return {
      key: `outpaint-${preset.key}-${node.id}`,
      nodeId: node.id,
      title: `${base} · ${preset.label}`,
      instruction: preset.instruction,
      orientation: preset.orientation,
      titleOverride: `${base} · ${preset.label}`,
    };
  });
}
