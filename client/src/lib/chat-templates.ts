// Chat template library （对话面板模板库， v1.4.1): researched
// against Jimeng's inspiration-library presets (pick -> fills the
// composer), tldraw Make Real (selection drives the AI action,
// result writes back to canvas) and open-source infinite-canvas
// prompt libraries (search/pick -> insert, result links back).
// Templates are grouped by the referenced card's kind; picking one
// only fills the composer input so the user edits before sending —
// the send path (reference chips -> main chat -> new card linked
// back) is unchanged. Favourites + recents are per-device ids,
// parsed defensively here, stored via prefs.ts.

export type ChatTemplateContext =
  | "image"
  | "shot"
  | "ui"
  | "prompt"
  | "general";

export interface ChatTemplate {
  id: string;
  context: ChatTemplateContext;
  label: string;
  /** Text filled into the composer; the user edits before sending. */
  text: string;
}

export const CHAT_TEMPLATE_CONTEXTS: {
  key: ChatTemplateContext;
  label: string;
}[] = ([
  ["image", "改图"], ["shot", "镜头"], ["ui", "UI"],
  ["prompt", "提示词"], ["general", "通用"],
] as [ChatTemplateContext, string][]).map(([key, label]) => ({ key, label }));

// Tuple catalogue [id, context, label, text]: 32 entries stay
// compact in the bundle (JS budget is tight, see check-bundle).
const ROWS: [string, ChatTemplateContext, string, string][] = [
  // 改图： the four original quick chips live here now (one entry).
  ["img-expression", "image", "换表情", "换一个表情，其他不变"],
  ["img-background", "image", "换背景", "换个背景"],
  ["img-subtitle", "image", "加字幕", "加字幕："],
  ["img-cutout", "image", "抠干净", "去掉白边，抠干净"],
  ["img-outpaint", "image", "扩图", "向四周扩图，补全画面，主体不变"],
  ["img-style", "image", "换风格", "保持主体和构图，换一种画风："],
  ["img-variant", "image", "做变体", "做一个变体版本，主体一致，姿势或角度不同"],
  ["img-restore", "image", "高清修复", "高清修复，细节更清晰，不要改变内容"],
  // 镜头
  ["shot-size", "shot", "改景别", "把这个镜头改成特写，台词和动作不变"],
  ["shot-camera", "shot", "改机位", "换一个机位角度重写这个镜头，场景不变"],
  ["shot-dialogue", "shot", "加台词", "给这个镜头想一句台词，符合人物性格"],
  ["shot-split", "shot", "拆细镜头", "把这个镜头拆成 3 个更细的镜头，写清景别和动作"],
  ["shot-frames", "shot", "首尾帧衔接", "写清这个镜头的首帧和尾帧画面，方便衔接下一镜"],
  ["shot-pace", "shot", "改节奏", "调整这个镜头的节奏和时长，说明理由"],
  // UI
  ["ui-layout", "ui", "改版式", "改一版版式，信息层级更清楚，功能不变"],
  ["ui-color", "ui", "换配色", "换一套配色，说明主色和强调色用在哪"],
  ["ui-empty", "ui", "加空状态", "补上空状态和加载状态的设计"],
  ["ui-variant", "ui", "做变体", "做一个风格不同的变体版本，功能一致"],
  ["ui-hierarchy", "ui", "查层级", "检查这个页面的信息层级，指出最该改的 3 处"],
  ["ui-dark", "ui", "适配深色", "适配深色模式，说明每个颜色怎么映射"],
  // 提示词 / 文字
  ["prompt-optimize", "prompt", "优化提示词", "优化这段提示词，主体、风格、构图写得更具体"],
  ["prompt-translate", "prompt", "翻译英文", "把这段提示词翻译成英文，保留原意"],
  ["prompt-expand", "prompt", "扩写细节", "扩写这段提示词，补光线、材质和氛围细节"],
  ["prompt-trim", "prompt", "精简提示词", "精简这段提示词，去掉重复和冲突的词"],
  ["prompt-negative", "prompt", "加负向词", "给这段提示词配一组负向词，说明各防什么"],
  ["prompt-tone", "prompt", "改写语气", "换一种语气改写这段文字，意思不变"],
  // 通用（没选中卡时）
  ["gen-character", "general", "新建角色", "帮我想一个新角色：外形、性格、标志台词各一句"],
  ["gen-storyboard", "general", "拆分镜", "把这个故事拆成分镜脚本，逐镜写景别、动作和台词："],
  ["gen-idea", "general", "想创意", "想一个 30 秒短视频创意，主角用画布里的角色"],
  ["gen-ui-home", "general", "做 UI 首页", "做一个 App 首页草案，说明版式和每个区块放什么"],
  ["gen-lines", "general", "写台词", "写 5 句符合角色性格的台词，带情绪标注"],
  ["gen-organize", "general", "整理资产", "看看画布上的资产，建议怎么分组整理"],
];

