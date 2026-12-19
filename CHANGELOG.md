# 变更记录

本项目遵循语义化版本。每次优化同步更新 `VERSION`、`package.json`、
画布内 `APP_VERSION` 与本文件，并打 `vX.Y.Z` tag 发 Release。

## [1.2.7] - 2026-12-19

### 功能优化（按方案）
- 画布：快捷键自定义（? 面板里点按键改绑 V/H/T/F/+/-/0
  工具键，冲突会说明占用者，组合键固定防浏览器冲突，
  改绑存本机、立即生效，可恢复默认）；画布网格密度
  （关闭/稀疏/标准/细密，快捷键面板与 Ctrl+K 命令都能调，
  存本机）。
- 生成：参考图权重与风格强度滑杆（生成面板折叠区，
  默认 70/50 不加额外要求，偏离默认才把强度写进提示词
  语言；权重只在带参考图时生效；参数预设一并保存两项，
  旧预设照常加载）。
- 资产：按颜色筛选（搜索 `颜色:玫红` / `color:蓝` 与
  类型/标签语法可组合，全局搜索、卡片列表、资产库共用；
  资产列表筛选区加颜色色点）；格式转换（图片导出可选
  PNG/JPEG/WebP 与压缩质量，JPEG 垫白底并明示无透明，
  设备不支持 WebP 编码时如实改存并提示）。
- UI 设计：栅格系统（断点栏切 4/8/12 列栅格叠加预览，
  显示未对齐元素数，一键吸附到栅格、锁定/隐藏不动）；
  组件文档导出（导出页签新增 Markdown 交接文档：令牌、
  字阶、按类型分组的组件清单与注释）。
- 视频：字幕翻译预留（镜头新增「英文字幕」字段，填了
  导出 SRT/ASS 自动双语、中文在上英文在下，提示带
  翻译覆盖数）；镜头编号规则（整理菜单选 01/S01/10 步进/
  SC010 等预设再编号，标签进分镜表与剪辑清单导出）。

### 工程组件化
- 最大面板继续拆：快捷键面板从 TailOverlays 拆
  `chrome/ShortcutPanel`、水印+格式从 PngExportDialog 拆
  `panels/PngExportExtras`、UI 导出页签拆
  `panels/UiExportTab`、强度滑杆独立
  `panels/GenerateStrength`，新模块全部进 lint 行数棘轮。
- 样式分层检查进护栏（check-tokens 扩展）：index.css
  导入顺序、tokens.css 无类选择器、base.css 无 keyframes、
  motion.css 动画只许 transform/opacity/box-shadow。
- 新纯逻辑归档 lib（shortcuts / gen-strength /
  image-format / shot-numbering / ui-grid / ui-docs），
  测试补齐边缘（冲突改绑、未知颜色降级、旧预设兼容、
  栅格吸附锁定不动、双语字幕第二行）。

### 检查位置
- 按 ? 改绑抓手键再按新键；Ctrl+K 搜「颜色:玫红」；
  生成面板拉权重滑杆看折叠标题；图片导出切 JPEG/WebP；
  UI 编辑器开 12 列栅格吸附并导出组件文档；镜头填英文
  字幕后导出 SRT。手机与 Windows 待实机确认。

## [1.2.6] - 2026-12-19

### 自动进化轮：搜索类型过滤
- 搜索新增 `type:` / `类型:` 过滤（如 `type:shot`、
  `类型:镜头`、`类型:人物`、`类型:提示词`、`类型:音频`、
  `类型:文本`、`类型:图形`、`类型:主体`），按画布现有
  15 种卡片 kind 与中文名/别名映射；多个类型取并集。
- 全局搜索（Ctrl+K）、卡片列表、资产库共用
  `lib/search-index` 同一套解析，与多关键词、`#标签`、
  `-排除`、引号短语可组合（如 `类型:镜头 #夜景 -"特写"`）。
- 未知类型（如 `type:不存在`）降级为普通关键词，不报错、
  不清空；空值 `type:` 忽略。帮助文案一处说明新语法，
  不新增入口/弹窗。
- 安全测试：未知类型、空值、超长输入、正则特殊字符
  不注入不抛错、与标签/排除/短语组合、词数上限。

### 检查位置
- Ctrl+K 搜 `类型:镜头` 只看镜头卡，搜
  `类型:镜头 #夜景` 组合过滤，搜 `type:不存在` 不报错；
  资产管理卡片列表与资产库同样搜一遍。手机与 Windows
  待实机确认。

## [1.2.5] - 2026-12-19

### 功能优化（按方案）
- 画布：批量重命名增强（后缀、编号步长/位数、原名加编号，
  查找替换保留，实时预览）；卡片颜色标记（多选「更多」里
  选色批量打标，色点显示在卡片标题前，服务端批量更新
  新增颜色字段并校验枚举）；尺寸批量调整（等比缩放/
  统一宽/统一高/与第一张同尺寸，预览新尺寸）。
- 生成：提示词模板变量（补充要求里写 `{{变量}}` 或
  `{{变量:默认值}}`，面板逐个填、缺填拦截，模板进历史
  复用）；构图预设（特写/全身/三分法/居中/低角度/俯拍/
  过肩/大远景，与风格预设同规则可叠加）。
