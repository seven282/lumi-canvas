// Batch style unification （批量风格统一， v1.3.2): re-render every
// selected card in one shared style so a set reads as one series.
// Reuses the style-transfer directives (keep subject/composition,
// change only the medium) — the single-card fold and this batch
// menu therefore never drift in wording.
import { STYLE_TRANSFER_PRESETS, type StyleTransferPreset } from "./style-transfer";

export const STYLE_UNIFY_PRESETS: StyleTransferPreset[] = STYLE_TRANSFER_PRESETS;

export function styleUnifyPresetOf(key: string): StyleTransferPreset | null {
  return STYLE_UNIFY_PRESETS.find((p) => p.key === key) ?? null;
}

export interface StyleUnifyJob {
  key: string;
  nodeId: number;
  title: string;
  instruction: string;
  titleOverride: string;
}

/** One job per target card for the chosen unified style. The
 *  instruction pins series consistency (same palette / line /
 *  lighting across the batch) on top of the transfer directive. */
export function styleUnifyJobs(
  targets: { id: number; title: string }[],
  presetKey: string,
): StyleUnifyJob[] {
  const preset = styleUnifyPresetOf(presetKey);
  if (!preset) return [];
  const instruction =
    `${preset.directive}；与同批其他卡保持完全一致的配色、线条粗细、光线方向和背景处理，` +
    `像同一套系列作品，不要加文字水印`;
  return targets.map((node) => {
    const base = node.title.trim() || "未命名";
    const label = preset.label.replace(/^转/, "");
    return {
      key: `unify-${preset.key}-${node.id}`,
      nodeId: node.id,
      title: `${base} · ${label}统一版`,
      instruction,
      titleOverride: `${base} · ${label}统一版`,
    };
  });
}
