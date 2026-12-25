import type { GenOrientation } from "./types";
// Generation-record reuse （生成记录复用, researched plan

interface GenerationRecipe {
  instruction: string;
  orientation: GenOrientation;
  seed: string;
  /** True when the record only has a full prompt (reference-image generations store no instruction): the prompt
   *  itself becomes the instruction so nothing is lost. */
  fromPrompt: boolean;
}

export function seedFromPrompt(prompt: string): string {
  const match = prompt.match(/seed:\s*(\d{1,10})\s*$/);
  return match?.[1] ?? "";
}

export function recipeOfGeneration(gen: {
  instruction: string;
  prompt?: string;
  orientation?: string;
}): GenerationRecipe {
  const instruction = gen.instruction.trim();
  const prompt = (gen.prompt ?? "").trim();
  const orientation =
    gen.orientation === "landscape" || gen.orientation === "square"
      ? gen.orientation
      : "portrait";
  return {
    instruction: instruction || prompt.replace(/,?\s*seed:\s*\d{1,10}\s*$/, "").slice(0, 2000),
    orientation,
    seed: seedFromPrompt(prompt),
    fromPrompt: !instruction && prompt.length > 0,
  };
}

export function recipeSummary(recipe: GenerationRecipe): string {
  const dir =
    recipe.orientation === "landscape"
      ? "横版"
      : recipe.orientation === "square"
        ? "方形"
        : "竖版";
  const parts = [dir, recipe.seed ? `种子 ${recipe.seed}` : "无种子"];
  if (recipe.fromPrompt) parts.push("按当时完整提示词");
  return parts.join(" · ");
}
