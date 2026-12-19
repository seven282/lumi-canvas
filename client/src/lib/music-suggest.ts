// Music suggestion + storyboard batch-export manifest （配乐建议 /
// 分镜批量导出， v1.2.5). The suggestion reads shot rhythm and the
// mood words already written on the shots — it never invents a
// track, it proposes style/BPM/instrumentation the user can paste
// into a music tool or write back to each shot's 音效/配乐 field.

export interface MusicSuggestion {
  mood: string;
  style: string;
  bpm: string;
  instruments: string;
  /** One line ready for a shot's sound field. */
  soundLine: string;
  reason: string;
}

const MOODS: { mood: string; words: string[]; style: string; instruments: string }[] = [
  { mood: "治愈温暖", words: ["温暖", "治愈", "星星", "回家", "拥抱", "微笑", "阳光", "团聚", "陪伴"], style: "温暖治愈的轻音乐", instruments: "钢琴 + 木吉他 + 轻弦乐" },
  { mood: "紧张悬疑", words: ["雨夜", "黑暗", "追", "逃", "危险", "秘密", "惊", "怕黑", "迷路"], style: "低音弦乐悬疑氛围", instruments: "大提琴长音 + 稀疏钢琴单音 + 环境雨声" },
  { mood: "欢快轻盈", words: ["开心", "跳", "玩", "笑", "节日", "派对", "奔跑", "挥手"], style: "欢快轻盈的尤克里里小品", instruments: "尤克里里 + 口哨 + 手拍" },
  { mood: "抒情慢板", words: ["回忆", "想念", "离别", "眼泪", "奶奶", "老", "梦"], style: "抒情慢板钢琴曲", instruments: "独奏钢琴 + 远景弦乐垫" },
  { mood: "热血推进", words: ["战斗", "冲", "胜利", "比赛", "出发", "变身"], style: "热血推进的鼓点配乐", instruments: "太鼓 + 铜管 + 弦乐短弓" },
];

export function suggestMusic(
  shots: { title: string; data: Record<string, string> }[],
  durationsSec: number[],
): MusicSuggestion {
  const text = shots
    .map((s) => [s.title, s.data.dialogue, s.data.sound, s.data.beat, s.data.light]
      .filter(Boolean)
      .join(" "))
    .join(" ");
  let best = MOODS[0] as (typeof MOODS)[number];
  let bestHits = -1;
  for (const m of MOODS) {
    const hits = m.words.filter((w) => text.includes(w)).length;
    if (hits > bestHits) {
      best = m;
      bestHits = hits;
    }
  }
  const known = durationsSec.filter((d) => d > 0);
  const avg = known.length
    ? known.reduce((a, b) => a + b, 0) / known.length
    : 0;
  // Faster cutting wants a faster pulse; long takes breathe slower.
  const bpm = avg === 0 ? "80–95" : avg <= 2.5 ? "115–130" : avg <= 4.5 ? "90–110" : "65–85";
  const total = known.reduce((a, b) => a + b, 0);
  const reason =
    bestHits > 0
      ? `镜头文案里有「${best.mood}」的气质词${avg ? `，平均每镜 ${avg.toFixed(1)}s` : ""}`
      : `没读到明显情绪词，先按通用${best.mood}给${avg ? `，平均每镜 ${avg.toFixed(1)}s` : ""}`;
  return {
    mood: best.mood,
    style: best.style,
    bpm,
    instruments: best.instruments,
    soundLine: `配乐：${best.style}，${bpm} BPM，${best.instruments}，压在对白下方约 -18dB${total ? `，全长约 ${Math.round(total)}s` : ""}`,
    reason,
  };
}

/** Files a storyboard batch export packs, in order. Image entries
 *  are per shot with a picture; text entries always ride along so
 *  the pack is useful even before any frame is generated. */
export function storyboardPackManifest(
  shots: { title: string; hasImage: boolean }[],
): { name: string; kind: "text" | "image"; shotIndex: number | null }[] {
  const entries: { name: string; kind: "text" | "image"; shotIndex: number | null }[] = [
    { name: "分镜说明.md", kind: "text", shotIndex: null },
    { name: "分镜表.csv", kind: "text", shotIndex: null },
    { name: "逐镜提示词包.txt", kind: "text", shotIndex: null },
  ];
  shots.forEach((shot, i) => {
    if (!shot.hasImage) return;
    const base = (shot.title || `镜头${i + 1}`).replace(/[\\/:*?"<>|]/g, "").slice(0, 40);
    entries.push({
      name: `分镜图/${String(i + 1).padStart(2, "0")}-${base}.png`,
      kind: "image",
      shotIndex: i,
    });
  });
  return entries;
}
