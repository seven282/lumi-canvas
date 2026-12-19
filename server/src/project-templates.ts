// Project templates （项目模板， v1.3.2 split from actions/library):
// seed cards + links for createBoardFromTemplate. Pure data so the
// template catalogue is testable without the action runtime; the
// client mirrors key/label/description in lib/project-templates.

export type TemplateKind =
  | "text" | "character" | "image" | "prompt" | "shot" | "note"
  | "ipadapter" | "instantid" | "frame" | "comment" | "shape"
  | "audio" | "subject" | "ui" | "lottie";

export const PROJECT_TEMPLATE_KEYS = [
  "short-drama",
  "sticker-pack",
  "character-ip",
  "ui-app",
  "product-shot",
  "music-mv",
] as const;

export type ProjectTemplateKey = (typeof PROJECT_TEMPLATE_KEYS)[number];

export interface TemplateSeed {
  key: string;
  kind: TemplateKind;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  data?: Record<string, string>;
}

export function projectTemplateSeeds(template: ProjectTemplateKey): {
  seeds: TemplateSeed[];
  links: [string, string, string][];
} {
  let seeds: TemplateSeed[] = [];
  let links: [string, string, string][] = [];
  if (template === "short-drama") {
    seeds = [
    { key: "frame-chars", kind: "frame", title: "人物资产", x: 0, y: 0, w: 660, h: 520, color: "blue", data: { note: "主角与配角定稿放这里" } },
    { key: "lead", kind: "character", title: "主角", x: 40, y: 70, w: 272, h: 392, color: "orange", data: { role: "主角" } },
    { key: "support", kind: "character", title: "配角", x: 348, y: 70, w: 272, h: 392, color: "rose", data: { role: "配角" } },
    { key: "style", kind: "prompt", title: "画面风格", x: 720, y: 0, w: 280, h: 250, color: "blue", data: { prompt: "", params: "16:9 · 5s" } },
    { key: "shot1", kind: "shot", title: "镜头 01", x: 720, y: 300, w: 288, h: 300, color: "lime", data: {} },
    { key: "shot2", kind: "shot", title: "镜头 02", x: 1060, y: 300, w: 288, h: 300, color: "lime", data: {} },
    { key: "shot3", kind: "shot", title: "镜头 03", x: 1400, y: 300, w: 288, h: 300, color: "lime", data: {} },
    { key: "note", kind: "note", title: "制作备注", x: 1060, y: 0, w: 280, h: 190, color: "sand", data: { text: "先定人物，再逐镜填场景、动作、运镜；镜头卡连人物后可一键出分镜图。" } },
    ];
    links = [
    ["lead", "shot1", "出场"],
    ["lead", "shot2", "出场"],
    ["support", "shot2", "出场"],
    ["style", "shot1", "提示词"],
    ];
} else if (template === "sticker-pack") {
    const names = ["01 打招呼", "02 开心", "03 委屈", "04 睡觉", "05 拥抱", "06 无语", "07 生气", "08 惊讶", "09 得意"];
    seeds = [
    { key: "lead", kind: "character", title: "IP 主角", x: 0, y: 0, w: 272, h: 392, color: "orange", data: { role: "IP 主角", consistency: "生成新表情时在人物卡点「生成」，写表情动作，结果自动落成新卡。" } },
    { key: "frame-grid", kind: "frame", title: "表情包九宫格", x: 340, y: 0, w: 940, h: 1120, color: "violet", data: { note: "九个表情排这里，整组可单独导出 ZIP" } },
    ...names.map((title, i): TemplateSeed => ({
      key: `expr-${i}`,
      kind: "image",
      title,
      x: 380 + (i % 3) * 300,
      y: 70 + Math.floor(i / 3) * 350,
      w: 264,
      h: 320,
      color: "violet",
      data: { caption: `表情：${title.slice(3)}` },
    })),
    { key: "note", kind: "note", title: "表情包备注", x: 0, y: 440, w: 272, h: 190, color: "sand", data: { text: "定稿图放人物卡；每个表情生成后拖进九宫格框对号入座。" } },
    ];
    links = [["lead", "expr-0", "参考图"]];
} else if (template === "character-ip") {
    seeds = [
    { key: "lead", kind: "character", title: "IP 主角", x: 0, y: 0, w: 272, h: 392, color: "orange", data: { role: "IP 主角" } },
    { key: "final", kind: "image", title: "定稿图", x: 330, y: 0, w: 264, h: 330, color: "violet", data: { caption: "最终定稿，生成时以人物卡提示词为准" } },
    { key: "turnaround", kind: "image", title: "三视图", x: 650, y: 0, w: 320, h: 330, color: "violet", data: { caption: "正 / 侧 / 背三视图" } },
    { key: "rules", kind: "note", title: "IP 规则", x: 0, y: 440, w: 272, h: 220, color: "sand", data: { text: "比例、标志物、禁用项写这里；改版先看这张。" } },
    { key: "prompt", kind: "prompt", title: "一致性提示词", x: 330, y: 380, w: 300, h: 250, color: "blue", data: {} },
    { key: "frame-expr", kind: "frame", title: "表情与动作", x: 700, y: 380, w: 640, h: 520, color: "lime", data: { note: "生成的新表情新动作收这里" } },
    ];
    links = [
    ["final", "lead", "定妆参考"],
    ["prompt", "lead", "提示词"],
    ];

    } else if (template === "ui-app") {
    seeds = [
      { key: "home", kind: "ui", title: "首页", x: 0, y: 0, w: 300, h: 520, color: "blue", data: { note: "双击打开编辑器，iOS 规范 + 去 AI 味" } },
      { key: "detail", kind: "ui", title: "详情页", x: 360, y: 0, w: 300, h: 520, color: "blue", data: {} },
      { key: "mine", kind: "ui", title: "我的", x: 720, y: 0, w: 300, h: 520, color: "blue", data: {} },
      { key: "tokens", kind: "note", title: "设计规范", x: 0, y: 580, w: 300, h: 200, color: "sand", data: { text: "主色、字阶、圆角、间距写这里；编辑器令牌页签可导出 CSS/SCSS/Tailwind。" } },
      { key: "flow", kind: "note", title: "页面流程", x: 360, y: 580, w: 300, h: 200, color: "sand", data: { text: "首页点卡片进详情；走查页签看流程图和断链检查。" } },
    ];
    links = [["home", "detail", "跳转"], ["home", "mine", "标签栏"]];
    } else if (template === "product-shot") {
    seeds = [
      { key: "product", kind: "subject", title: "产品主体", x: 0, y: 0, w: 300, h: 392, color: "orange", data: { role: "产品" } },
      { key: "hero", kind: "image", title: "主图", x: 360, y: 0, w: 300, h: 330, color: "violet", data: { caption: "电商主图：主体居中、干净背景" } },
      { key: "scene", kind: "image", title: "场景图", x: 720, y: 0, w: 300, h: 330, color: "violet", data: { caption: "使用场景，带生活气息" } },
      { key: "detail", kind: "image", title: "细节特写", x: 360, y: 390, w: 300, h: 330, color: "violet", data: { caption: "材质与做工特写" } },
      { key: "copy", kind: "prompt", title: "卖点文案", x: 0, y: 450, w: 300, h: 220, color: "blue", data: { prompt: "" } },
      { key: "note", kind: "note", title: "拍摄备注", x: 720, y: 390, w: 300, h: 200, color: "sand", data: { text: "先定主体图，再批量风格统一出整套；导出前批量打水印。" } },
    ];
    links = [["product", "hero", "参考图"], ["product", "scene", "参考图"], ["copy", "hero", "文案"]];
    } else {
    seeds = [
      { key: "lead", kind: "character", title: "歌手/IP 主角", x: 0, y: 0, w: 272, h: 392, color: "orange", data: { role: "主角" } },
      { key: "song", kind: "audio", title: "歌曲/伴奏", x: 330, y: 0, w: 300, h: 220, color: "teal", data: { caption: "导入音频后按节拍拆镜头" } },
      { key: "lyrics", kind: "note", title: "歌词", x: 330, y: 280, w: 300, h: 260, color: "sand", data: { text: "逐句歌词贴这里，一句一镜对时间线。" } },
      { key: "shot1", kind: "shot", title: "镜头 01 · 主歌", x: 700, y: 0, w: 288, h: 300, color: "lime", data: {} },
      { key: "shot2", kind: "shot", title: "镜头 02 · 副歌", x: 1040, y: 0, w: 288, h: 300, color: "lime", data: {} },
      { key: "shot3", kind: "shot", title: "镜头 03 · 尾奏", x: 1380, y: 0, w: 288, h: 300, color: "lime", data: {} },
    ];
    links = [["lead", "shot1", "出场"], ["lead", "shot2", "出场"], ["song", "shot2", "配乐"]];
    }
    return { seeds, links };
}
