// Style-transfer presets （风格迁移预设， v1.3.1): unlike the style
// library (a suffix describing a look), a transfer preset is a
// directive that keeps subject/composition/pose and changes only
// the medium — the wording that actually holds a character steady
// when re-rendering it in another style. One at a time: applying a
// second swaps the directive, applying the active one removes it.

export interface StyleTransferPreset {
  key: string;
  label: string;
  /** Directive appended after "；", self-contained. */
  directive: string;
}

const KEEP = "保持主体、构图、姿势和配色关系不变";

export const STYLE_TRANSFER_PRESETS: StyleTransferPreset[] = [
  { key: "to-watercolor", label: "转水彩", directive: `${KEEP}，画风迁移为水彩手绘：柔和晕染、纸纹质感、边缘留白` },
  { key: "to-clay3d", label: "转 3D 黏土", directive: `${KEEP}，画风迁移为 3D 黏土渲染：圆润形体、柔和棚拍光、毛绒质感` },
  { key: "to-guofeng", label: "转国风水墨", directive: `${KEEP}，画风迁移为国风水墨：笔墨线条、淡彩设色、大面积留白` },
  { key: "to-pixel", label: "转像素风", directive: `${KEEP}，画风迁移为像素风：16-bit 游戏精灵、清晰像素块、有限色板` },
  { key: "to-flat", label: "转扁平插画", directive: `${KEEP}，画风迁移为扁平矢量插画：极简形体、大色块、无渐变` },
  { key: "to-photo", label: "转写实摄影", directive: `${KEEP}，画风迁移为写实摄影：自然光、真实材质、85mm 镜头感` },
  { key: "to-lineart", label: "转线稿", directive: `${KEEP}，画风迁移为纯线稿：干净黑色线条、白底、无填充色` },
  { key: "to-anime", label: "转日系动漫", directive: `${KEEP}，画风迁移为日系动漫：干净线条、赛璐璐上色、鲜明色彩` },
];

export function activeStyleTransfer(
  instruction: string,
): StyleTransferPreset | null {
  return (
    STYLE_TRANSFER_PRESETS.find((p) => instruction.includes(p.directive)) ??
    null
  );
}

export function applyStyleTransfer(
  instruction: string,
  preset: StyleTransferPreset,
): string {
  let base = instruction.trim();
  for (const p of STYLE_TRANSFER_PRESETS) {
    if (base.includes(p.directive)) {
      base = base
        .replace(p.directive, "")
        .replace(/[;；,，、\s]+$/, "")
        .replace(/^[;；,，、\s]+/, "")
        .trim();
      if (p.key === preset.key) return base;
    }
  }
  return base ? `${base}；${preset.directive}` : preset.directive;
}
