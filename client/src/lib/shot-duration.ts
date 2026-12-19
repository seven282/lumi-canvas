// Shot duration distribution （镜头时长分布， v1.3.1): where the
// runtime actually sits — buckets, the longest shot's share, and
// pacing warnings rhythm averages hide (one 20s shot among 2s cuts).

export interface DurationBucket {
  label: string;
  min: number;
  max: number; // exclusive, Infinity for the last
  count: number;
  share: number; // 0..1 of shots
  seconds: number;
}

export interface DurationDistribution {
  buckets: DurationBucket[];
  totalSec: number;
  shotCount: number;
  unsetCount: number;
  longestSec: number;
  longestShare: number; // 0..1 of runtime
  verdict: string;
}

const RANGES: [string, number, number][] = [
  ["≤2s 快切", 0, 2.01],
  ["2–4s", 2.01, 4.01],
  ["4–6s", 4.01, 6.01],
  ["6–10s", 6.01, 10.01],
  [">10s 长镜", 10.01, Number.POSITIVE_INFINITY],
];

export function durationDistribution(
  durations: number[],
): DurationDistribution {
  const set = durations.filter((d) => d > 0);
  const totalSec = set.reduce((s, d) => s + d, 0);
  const buckets = RANGES.map(([label, min, max]) => {
    const inBucket = set.filter((d) => d >= min && d < max);
    return {
      label, min, max,
      count: inBucket.length,
      share: set.length ? inBucket.length / set.length : 0,
      seconds: inBucket.reduce((s, d) => s + d, 0),
    };
  });
  const longestSec = set.length ? Math.max(...set) : 0;
  const longestShare = totalSec ? longestSec / totalSec : 0;
  const fastShare = buckets[0]?.share ?? 0;
  const verdict =
    set.length === 0
      ? "镜头还没填时长，填上后这里看时长分布。"
      : longestShare >= 0.4 && set.length >= 3
        ? `最长一镜占了全片 ${Math.round(longestShare * 100)}%，考虑拆镜或加切点。`
        : fastShare >= 0.6 && set.length >= 4
          ? "大半是 2 秒内快切，节奏很赶，留一两镜喘口气。"
          : (buckets[4]?.count ?? 0) >= 2
            ? "长镜不止一处，检查每处是不是真的需要这么久。"
            : "时长分布比较均衡，没有单镜压过全片。";
  return {
    buckets,
    totalSec,
    shotCount: set.length,
    unsetCount: durations.length - set.length,
    longestSec,
    longestShare,
    verdict,
  };
}
