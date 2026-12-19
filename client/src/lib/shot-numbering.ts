// Shot numbering rules （镜头编号规则， v1.2.7): one-tap
// numbering used to always write 1,2,3…. A rule adds a prefix,
// zero padding, a start value and a step (10-step numbering
// leaves room to insert shots later, the film-industry habit).
// The numeric seq field keeps sorting; the formatted label is
// stored beside it (data.seqLabel) for exports and the timeline.

export interface ShotNumberingRule {
  /** Label prefix, e.g. "S" -> S01. Letters/digits, max 4. */
  prefix: string;
  /** Zero-pad width of the number part (1 = no padding). */
  pad: number;
  /** First number. */
  start: number;
  /** Increment between shots. */
  step: number;
}

export const DEFAULT_NUMBERING: ShotNumberingRule = {
  prefix: "",
  pad: 1,
  start: 1,
  step: 1,
};

export const NUMBERING_PRESETS: {
  key: string;
  label: string;
  rule: ShotNumberingRule;
}[] = [
  { key: "plain", label: "1、2、3", rule: { prefix: "", pad: 1, start: 1, step: 1 } },
  { key: "pad2", label: "01、02、03", rule: { prefix: "", pad: 2, start: 1, step: 1 } },
  { key: "s-pad", label: "S01、S02", rule: { prefix: "S", pad: 2, start: 1, step: 1 } },
  { key: "step10", label: "10、20、30（留插入位）", rule: { prefix: "", pad: 1, start: 10, step: 10 } },
  { key: "sc-step", label: "SC010、SC020", rule: { prefix: "SC", pad: 3, start: 10, step: 10 } },
];

export function normalizeNumbering(
  raw: Partial<ShotNumberingRule> | null | undefined,
): ShotNumberingRule {
  const prefix = String(raw?.prefix ?? "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 4)
    .toUpperCase();
  const pad = Math.min(4, Math.max(1, Math.round(Number(raw?.pad) || 1)));
  const start = Math.min(9999, Math.max(0, Math.round(Number(raw?.start) || 1)));
  const step = Math.min(100, Math.max(1, Math.round(Number(raw?.step) || 1)));
  return { prefix, pad, start, step };
}

export function parseNumbering(raw: string | null): ShotNumberingRule {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (typeof parsed !== "object" || parsed == null) {
      return { ...DEFAULT_NUMBERING };
    }
    return normalizeNumbering(parsed as Partial<ShotNumberingRule>);
  } catch {
    return { ...DEFAULT_NUMBERING };
  }
}

/** The number for the i-th shot (0-based) under a rule. */
export function shotNumberAt(rule: ShotNumberingRule, index: number): number {
  const r = normalizeNumbering(rule);
  return r.start + Math.max(0, Math.round(index)) * r.step;
}

/** Formatted label for the i-th shot, e.g. S01 / SC020 / 3. */
export function shotLabelAt(rule: ShotNumberingRule, index: number): string {
  const r = normalizeNumbering(rule);
  return r.prefix + String(shotNumberAt(r, index)).padStart(r.pad, "0");
}

/** Preview of the first three labels, for menus and notices. */
export function numberingPreview(rule: ShotNumberingRule): string {
  return [0, 1, 2].map((i) => shotLabelAt(rule, i)).join("、") + "…";
}

export function isDefaultNumbering(rule: ShotNumberingRule): boolean {
  const r = normalizeNumbering(rule);
  return (
    r.prefix === "" && r.pad === 1 && r.start === 1 && r.step === 1
  );
}