- 资产：水印预览（PNG 导出里写水印文字、选位置含平铺、
  调不透明度，图上实时预览，下载时烧录、存为新卡不带）。
- UI 设计：组件注释（属性面板写交接说明，图层列表标
  「注」，导出 HTML/React 带注释、design.json 带 note）；
  设计走查清单（走查页签：触控目标/对比度/空文字/溢出/
  注释覆盖自动检查 + 层级/间距/状态/暗色/断点/文案
  手动勾选，进度条，勾选存进画板）。
- 视频：分镜批量导出（时间线一键 ZIP：分镜说明含配乐
  建议、分镜表 CSV、逐镜提示词包、已有分镜图按镜号
  打包）；配乐建议（按镜头情绪词与平均镜长给风格/
  BPM/乐器，一键写入还没填音效/配乐的镜头）。

### 工程组件化
- NodeCard 按类型再拆：标题标签+色点拆 `cards/CardLabel`、
  连线端口拆 `cards/CardPorts`（470→413 行，护栏收紧
  到 470）；生成面板模板/预设拆 `GenerateExtras`，
  走查面板拆 `UiChecklist`。
- 服务端按域再细：书签动作从 `library.ts`（506→402 行）
  拆到 `actions/bookmarks.ts`，入口合并，护栏同步。
- 工具函数归档：批量编辑进 `lib/batch-edit`（core 转发
  导出，旧导入不变）、模板/构图 `lib/prompt-template`、
  水印 `lib/watermark`、走查 `lib/ui-checklist`、
  配乐/分镜包 `lib/music-suggest`，各带 lint 棘轮。

### 检查位置
- 框选多张卡，多选条「更多」里依次看批量重命名（切
  原名加编号、改步长位数）、颜色标记（选色后看标题前
  色点）、尺寸批量调整（预览尺寸）。生成面板点插入
  模板变量、填变量生成，展开构图预设点选。图片卡导出
  PNG 展开水印预览写字看图上效果再下载。UI 编辑器选
  元素写组件注释、切走查页签勾手动项。打开时间线看
  配乐建议并写入空缺镜，点分镜批量导出看 ZIP 内容。
  手机与 Windows 待实机确认。

## [1.2.4] - 2026-12-19

### 功能优化（按方案）
- 画布：迷你地图点击跳转（几何抽到 `lib/minimap.ts`，
  点击/拖动跳到对应位置，新增方向键步进半屏）；画布书签
  命名（书签菜单内联改名，新增 `renameBookmark` 动作，
  改名记活动日志）。
- 生成：风格预设库（写实/动漫/水彩/3D 黏土/国风/像素/
  扁平/电影感八种，点选加到补充要求、换选自动替换、
  再点移除）；批量变体（多选「更多」里一键每张生成
  两版，构图/光线/表情/背景轮换，进同一生成队列）。
- 资产：重复检测升级（近似图也报，每组标注同一文件/
  同一张图/近似图与相似度，近似组提示合并前确认）；
  版本对比（重复组内保留卡与其余卡逐字段对比，
  合并前看清差异）。
- UI 设计：图标库（32 个图标按导航/常用/媒体/文件/
  生活/数据分组，点选插入、选中图标时点选替换）；
  间距标尺（属性面板报距画板与邻居的间距、是否对齐
  主题阶梯，一键吸附）。
- 视频：镜头节奏分析（时间线报平均/中位/最长最短镜
  与节奏结论）；导出预检（导出菜单顶部报镜头缺画面/
  时长、主体缺定稿图、空提示词，通过时明示）。

### 工程组件化
- `UiDesign.tsx` 1165→993 行（AI 生成对话框与原型
  预览拆到 `UiGenerate.tsx`）；`Inspector.tsx`
  570→513 行（字段行拆到 `inspector/FieldRow.tsx`）；
  lib 不再反向依赖组件（parseDesign 等直指 lib）。
- 常量集中：上限/阈值统一进 `lib/constants.ts`，
  原模块转发导出；新功能纯逻辑各归其位
  （`minimap`/`style-presets`/`asset-compare`/
  `ui-glyphs`/`video-rhythm`），护栏棘轮同步收紧
  （UiDesign ≤1050、Inspector ≤560）。

### 检查位置
- 打开小地图点任意位置看视角跳过去，聚焦小地图按
  方向键步进；书签菜单点铅笔改名回车保存。生成面板
  展开风格预设库点选看补充要求变化；框选多张卡在
  多选条「更多」点批量变体看队列。顶栏更多里检测
  重复图片，看分组标签/相似度与版本对比行。UI
  编辑器左侧图标库插入图标、选中元素看间距标尺。
  打开时间线看节奏分析，打开导出菜单看预检行。
  手机与 Windows 待实机确认。

## [1.2.3] - 2026-12-19

### 功能优化（按方案）
- 画布：编组（多选条「更多」里编组/解组，点任意成员整组
  选中、一起拖动，与几何分组框互不干扰）；参考线锁定
  （右键卡片把四边钉成青色虚线参考线，拖卡优先吸附，
  按项目存本机，右键空白清除）。
