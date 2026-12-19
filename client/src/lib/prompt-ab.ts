// Prompt A/B test （提示词 A/B 测试， v1.3.0): two instruction
// variants scored side by side with the same transparent checklist
// as 提示词评分， then generated as two queue jobs so the results land
// next to each other on the canvas for a visual pick.
import { scorePrompt, type PromptScore } from "./prompt-score";

export interface PromptAbSide {
  key: "A" | "B";
  instruction: string;
  score: PromptScore;
  /** Dimension labels this side hits that the other misses. */
  onlyHits: string[];
}

export interface PromptAbComparison {
  a: PromptAbSide;
  b: PromptAbSide;
  /** "A" | "B" | "tie" | "empty" (either side blank). */
  winner: "A" | "B" | "tie" | "empty";
  verdict: string;
}

export function comparePrompts(aText: string, bText: string): PromptAbComparison {
  const aScore = scorePrompt(aText);
  const bScore = scorePrompt(bText);
  const only = (mine: PromptScore, other: PromptScore) =>
    mine.dimensions
      .filter(
        (d, i) => d.hit && !(other.dimensions[i]?.hit ?? false),
      )
      .map((d) => d.label);
  const a: PromptAbSide = {
    key: "A",
    instruction: aText.trim(),
    score: aScore,
    onlyHits: only(aScore, bScore),
  };
  const b: PromptAbSide = {
    key: "B",
    instruction: bText.trim(),
    score: bScore,
    onlyHits: only(bScore, aScore),
  };
  if (!a.instruction || !b.instruction) {
    return { a, b, winner: "empty", verdict: "两边都写上要求，再比哪句更完整" };
  }
  if (a.instruction === b.instruction) {
    return { a, b, winner: "tie", verdict: "A、B 写得一模一样，改一处再测才有意义" };
  }
  const diff = aScore.score - bScore.score;
  if (Math.abs(diff) < 5) {
    return {
      a,
      b,
      winner: "tie",
      verdict: `评分接近（A ${aScore.score} · B ${bScore.score}），各生成一张看图定胜负`,
    };
  }
  const winner = diff > 0 ? a : b;
  const extra =
    winner.onlyHits.length > 0
      ? `，多了${winner.onlyHits.join("、")}`
      : "";
  return {
    a,
    b,
    winner: winner.key,
    verdict: `${winner.key} 更完整（${winner.score.score} 分${extra}），但图好不好还要各生成一张看`,
  };
}

export interface PromptAbJob {
  key: string;
  nodeId: number;
  title: string;
  instruction: string;
  titleOverride: string;
}

/** Two queue jobs for one source card; titles carry the A/B suffix
 *  so the pair is recognisable on the canvas and in the queue. */
export function promptAbJobs(
  node: { id: number; title: string },
  aText: string,
  bText: string,
): PromptAbJob[] {
  const base = node.title.trim() || "未命名";
  return (["A", "B"] as const).map((side) => ({
    key: `ab-${side}-${node.id}`,
    nodeId: node.id,
    title: `${base} · ${side} 版`,
    instruction: (side === "A" ? aText : bText).trim(),
    titleOverride: `${base} · ${side} 版`,
  }));
}
