// Shot list check-off （镜头清单核对， v1.3.2): walk the timeline
// shot by shot and tick each one confirmed (data.shotChecked="1"),
// while sequence problems （缺号/重号/没编号） and duplicate titles
// are flagged automatically. Distinct from 成片检查清单 (auto
// quality gates): this is the human pass that nothing is missing.

export interface ShotCheckShot {
  id: number;
  title: string;
  data: Record<string, string>;
}

export interface ShotCheckRow {
  id: number;
  seqLabel: string;
  title: string;
  checked: boolean;
  issues: string[];
}

export interface ShotCheck {
  rows: ShotCheckRow[];
  checkedCount: number;
  total: number;
  percent: number;
  /** Sequence-level problems: missing / duplicate numbers. */
  seqIssues: string[];
  verdict: string;
}

function seqNumberOf(shot: ShotCheckShot): number | null {
  const raw = (shot.data.seq ?? "").trim();
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? n : null;
}

export function shotCheck(shots: ShotCheckShot[]): ShotCheck {
  const numbers = shots
    .map(seqNumberOf)
    .filter((n): n is number => n != null);
  const seqIssues: string[] = [];
  if (shots.length > 0 && numbers.length === 0) {
    seqIssues.push("镜头还没编号，先用编号规则统一编号再核对");
  } else if (numbers.length > 0) {
    const seen = new Map<number, number>();
    for (const n of numbers) seen.set(n, (seen.get(n) ?? 0) + 1);
    const dupes = [...seen.entries()].filter(([, c]) => c > 1).map(([n]) => n);
    if (dupes.length > 0) seqIssues.push(`镜号重复：${dupes.join("、")}`);
    // Only call gaps when numbering looks sequential (step 1):
    // step-10 numbering intentionally leaves insertion room.
    const sorted = [...new Set(numbers)].sort((a, b) => a - b);
    const first = sorted[0] ?? 1;
    const last = sorted[sorted.length - 1] ?? first;
    // Count gaps arithmetically first: a hand-typed seq like
    // 999999999 must not turn this into a billion-iteration loop
    // that freezes the tab (v1.6.3). Only walk the range when the
    // gap count is small, which also bounds the walk by 2x shots.
    const gapCount = last - first + 1 - sorted.length;
    const missing: number[] = [];
    if (gapCount > 0 && gapCount <= sorted.length) {
      for (let n = first; n <= last; n++) if (!seen.has(n)) missing.push(n);
    }
    // Step numbering (10/20/30) leaves more gaps than shots: not missing.
    if (missing.length > 0) {
      seqIssues.push(`镜号缺号：${missing.slice(0, 12).join("、")}${missing.length > 12 ? "…" : ""}`);
    }
    const unnumbered = shots.length - numbers.length;
    if (unnumbered > 0) seqIssues.push(`${unnumbered} 个镜头没编号`);
  }
  const titleCounts = new Map<string, number>();
  for (const shot of shots) {
    const title = shot.title.trim();
    if (title) titleCounts.set(title, (titleCounts.get(title) ?? 0) + 1);
  }
  const rows = shots.map((shot, i) => {
    const issues: string[] = [];
    if (!shot.title.trim()) issues.push("没标题");
    else if ((titleCounts.get(shot.title.trim()) ?? 0) > 1) issues.push("标题重名");
    if (seqNumberOf(shot) == null && numbers.length > 0) issues.push("没编号");
    return {
      id: shot.id,
      seqLabel: (shot.data.seqLabel ?? "").trim() || String(seqNumberOf(shot) ?? i + 1),
      title: shot.title,
      checked: shot.data.shotChecked === "1",
      issues,
    };
  });
  const checkedCount = rows.filter((r) => r.checked).length;
  const total = rows.length;
  const percent = total ? Math.round((checkedCount / total) * 100) : 0;
  const verdict =
    total === 0
      ? "还没有镜头"
      : checkedCount === total && seqIssues.length === 0
        ? `镜头清单 ${total} 镜全部核对完，镜号无缺无重`
        : `已核对 ${checkedCount}/${total} 镜${seqIssues.length ? ` · ${seqIssues.join("；")}` : ""}`;
  return { rows, checkedCount, total, percent, seqIssues, verdict };
}

/** Markdown 核对表 for handing off / printing beside the edit. */
export function buildShotCheckSheet(
  boardName: string,
  shots: (ShotCheckShot & { durationSec: number; dialogue: string })[],
  dateLabel: string,
): string {
  const check = shotCheck(shots);
  const lines = [
    `# 镜头清单核对表 · ${boardName || "未命名项目"}`,
    "",
    `- 日期：${dateLabel}`,
    `- 进度：${check.verdict}`,
    "",
    "| 核对 | 镜号 | 标题 | 时长 | 台词 | 问题 |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  shots.forEach((shot, i) => {
    const row = check.rows[i];
    if (!row) return;
    const dialogue = shot.dialogue.trim().replace(/\|/g, "｜").slice(0, 40);
    lines.push(
      `| ${row.checked ? "✓" : "○"} | ${row.seqLabel} | ${row.title || "未命名镜头"} | ${shot.durationSec > 0 ? `${shot.durationSec}s` : "—"} | ${dialogue || "—"} | ${row.issues.join("、") || "—"} |`,
    );
  });
  lines.push("");
  return lines.join("\n");
}