- 生成：种子复用（生成面板种子输入/随机/复用上次，种子
  写入提示词并记在卡片上，提示词包与 ComfyUI 导出带上）；
  参数预设保存（要求+方向+种子+参考图开关一键保存、
  一键套用、删除，存本机最多 12 个）。
- 资产：收藏夹（多选加入命名收藏夹并自动收藏，资产栏
  按收藏夹筛选）；批量导出（资产栏筛选区一键把当前列表
  ——收藏夹/收藏/任意筛选结果——导出 Markdown）。
- UI 设计：暗色模式预览（断点预览旁开关，只换渲染令牌
  不改保存主题，写死颜色不跟随正好暴露）；字体层级检查
  （规范检查新增：没有标题层级、相邻字号只差 1pt 都报，
  逐条一键修复）。
- 视频：配音对齐（镜头质检里连了配音就报对齐/过长/留白
  与差值）；镜头时长建议（按配音时长优先、台词估算兜底
  给整秒建议，一键应用到镜头）。

### 工程组件化
- 最大文件继续拆：`AiPanels.tsx` 1189→666 行（AI 对话
  拆到 `AiChatComposer.tsx`）；`UiDesign.tsx` 1372→1165 行
  （元素渲染与画板预览拆到 `UiPreview.tsx`，旧导入经
  转发不变）。
- hooks 按域归档：`docs/COMPONENTS.md` 新增 hooks 域索引
  （画布交互/数据与可靠性/卡片操作/生成与媒体/面板渲染），
  新 hook 先归域再落文件。
- 类型定义集中：`SnapGuides`/`SnapMeasure`/
  `BatchDialogMode`/`GenOrientation` 统一进 `lib/types.ts`，
  删除三处内联重复的吸附线类型；新功能纯逻辑各归其位
  （`canvas-groups`/`generation-presets`/`collections`/
  `voice-align`/`ui-font`），护栏棘轮同步收紧。

### 检查位置
- 框选多张卡在多选条「更多」编组，点其中一张看整组
  选中、拖动整组走；右键一张卡锁定参考线，拖另一张卡
  看是否吸到青色虚线。生成面板展开「种子与参数预设」
  填种子生成、保存预设后改要求再套用。资产栏筛选开
  收藏夹看列表，点批量导出看下载的 Markdown。UI 编辑器
  开暗色预览看画板变暗、关掉恢复；把标题改成正文字号
  跑规范检查看字体层级。镜头卡连配音音频，属性面板
  镜头质检看配音对齐与建议时长。手机与 Windows 待实机确认。

## [1.2.2] - 2026-12-19

### 功能优化（按方案）
- 画布：连线自动避让（两端之间有卡挡路时连线绕到卡的上方
  或下方，标签和插入按钮跟着绕，PNG 导出同一套绕法）；
  框选统计（多选条直接报已选张数与类型构成，悬停看有图/
  收藏/范围尺寸）。
- 生成：提示词历史（生成过的补充要求记在本机，生成面板
  一键复用，最多 12 条）；负向词库（通用/人物/画面三组
  点选写入卡片负面提示词，提示词包、ComfyUI 工作流与
  视频提示词导出都带上，锁定卡不可改）。
- 资产：使用次数排序（连线 + 被引用为资产槽/首尾帧的
  次数，常用在前，行内报次数）与最近使用排序（按最近
  编辑时间，行内报日期），都在资产栏筛选里开关。
- UI 设计：组件间距检查（规范检查新增：相邻组件间距
  小于 8pt、同列间距不一致都报，逐条一键修复，系统
  标签栏区豁免）；无障碍对比度报告（主题区六组令牌
  配对逐组报对比度与 WCAG AA 是否达标）。
- 视频：转场预设（硬切/淡入淡出/叠化/推镜/拉镜/闪白/
  黑场/匹配剪辑，时间线选中镜头点选，剪辑清单带转场）；
  音频波形进时间线音频轨（连了带波形的音频卡直接显示
  波形条）。

### 工程组件化
- `lib/core.ts` 1373→884 行：基础原语拆到
  `lib/primitives.ts`，卡内图层/图形/文字样式拆到
  `lib/card-layers.ts`（core 转发导出，现有导入不变）；
  `lib/ui-design.ts` 1251→807 行，规范检查与一键修复拆到
  `lib/ui-critique.ts`（导入方直指新模块，无循环依赖）。
- 弹窗统一基类：`components/ui/Dialog.tsx` 新增
  DialogPanel（尺寸/滚动/列布局/安全区统一）与
  DialogHeader（标题/副标题/关闭），全部 11 个弹窗迁移，
  不再各写一份 glass-panel 外壳。
- 新功能纯逻辑各归其位：`lib/edge-routing.ts`、
  `lib/selection-stats.ts`、`lib/prompt-history.ts`，
  资产排序进 `lib/smart-assets.ts`，转场/波形进
  `lib/timeline-keyframes.ts`；护栏棘轮收紧（core ≤950、
  ui-design ≤850，新增六个模块上限）；补回
  `package.json` 缺失的 version 字段，版本一致性检查
  恢复通过。

