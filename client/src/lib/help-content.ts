// Help content as data (v1.6.20, slimmed v1.6.26): grouped by
// feature, one item per function — title + ONE short sentence
// + optional keys. HelpDialog renders this; search filters it.
// Slimming rule: a body says where it is and what it does,
// nothing else — detail lives in the feature itself. New
// feature = one item, body under 90 chars (test-guarded).
// Stored tuple-compacted ([id, title, [[title, body, keys?]]])
// so the single first-paint bundle does not pay for repeated
// object keys on a low-frequency catalogue; HELP_GROUPS below
// restores the typed shape every consumer already uses.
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

type HelpTuple = [string, string, [string, string, string?][]];

const HELP_TUPLES: HelpTuple[] = [
  ["start", "快速上手", [
    ["界面布局", "顶栏项目与导出，左栏工具，右下 AI 对话。"],
    ["选中卡片", "选中只出描边和图标栏，不弹窗。"],
    ["资产栏", "资产栏按分组看卡，点定位、眼睛隐藏。"],
    ["画布操作", "框选、平移、缩放、双击建卡、右键菜单。", "H 抓手 · 0 适应全部"],
    ["与 AI 对话", "选中图作引用，模板填入，新图落回画布。"],
    ["AI 模型", "对话里配自己的模型，失败回落内置。"],
    ["中英文切换", "顶栏「…」→ 语言，全站切换并记住。"],
    ["手机手势", "双指缩放、单指平移、长按出菜单，拖卡到边缘自动滚动。"],
  ]],
  ["cards", "卡片与连线", [
    ["人物资产", "写清外貌服装，生成提示词和定妆图。"],
    ["镜头与连线", "人物连镜头，复制自动拼入出场人物。"],
    ["主体", "主体挂参考图，锁定只是防改，镜头点选引用。"],
    ["图形与文字", "左栏建形状；T 加文字，双击编辑。", "T 文字工具"],
    ["音频", "上传音频连镜头，导出带音频信息。"],
    ["Lottie 动画", "导入 .json 播放，调速度循环并导出。"],
    ["批注", "意见连到卡上，标待处理/已解决。"],
    ["IP-Adapter / InstantID", "导出 ComfyUI 生效，画布内生成不走这两个节点。"],
  ]],
  ["layers", "图层、分组与资产", [
    ["卡内图层", "分层显隐锁定排序，导出自动合并。"],
    ["卡片层级", "图层面板管卡片叠放与锁定。"],
    ["分组框", "框组整组拖动导出；编组整组选中。", "F 框成一组"],
    ["标签、收藏与置顶", "属性打标签；收藏置顶在顶栏更多。"],
    ["智能清理", "按类型标签筛选，清理建议不自动删。"],
    ["跨项目资产库", "全部资产跨项目搜，放入画布复用。"],
    ["书签与小地图", "保存视角一键跳回，小地图跳转。"],
  ]],
  ["generate", "生成与图片", [
    ["卡片上直接生成", "点生成写表情动作，新图落成卡。"],
    ["参考图与一致性", "参考图转文字描述，出图模型不直接收图、不能锁脸。"],
    ["批量导入", "文件拖进画布，单批最多 60 个。"],
    ["生成历史与多版本", "历史对比挑优；多版本出 4/9 版。"],
    ["批量生成与队列", "框选批量出图，失败自动重试。"],
    ["模板、收藏与预设", "套预设、{{变量}} 模板、收藏要求。"],
    ["多角度与图片精修", "多角度填槽；精修反推切分拆层。"],
    ["图片编辑与标注", "裁剪加字涂抹圈注，写回或存新卡。"],
    ["抠图与超清", "剪刀抠透明图，去白边脚下阴影；超清 2 倍。"],
    ["批量压缩与水印", "整批水印/压缩打包，原图不动。"],
  ]],
  ["timeline", "时间线与视频", [
    ["时间线页签", "镜头/字幕/流畅/导出分段，轨道固定底部。"],
    ["时间线四轨", "视频/字幕/音频/画中画轨对齐调序预览。"],
    ["图文成片", "文案拆镜头，台词时长对齐。"],
    ["关键帧与台词", "生成关键帧写描述，台词定时长拆字幕。"],
    ["属性关键帧", "流畅页签打点：位置缩放旋转透明度蒙版，贝塞尔缓动。"],
    ["速度曲线", "速度关键帧慢-快-慢，过渡至少 10 帧。"],
    ["画中画与蒙版", "默认叠化+缩放、圆形扩散羽化；线性擦除可选（有翻页感）。"],
    ["补帧与掉帧质检", "补帧/运动模糊开关，掉帧质检一键修复。"],
    ["图片动画", "选预设导出动图，多选打包表情包。"],
    ["视频分镜", "填镜头字段，按模型拼词并质检。"],
    ["首尾帧与视频包", "挂首尾帧，导出视频包 ZIP。"],
    ["图生视频", "时间线图生视频，自己的视频模型逐镜带定妆图生成。"],
  ]],
  ["ui", "UI 设计（App / Web 界面）", [
    ["建画板与 AI 生成", "建画板或 AI 出界面，双击编辑。"],
    ["编辑器", "组件库拖拽，右改属性令牌品评。", "Ctrl+Z 撤销 · Ctrl+D 复制"],
    ["状态、变体与原型", "切状态做变体，设跳转原型预览。"],
    ["安全区与触控", "安全区与 44pt 触控检查。"],
    ["导出代码", "导出代码与令牌，只导选中画板。"],
  ]],
  ["search", "搜索、快捷键与批量", [
    ["全局搜索", "全字段搜索，点结果飞过去。", "Ctrl+K 打开 · 回车打开"],
    ["搜索语法", "多词 #标签 -排除 type:镜头。"],
    ["命令面板", "Ctrl+K 输入 > 看命令。", "Ctrl+K 后输入 >"],
    ["快捷键总览", "快捷键面板改绑与调网格背景。", "Ctrl+Z 撤销 · Ctrl+D 复制 · ? 面板"],
    ["批量操作", "框选批量出图导出对齐改名。"],
    ["参考线", "右键锁参考线，拖卡吸附。"],
  ]],
  ["project", "项目、模板与视图", [
    ["项目与一句话建项目", "切换改名；新建可模板或 AI 建。"],
    ["卡片模板", "存模板，跨项目一键放出。"],
    ["看板、日历与甘特", "更多里切看板日历甘特。"],
    ["版本历史", "快照对比，恢复前自动备份。"],
    ["只读预览与演示", "只读看图加批注；演示逐张走卡。"],
  ]],
  ["export", "导出与导入", [
    ["常用导出", "资产包备份，PNG 整图，代码包导选中。"],
    ["更多格式", "低频格式收在更多格式。"],
    ["剪辑 EDL", "更多格式里导出，导入剪辑软件对齐镜头。"],
    ["剪辑 FCPXML", "更多格式导出，FCP/Resolve 对齐镜头。"],
    ["剪辑 OTIO", "更多格式导出，Resolve/Premiere 对齐镜头。"],
    ["剪辑 FCP7 XML", "更多格式导出，Premiere/Resolve 对齐镜头。"],
    ["项目数据", "JSON 备份恢复，图片另传。"],
    ["导出命名", "时间线导出页签设置里换规则并预览。"],
  ]],
  ["data", "数据、安全与性能", [
    ["反馈与防误操作", "状态提示，失败重试，删除可撤销。"],
    ["回收站与操作记录", "回收站可恢复，记录看改动。"],
    ["自动备份", "按间隔自动下载资产包。"],
    ["离线与同步", "断网排队恢复同步，不互相覆盖。"],
    ["视口增量同步", "平移后只同步视口，撤销/导入仍整板。"],
    ["智能整理", "智能排版，查重合并不断线。"],
    ["运行状态与性能", "看状态与性能剖析建议。"],
  ]],
];

export const HELP_GROUPS: HelpGroup[] = HELP_TUPLES.map(([id, title, items]) => ({
  id,
  title,
  items: items.map(([itemTitle, body, keys]) =>
    keys ? { title: itemTitle, body, keys } : { title: itemTitle, body },
  ),
}));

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
