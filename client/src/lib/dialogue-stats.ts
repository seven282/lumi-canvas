// Dialogue word count （台词字数统计， v1.2.9): per-shot characters,
// estimated speaking time (Chinese dialogue ≈ 4.5 chars/sec at a
// natural pace), totals, and shots whose lines cannot fit their
// planned duration.

/** Speaking pace for estimates, chars per second. */
export const DIALOGUE_CHARS_PER_SEC = 4.5;

export function dialogueChars(text: string): number {
  return text.replace(/\s+/g, "").length;
}

export function dialogueSeconds(text: string): number {
  return dialogueChars(text) / DIALOGUE_CHARS_PER_SEC;
}

export interface ShotDialogueStat {
  index: number;
  title: string;
  chars: number;
  seconds: number;
  durationSec: number;
  /** True when the line needs longer than the shot allows. */
  over: boolean;
}

export interface DialogueStats {
  perShot: ShotDialogueStat[];
  totalChars: number;
  totalSeconds: number;
  shotsWithDialogue: number;
  overCount: number;
  longestIndex: number;
  summary: string;
}

export function dialogueStats(
  shots: { title: string; data: Record<string, string> }[],
  durationOf: (shot: { data: Record<string, string> }) => number,
): DialogueStats {
  const perShot = shots.map((shot, index) => {
    const text = shot.data.dialogue ?? "";
    const chars = dialogueChars(text);
    const seconds = dialogueSeconds(text);
    const durationSec = durationOf(shot);
    return {
      index,
      title: shot.title || `镜头 ${index + 1}`,
      chars,
      seconds,
      durationSec,
      over: durationSec > 0 && seconds > durationSec + 0.5,
    };
  });
  const totalChars = perShot.reduce((sum, s) => sum + s.chars, 0);
  const totalSeconds = perShot.reduce((sum, s) => sum + s.seconds, 0);
  const shotsWithDialogue = perShot.filter((s) => s.chars > 0).length;
  const overCount = perShot.filter((s) => s.over).length;
  let longestIndex = -1;
  let longest = 0;
  for (const s of perShot) {
    if (s.chars > longest) { longest = s.chars; longestIndex = s.index; }
  }
  const summary =
    shots.length === 0
      ? "还没有镜头。"
      : totalChars === 0
        ? "还没有台词，给镜头填上台词后这里会统计字数和朗读时长。"
        : `共 ${totalChars} 字，约朗读 ${Math.round(totalSeconds)} 秒，${shotsWithDialogue}/${shots.length} 镜有台词` +
          (overCount > 0
            ? `；${overCount} 镜台词超过镜头时长，考虑加时长或删词`
            : "；每镜台词都装得下");
  return {
    perShot, totalChars, totalSeconds, shotsWithDialogue,
    overCount, longestIndex, summary,
  };
}