### 检查位置
- 在两张连线卡之间放一张卡，看连线是否绕开、标签是否
  落在空处；框选多张卡看多选条统计。生成面板输一句
  要求生成后重开看历史，展开负向词库点选后看属性面板
  负面提示词。资产栏筛选开「常用优先 / 最近使用」看
  顺序。UI 编辑器把两个组件贴到 4pt 间距跑规范检查，
  主题区看对比度报告。时间线选镜头点转场预设，音频轨
  看波形。手机与 Windows 待实机确认。

## [1.2.1] - 2026-12-19

版本号规则：从末位加起、满 10 进 1（1.2.0 → 1.2.1 → … →
1.2.9 → 1.3.0）。

### 功能优化（按方案）
- 画布：智能分布（多选对齐菜单新增，认出所选卡片已有的
  行/列，每行等距打包、顶对齐，不拍成一排）；吸附间距
  记忆（拖拽吸中的间距记下来，中位数成为优先吸附候选，
  横排/竖排/智能分布也用这个间距，存本机）。
- 生成：批量队列优先级（置顶 → 收藏 → 人物/主体先于
  镜头，队列里带「置顶优先/收藏优先」标记）；失败自动
  换路子提示（每类失败除下一步外再给一条换说法/减张数/
  换画幅的兜底建议，队列明细里直接看）。
- 资产：智能分组（资产栏筛选里开关，收藏在前、按共享
  智能标签分组、其余归「其他」，不重复列）；批量打标签
  弹窗新增智能建议（半数以上所选卡共享的标签一键加入）。
- UI 设计：组件变体一键套用到全部同类元素（选中元素
  套上变体后出现，锁定元素不动）；断点导出（断点预览
  选中手机/平板/桌面后「导出此断点」，按该宽度缩放适配
  导出 HTML，不改保存的画板）。
- 视频：关键帧缓动（线性/缓入/缓出/缓入缓出，存镜头卡，
  剪辑清单带缓动与每个关键帧时间码）；字幕批量字号
  （小字/标准/大字/特大一键应用全部镜头，ASS 导出带
  字号）。

### 工程组件化
- 最大文件继续拆：`lib/ui-design.ts` 1824→1251 行，代码
  导出段拆到 `lib/ui-design-export.ts`（导入方直指新
  模块，无循环依赖）；对齐/分布/吸附引擎从 `lib/core.ts`
  拆到 `lib/layout-smart.ts`（core 转发导出，现有导入
  不变），core 1452→1373 行。
- 生成队列类型统一：`BatchGenState`/`BatchGenItem` 进
  `lib/app-shared.ts`，删掉四处内联复制的类型定义。
- 护栏棘轮收紧：lib 目录上限 1900→1400，core ≤1400，
  新增 ui-design ≤1300 / ui-design-export ≤650 /
  layout-smart ≤250。

### 检查位置
- 框选多张卡看对齐菜单「智能分布」；拖卡吸间距几次后
  横排排列看间距是否记住；批量出图看队列顺序与优先
  标记，失败展开看换路子提示；资产栏筛选开「智能
  分组」，批量打标签看智能建议；UI 编辑器套变体后看
  「套用到全部同类」，断点预览选手机后导出此断点；
  时间线选镜头设缓动与字幕字号，导出剪辑清单/ASS 核对。
  手机与 Windows 待实机确认。

## [1.2.0] - 2026-12-19

### 功能优化（按方案）
- 画布性能：图片解码缓存（LRU 160，SafeImage 回到已看过的卡
  直接出图不再交叉淡入）+ 视口外一圈缩略图预解码（防抖、
  上限 24 张，流畅模式跳过省内存）。
- 生成体验：失败原因分类（网络/超时/频繁/内容拦截/权限/
  服务不可用），队列明细逐条显示类别与下一步；不再只有
  「失败」两个字。
- 资产：智能标签（按类型/关键词/有图自动识别，不写回卡片）
  进筛选与搜索；每行「相似推荐」按同标签+标题相近排序，
  点推荐直接定位。
- UI 设计：组件变体库（主/次/幽灵/危险按钮、平面/柔和/描边
  卡片、徽章、输入框、标题字阶，选中元素一键应用）；
  响应式断点预览（画板/手机 375/平板 768/桌面 1280，
  实时提示几个元素超宽，不改保存的画板尺寸）。
- 视频：时间线关键帧（选中镜头 0/25/50/75/100% 开关，
  视频轨菱形标记，存镜头卡）；字幕样式四预设（经典/柔和/
  黄字/顶部）一键应用全部镜头，新增带样式 ASS 导出
  （SRT 保留）。

### 组件化
- 最大文件继续拆：`lib/core.ts` 2156→1452 行，抠图引擎拆到
  `lib/cutout.ts`、搜索索引拆到 `lib/search-index.ts`
  （core 转发导出，现有导入不变）；lint 棘轮收紧
  （core ≤1500、lib ≤1900、components ≤1450）。
- 表单组件统一：`components/ui/Form.tsx`（Field / Chip /
  ChipRow）进组件库，智能标签、变体、断点、关键帧、
  字幕样式全部复用同一 Chip。
- 样式令牌覆盖率检查：`scripts/check-tokens.mjs` 进
  `check.mjs` 门禁，CSS 原始色值只许在 tokens.css
  （存量阴影字面量白名单只减不增）。

