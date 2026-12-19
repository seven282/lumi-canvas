// Smart naming （智能命名， v1.3.2): derive a readable title from a
// card's own fields when its current title is generic （未命名 /
// 参考图 / 镜头 01 …). Good hand-written titles are never touched;
// the batch dialog previews old → new and only changed cards apply.

export interface SmartNameCard {
  id: number;
  kind: string;
  title: string;
  data: Record<string, string>;
}

const GENERIC_TITLES = new Set([
  "", "未命名", "未命名卡片", "未命名镜头", "参考图", "图片", "人物",
  "镜头", "提示词", "主体", "音频", "备注", "文字", "形状", "分组",
  "UI 设计", "界面", "新卡片", "副本",
]);

/** Generic or auto-numbered titles are fair game for smart naming. */
export function isGenericTitle(title: string): boolean {
  const trimmed = title.trim();
  if (GENERIC_TITLES.has(trimmed)) return true;
  // 镜头 01 / 图片 3 / 未命名 2 / 01 打招呼 keeps its meaning: only
  // pure kind+number counts as generic.
  return /^(镜头|图片|人物|参考图|提示词|主体|音频|未命名|shot|image)\s*[-_]?\s*\d*$/i.test(trimmed);
}

function clean(value: string | undefined, max = 18): string {
  const text = (value ?? "")
    .replace(/\s+/g, " ")
    .replace(/[。；;，,、]+$/, "")
    .trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

function firstField(data: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const value = clean(data[key]);
    if (value) return value;
  }
  return "";
}

/** Suggested title for one card, or "" when nothing better exists. */
export function smartNameOf(card: SmartNameCard): string {
  const d = card.data;
  switch (card.kind) {
    case "shot": {
      const scene = firstField(d, ["scene"]);
      const action = firstField(d, ["action"], );
      const seq = (d.seqLabel ?? d.seq ?? "").trim();
      const core = [scene, action].filter(Boolean).join(" · ");
      if (core) return clean(seq ? `镜${seq} ${core}` : core, 30);
      return seq ? `镜头 ${seq}` : "";
    }
    case "character":
    case "subject": {
      const role = firstField(d, ["role"]);
      const look = firstField(d, ["appearance", "caption", "outfit"]);
      if (role && look && role !== look) return clean(`${role} · ${look}`, 30);
      return role || look;
    }
    case "image":
      return firstField(d, ["caption", "note", "prompt", "fileName"]);
    case "prompt":
      return firstField(d, ["style", "prompt", "params"]);
    case "audio":
      return firstField(d, ["speaker", "caption", "note", "fileName"]);
    case "ui":
      return firstField(d, ["note", "caption"]);
    case "text":
    case "note":
    case "comment":
      return firstField(d, ["text", "note"]);
    default:
      return firstField(d, ["caption", "note", "text", "scene"]);
  }
}

export interface SmartNamePlan {
  id: number;
  from: string;
  to: string;
  changed: boolean;
  reason: string;
}

/** Plan for a batch: only generic titles with a better suggestion
 *  change; duplicates within the batch get a numeric suffix. */
export function smartNamePlan(cards: SmartNameCard[]): SmartNamePlan[] {
  const used = new Map<string, number>();
  for (const card of cards) {
    if (!isGenericTitle(card.title) && card.title.trim()) {
      used.set(card.title.trim(), (used.get(card.title.trim()) ?? 0) + 1);
    }
  }
  return cards.map((card) => {
    const from = card.title;
    if (!isGenericTitle(from)) {
      return { id: card.id, from, to: from, changed: false, reason: "已有好名字，不动" };
    }
    const suggestion = smartNameOf(card);
    if (!suggestion || suggestion === from.trim()) {
      return { id: card.id, from, to: from, changed: false, reason: "卡里还没内容可取名" };
    }
    let to = suggestion;
    const count = used.get(to) ?? 0;
    if (count > 0) to = `${suggestion} ${count + 1}`;
    used.set(suggestion, count + 1);
    return { id: card.id, from, to: to.slice(0, 80), changed: true, reason: "按卡片内容取名" };
  });
}

export function smartNameSummary(plan: SmartNamePlan[]): string {
  const changed = plan.filter((p) => p.changed).length;
  if (changed === 0) return "没有可智能命名的卡：要么已有好名字，要么卡里还没内容";
  return `${changed} 张卡可改名，${plan.length - changed} 张保持原样`;
}
