// Smart tags + similar-card ranking, derived on the fly — never written back (user tags stay as typed).

export interface SmartAssetNode {
  id: number;
  kind: string;
  title: string;
  color?: string;
  data: Record<string, string>;
  imageBlobKey?: string | null;
}

/** Keyword → tag dictionary. Order matters only for display. */
const TAG_RULES: { tag: string; words: string[] }[] = [
  { tag: "小鹿", words: ["小鹿", "lumi", "鹿"] },
  { tag: "夜景", words: ["夜晚", "夜景", "月亮", "星空", "夜"] },
  { tag: "白天", words: ["清晨", "上午", "阳光", "白天", "午后"] },
  { tag: "室内", words: ["室内", "房间", "客厅", "卧室", "厨房", "办公室"] },
  { tag: "户外", words: ["户外", "森林", "草原", "海边", "山", "公园", "街道"] },
  { tag: "特写", words: ["特写", "近景", "面部"] },
  { tag: "全景", words: ["全景", "远景", "大远景"] },
  { tag: "表情", words: ["表情", "开心", "生气", "难过", "惊讶", "笑"] },
  { tag: "动作", words: ["跑", "跳", "挥手", "走路", "动作"] },
  { tag: "配音", words: ["配音", "台词", "旁白", "音效", "配乐"] },
  { tag: "界面", words: ["首页", "界面", "按钮", "页面", "app", "ui"] },
  { tag: "定稿", words: ["定稿", "最终", "final", "通过"] },
];

const KIND_TAGS: Record<string, string> = {
  character: "人物",
  subject: "主体",
  shot: "镜头",
  image: "图片",
  audio: "音频",
  ui: "界面",
  lottie: "动效",
  prompt: "提示词",
};

function haystack(node: SmartAssetNode): string {
  const fields = Object.entries(node.data)
    .filter(([k]) => k !== "uiDesign" && k !== "layers" && k !== "tags")
    .map(([, v]) => v)
    .join(" ");
  return `${node.title} ${fields}`.toLowerCase();
}

/** Derived tags for one card (kind tag first, then keyword tags). */
export function smartTagsOf(node: SmartAssetNode): string[] {
  const text = haystack(node);
  const tags: string[] = [];
  const kindTag = KIND_TAGS[node.kind];
  if (kindTag) tags.push(kindTag);
  for (const rule of TAG_RULES) {
    if (rule.words.some((w) => text.includes(w.toLowerCase()))) tags.push(rule.tag);
  }
  if (node.imageBlobKey) tags.push("有图");
  return [...new Set(tags)];
}

/** Common derived tags for chips; hand-maintained excluded. */
export function smartTagCounts(
  nodes: SmartAssetNode[],
  manualTags: string[],
  limit = 8,
  precomputed?: Map<number, string[]>,
): { tag: string; count: number }[] {
  const manual = new Set(manualTags);
  const counts = new Map<string, number>();
  for (const node of nodes) {
    for (const tag of precomputed?.get(node.id) ?? smartTagsOf(node)) {
      if (manual.has(tag)) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()] .filter(([, count]) => count >= 2) .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "zh-CN"))
    .slice(0, limit);
}

function titleTokens(title: string): Set<string> {
  const tokens = new Set<string>();
  for (const part of title.toLowerCase().split(/[\s\-_·、，,。/]+/)) {
    if (part.length >= 2) tokens.add(part);
    // Chinese titles rarely have spaces: bigrams carry the signal.
    for (let i = 0; i + 2 <= part.length; i++) tokens.add(part.slice(i, i + 2));
  }
  return tokens;
}

/** Rank by shared tags/title/kind; score > 0 only. */
export function similarNodes<T extends SmartAssetNode>(
  target: T,
  nodes: T[],
  limit = 6,
): { node: T; score: number; reasons: string[] }[] {
  const targetTags = new Set(smartTagsOf(target));
  const targetTokens = titleTokens(target.title);
  // v1.7.20: target derivations hoisted out of the per-node
  // loop (subject/collection/lineage/prompt tokens were
  // recomputed for every candidate card).
  const subjectOf = (n: SmartAssetNode) =>
    (n.data.subjectName || n.data.atName || "").trim();
  const collectionOf = (n: SmartAssetNode) => (n.data.collection || "").trim();
  const lineageOf = (n: SmartAssetNode) =>
    n.data.generatedFrom || n.data.extendedFrom || "";
  const promptTokens = (n: SmartAssetNode) =>
    titleTokens(`${n.data.prompt || ""} ${n.data.caption || ""}`);
  const targetSubject = subjectOf(target);
  const targetCollection = collectionOf(target);
  const targetLineage = lineageOf(target);
  const targetPrompt = promptTokens(target);
  const scored: { node: T; score: number; reasons: string[] }[] = [];
  for (const node of nodes) {
    if (node.id === target.id) continue;
    let score = 0;
    const reasons: string[] = [];
    const sharedTags = smartTagsOf(node).filter((t) => targetTags.has(t) && t !== "有图");
    if (sharedTags.length > 0) {
      score += sharedTags.length * 2;
      reasons.push(`同标签 ${sharedTags.slice(0, 3).join("、")}`);
    }
    const sharedTokens = [...titleTokens(node.title)].filter((t) => targetTokens.has(t));
    if (sharedTokens.length > 0) {
      score += Math.min(sharedTokens.length, 4);
      reasons.push("标题相近");
    }
    if (node.kind === target.kind) score += 1;
    // Multi-signal: subject/collection/lineage/prompt overlap, each with its reason label.
    if (targetSubject && subjectOf(node) === targetSubject) {
      score += 4;
      reasons.push(`同主体 ${targetSubject}`);
    }
    if (targetCollection && collectionOf(node) === targetCollection) {
      score += 2;
      reasons.push(`同收藏夹 ${targetCollection}`);
    }
    const nodeLineage = lineageOf(node);
    if (
      nodeLineage === String(target.id) ||
      targetLineage === String(node.id) ||
      (targetLineage && nodeLineage === targetLineage)
    ) {
      score += 3;
      reasons.push("同来源生成/延展");
    }
    const sharedPrompt = [...promptTokens(node)].filter((t) => targetPrompt.has(t));
    if (sharedPrompt.length >= 2) {
      score += Math.min(sharedPrompt.length, 3);
      reasons.push("提示词相近");
    }
    if (target.color && node.color === target.color) score += 1;
    if (score > 1) scored.push({ node, score, reasons });
  }
  return scored .sort((a, b) => b.score - a.score || a.node.id - b.node.id) .slice(0, limit);
}

