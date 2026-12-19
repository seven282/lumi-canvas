// Project template catalogue （项目模板， v1.3.2): client mirror of
// server/src/project-templates.ts keys — label, one-line purpose
// and preset card count for the 新建画布 picker. Counts are pinned
// by tests against the server seeds so they cannot drift.

export const PROJECT_TEMPLATES = [
  { key: "short-drama", label: "短剧项目", desc: "人物资产 + 风格 + 三镜起步", cardCount: 8 },
  { key: "sticker-pack", label: "IP 表情包", desc: "主角 + 九宫格表情位", cardCount: 12 },
  { key: "character-ip", label: "人物 IP", desc: "定稿、三视图、规则、提示词", cardCount: 6 },
  { key: "ui-app", label: "UI 应用", desc: "首页/详情/我的三画板 + 规范", cardCount: 5 },
  { key: "product-shot", label: "产品视觉", desc: "主体 + 主图/场景/特写 + 文案", cardCount: 6 },
  { key: "music-mv", label: "音乐 MV", desc: "主角、歌曲、歌词与三镜", cardCount: 6 },
] as const;

export type ProjectTemplateKey = (typeof PROJECT_TEMPLATES)[number]["key"];

export function projectTemplateOf(key: string) {
  return PROJECT_TEMPLATES.find((t) => t.key === key) ?? null;
}
