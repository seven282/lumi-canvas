// Card-kind registry: label, icon, default size/colour/title and the
// property-form fields for every card kind. Single source used by the
// toolbar, asset list, inspector, search and exports (docs/COMPONENTS.md).
import type { ReactNode } from "react";
import {
AudioLines, CirclePlay, Clapperboard, FileText, Fingerprint,
Frame, ImagePlus, LayoutDashboard, MessageSquarePlus, PersonStanding,
Shapes, StickyNote, Type,
} from "lucide-react";
import { VIDEO_MODELS } from "./video";
import type { FieldDef, Kind } from "./types";
import { ADAPTER_KIND_META } from "./kind-meta-adapter";
import { CONTENT_INK, CONTENT_SHAPE_FILL } from "./tokens";

export interface KindMetaEntry {
label: string;
icon: ReactNode;
w: number;
h: number;
color: string;
defaultTitle: string;
defaultData?: Record<string, string>;
fields: FieldDef[];
}

export const KIND_META: Record<Kind, KindMetaEntry> = {
text: {
label: "文字",
icon: <Type size={15} />,
w: 340,
h: 64,
color: "blue",
defaultTitle: "文字",
defaultData: {
text: "",
preset: "title",
fontSize: "40",
bold: "1",
color: "",
align: "left",
bg: "",
stroke: "",
},
fields: [
{ key: "text", label: "文字内容", placeholder: "输入文字，支持换行", rows: 3},
],
},
character: {
label: "人物",
icon: <PersonStanding size={15} />,
w: 272,
h: 392,
color: "orange",
defaultTitle: "新人物",
fields: [
{ key: "role", label: "定位", placeholder: "如：女主角 / 反派 / 吉祥物"},
{
key: "category",
label: "资产分类",
placeholder: "",
type: "select",
options: ["人物", "吉祥物", "配角", "群演"].map((v) => ({ value: v, label: v })),
hint: "资产库里按这个分类找；跨项目都能调用。",
},
{
key: "appearance",
label: "外貌",
placeholder: "年龄感、发型发色、面部特征、体型…越具体越能保持一致",
rows: 3,
},
{
key: "outfit",
label: "服装与标志物",
placeholder: "常驻服装、配饰、标志性道具（每集都出现的那件）",
rows: 2,
},
{ key: "vibe", label: "气质与性格", placeholder: "如：冷静克制，笑起来有酒窝", rows: 2},
{ key: "lines", label: "标志台词", placeholder: "口头禅 / 标志性台词，AI 助手想的台词可写回这里", rows: 2},
{ key: "style", label: "画面风格", placeholder: "如：写实电影感 / 日系动漫 / 3D 皮克斯风"},
{
key: "prompt",
label: "英文一致性提示词",
placeholder: "生成视频时粘贴这一段，帮助保持同一个人（不能锁脸）",
rows: 4,
},
{
key: "negative",
label: "负面提示词",
placeholder: "如：deformed hands, extra fingers, changing outfit, watermark",
rows: 2,
},
{
key: "consistency",
label: "一致性备注",
placeholder: "种子 seed、参考图编号、常用模型与参数…",
rows: 2,
},
],
},
image: {
label: "参考图",
icon: <ImagePlus size={15} />,
w: 264,
h: 330,
color: "violet",
defaultTitle: "参考图",
fields: [
{ key: "caption", label: "说明", placeholder: "一句话：这张图参考什么，脸 / 服装 / 场景氛围…", rows: 2},
{
key: "category",
label: "素材分类",
placeholder: "",
type: "select",
options: ["参考图", "背景", "道具", "场景", "表情", "服装", "首尾帧", "其他"].map((v) => ({ value: v, label: v })),
hint: "资产库里按背景 / 道具 / 场景等分类管理，跨项目拖入复用。",
},
{ key: "prompt", label: "提示词", placeholder: "这张图的提示词，AI 生成和复现同款都用这一段", rows: 3},
{
key: "frameRole",
label: "用途（首尾帧/参考）",
placeholder: "",
type: "select",
options: [
{ value: "", label: "未定" },
...["首帧", "尾帧", "角色参考", "场景参考", "风格参考", "道具参考"].map((v) => ({ value: v, label: v })),
],
hint: "首帧定起点、尾帧定收束；参考图转文字描述再出图。",
},
{ key: "anchor", label: "一致性锚点（冻结描述）", placeholder: "一句冻结描述：长相/服装/标志物。每镜逐字复用，别改写", rows: 2},
{ key: "frameLink", label: "首尾帧衔接提示", placeholder: "从什么状态动到什么状态、视线朝哪；检查器里可一键生成草稿", rows: 2},
],
},
prompt: {
label: "提示词",
icon: <FileText size={15} />,
w: 280,
h: 250,
color: "blue",
defaultTitle: "提示词",
fields: [
{ key: "prompt", label: "提示词", placeholder: "可复用的画面 / 风格 / 运镜提示词", rows: 5},
{ key: "negative", label: "负面提示词", placeholder: "不想出现的元素", rows: 2},
{ key: "params", label: "参数", placeholder: "如：16:9 · 5s · 模型名 · seed 42"},
{
key: "category",
label: "素材分类",
placeholder: "",
type: "select",
options: ["提示词", "风格", "运镜", "负面词"].map((v) => ({ value: v, label: v })),
},
],
},
shot: {
label: "镜头",
icon: <Clapperboard size={15} />,
w: 288,
h: 330,
color: "lime",
defaultTitle: "镜头 01",
fields: [
{ key: "seq", label: "镜号（分镜顺序）", placeholder: "如：1；整理菜单可一键按位置编号", type: "number", min: 1, step: 1 },
{
key: "shotSize",
label: "景别",
placeholder: "",
type: "select",
options: [
{ value: "", label: "未定" },
...["远景", "全景", "中景", "近景", "特写", "大特写"].map((v) => ({ value: v, label: v })),
],
},
{ key: "scene", label: "场景", placeholder: "地点、时间、氛围", rows: 2},
{ key: "action", label: "动作与表演", placeholder: "人物在这一镜里做什么、什么表情", rows: 3},
{ key: "dialogue", label: "台词", placeholder: "这一镜的台词（没有可留空）", rows: 2},
{ key: "dialogueEn", label: "英文字幕（翻译预留）", placeholder: "台词的英文翻译，填了导出字幕自动双语（中文在上、英文在下）", rows: 2},
{ key: "camera", label: "运镜", placeholder: "如：缓慢推近 / 跟拍 / 固定机位 / 环绕（一镜一个运动）"},
{
key: "angle",
label: "机位角度",
placeholder: "",
type: "select",
options: [
{ value: "", label: "未定" },
...["平视", "俯拍", "仰拍", "过肩", "主观视角", "鸟瞰"].map((v) => ({ value: v, label: v })),
],
},
{ key: "lighting", label: "光线", placeholder: "如：黄昏侧光，暖色；雨夜冷色街灯，湿地面反光"},
{
key: "lens",
label: "焦段",
placeholder: "",
type: "select",
options: [
{ value: "", label: "未定" },
...["广角 24mm", "35mm", "50mm", "85mm 人像", "长焦压缩"].map((v) => ({ value: v, label: v })),
],
},
{ key: "beats", label: "节拍（按秒分段）", placeholder: "如：0-2s 推门，2-4s 回头，4-5s 定格微笑", rows: 2},
{ key: "duration", label: "时长", placeholder: "如：5 秒 / 1分30秒 / 1:30"},
{
key: "screenDir",
label: "运动方向（接缝连续性）",
placeholder: "",
type: "select",
options: [
{ value: "", label: "未定" },
...["左→右", "右→左", "朝镜头", "远离镜头", "静止"].map((v) => ({ value: v, label: v })),
],
hint: "相邻镜头方向翻转会跳轴，质检清单会提醒。",
},
{
key: "model",
label: "目标模型",
placeholder: "",
type: "select",
options: VIDEO_MODELS.map((m) => ({ value: m.key, label: m.label })),
hint: "复制/导出提示词时按这个模型的格式打包。",
},
{ key: "sound", label: "音效 / 配乐", placeholder: "如：雨声渐强，钢琴单音；台词后留 1 秒静默" },
{
key: "trans",
label: "转场（到下一镜）",
placeholder: "",
type: "select",
options: [
{ value: "", label: "硬切（默认）" },
...["叠化", "淡入淡出", "闪白", "匹配剪辑", "甩镜", "遮挡转场"].map((v) => ({ value: v, label: v })),
],
},
{
key: "prompt",
label: "镜头提示词（英文）",
placeholder: "留空时复制时会用上面字段自动拼；也可以自己写英文版",
rows: 3,
},
{ key: "negative", label: "负面提示词", placeholder: "如：变形的手、多余人物、字幕、水印", rows: 2 },
{
key: "qcVerdict",
label: "质检结论",
placeholder: "",
type: "select",
options: ["未检", "通过", "需修复", "废弃"].map((v) => ({ value: v, label: v })),
hint: "看完生成片段再下结论；需修复时只改一个变量再生成。",
},
{ key: "qcNote", label: "质检备注", placeholder: "如：尾 2 秒脸漂移，下一版只改负面词", rows: 2},
],
},
note: {
label: "便签",
icon: <StickyNote size={15} />,
w: 240,
h: 190,
color: "sand",
defaultTitle: "便签",
fields: [
{ key: "text", label: "内容", placeholder: "想法、待办、灵感…", rows: 6},
],
},
...ADAPTER_KIND_META,
comment: {
label: "批注",
icon: <MessageSquarePlus size={15} />,
w: 252,
h: 200,
color: "rose",
defaultTitle: "批注",
defaultData: { status: "open" },
fields: [
{ key: "text", label: "批注内容", placeholder: "修改意见、待确认的问题…", rows: 4},
{
key: "status",
label: "状态",
placeholder: "",
type: "select",
options: [
{ value: "open", label: "待处理" },
{ value: "done", label: "已解决" },
],
},
{ key: "author", label: "署名（可选）", placeholder: "如：导演 / 自己" },
],
},
shape: {
label: "图形",
icon: <Shapes size={15} />,
w: 240,
h: 160,
color: "blue",
defaultTitle: "图形",
defaultData: {
shapeType: "rect",
fill: CONTENT_SHAPE_FILL,
stroke: CONTENT_INK,
strokeWidth: "2",
radius: "16",
opacity: "1",
rotation: "0",
label: "",
},
fields: [
{ key: "label", label: "图形内文字", placeholder: "如：重点 / 区域 A（可留空）", rows: 2},
],
},
audio: {
label: "音频",
icon: <AudioLines size={15} />,
w: 300,
h: 190,
color: "teal",
defaultTitle: "音频",
defaultData: { category: "配音" },
fields: [
{
key: "category",
label: "音频分类",
placeholder: "",
type: "select",
options: ["配音", "音效", "配乐", "环境声", "其他"].map((v) => ({ value: v, label: v })),
},
{ key: "note", label: "说明", placeholder: "如：第 3 镜台词 / 雨声渐强 / 片尾钢琴", rows: 2},
{ key: "transcript", label: "台词文本", placeholder: "配音对应的台词（可留空）", rows: 2},
{ key: "speaker", label: "说话人 / 音色", placeholder: "如：小鹿音色（全片锁定，别中途换）"},
{ key: "startAt", label: "开始偏移（秒）", placeholder: "如：1（相对镜头开始晚 1 秒进）", type: "number", min: 0, step: 0.1},
{ key: "volume", label: "音量 dB", placeholder: "如：-6（对白 0，配乐约 -18 起步）", type: "number", min: -60, max: 12, step: 1},
{ key: "fade", label: "淡入淡出", placeholder: "如：淡入 0.5s，淡出 1s"},
{ key: "beatPoint", label: "节拍点", placeholder: "如：鼓点落在回头那一帧"},
],
},
subject: {
label: "主体",
icon: <Fingerprint size={15} />,
w: 288,
h: 420,
color: "orange",
defaultTitle: "新主体",
fields: [
{ key: "role", label: "定位", placeholder: "如：主角小鹿 / 产品主体 / 吉祥物"},
{ key: "alias", label: "@名（对话里 @引用）", placeholder: "如：lumi（对话里输入 @lumi 引用）"},
{ key: "voice", label: "音色", placeholder: "如：软糯童声，语速慢（全片锁定）"},
{
key: "category",
label: "资产分类",
placeholder: "",
type: "select",
options: ["主体", "人物", "吉祥物", "产品", "配角"].map((v) => ({ value: v, label: v })),
},
{ key: "appearance", label: "外观", placeholder: "长相、比例、颜色、标志特征…越具体越能保持一致", rows: 3},
{ key: "outfit", label: "服装与标志物", placeholder: "常驻服装、配饰、标志性道具", rows: 2},
{ key: "vibe", label: "气质与性格", placeholder: "如：治愈软乎乎，被惹毛就耷拉眼", rows: 2},
{ key: "prompt", label: "英文一致性提示词", placeholder: "生成时自动拼进提示词，帮助保持同一主体（不能锁脸）", rows: 4},
{ key: "negative", label: "负面提示词", placeholder: "如：changing outfit, extra limbs, watermark", rows: 2},
{ key: "consistency", label: "一致性备注", placeholder: "比例规则、种子 seed、参考图编号、常用模型…", rows: 2},
],
},
ui: {
label: "UI 设计",
icon: <LayoutDashboard size={15} />,
w: 390,
h: 844,
color: "indigo",
defaultTitle: "UI 设计",
fields: [
{ key: "note", label: "设计说明", placeholder: "这个界面给谁用、解决什么问题…", rows: 2 },
],
},
lottie: {
label: "Lottie 动画",
icon: <CirclePlay size={15} />,
w: 280,
h: 300,
color: "rose",
defaultTitle: "Lottie 动画",
defaultData: { lottieSpeed: "1", lottieLoop: "loop" },
fields: [
{ key: "note", label: "说明", placeholder: "一句话：这个动画用在哪，如 加载动画 / 点赞动效 / 空状态", rows: 2 },
{
key: "category",
label: "素材分类",
placeholder: "",
type: "select",
options: ["加载", "空状态", "成功反馈", "图标动效", "表情", "其他"].map((v) => ({ value: v, label: v })),
hint: "资产库里按这个分类找；速度与循环在属性面板的 Lottie 区调。",
},
],
},
frame: {
label: "分组框",
icon: <Frame size={15} />,
w: 760,
h: 560,
color: "blue",
defaultTitle: "新分组",
fields: [
{ key: "note", label: "分组说明", placeholder: "这一组是什么：如 第一季定稿 / 表情包", rows: 2},
],
},
};

