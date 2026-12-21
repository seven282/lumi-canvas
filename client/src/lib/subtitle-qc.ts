// Subtitle QC + one-tap fix (v1.6.59): the burned-in text a
// generation baked into the picture vs the subtitle track the
// edit adds on top. Double text, truncated lines and lines
// that cannot be read in time are caught per shot; the fix
// keeps exactly one text layer, starts the line earlier or
// stretches the shot, and re-syncs subtitle to dialogue.
import { cleanText as clean } from "./primitives";
import { estimateSpeechSeconds } from "./video-audio";
import type { CardData, QcCheck } from "./video";

/** Dialogue as spoken: strips speaker + "字幕后期加：" wrappers. */
export function spokenLine(dialogue: string): string {
  const t = clean(dialogue);
  const wrapped = t.match(/字幕(?:后期)?(?:加)?[：:]\s*([^）)]+)/);
  if (wrapped?.[1]) return clean(wrapped[1]);
  if (/无对白|无台词/.test(t)) return "";
  return t.replace(/^[^\s：:]{1,12}[：:]/, "").replace(/[（）()]/g, "").trim();
}

const norm = (s: string) =>
  clean(s).replace(/[\s，。！？!?…；;：:、,.·\-—「」『』"'']/g, "");

/** Subtitle-track text: explicit field, else derived from dialogue. */
export function subtitleLine(data: CardData): string {
  if (data.subtitleOff === "1") return "";
  return clean(data.subtitleText) || spokenLine(data.dialogue ?? "");
}

function overlaps(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  return Boolean(x && y && (x.includes(y) || y.includes(x)));
}

export function subtitleChecks(
  data: CardData,
  durationSec: number,
): QcCheck[] {
  const burned = clean(data.burnedText);
  const track = subtitleLine(data);
  const spoken = spokenLine(data.dialogue ?? "");
  const start = Math.max(0, Number(data.subtitleStartSec) || 0);
  const speechSec = estimateSpeechSeconds(spoken || track);
  const dup = Boolean(burned && track && overlaps(burned, track));
  const bothLayers = Boolean(burned && track && !dup);
  const chars = norm(track || burned).length;
  const readSec = chars / 9; // comfortable subtitle reading pace
  const windowSec = durationSec > 0 ? durationSec - start : 0;
  const truncated = /…|\.\.\.$/.test(clean(track)) ||
    (durationSec > 0 && speechSec > 0 && start + speechSec > durationSec + 0.05);
  const mismatch = Boolean(track && spoken && !overlaps(track, spoken));
  return [
    {
      key: "subtitle-dup",
      label: "字幕双重文字",
      status: dup ? "missing" : bothLayers ? "warn" : "ok",
      hint: dup
        ? `画面内置文字「${burned}」与字幕轨重复，成片会出现双层字幕`
        : bothLayers
          ? "画面有内置文字、字幕轨也有字，两层会打架，只留一层"
          : burned
            ? "只有画面内置文字一层，无双重字幕"
            : "只有字幕轨一层，无双重字幕",
    },
    {
      key: "subtitle-complete",
      label: "字幕完整显示",
      status: !track && !burned && spoken
        ? "warn"
        : durationSec > 0 && readSec > windowSec + 0.05
          ? "warn"
          : "ok",
      hint: !track && !burned && spoken
        ? "有台词但没字幕，观众只能听"
        : durationSec > 0 && readSec > windowSec + 0.05
          ? `字幕 ${chars} 字约需 ${readSec.toFixed(1)} 秒读完，显示窗口只有 ${windowSec.toFixed(1)} 秒，会看不全`
          : track || burned
            ? "字幕在显示窗口内读得完"
            : "无台词无字幕",
    },
    {
      key: "subtitle-timing",
      label: "字幕台词时长",
      status: truncated ? "missing" : "ok",
      hint: truncated
        ? start > 0
          ? `台词约需 ${speechSec} 秒，${start} 秒才开始，镜头 ${durationSec} 秒内读不完会被截断`
          : `台词约需 ${speechSec} 秒，镜头 ${durationSec} 秒内读不完会被截断`
        : speechSec > 0
          ? `台词约需 ${speechSec} 秒，镜头内读得完不截断`
          : "无台词，不占字幕时长",
    },
    {
      key: "subtitle-match",
      label: "字幕与台词一致",
      status: mismatch ? "warn" : "ok",
      hint: mismatch
        ? `字幕「${track}」与台词「${spoken}」对不上，观众会出戏`
        : track || spoken
          ? "字幕与台词一致"
          : "无台词无字幕",
    },
  ];
}

export interface SubtitleFix {
  patch: Record<string, string>;
  fixed: string[];
}

/** One-tap fix: dedupe to one layer, earlier start / longer
 *  shot so the line finishes, subtitle re-synced to dialogue. */
export function planSubtitleFix(
  data: CardData,
  durationSec: number,
): SubtitleFix {
  const patch: Record<string, string> = {};
  const fixed: string[] = [];
  const burned = clean(data.burnedText);
  const track = subtitleLine(data);
  const spoken = spokenLine(data.dialogue ?? "");
  const start = Math.max(0, Number(data.subtitleStartSec) || 0);
  // Dedupe: burned text cannot be erased from generated video,
  // so the subtitle track layer goes off — one layer remains.
  if (burned && track) {
    patch.subtitleOff = "1";
    patch.subtitleText = "";
    fixed.push("去重只留画面内置文字一层");
  }
  const line = patch.subtitleOff ? burned : track || spoken;
  const speechSec = estimateSpeechSeconds(spoken || line);
  const readSec = norm(line).length / 9;
  const needSec = Math.max(speechSec, readSec);
  if (durationSec > 0 && needSec > 0 && start + needSec > durationSec + 0.05) {
    const earlier = Math.max(0, Math.floor((durationSec - needSec - 0.3) * 10) / 10);
    if (start > 0.3 && earlier < start && earlier + needSec <= durationSec) {
      patch.subtitleStartSec = String(earlier);
      fixed.push(`字幕提前到 ${earlier} 秒开始`);
    } else {
      const longer = Math.ceil((start + needSec + 0.5) * 2) / 2;
      patch.duration = `${longer} 秒`;
      fixed.push(`镜头延长到 ${longer} 秒，台词读得完`);
    }
  }
  if (!patch.subtitleOff && track && spoken && !overlaps(track, spoken)) {
    patch.subtitleText = spoken;
    fixed.push("字幕已与台词对齐");
  }
  if (!patch.subtitleOff && !track && spoken && !burned) {
    patch.subtitleText = spoken;
    fixed.push("已按台词补上字幕");
  }
  return { patch, fixed };
}
