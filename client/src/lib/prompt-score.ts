// Prompt scoring （提示词评分， v1.2.9): a transparent checklist over
// the instruction text — subject / action / scene / light / style /
// composition / detail — so the generate panel can say what is
// missing instead of a black-box number. Keyword-based on purpose:
// every point is explainable in the UI.

export interface PromptDimension {
  key: string;
  label: string;
  hit: boolean;
  hint: string;
}

export interface PromptScore {
  /** 0..100. */
  score: number;
  grade: string;
  dimensions: PromptDimension[];
  suggestions: string[];
}

const DIMENSIONS: {
  key: string;
  label: string;
  words: string[];
  hint: string;
}[] = [
  {
    key: "subject",
    label: "主体",
    words: ["小鹿", "角色", "人物", "女孩", "男孩", "猫", "狗", "主体", "产品", "建筑", "lumi"],
    hint: "写清主体是谁（如：一只圆滚滚的小鹿）",
  },
  {
    key: "action",
    label: "动作表情",
    words: ["挥手", "微笑", "笑", "跑", "跳", "坐", "站", "看", "抱", "表情", "动作", "打招呼", "睡", "吃"],
    hint: "加上动作或表情（如：挥手打招呼、开心微笑）",
  },
  {
    key: "scene",
    label: "场景背景",
    words: ["背景", "森林", "夜景", "室内", "室外", "街道", "海边", "草地", "房间", "纯色", "场景", "天空"],
    hint: "交代场景或背景（如：浅色纯背景、夜晚森林）",
  },
  {
    key: "light",
    label: "光线氛围",
    words: ["光", "暖色", "冷色", "阳光", "灯光", "氛围", "治愈", "温馨", "明亮", "柔和", "黄昏", "清晨"],
    hint: "补光线或氛围（如：暖色柔光、清晨阳光）",
  },
  {
    key: "style",
    label: "风格质感",
    words: ["3d", "三维", "插画", "水彩", "像素", "写实", "卡通", "毛绒", "质感", "风格", "扁平", "线稿", "渲染"],
    hint: "定风格质感（如：3D 毛绒质感、扁平插画）",
  },
  {
    key: "composition",
    label: "构图视角",
    words: ["全身", "半身", "特写", "近景", "远景", "居中", "俯视", "仰视", "正面", "侧面", "构图", "留白"],
    hint: "说构图视角（如：全身居中、四周留白）",
  },
  {
    key: "detail",
    label: "细节约束",
    words: ["不要", "避免", "无文字", "高清", "细节", "清晰", "干净", "简洁", "一致", "保持"],
    hint: "加细节约束（如：不要文字、保持角色一致）",
  },
];

export function scorePrompt(text: string): PromptScore {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();
  const dimensions = DIMENSIONS.map((d) => ({
    key: d.key,
    label: d.label,
    hit: d.words.some((w) => lower.includes(w)),
    hint: d.hint,
  }));
  const hitCount = dimensions.filter((d) => d.hit).length;
  // Length bonus: too short lacks information, very long dilutes.
  const lengthBonus =
    trimmed.length >= 12 && trimmed.length <= 160
      ? 10
      : trimmed.length > 0
        ? 4
        : 0;
  const score =
    trimmed.length === 0
      ? 0
      : Math.min(100, Math.round((hitCount / DIMENSIONS.length) * 90) + lengthBonus);
  const grade =
    score >= 85
      ? "很完整"
      : score >= 65
        ? "不错"
        : score >= 40
          ? "还行"
          : score > 0
            ? "偏单薄"
            : "还没写";
  const suggestions = dimensions
    .filter((d) => !d.hit)
    .slice(0, 3)
    .map((d) => d.hint);
  if (trimmed.length > 160) {
    suggestions.push("有点长，删掉重复形容，主体要求放前面");
  }
  return { score, grade, dimensions, suggestions };
}
