// Shot-duration parsing. primitives re-exports this so existing imports hold.

/** Shot duration in seconds from the free-text 时长 field. Understands the spellings people actually type: "5" / "5秒"
 *  / "5s" / "约5秒" (bare = seconds, as before), "90秒", "2分钟" / "1.5分钟" / "5m", "1分30秒" / "1分30", "1小时5分" / "1h5m",
 *  "500ms", and colon timecode "1:30" / "01:02:03". Before this only the first number counted, so "1分30秒" totalled
 *  1s on the timeline. Empty / no digits / negative / garbage → 0 (callers treat 0 as "unset" and substitute their
 *  fallback); the result is capped at 24h so a stray huge number cannot stall timeline/subtitle loops. */
const MAX_DURATION_SEC = 24 * 60 * 60;

const DURATION_UNIT_SEC: Record<string, number> = {
  小时: 3600, 时: 3600, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600,
  分钟: 60, 分: 60, m: 60, min: 60, mins: 60, minute: 60, minutes: 60,
  秒钟: 1, 秒: 1, s: 1, sec: 1, secs: 1, second: 1, seconds: 1,
  毫秒: 0.001, ms: 0.001,
};

export function parseDurationSeconds(raw: string | undefined): number {
  // Normalise full-width digits / colon from Chinese IMEs.
  const text = (raw ?? "")
    .replace(/[０-９]/g, (c) => String(c.charCodeAt(0) - 0xff10))
    .replace(/：/g, ":")
    .trim()
    .toLowerCase();
  if (!text || text.startsWith("-")) return 0;

  // Colon timecode: m:ss or h:mm:ss (seconds may carry tenths).
  const colon = text.match(/(\d+):(\d{1,2}(?:\.\d+)?)(?::(\d{1,2}(?:\.\d+)?))?/);
  if (colon) {
    const parts = colon.slice(1).filter((p) => p !== undefined).map(Number);
    const total = parts.reduce((sum, p) => sum * 60 + p, 0);
    return Number.isFinite(total) ? Math.min(total, MAX_DURATION_SEC) : 0;
  }

  const tokens = [
    ...text.matchAll(/(\d+(?:\.\d+)?)\s*(小时|时|分钟|分|秒钟|秒|毫秒|hours?|hrs?|h|minutes?|mins?|ms|seconds?|secs?|s|m)?/g,),
  ].map((t) => ({ value: Number(t[1]), unit: t[2] as string | undefined }));
  if (tokens.length === 0) return 0;

  const withUnit = tokens.filter((t) => t.unit !== undefined);
  if (withUnit.length === 0) {
    // Bare number = seconds, exactly as before ("5", "3.5").
    const first = tokens[0]?.value ?? 0;
    return Number.isFinite(first) ? Math.min(first, MAX_DURATION_SEC) : 0;
  }
  let total = withUnit.reduce((sum, t) => sum + t.value * (DURATION_UNIT_SEC[t.unit ?? ""] ?? 0), 0,);
  // ambiguous (frames?) and ignored.
  const last = tokens[tokens.length - 1];
  const prev = tokens[tokens.length - 2];
  if (last && prev && last.unit === undefined && prev.unit !== undefined) {
    const prevSec = DURATION_UNIT_SEC[prev.unit] ?? 0;
    if (prevSec >= 60) total += last.value * (prevSec / 60);
  }
  return Number.isFinite(total) && total > 0 ? Math.min(total, MAX_DURATION_SEC) : 0;
}

/** Real clip seconds: timed beats ("0-0.8s …;1.8-3s …") are
 *  the actual edited segment, so their last end wins over a
 *  stale duration field (shot planned 4s, beats/film 3s).
 *  Falls back to the duration field; 0 = unset. */
export function clipSeconds(data: Record<string, string>): number {
  let end = 0;
  for (const m of (data.beats ?? "").matchAll(
    /(\d+(?:\.\d+)?)\s*[-–—]\s*(\d+(?:\.\d+)?)\s*s/g))
    end = Math.max(end, Number(m[2]) || 0);
  if (end > 0) return Math.min(end, MAX_DURATION_SEC);
  return parseDurationSeconds(data.duration);
}
