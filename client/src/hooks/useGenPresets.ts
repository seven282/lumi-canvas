// Generate-panel seed/preset/history state (review 163 split
// from AiPanels.tsx): prompt history + favorites, seed reuse
// and parameter presets, all device-local. Behaviour unchanged.
import { useState } from "react";
import {
  normalizeSeed, presetNameOf, type GenPreset,
} from "../lib/generation-presets";
import type { GenStrength } from "../lib/gen-strength";
import {
  readGenPresets, readLastSeed, readPromptFavorites,
  readPromptHistory, recordPromptUse, saveGenPreset, writeLastSeed,
} from "../lib/prefs";
import type { CanvasNode } from "../lib/types";

export function useGenPresets(deps: {
  node: CanvasNode;
  genInstruction: string;
  orientation: "portrait" | "square" | "landscape";
  useReference: boolean;
  strength: GenStrength;
  setGenInstruction: (v: string) => void;
  setOrientation: (v: "portrait" | "square" | "landscape") => void;
  setUseReference: (v: boolean) => void;
  setStrength: (v: GenStrength) => void;
  showNotice: (t: string) => void;
}) {
  const {
    node, genInstruction, orientation, useReference, strength,
    setGenInstruction, setOrientation, setUseReference, setStrength,
    showNotice,
  } = deps;
  const props = { showNotice };
  const [promptHistory, setPromptHistory] = useState<string[]>(readPromptHistory);
  const [promptFavorites, setPromptFavorites] = useState<string[]>(readPromptFavorites);
  const rememberInstruction = () => {
    if (genInstruction.trim()) {
      setPromptHistory(recordPromptUse(genInstruction));
    }
    if (normalizeSeed(seed)) writeLastSeed(seed);
  };
  // Seed reuse + parameter presets （种子复用 / 参数预设）: the seed
  // starts from the card's recorded genSeed, presets live on this
  // device and bundle instruction + orientation + seed + reference.
  const [seed, setSeed] = useState(() => normalizeSeed(node.data.genSeed));
  const [presets, setPresets] = useState<GenPreset[]>(() => readGenPresets());
  const lastSeed = readLastSeed();
  const applyPreset = (preset: GenPreset) => {
    setGenInstruction(preset.instruction);
    setOrientation(preset.orientation);
    setSeed(preset.seed);
    setUseReference(preset.useReference);
    if (preset.referenceWeight != null || preset.styleStrength != null) setStrength({ ...strength, referenceWeight: preset.referenceWeight ?? strength.referenceWeight, styleStrength: preset.styleStrength ?? strength.styleStrength });
    props.showNotice(`已套用预设「${preset.name}」`);
  };
  const savePreset = () => {
    const draft = {
      instruction: genInstruction.trim(),
      orientation,
      seed: normalizeSeed(seed),
      useReference,
      referenceWeight: strength.referenceWeight,
      styleStrength: strength.styleStrength,
    };
    setPresets(saveGenPreset({ name: presetNameOf(draft), ...draft }));
    props.showNotice("参数预设已保存，下次一键套用");
  };
  return {
    promptHistory, setPromptHistory, promptFavorites,
    setPromptFavorites, rememberInstruction, seed, setSeed,
    presets, setPresets, lastSeed, applyPreset, savePreset,
  };
}
