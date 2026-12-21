import { CHAT_TEMPLATES } from "./chat-templates";
export const ASSISTANT_MODES = [
  ["create", "创作"], ["drama", "短剧"], ["edit", "剪辑"],
  ["assets", "资产"], ["ui", "UI设计"], ["tools", "工具"],
] as const;
export type AssistantMode = (typeof ASSISTANT_MODES)[number][0];
export const SKILL_CATEGORIES = ["短剧剧本", "画布创作", "分镜编辑", "3D导演", "智能剪辑"] as const;
export interface Skill {
  id: string; mode: AssistantMode; cat: string; name: string;
  desc: string; need: string; prompt: string; status: "可用" | "部分可用";
}
const ROWS: [string, AssistantMode, string, string, string, string, string, Skill["status"]][] = [
  ["idea-script", "drama", "短剧剧本", "从点子写剧本", "点子扩成设定、大纲与正文", "一句话点子", "把这个点子写成短剧剧本：故事设定、分集大纲、正文，冲突明确：", "可用"],
  ["upload-script", "drama", "短剧剧本", "上传剧本创作", "贴入剧本后拆资产与分镜", "剧本正文", "解析我贴入的剧本，列角色/场景/道具与分镜，先确认再生成：", "可用"],
  ["script-doctor", "drama", "短剧剧本", "剧本医生", "查冲突、人物一致性、台词", "剧本或选中剧本卡", "做剧本医生检查：冲突、人物一致性、台词，逐条给修改：", "可用"],
  ["promo", "drama", "画布创作", "短剧宣发素材", "海报文案与预告脚本", "剧名与卖点", "为这部短剧写宣发素材：海报文案、预告脚本、标题：", "可用"],
  ["shot-assets", "drama", "分镜编辑", "分镜资产设计", "按分镜设计角色场景道具", "分镜或剧本", "按分镜设计资产清单：角色/场景/道具，标注复用：", "可用"],
  ["voice", "drama", "画布创作", "角色音色定制", "音色描述与参考音频绑定", "角色卡", "为这个角色定制音色：音色描述、参考音频要求、台词试读：", "部分可用"],
  ["viral", "drama", "分镜编辑", "爆款复刻", "只分析结构与节奏，不抄人物台词", "参考结构描述", "只分析参考片的结构与节奏，给原创复刻方案，不复制人物与台词：", "可用"],
  ["director3d", "tools", "3D导演", "3D导演台", "定空间、运动、镜头、节奏", "场景与角色", "规划3D导演台：空间、走位轨迹、关键机位、节奏，回画布导出参考：", "部分可用"],
  ["smart-cut", "edit", "智能剪辑", "智能剪辑", "多轨粗剪与字幕样式", "时间线镜头", "按时间线做智能剪辑建议：节奏、字幕、音频，逐镜说明：", "可用"],
  ["asset-tag", "assets", "画布创作", "资产整理", "命名、标签与颜色归类", "@资产", "整理引用的资产：命名、标签、颜色标签建议：", "可用"],
  ["ui-review", "ui", "画布创作", "界面品评", "层级、间距与状态检查", "UI画板", "品评这个界面：层级、间距、状态，指出最该改的3处：", "可用"],
  ["toolbox", "tools", "画布创作", "个人工具箱", "把可复用节点存为工具", "选中节点", "把选中的可复用节点整理成工具：输入、参数、输出说明：", "部分可用"],
];
const CTX_MODE: Record<string, [AssistantMode, string]> = {
  image: ["create", "画布创作"], shot: ["edit", "分镜编辑"],
  ui: ["ui", "画布创作"], prompt: ["create", "画布创作"], general: ["create", "画布创作"],
};
export const SKILLS: Skill[] = [
  ...ROWS.map(([id, mode, cat, name, desc, need, prompt, status]) => ({ id, mode, cat, name, desc, need, prompt, status })),
  ...CHAT_TEMPLATES.map((t) => {
    const [mode, cat] = CTX_MODE[t.context] ?? ["create", "画布创作"];
    return { id: t.id, mode, cat, name: t.label, desc: t.text, need: "@资产", prompt: t.text, status: "可用" as const };
  }),
];
export interface CustomSkill { id: string; name: string; prompt: string; mode: AssistantMode }
export const CUSTOM_SKILL_MAX = 50;
export const CUSTOM_SKILL_NAME_MAX = 40;
export const CUSTOM_SKILL_PROMPT_MAX = 2000;
/** #524 strict shape: bounded trimmed fields, known mode,
 * unique ids; malformed rows drop instead of rendering. */
export function parseCustomSkills(raw: string | null): CustomSkill[] {
  try {
    const v = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(v)) return [];
    const modes = new Set<string>(ASSISTANT_MODES.map(([m]) => m));
    const seen = new Set<string>();
    const out: CustomSkill[] = [];
    for (const x of v) {
      if (!x || typeof x !== "object") continue;
      const r = x as Record<string, unknown>;
      const id = typeof r.id === "string" ? r.id.slice(0, 80) : "";
      const name = typeof r.name === "string" ? r.name.trim().slice(0, CUSTOM_SKILL_NAME_MAX) : "";
      const prompt = typeof r.prompt === "string" ? r.prompt.trim().slice(0, CUSTOM_SKILL_PROMPT_MAX) : "";
      const mode = typeof r.mode === "string" && modes.has(r.mode) ? r.mode as AssistantMode : "create";
      if (!id || !name || !prompt || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, name, prompt, mode });
      if (out.length >= CUSTOM_SKILL_MAX) break;
    }
    return out;
  } catch { return []; }
}
/** Create-form validation shared by UI and tests (#524). */
export function validateCustomSkill(
  name: string, prompt: string, existing: CustomSkill[],
): string {
  if (!name.trim()) return "技能名称不能为空";
  if (name.trim().length > CUSTOM_SKILL_NAME_MAX) return `技能名称最多 ${CUSTOM_SKILL_NAME_MAX} 字`;
  if (!prompt.trim()) return "技能提示词不能为空";
  if (prompt.trim().length > CUSTOM_SKILL_PROMPT_MAX) return `技能提示词最多 ${CUSTOM_SKILL_PROMPT_MAX} 字`;
  if (existing.length >= CUSTOM_SKILL_MAX) return `我的技能最多 ${CUSTOM_SKILL_MAX} 个，先删掉不用的`;
  if (existing.some((s) => s.name === name.trim())) return "已有同名技能，换个名称";
  return "";
}
export function filterSkills(skills: Skill[], q: string, mode: AssistantMode, tab: string, favs: string[], mine: string[]): Skill[] {
  const needle = q.trim().toLowerCase();
  return skills.filter((s) =>
    (tab === "mine" ? mine.includes(s.id) : tab === "fav" ? favs.includes(s.id) : s.mode === mode)
    && (!needle || `${s.name} ${s.desc} ${s.cat}`.toLowerCase().includes(needle)));
}
/** Feature registry: entry/mode/input/output/status per function. */
export const FEATURE_REGISTRY = SKILLS.map((s) => ({
  id: s.id, entry: "AI助手·技能", mode: s.mode, input: s.need,
  output: "落回画布节点", status: s.status, retry: "失败可重发",
}));