export const CHAT_TEMPLATES: ChatTemplate[] = ROWS.map(
  ([id, context, label, text]) => ({ id, context, label, text }),
);

/** Which template group the composer shows: referenced pictures
 *  win, then the single selected card's kind, else general. */
export function chatTemplateContextOf(
  kind: string | null,
  hasImageRefs: boolean,
): ChatTemplateContext {
  if (hasImageRefs) return "image";
  switch (kind) {
    case "image":
    case "character":
    case "subject":
    case "ipadapter":
    case "instantid":
      return "image";
    case "shot":
      return "shot";
    case "ui":
      return "ui";
    case "prompt":
    case "text":
    case "note":
    case "comment":
      return "prompt";
    default:
      return "general";
  }
}

export function templatesForContext(
  context: ChatTemplateContext,
): ChatTemplate[] {
  return CHAT_TEMPLATES.filter((tpl) => tpl.context === context);
}

export function templateById(id: string): ChatTemplate | null {
  return CHAT_TEMPLATES.find((tpl) => tpl.id === id) ?? null;
}

/** Stored favourite/recent ids: keep only known ids, deduped, in
 *  stored order — a stale id from an older build never renders. */
export function parseTemplateIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    return parsed.filter((id): id is string => {
      if (typeof id !== "string" || seen.has(id) || !templateById(id)) {
        return false;
      }
      seen.add(id);
      return true;
    });
  } catch {
    return [];
  }
}

export function toggleTemplateFavorite(
  ids: string[],
  id: string,
): string[] {
  if (!templateById(id)) return ids;
  return ids.includes(id) ? ids.filter((x) => x !== id) : [id, ...ids];
}

/** Most recent first, deduped, capped (default 6). */
export function pushTemplateRecent(
  ids: string[],
  id: string,
  cap = 6,
): string[] {
  if (!templateById(id)) return ids;
  return [id, ...ids.filter((x) => x !== id)].slice(0, Math.max(0, cap));
}

export function resolveTemplates(ids: string[]): ChatTemplate[] {
  return ids
    .map((id) => templateById(id))
    .filter((tpl): tpl is ChatTemplate => tpl != null);
}

/** Quick chips above the composer: favourites, then recents, then
 *  the current context's templates — deduped and capped so the row
 *  stays one line on a phone. */
export function quickTemplates(
  context: ChatTemplateContext,
  favorites: string[],
  recents: string[],
  cap = 5,
): ChatTemplate[] {
  const ordered = [
    ...resolveTemplates(favorites),
    ...resolveTemplates(recents),
    ...templatesForContext(context),
  ];
  const seen = new Set<string>();
  return ordered
    .filter((tpl) => {
      if (seen.has(tpl.id)) return false;
      seen.add(tpl.id);
      return true;
    })
    .slice(0, Math.max(0, cap));
}
