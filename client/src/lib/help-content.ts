// Help content as data (v1.6.20, slimmed v1.6.26): grouped by
// feature, one item per function — title + ONE short sentence
// + optional keys. HelpDialog renders this; search filters it.
// Slimming rule: a body says where it is and what it does,
// nothing else — detail lives in the feature itself. New
// feature = one item, body under 90 chars (test-guarded).
export interface HelpItem {
  title: string;
  body: string;
  /** Shortcut / gesture hint shown as kbd chips, e.g. "Ctrl+K". */
  keys?: string;
}

export interface HelpGroup {
  id: string;
  title: string;
  items: HelpItem[];
}

export const HELP_GROUPS: HelpGroup[] = [
  {
    id: "start",
    title: "快速上手",
    items: [
      {
        title: "界面布局",
        body: "顶栏项目与导出，左栏工具，右下 AI 对话。",
      },
      {
        title: "选中卡片",
        body: "选中只出描边和图标栏，不弹窗。",
      },
      {
        title: "资产栏",
        body: "资产栏按分组看卡，点定位、眼睛隐藏。",
      },
      {
        title: "画布操作",
        body: "框选、平移、缩放、双击建卡、右键菜单。",
        keys: "H 抓手 · 0 适应全部",
      },
      {
        title: "与 AI 对话",
        body: "选中图作引用，模板填入，新图落回画布。",
      },
      {
        title: "中英文切换",
        body: "顶栏「…」→ 语言，全站切换并记住。",
      },
      {
        title: "手机手势",
        body: "双指缩放、单指平移、长按出菜单，拖卡到边缘自动滚动。",
      },
    ],
  },
  {
    id: "cards",
    title: "卡片与连线",
    items: [
      {
        title: "人物资产",
        body: "写清外貌服装，生成提示词和定妆图。",
      },
      {
        title: "镜头与连线",
        body: "人物连镜头，复制自动拼入出场人物。",
      },
      {
        title: "主体",
        body: "主体挂参考图可锁定，镜头点选引用。",
      },
      {
        title: "图形与文字",
        body: "左栏建形状；T 加文字，双击编辑。",
        keys: "T 文字工具",
      },
      {
        title: "音频",
        body: "上传音频连镜头，导出带音频信息。",
      },
      {
        title: "Lottie 动画",
        body: "导入 .json 播放，调速度循环并导出。",
      },
      {
        title: "批注",
        body: "意见连到卡上，标待处理/已解决。",
      },
      {
        title: "IP-Adapter / InstantID",
        body: "导出 ComfyUI 生效，画布内生成不走这两个节点。",
      },
    ],
  },
  {
    id: "layers",
    title: "图层、分组与资产",
    items: [
      {
        title: "卡内图层",
        body: "分层显隐锁定排序，导出自动合并。",
      },
      {
        title: "卡片层级",
        body: "图层面板管卡片叠放与锁定。",
      },
      {
        title: "分组框",
        body: "框组整组拖动导出；编组整组选中。",
        keys: "F 框成一组",
      },
      {
        title: "标签、收藏与置顶",
        body: "属性打标签；收藏置顶在顶栏更多。",
      },
      {
        title: "智能清理",
        body: "按类型标签筛选，清理建议不自动删。",
      },
      {
        title: "跨项目资产库",
        body: "全部资产跨项目搜，放入画布复用。",
      },
      {
        title: "书签与小地图",
        body: "保存视角一键跳回，小地图跳转。",
      },
    ],
  },
  {
    id: "generate",
    title: "生成与图片",
    items: [
      {
        title: "卡片上直接生成",
        body: "点生成写表情动作，新图落成卡。",
      },
      {
        title: "参考图与一致性",
        body: "参考图转文字描述，出图模型不直接收图、不能锁脸。",
      },
      {
        title: "批量导入",
        body: "文件拖进画布，单批最多 60 个。",
      },
      {
        title: "生成历史与多版本",
        body: "历史对比挑优；多版本出 4/9 版。",
      },
      {
        title: "批量生成与队列",
        body: "框选批量出图，失败自动重试。",
      },
      {
        title: "模板、收藏与预设",
        body: "套预设、{{变量}} 模板、收藏要求。",
      },
      {
        title: "多角度与图片精修",
        body: "多角度填槽；精修反推切分拆层。",
      },
      {
        title: "图片编辑与标注",
        body: "裁剪加字涂抹圈注，写回或存新卡。",
      },
      {
        title: "抠图与超清",
        body: "剪刀抠透明图，超清 2 倍放大。",
      },
      {
        title: "批量压缩与水印",
        body: "整批水印/压缩打包，原图不动。",
      },
    ],
  },
  {
    id: "timeline",
    title: "时间线与视频",
    items: [
      {
        title: "时间线三轨",
        body: "三轨对齐调序预览，导出字幕清单。",
      },
      {
        title: "图文成片",
        body: "文案拆镜头，台词时长对齐。",
      },
      {
        title: "关键帧与台词",
        body: "关键帧写描述，台词定时长拆字幕。",
      },
      {
        title: "图片动画",
        body: "选预设导出动图，多选打包表情包。",
      },
      {
        title: "视频分镜",
        body: "填镜头字段，按模型拼词并质检。",
      },
      {
        title: "首尾帧与视频包",
        body: "挂首尾帧，导出视频包 ZIP。",
      },
    ],
  },
  {
    id: "ui",
    title: "UI 设计（App / Web 界面）",
    items: [
      {
        title: "建画板与 AI 生成",
        body: "建画板或 AI 出界面，双击编辑。",
      },
      {
        title: "编辑器",
        body: "组件库拖拽，右改属性令牌品评。",
        keys: "Ctrl+Z 撤销 · Ctrl+D 复制",
      },
      {
        title: "状态、变体与原型",
        body: "切状态做变体，设跳转原型预览。",
      },
      {
        title: "安全区与触控",
        body: "安全区与 44pt 触控检查。",
      },
      {
        title: "导出代码",
        body: "导出代码与令牌，只导选中画板。",
      },
    ],
  },
  {
    id: "search",
    title: "搜索、快捷键与批量",
    items: [
      {
        title: "全局搜索",
        body: "全字段搜索，点结果飞过去。",
        keys: "Ctrl+K 打开 · 回车打开",
      },
      {
        title: "搜索语法",
        body: "多词 #标签 -排除 type:镜头。",
      },
      {
        title: "命令面板",
        body: "Ctrl+K 输入 > 看命令。",
        keys: "Ctrl+K 后输入 >",
      },
      {
        title: "快捷键总览",
        body: "快捷键面板改绑与调网格背景。",
        keys: "Ctrl+Z 撤销 · Ctrl+D 复制 · ? 面板",
      },
      {
        title: "批量操作",
        body: "框选批量出图导出对齐改名。",
      },
      {
        title: "参考线",
        body: "右键锁参考线，拖卡吸附。",
      },
    ],
  },
  {
    id: "project",
    title: "项目、模板与视图",
    items: [
      {
        title: "项目与一句话建项目",
        body: "切换改名；新建可模板或 AI 建。",
      },
      {
        title: "卡片模板",
        body: "存模板，跨项目一键放出。",
      },
      {
        title: "看板、日历与甘特",
        body: "更多里切看板日历甘特。",
      },
      {
        title: "版本历史",
        body: "快照对比，恢复前自动备份。",
      },
      {
        title: "只读预览与演示",
        body: "只读看图加批注；演示逐张走卡。",
      },
    ],
  },
  {
    id: "export",
    title: "导出与导入",
    items: [
      {
        title: "常用导出",
        body: "资产包备份，PNG 整图，代码包导选中。",
      },
      {
        title: "更多格式",
        body: "低频格式收在更多格式。",
      },
      {
        title: "剪辑 EDL",
        body: "更多格式里导出，导入剪辑软件对齐镜头。",
      },
      {
        title: "项目数据",
        body: "JSON 备份恢复，图片另传。",
      },
      {
        title: "导出命名",
        body: "命名规则可换并预览。",
      },
    ],
  },
  {
    id: "data",
    title: "数据、安全与性能",
    items: [
      {
        title: "反馈与防误操作",
        body: "状态提示，失败重试，删除可撤销。",
      },
      {
        title: "回收站与操作记录",
        body: "回收站可恢复，记录看改动。",
      },
      {
        title: "自动备份",
        body: "按间隔自动下载资产包。",
      },
      {
        title: "离线与同步",
        body: "断网排队恢复同步，不互相覆盖。",
      },
      {
        title: "智能整理",
        body: "智能排版，查重合并不断线。",
      },
      {
        title: "运行状态与性能",
        body: "看状态与性能剖析建议。",
      },
    ],
  },
];

/** Filter help by query: every space-separated term must match.
 *  A group whose title matches keeps all its items; otherwise
 *  only matching items stay. Empty query returns everything. */
export function filterHelpGroups(query: string): HelpGroup[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return HELP_GROUPS;
  const matches = (text: string) => {
    const hay = text.toLowerCase();
    return terms.every((t) => hay.includes(t));
  };
  const out: HelpGroup[] = [];
  for (const group of HELP_GROUPS) {
    if (matches(group.title)) {
      out.push(group);
      continue;
    }
    const items = group.items.filter((item) =>
      matches(`${item.title} ${item.body} ${item.keys ?? ""}`),
    );
    if (items.length > 0) out.push({ ...group, items });
  }
  return out;
}

export function countHelpItems(groups: HelpGroup[]): number {
  return groups.reduce((n, g) => n + g.items.length, 0);
}