### 检查位置
- 资产栏筛选里看「智能 ·」标签、行内星光按钮看相似推荐；
  生成失败时展开队列看分类；UI 编辑器顶部断点预览、
  选中按钮看变体库；时间线选中镜头打关键帧、选字幕样式
  后导出 ASS。手机与 Windows 待实机确认。

## [1.1.0] - 2026-12-19

### 工程化 — 生产标准全部落地（功能不变）
- 代码规范：零依赖 lint/format 门禁（`scripts/lint.mjs` /
  `format-check.mjs`，CI 无法安装 file: 依赖故不用 ESLint
  二进制；`eslint.config.mjs` + `.prettierrc.json` +
  `.editorconfig` 镜像同规则供编辑器）。禁 any/console/
  TODO/密钥模式，图片 alt+懒加载守卫，文件行数棘轮。
  pre-commit 钩子（`.githooks/`）与 CI 跑同一套
  `bun scripts/check.mjs`。
- 类型安全：strict 全开再加 `noUncheckedSideEffectImports`；
  最后一处 `any` 清零（ShapeCardBody strokeLayer 精确类型）。
- 测试覆盖：覆盖率门槛行/函数 ≥90%（实测约 95%/97%）；
  新增可观测与冒烟测试（启动路径、60 个 action 全部有
  描述+请求/响应 schema、迁移序号、门禁文件齐全）。
- 性能预算：JS ≤1.4MB / CSS ≤110KB 门禁（实测 1.25MB/77KB）；
  全部 `<img>` 补 `loading` + `decoding="async"`；
  慢首屏（>4s）记运行状态。
- 安全：依赖卫生门禁 + Dependabot 每周更新/漏洞告警；
  日志脱敏 `redactLogText`（邮箱/token/data URL/长串 ID，
  client/server 双镜像同测试）落库前掩盖。
- 可观测：全局错误/未处理异常上报（去重、每会话 ≤5 条、
  脱敏）进运行状态日志，数据面板可见。
- 文档：`docs/ENGINEERING.md` 总览、`docs/API.md` 自动
  生成（60 个 action，新鲜度门禁）、`docs/RUNBOOK.md`
  运维手册；README/CONTRIBUTING/SECURITY 同步。
- 移除冗余：未用依赖 recharts 与直连 zod 删除（lint+
  依赖门禁防回潮）；死导出扫描删除 6 个完全未用导出
  （AngleKey/KindMeta/lottiePeriodSec/MOTION_MS/RADIUS/
  QC_VERDICTS）；package.json 恢复 version + scripts
  入口，版本一致性检查恢复全绿。

### 检查位置
- 画布外观与操作与 v1.0.0 一致；数据与安全面板的运行
  记录会多出页面错误/慢首屏（若有）。仓库里看
  `docs/ENGINEERING.md` 与 `scripts/check.mjs` 一条命令。

## [1.0.0] - 2026-12-19

### 重构（功能不变）— 组件工程化完整计划第 4–6 轮
- 第 4 轮 前端拆完：App.tsx 从 9672 行降到 508 行，只剩组合层
  （hooks 调用顺序 + 页面拼装，目标 2000 行内超额完成）。
  框架组件拆到 `components/chrome/`（TopBar / LeftRail / ZoomBar /
  ContextMenu / CanvasWorld / MultiSelectBar / AssetColumn /
  CanvasDialogs / HelpDialog / GenerationQueue 等 19 个）；
  状态与逻辑拆到 `hooks/`（useCanvasUiState / useWorkspaceData /
  useCanvasPointer 拖拽缩放框选 / useKeyboardShortcuts /
  useBoardActions / useExports / useGenerationQueue 生成队列 /
  useReliability / useHistory / useLayers 等 20 个）。
  NodeCard（2026 行）按 kind 拆到 `components/canvas/cards/`
  （CardTopBar + 文字/图形/更多菜单、CardBody 分发到
  Shape/Audio/Lottie/Text/Ui/Generic 卡体、CardOverlays），
  本体只剩 470 行；Inspector（1474 行）按字段组拆到
  `components/panels/inspector/`（文字样式 / 图形样式 / 属性 /
  更多设定 / 一致性锁定 / 首尾帧 / 镜头质检 / 图片质检 /
  动画 / Lottie / 混音 + InspectorSection），本体只剩 570 行。
  全部逐字搬移，props/params 用类型检查器生成的精确类型，
  行为与外观不变；GenJob 类型收归 `lib/app-shared.ts` 单一来源。
- 第 5 轮 服务端拆完：`server/src/actions.ts`（2970 行）按域拆到
  `server/src/actions/`（boards / nodes / media / generation /
  library / ai / ops，60 个 action 一个不少），入口只剩 23 行合并；
  schema 在 `server/src/schema.ts`、校验与 helper 在
  `server/src/shared.ts` + `server/src/core.ts` 独立管理。
- 第 6 轮 规范收尾：`docs/COMPONENTS.md` 补全 chrome / hooks /
  cards / inspector / server actions 目录与规则；护栏测试棘轮
  收紧（App.tsx 9800→600、NodeCard ≤600、Inspector ≤700、
  actions 入口 ≤40、各域 ≤700）并新增第 4–6 轮模块存在性检查；
  重复代码扫描：长代码行跨文件重复只剩 props 名单与既有
  导出模板字符串，无大块逻辑重复；`package.json` 补 version
  字段，版本一致性检查（VERSION / package.json / APP_VERSION /
  CHANGELOG）恢复全绿。版本升到 1.0.0。

