// AI batch rename (v1.4.6, researched plan batch
// 4, Figma-style layer rename): the model only proposes names from what
// each card already says (title + fields); sanitising and the
// keep-good-names rule live here so they stay unit-testable and
// the client preview applies through the existing batch update.

export interface RenameCandidate {
  id: number;
  kind: string;
  title: string;
  /** Short content digest the model names from. */
  digest: string;
}

const KIND_LABELS: Record<string, string> = {
  text: "文本", character: "人物", image: "图片", prompt: "提示词",
  shot: "镜头", note: "便签", frame: "画框", comment: "评论",
  shape: "形状", audio: "音频", subject: "主体", ui: "界面",
  lottie: "动效", ipadapter: "参考", instantid: "参考",
};

/** Fields worth naming from, in priority order. */
const DIGEST_KEYS = [
  "scene", "action", "caption", "description", "appearance", "outfit",
  "dialogue", "text", "prompt", "subjectName", "name", "tags",
];

/** One-line digest of a card for the rename prompt. Big blobs
 *  (uiDesign/layers) and bookkeeping keys never reach the model. */
export function renameDigest(
  kind: string,
  title: string,
  data: Record<string, string>,
): string {
  const parts: string[] = [`类型：${KIND_LABELS[kind] ?? kind}`];
  if (title.trim()) parts.push(`现名：${title.trim().slice(0, 60)}`);
  for (const key of DIGEST_KEYS) {
    const value = (data[key] ?? "").trim();
    if (value) parts.push(value.slice(0, 120));
    if (parts.join("；").length > 300) break;
  }
  return parts.join("；").slice(0, 360);
}

/** Clean one proposed name: no quotes/brackets/markdown, single
 *  line, capped like every other title. Empty stays empty. */
export function sanitizeAiName(raw: string): string {
  return raw
    .replace(/[\r\n]+/g, " ")
    .replace(/^[#>*\-\s]+/, "")
    .replace(/^[「『"“']+|[」』"”']+$/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

/** Pair model names back to candidates: only real changes survive
 *  (same name, blank, or a duplicate of an earlier proposal is
 *  dropped, duplicates get a numeric suffix instead). */
export function renamePlan(
  candidates: RenameCandidate[],
  proposed: { id: number; name: string }[],
): { id: number; from: string; to: string }[] {
  const byId = new Map(proposed.map((p) => [p.id, sanitizeAiName(p.name)]));
  const used = new Set<string>();
  const plan: { id: number; from: string; to: string }[] = [];
  for (const candidate of candidates) {
    let to = byId.get(candidate.id) ?? "";
    if (!to || to === candidate.title.trim()) continue;
    if (used.has(to)) {
      let n = 2;
      while (used.has(`${to} ${n}`)) n += 1;
      to = `${to} ${n}`.slice(0, 80);
    }
    used.add(to);
    plan.push({ id: candidate.id, from: candidate.title, to });
  }
  return plan;
}
