// Critique finding leaf type (#396): extracted from
// ui-critique.ts so ui-critique-fix can import UiFinding
// without cycling back into ui-critique (which imports the
// fix helpers). ui-critique re-exports it for existing callers.
export interface UiFinding {
  id: string;
  severity: "high" | "medium" | "low";
  /** hig = iOS spec, slop = AI味 (anti-slop rubric) */
  category: "hig" | "slop";
  title: string;
  detail: string;
  targetId: string | null;
  fix:
    | "contrast" | "clamp-inside" | "target-size" | "snap-grid"
    | "font-size" | "safe-area" | "type-scale"
    | "strip-emoji" | "de-purple" | "break-card-grid" | "strip-copy"
    | "sentence-case" | "trim-badges" | "dedupe-metric"
    | "restrain-radius" | "tokenize-colors" | "demote-buttons"
    | "left-align" | "spacing" | "font-hierarchy"
    | null;
}