### 检查位置
- 画布外观与操作应与 v0.11.0 完全一致：顶栏、左栏、缩放栏、
  右键菜单、选中卡顶栏与各菜单、属性面板各字段组、Ctrl+K
  搜索、生成队列、帮助逐个点一遍即可；仓库里看
  `docs/COMPONENTS.md` 与 `components/chrome/`、`hooks/`、
  `components/canvas/cards/`、`components/panels/inspector/`、
  `server/src/actions/` 新目录。

## [0.11.0] - 2026-12-19

### 重构（功能不变）
- 第3轮组件工程化：App.tsx 从 22937 行降到 9672 行，只剩组合层
  （画布状态与页面拼装）。新拆模块：`components/canvas/NodeCard.tsx`
  （卡片）、`components/panels/Inspector.tsx`（属性）、
  `AiPanels.tsx`（生成/AI 对话）、`BoardMenu.tsx`（项目菜单/模板）、
  `LayersPanel.tsx`（图层）、`TimelinePanel.tsx`（时间线/主体）、
  `AssetPanels.tsx`（资产/素材库/书签）、`HistoryPanel.tsx`
  （历史/图片预览）、`AnimSections.tsx`（Lottie/图片动画）、
  `GenerateDialogs.tsx`（故事/批量/多角度/变体弹窗）、
  `ImageEditor.tsx`、`PngExportDialog.tsx`、`DataPanel.tsx`；
  逻辑层 `lib/fields.ts`（表单字段宏，唯一来源）、
  `lib/canvas-png.ts`（画布导出图）、`lib/image-tools.ts`
  （上传处理/抠图/裁剪）、`lib/anim-export.ts`（动画导出）、
  `lib/app-shared.ts`（共享类型与小工具）。全部逐字搬移，
  行为与外观不变。
- 服务端：schema 与 helper 从 `server/src/actions.ts`（3868 行）
  拆到 `server/src/shared.ts`，actions.ts 只留接口定义（约
  2970 行），为下一轮按域拆分做准备。
- 护栏测试：App.tsx 行数棘轮 23100→9800；新增第3轮模块
  存在性与 NodeCard/Inspector/ImageEditor/FIELDS 单一来源检查。
  组件文档 `docs/COMPONENTS.md` 同步目录与剩余路线
  （hooks 抽取、server actions 按域拆、NodeCard 按 kind 拆）。

### 检查位置
- 画布外观与操作应与 v0.10.0 完全一致：选中卡顶栏、属性面板、
  图层、时间线、资产列表、Ctrl+K 搜索、生成面板、图片编辑、
  PNG 导出逐个点一遍即可；仓库里看 `docs/COMPONENTS.md` 与
  `client/src/components/` 新模块。

## [0.10.0] - 2026-12-19

### 新增
- 搜索语法新增双引号完整短语：`"小鹿 lumi"` 作为一个完整短语匹配
  （短语内空格不拆词），`-"完整短语"` 排除完整短语，中文弯引号
  “…” 同样可用；未闭合引号优雅降级为普通词（去掉引号），空引号
  忽略，输入中途不报错、不让搜索失效。原有多关键词 AND、#标签、
  -排除词、最近搜索行为不变。
- 全局搜索（Ctrl+K）与资产列表/节点列表搜索共用同一套解析逻辑
  （`client/src/lib/core.ts` 的 `parseSearchQuery`，护栏测试保证
  只有一份）；帮助里的搜索语法提示补了引号短语用法，不新增入口、
  不新增弹窗。
- 单元测试新增 4 个（短语命中/不命中、-"短语" 排除、未闭合与
  空引号降级、与 #标签/-排除词/多关键词组合）。

### 检查位置
- Ctrl+K 全局搜索输入 `"小鹿 lumi"`：只出连着写这个短语的卡；
  再试 `-"小鹿 lumi"`、`"小鹿`（不闭合）与左侧资产搜索框同样输入。

## [0.9.0] - 2026-12-19

### 重构（功能不变）
- 继续组件化（第二轮）：App.tsx 从 26066 行降到约 22900 行。
  新拆模块：`lib/kind-meta.tsx`（卡片类型注册表 KIND_META，
  全站唯一来源）、`lib/node-utils.ts`（卡片颜色/标签/标志位/
  镜头排序/分组框成员/连线标签/卡片摘要）、`lib/text-style.ts`
  （文字卡预设与高度测量）、`lib/prompt-pack.ts`（适配器/人物/
  镜头提示词包）、`lib/export-pack.ts`（Markdown/提示词/项目
  JSON/CSV/分镜 CSV 导出包）、`lib/comfy-workflow.ts`、
  `lib/save-file.ts`（保存对话框与导出文件名）、
  `lib/overlay-canvas.ts` + `lib/image-canvas.ts`（导出画布绘制）、
  `lib/drop-files.ts`（拖放文件夹收集）、
  `components/canvas/OverlaySvg.tsx`（图形/弯曲文字 SVG）、
  `components/panels/Minimap.tsx`（小地图）、
  `components/panels/GlobalSearch.tsx`（Ctrl+K 全局搜索面板）。
