// Voice-over script export （配音稿导出， v1.3.1): the dialogue in
// timeline order as a document a voice actor / TTS tool can read —
// shot number, time range, line, speaking estimate, sound notes.
// Plain text and Markdown share one builder so they never disagree.
import { dialogueChars, dialogueSeconds } from "./dialogue-stats";

export interface VoiceScriptShot {
  seq: string;
  title: string;
  dialogue: string;
  sound: string;
  durationSec: number;
}

function timecode(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export interface VoiceScript {
  text: string;
  markdown: string;
  lineCount: number;
  totalChars: number;
  overCount: number;
}

export function buildVoiceScript(
  boardName: string,
  shots: VoiceScriptShot[],
  dateLabel: string,
): VoiceScript {
  let cursor = 0;
  let totalChars = 0;
  let overCount = 0;
  const rows = shots.map((shot) => {
    const start = cursor;
    cursor += Math.max(0, shot.durationSec);
    const chars = dialogueChars(shot.dialogue);
    const speak = dialogueSeconds(shot.dialogue);
    const over = shot.durationSec > 0 && speak > shot.durationSec + 0.5;
    totalChars += chars;
    if (over) overCount++;
    return { shot, start, end: cursor, chars, speak, over };
  });
  const withLines = rows.filter((r) => r.chars > 0);
  const head = `${boardName || "未命名项目"} · 配音稿`;
  const meta =
    `${dateLabel} · ${shots.length} 镜 · ${withLines.length} 句台词 · ` +
    `共 ${totalChars} 字 · 全片约 ${timecode(cursor)}` +
    (overCount ? ` · ${overCount} 句超时（标 ⚠）` : "");
  const textLines = [head, meta, ""];
  const mdLines = [`# ${head}`, "", meta, ""];
  for (const r of rows) {
    const range = `${timecode(r.start)}–${timecode(r.end)}`;
    const title = r.shot.title ? ` ${r.shot.title}` : "";
    if (r.chars === 0) {
      textLines.push(`[${r.shot.seq}] ${range}${title}（无台词${r.shot.sound ? `，声音：${r.shot.sound}` : ""}）`);
      mdLines.push(`- **[${r.shot.seq}]** ${range}${title}（无台词${r.shot.sound ? `，声音：${r.shot.sound}` : ""}）`);
      continue;
    }
    const warn = r.over ? " ⚠ 台词超时" : "";
    textLines.push(
      `[${r.shot.seq}] ${range}${title}`,
      r.shot.dialogue.trim(),
      `（${r.chars} 字，约 ${r.speak.toFixed(1)} 秒${r.shot.sound ? `；声音：${r.shot.sound}` : ""}）${warn}`,
      "",
    );
    mdLines.push(
      `## [${r.shot.seq}] ${range}${title}`,
      "",
      `> ${r.shot.dialogue.trim()}`,
      "",
      `${r.chars} 字，约 ${r.speak.toFixed(1)} 秒${r.shot.sound ? `；声音：${r.shot.sound}` : ""}${warn}`,
      "",
    );
  }
  return {
    text: textLines.join("\n").trimEnd() + "\n",
    markdown: mdLines.join("\n").trimEnd() + "\n",
    lineCount: withLines.length,
    totalChars,
    overCount,
  };
}
