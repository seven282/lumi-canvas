// Smart asset tags + similar-card recommendation (v1.2.0).
// Derived on the fly from title / fields — never written back to
// the card, so a user's own tags stay exactly as they typed them.
// The asset panel merges these into search + filter chips and uses
// the same signals to rank 相似推荐.

export interface SmartAssetNode {
  id: number;
  kind: string;
  title: string;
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

/** Most common derived tags across a board, for filter chips.
 *  Tags the user already maintains by hand are excluded — the
 *  manual chips already cover them (one function, one entry). */
export function smartTagCounts(
  nodes: SmartAssetNode[],
  manualTags: string[],
  limit = 8,
): { tag: string; count: number }[] {
  const manual = new Set(manualTags);
  const counts = new Map<string, number>();
  for (const node of nodes) {
    for (const tag of smartTagsOf(node)) {
      if (manual.has(tag)) continue;
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([tag, count]) => ({ tag, count }))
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

/** Rank other cards by shared smart tags, title overlap and kind.
 *  Only cards with a real signal (score > 0) are recommended. */
export function similarNodes<T extends SmartAssetNode>(
  target: T,
  nodes: T[],
  limit = 6,
): { node: T; score: number; reasons: string[] }[] {
  const targetTags = new Set(smartTagsOf(target));
  const targetTokens = titleTokens(target.title);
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
    if (score > 0) scored.push({ node, score, reasons });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.node.id - b.node.id)
    .slice(0, limit);
}