- 服务端：UI 设计模式的帧/主题表、元素计划 schema、提示词与
  design.json 构建从 `server/src/actions.ts` 拆到
  `server/src/ui-design-build.ts`（纯逻辑，actions 只留调用）。
- 护栏测试更新：App.tsx 行数棘轮 26200→23100；新增模块存在性、
  KIND_META 单一来源、搜索解析器单一来源检查。组件文档
  `docs/COMPONENTS.md` 同步目录与剩余拆分路线（NodeCard、
  Inspector、弹窗、hooks、server actions 按域拆）。

### 检查位置
- 画布外观与操作应与 v0.8.0 完全一致：选中卡顶栏、Ctrl+K 搜索、
  小地图、导出菜单、文字卡、图形卡逐个点一遍即可。
- 仓库里看 `docs/COMPONENTS.md` 与 `client/src/lib/` 新模块。

## [0.8.0] - 2026-12-19

### 重构（功能不变）
- 组件工程化：HTML/CSS/JS 分别统一管理。新建
  `components/ui` 基础组件库（Button/IconButton/DarkBarButton、
  MenuItem/MenuGroup/MenuDivider/ContextMenuItem、DialogShell、
  Input/Textarea、Spinner/EmptyState/Toast、Segmented/
  AdvancedFold/HelpSection，统一出口 `components/ui/index.ts`），
  全站 128 处手写按钮类名、66 处菜单行、44 处深色顶栏按钮、
  25 处帮助折叠、9 处弹窗遮罩、32 处加载圈全部迁移到组件，
  调用方只传布局类，外观差异走 variant/tone 等语义参数。
- 目录拆分：`components/canvas`（SafeImage）、
  `components/panels`（SidePanelHeader/OnboardingGuide/
  ExportMenuItem/UiDesign）、`hooks`（usePresence）、
  `lib/tokens.ts`（卡片色板/图标尺寸/动效令牌 JS 镜像）、
  `lib/types.ts`（共享类型）、`lib/motion.ts`、`lib/prefs.ts`。
  App.tsx 从 26836 行降到约 26070 行，只做组合与画布逻辑。
- CSS 分层：单文件 `theme.css`（1046 行）拆为 `styles/`
  下 tokens/base/motion/components/chrome 五层，入口
  `styles/index.css` 按级联顺序导入；设计令牌（颜色/圆角/
  动效/状态色/深浅主题）只在 `styles/tokens.css` 一处定义，
  新增 `.ui-input` 统一输入框规格。图标全站只用 Lucide 一套，
  UI 设计模式导出令牌与画布共用命名。
- 组件文档 `docs/COMPONENTS.md`（目录、规则、组件目录表）；
  护栏测试 `tests/components.test.ts`（8 个）：禁止调用方再手写
  重复类名串、令牌单一来源、图标只用 Lucide、样式分层顺序、
  App.tsx 行数棘轮（只降不升）。
- `package.json` 的 `version` 再次被包管理覆盖丢失，已补回
  并随本版升至 0.8.0，四处版本源重新对齐。

### 检查位置
- 画布外观与操作应与 v0.7.0 完全一致：选中卡顶栏、菜单、
  弹窗、帮助折叠、Toast、搜索框逐个点一遍即可。
- 仓库里看 `docs/COMPONENTS.md` 与 `client/src/components/ui/`。

## [0.7.0] - 2026-12-19

### 新增
- 卡片锁定直达顶栏：审计确认锁定此前已存在（`data.layerLocked`，
  防拖/防缩放、卡面「卡片锁定」角标），但入口埋在顶栏
  「更多」菜单里。本版把锁图标移到选中卡片顶栏固定区（属性
  图标旁，触控区 44px、aria-pressed 选中态），并移除「更多」
  里的重复项，一个功能一个入口；选中仍只显示描边+顶栏，
  不自动弹窗。人物/主体卡的参考锁定（锁参考图与一致性
  提示词）保持独立，两个锁的 aria-label 分开写明。
- 多选批量锁定/解锁：批量顶栏加锁图标，混合状态先全部锁定，
  全部已锁定才解锁；提示文案带张数。

### 修复
- 锁定卡此前不能删除，现在删除走原有回收站流程（可撤销），
  锁定只阻止拖动、缩放与自动移动，提示文案同步修正。
- 锁定卡此前仍能被方向键微调、对齐/分布、智能整理移动，
  现在三条路径都跳过锁定卡并提示跳过张数（对齐以未锁定卡
  为准；全锁定排齐明确提示先解锁）。
- 复制/粘贴/模板套用出的新卡此前会带上锁定、落位后拖不动，
  现在新卡默认未锁定（客户端与服务端 `cloneNodes` /
  `applyTemplate` 双侧去除标记）；快照/回收站恢复与项目
  JSON 导入是原卡回来，保留锁定状态。旧卡无标记默认未锁定，
  无数据库结构变更。
- `package.json` 的 `version` 字段再次被包管理覆盖丢失，
  已补回并随本版升至 0.7.0，四处版本源重新对齐。

