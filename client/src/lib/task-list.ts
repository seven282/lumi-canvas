// Task-list lines in text cards (v1.5.0): a line like
// "- [ ] 事项" / "* [x] 事项" renders as a tappable checkbox in
// the card body; toggling rewrites that one line's marker in the
// card text, so undo / sync / export all keep working on plain
// text — no new field, no panel. Parsing is tolerant of leading
// spaces and [X], strict about the bullet + bracket shape so
// ordinary lines ("- 普通列表", "[ ] 没子弹", "- [] 空") never
// turn into checkboxes by accident.

export interface TaskLine {
  /** Leading whitespace before the bullet, kept verbatim. */
  indent: string;
  bullet: "-" | "*";
  done: boolean;
  /** Text after the checkbox (may be ""). */
  label: string;
}

const TASK_RE = /^(\s*)([-*])\s+\[([ xX])\]\s?(.*)$/;

/** Parse one line; null when it is not a task line. */
export function parseTaskLine(line: string): TaskLine | null {
  const m = TASK_RE.exec(line);
  if (!m) return null;
  const [, indent = "", bullet = "-", mark = " ", label = ""] = m;
  return {
    indent,
    bullet: bullet === "*" ? "*" : "-",
    done: mark !== " ",
    label,
  };
}

/** Toggle the task marker on one line of `text` (0-based line
 *  index). Non-task lines and out-of-range indexes return the
 *  text unchanged. The bullet, indent and label are preserved;
 *  only [ ] <-> [x] flips. */
export function toggleTaskLine(text: string, lineIndex: number): string {
  const lines = text.split("\n");
  const line = lines[lineIndex];
  if (line === undefined) return text;
  const task = parseTaskLine(line);
  if (!task) return text;
  lines[lineIndex] =
    `${task.indent}${task.bullet} [${task.done ? " " : "x"}] ${task.label}`.replace(
      /\s+$/,
      "",
    );
  return lines.join("\n");
}

/** Done/total counts over every task line in the text. */
export function taskStats(text: string): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const line of text.split("\n")) {
    const task = parseTaskLine(line);
    if (!task) continue;
    total += 1;
    if (task.done) done += 1;
  }
  return { done, total };
}

