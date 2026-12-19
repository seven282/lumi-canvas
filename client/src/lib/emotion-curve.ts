// Shot emotion curve （镜头情绪曲线， v1.2.8): scores each shot
// -100 (low / tense) .. +100 (bright / warm) from the mood words
// already written on it (title / scene / dialogue / beat /
// sound / light), so the timeline can draw the arc and call out
// a flat stretch or where the peak lands. No words = neutral 0,
// never invented emotion.

export interface EmotionPoint {
  index: number;
  score: number;
  label: string;
}

const POSITIVE: [string, number][] = [
  ["开心", 30], ["笑", 22], ["温暖", 28], ["治愈", 30], ["拥抱", 26],
  ["阳光", 20], ["团聚", 30], ["胜利", 32], ["挥手", 16], ["星星", 14],
  ["回家", 18], ["陪伴", 22], ["节日", 20], ["奔跑", 14], ["出发", 12],
  ["感动", 26], ["希望", 24], ["微笑", 24], ["玩", 12], ["跳", 10],
];
const NEGATIVE: [string, number][] = [
  ["怕黑", -30], ["黑暗", -24], ["雨夜", -18], ["迷路", -26],
  ["眼泪", -28], ["离别", -26], ["危险", -30], ["追", -16],
  ["逃", -22], ["秘密", -14], ["想念", -16], ["回忆", -10],
  ["孤单", -26], ["哭", -28], ["惊", -18], ["怕", -20], ["老", -6],
];

export function shotEmotionScore(shot: {
  title: string;
  data: Record<string, string>;
}): number {
  const text = [
    shot.title, shot.data.scene, shot.data.dialogue, shot.data.beat,
    shot.data.sound, shot.data.light, shot.data.caption,
  ]
    .filter(Boolean)
    .join(" ");
  let score = 0;
  for (const [word, weight] of [...POSITIVE, ...NEGATIVE]) {
    if (text.includes(word)) score += weight;
  }
  return Math.max(-100, Math.min(100, score));
}

export function emotionLabel(score: number): string {
  if (score >= 45) return "高光";
  if (score >= 15) return "明亮";
  if (score > -15) return "平静";
  if (score > -45) return "低沉";
  return "紧张";
}

export function emotionCurve(
  shots: { title: string; data: Record<string, string> }[],
): EmotionPoint[] {
  return shots.map((shot, index) => {
    const score = shotEmotionScore(shot);
    return { index, score, label: emotionLabel(score) };
  });
}

export interface EmotionSummary {
  peakIndex: number;
  valleyIndex: number;
  range: number;
  verdict: string;
}

export function emotionSummary(points: EmotionPoint[]): EmotionSummary {
  if (points.length === 0) {
    return { peakIndex: -1, valleyIndex: -1, range: 0, verdict: "还没有镜头" };
  }
  let peak = points[0] as EmotionPoint;
  let valley = points[0] as EmotionPoint;
  for (const p of points) {
    if (p.score > peak.score) peak = p;
    if (p.score < valley.score) valley = p;
  }
  const range = peak.score - valley.score;
  const last = points[points.length - 1] as EmotionPoint;
  const verdict =
    points.length < 2
      ? "只有一镜，还看不出曲线"
      : range < 25
        ? "情绪偏平：给中段加一个转折或高光镜，曲线会立起来"
        : peak.index === points.length - 1
          ? "高潮落在最后一镜，收尾有力"
          : last.score < valley.score + 15 && peak.index < points.length - 1
            ? "高潮后回落明显，确认结尾不要泄气"
            : `起伏 ${range} 分，高潮在第 ${peak.index + 1} 镜，低谷在第 ${valley.index + 1} 镜`;
  return { peakIndex: peak.index, valleyIndex: valley.index, range, verdict };
}

/** SVG polyline points for a width×height plot, score -100..100
 *  mapped bottom..top with padding. */
export function emotionPolyline(
  points: EmotionPoint[],
  width: number,
  height: number,
  pad = 6,
): string {
  if (points.length === 0) return "";
  const stepX =
    points.length > 1 ? (width - pad * 2) / (points.length - 1) : 0;
  return points
    .map((p, i) => {
      const x = points.length > 1 ? pad + stepX * i : width / 2;
      const y = pad + ((100 - p.score) / 200) * (height - pad * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}