### 检查位置
- 选中任意卡片：顶栏属性图标左侧的锁图标点一下锁定，
  卡面出现「卡片锁定」角标，拖动/缩放被拦；再点解锁。
  锁定卡删除走原有回收站流程（可撤销），不另加弹窗。
- 框选多张卡：批量顶栏锁图标批量锁定/解锁。
- 锁定逻辑纯函数在 `lib/core.ts`（`isCardLocked` /
  `cardLockBatchTarget` / `withoutCardLock`）与服务端
  `server/src/core.ts`，均有单元测试覆盖。

## [0.6.0] - 2026-12-19

### 新增
- 卡片搜索结果导航：资产列表「搜索卡片」时显示命中计数
  （如 3/12），提供上一个/下一个按钮（触控区 44px），搜索框里
  回车跳下一个、Shift+回车跳上一个（中文输入法组字时不拦截），
  跳转平滑定位并高亮当前命中卡片，列表里对应行同步高亮。
  命中按画布阅读顺序（上到下、左到右）逐个走、首尾循环；
  无命中时显示明确空状态文案。手机上跳转关闭资产面板后，
  底部悬浮胶囊保留计数与上一个/下一个，可继续翻、可关闭。
  排序与循环跳转纯逻辑在 `lib/core.ts`，有单元测试覆盖。

### 修复
- `package.json` 的 `version` 字段再次被包管理覆盖丢失，已补回
  并随本版升至 0.6.0，四处版本源重新对齐。

## [0.5.0] - 2026-12-19

### 新增
- 搜索语法：`#标签` 只匹配标签字段（如 `#定稿`），`-词` 排除含
  该词的卡（如 `小鹿 -森林`），可与空格分词组合。全局搜索
  （Ctrl/Cmd+K）、节点列表、资产库三处搜索统一支持；搜索框占位
  文案与帮助里给出例子。单独的 `#` / `-` 不当作搜索词。

### 优化
- 关于/命令面板的本版更新说明改为与 `APP_VERSION` 同处维护的
  `APP_RELEASE_NOTE` 常量，不再出现版本号已升、说明还停在上一版。
- `package.json` 的 `version` 再次被包管理覆盖丢失，已补回并随
  本版升至 0.5.0，四处版本源重新对齐。

## [0.4.0] - 2026-12-19

### 新增
- 全局搜索「最近搜索」：打开搜索面板（Ctrl/Cmd+K）时，空查询下
  顶部显示最近 8 次搜索词，点一下直接重搜；打开任意结果时记录
  本次搜索词（去重、最新在前，命令式 `>` 查询不记录），可一键清除。
  记录只存本机浏览器，不进项目数据。

### 修复
- `package.json` 的 `version` 字段再次被包管理覆盖丢失，导致
  版本一致性检查失败；已补回并随本版升至 0.4.0，四处版本源
  （VERSION / package.json / APP_VERSION / CHANGELOG）重新对齐。

## [0.3.0] - 2026-12-19

### 新增
- 多关键词搜索：全局搜索、资产面板、资产库与项目列表统一支持
  空格分词 AND 匹配（如「小鹿 定稿」），每词可在标题/标签/类型/
  字段任意处命中，排序仍按命中层级；搜索框占位文案给出提示。

### 优化
- 重复图片面板：连线数一次预计算，不再逐卡扫描全部连线，
  大画布打开面板更跟手。

### 修复
- `package.json` 缺 `version` 字段导致版本一致性检查必失败，
  已补齐，四处版本源（VERSION / package.json / APP_VERSION /
  CHANGELOG）重新对齐。

## [0.2.0] - 2026-12-19

### 新增
- 资产批量导入：多选图片/音频/Lottie 一次进画布，按网格排在落点周围
  （单批上限 60，不支持的文件跳过并计数）。
- 文件夹导入：选择整个文件夹，或把文件夹直接拖进画布（递归收集）。
- 多文件粘贴批量导入。
- 生成失败自动重试：网络/超时/繁忙等临时失败自动重试 1 次，
  队列里标注「自动重试中 / 已自动重试」。
- 生成成本提示：队列显示将消耗几次生成（不虚构金额价格）。
- 命令面板补全：批量/文件夹导入、时间线、版本历史、回收站、
  运行状态、流畅模式、新手引导、关于/版本。
- 关于入口：更多菜单显示当前版本号与本版更新摘要。
- 仓库工程化：GitHub Actions 自动测试、版本一致性检查、
  tag 自动发 Release、Issue/PR 模板、贡献指南、安全策略。

### 优化
- 大画布虚拟渲染更早生效（24 张卡起裁剪视口外卡片），
  超大画布裁剪边距收紧，打开与拖动更跟手。
- 空状态增加「批量导入」入口与文件夹拖入提示。

## [0.1.0] - 2026-12-18

- 无限画布工作台首个版本记录：人物/镜头/参考图/主体/UI/Lottie 等
  卡片、连线、生成队列、时间线、资产管理、导出资产包与
  ComfyUI 工作流、版本历史、回收站、离线同步、双主题。
- 仓库建立：README、docs（架构/功能/开发/设计规范/发布流程）、
  VERSION 与 package.json 版本号。