/** Smart grouping: favourites, then per-tag groups (≥2, first match only), rest 其他. Kind/有图 never group. */
export function smartGroupsOf<T extends SmartAssetNode>(
  nodes: T[],
): { label: string; nodes: T[] }[] {
  const groups: { label: string; nodes: T[] }[] = [];
  const placed = new Set<number>();
  const favourites = nodes.filter((n) => n.data.favorite === "1");
  if (favourites.length > 0) {
    groups.push({ label: "收藏", nodes: favourites });
    for (const n of favourites) placed.add(n.id);
  }
  const kindTagValues = new Set(Object.values(KIND_TAGS));
  // v1.7.20: derive each card's smart tags once (was recomputed
  // for counting and again per group tag while filtering).
  const tagsById = new Map(nodes.map((n) => [n.id, smartTagsOf(n)]));
  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (placed.has(node.id)) continue;
    for (const tag of tagsById.get(node.id) ?? []) {
      if (kindTagValues.has(tag) || tag === "有图") continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const groupTags = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN"))
    .map(([tag]) => tag);
  for (const tag of groupTags) {
    const members = nodes.filter(
      (n) => !placed.has(n.id) && (tagsById.get(n.id) ?? []).includes(tag),
    );
    if (members.length < 2) continue;
    groups.push({ label: `智能 · ${tag}`, nodes: members });
    for (const n of members) placed.add(n.id);
  }
  const rest = nodes.filter((n) => !placed.has(n.id));
  if (rest.length > 0) groups.push({ label: "其他", nodes: rest });
  return groups;
}

/** Batch-tag suggestions: tags ≥half the selection shares, minus hand-carried ones. */
export function suggestedBatchTags(
  nodes: SmartAssetNode[],
  limit = 6,
): string[] {
  if (nodes.length === 0) return [];
  const counts = new Map<string, number>();
  for (const node of nodes) {
    for (const tag of smartTagsOf(node)) {
      if (tag === "有图") continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  // v1.7.20: manual tag sets built once (was split+includes
  // over every card for each candidate tag).
  const manualSets = nodes.map(
    (n) => new Set((n.data.tags ?? "").split(/\s+/)),
  );
  const alreadyAll = (tag: string) => manualSets.every((s) => s.has(tag));
  return [...counts.entries()] .filter(([, count]) => count * 2 >= nodes.length) .map(([tag]) => tag)
    .filter((tag) => !alreadyAll(tag))
    .sort((a, b) => a.localeCompare(b, "zh-CN"))
    .slice(0, limit);
}

/** Usage: connection degree + slot/frame references. Derived, never stored. */
export function assetUsageCounts(
  nodes: SmartAssetNode[],
  edges: { fromId: number; toId: number }[],
): Map<number, number> {
  const counts = new Map<number, number>();
  const bump = (id: number) => counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const edge of edges) {
    bump(edge.fromId);
    bump(edge.toId);
  }
  const ids = new Set(nodes.map((n) => n.id));
  const refKeys = ["slotFront", "slotSide", "slotBack", "slotExpressions", "firstFrameId", "lastFrameId"];
  for (const node of nodes) {
    for (const key of refKeys) {
      const ref = Number(node.data[key]);
      if (Number.isFinite(ref) && ref > 0 && ref !== node.id && ids.has(ref)) {
        bump(ref);
      }
    }
  }
  return counts;
}

export type AssetSortMode = "default" | "usage" | "recent";

/** Sort by usage or last edit; ties by title. "default" untouched. */
export function sortAssets<T extends SmartAssetNode & { updatedAt?: string }>(
  nodes: T[],
  mode: AssetSortMode,
  usage: Map<number, number>,
): T[] {
  if (mode === "default") return nodes;
  const byTitle = (a: T, b: T) =>
    (a.title || "").localeCompare(b.title || "", "zh-CN") || a.id - b.id;
  return [...nodes].sort((a, b) => {
    if (mode === "usage") {
      const diff = (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0);
      if (diff !== 0) return diff;
    } else {
      const diff =
        Date.parse(b.updatedAt ?? "") - Date.parse(a.updatedAt ?? "");
      if (Number.isFinite(diff) && diff !== 0) return diff;
    }
    return byTitle(a, b);
  });
}

/** #392: true when two node arrays differ only in geometry
 *  (drag frames) — content derivations can reuse the old array. */
type ContentNode = SmartAssetNode & {
  data: Record<string, string>; imageBlobKey: string | null;
};
export function sameNodeContent(
  prev: ContentNode[], next: ContentNode[],
): boolean {
  return prev.length === next.length && next.every((n, i) => {
    const o = prev[i];
    return o != null && o.id === n.id && o.title === n.title &&
      o.kind === n.kind && o.color === n.color && o.data === n.data &&
      o.imageBlobKey === n.imageBlobKey;
  });
}
