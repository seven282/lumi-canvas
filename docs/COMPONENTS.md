# 组件工程化规范

目标：HTML（结构）/ CSS（样式）/ JS（逻辑）分别统一管理，
一个功能一个组件，避免重复造轮子。功能不变，只拆结构。

## 目录

```
client/src/
  App.tsx                  组合层（355 行）：hooks 调用顺序 + 页面拼装，
                           不再放组件与逻辑（护栏上限 600 行）
  components/
    ui/                    基础组件库（只写一份，全站复用）
      Button.tsx           Button / IconButton / DarkBarButton / DarkBarDivider
      Menu.tsx             MenuItem / MenuGroup / MenuDivider / ContextMenuItem
      Dialog.tsx           DialogShell + DialogPanel + DialogHeader
                           （弹窗统一基类：遮罩 / sheet / 标题行，
                           全部弹窗只用这一套，v1.2.2）
      Input.tsx            Input / Textarea（field / pill /
                           compact / dense / bare 变体）/
                           Select / ColorInput / FileInput
                           （v1.6.22/23：原生 select/input/
                           textarea 在库外全部清零）
      Feedback.tsx         Spinner / SkeletonRows / EmptyState / Toast
      LinkifiedText.tsx    用户文本里的链接唯一渲染（v1.3.5：
                           安全策略在 lib/link-safety，拦截 toast）
      DateField.tsx        日期唯一控件（v1.4.9：空值「设日期」chip，
                           不露 yyyy-mm-dd 占位；编辑时才出原生选择器）
      Controls.tsx         Segmented / AdvancedFold / HelpSection
      ScrollRow.tsx        全站统一横滑行（箭头与内容同行居中）
      Toggles.tsx          Switch / Checkbox / Radio / Slider（v1.5.1：
                           HIG 几何统一，禁止手写开关/原生勾选）
      Form.tsx             Field / Chip / ChipRow（表单统一）
      index.ts             统一出口：从 "../ui" 导入，不深挖文件
    chrome/                应用框架（TopBar 顶栏 / LeftRail 左栏 /
                           ZoomBar 缩放栏 / ContextMenu 右键菜单 /
                           CanvasWorld 画布世界层 / MultiSelectBar /
                           AssetColumn / CanvasDialogs / HelpDialog /
                           GenerationQueue / CanvasBanners …）
    canvas/                画布专属组件（NodeCard 卡片壳 / SafeImage /
                           OverlaySvg）
      cards/               卡片按 kind 拆（CardTopBar + 文字/图形/更多
                           菜单、CardBody 分发 Shape/Audio/Lottie/Text/
                           Ui/Generic 卡体、CardOverlays 叠加层）
    panels/                面板组件（Inspector 属性 / AiPanels 生成 /
                           AiChatComposer AI 对话 / UiPreview UI 元素
                           渲染与预览 / BoardMenu 项目菜单 / LayersPanel
                           图层 / AssetPanels
                           资产与书签 / HistoryPanel 历史 / AnimSections
                           动画与 Lottie / GenerateDialogs 生成弹窗 /
                           ImageEditor 图片编辑 / PngExportDialog /
                           DataPanel 数据 / SidePanelHeader /
                           OnboardingGuide / ExportMenuItem / UiDesign /
                           Minimap / GlobalSearch …）
      inspector/           属性面板按字段组拆（InspectorSection /
                           TextStyleSection / ShapeStyleSection /
                           PropsSection / MoreFieldsSection /
                           LockSection / ShotFramesSection /
                           ShotQcSection / ImageQcSection /
                           AnimInspectorSection / LottieInspectorSection /
                           AudioMixSection）
  hooks/                   状态与逻辑 hooks（useCanvasUiState UI 状态 /
                           useWorkspaceData 数据查询 / useCanvasPointer
                           拖拽缩放框选 / useKeyboardShortcuts 快捷键 /
                           useBoardActions 节点操作 / useExports 导出 /
                           useGenerationQueue 生成队列 / useReliability
                           离线重试 / useHistory 撤销 / useLayers 图层 /
                           usePresence …）
  lib/                     纯逻辑与数据（primitives 基础原语 /
                           card-layers 卡内图层与样式 / ui-critique
                           规范检查与对比度 / edge-routing 连线避让 /
                           selection-stats 框选统计 / prompt-history
                           提示词历史与负向词库 / canvas-groups 编组与
                           参考线 / generation-presets 种子与预设 /
                           collections 收藏夹与批量导出 / voice-align
                           配音对齐与时长建议 / ui-font 字体层级与
                           暗色预览 / cutout 抠图引擎 /
                           search-index 搜索索引 / layout-smart 对齐与
                           智能分布 / image-cache 解码缓存 /
                           generation-failure 失败分类 /
                           generation-queue 队列优先级 / smart-assets
                           智能标签分组与相似 / ui-variants 变体与断点 /
                           timeline-keyframes 关键帧缓动与字幕样式 /
                           ui-design 设计模型 / ui-design-export 代码
                           导出 / animation /
                           video / lottie / tokens / types / motion / prefs /
                           kind-meta 卡片类型注册表 / node-utils 卡片
                           摘要与排序 / text-style 文字卡 / prompt-pack
                           提示词包 / export-pack 导出包 / comfy-workflow /
                           save-file 保存对话框 / zoom-selection 缩放至选区 /
                           overlay-canvas /
                           image-canvas / drop-files / link-safety 外链
                           安全策略（纯函数）/ fields 表单字段
                           宏（唯一来源）/ canvas-png 画布导出图 /
                           image-tools 图片处理与抠图 / anim-export
                           动画导出 / app-shared 共享类型与小工具）
  styles/                  CSS 分层（见下）
    index.css              入口：按级联顺序导入各层
    tokens.css             设计令牌：颜色 / 圆角 / 动效 / 状态色（唯一来源）
    base.css               文档、壳、玻璃拟态、画布点阵、旧 WebView 兜底
    motion.css             动效系统：关键帧与进出场类
    components-*.css       ui 组件规格按域拆（utilities/dialogs/controls/chrome/forms，审查 163）
    chrome.css             应用框架：工具条、资产栏、提示、触控区
server/src/
  actions.ts               接口入口（23 行，只合并各域）
  actions/                 按域拆（boards / nodes / media / generation /
                           library / ai / ops）
  shared.ts                校验 schema 与 helper（唯一来源）
  schema.ts                数据库表结构
  core.ts                  服务端纯逻辑
  ui-design-build.ts       UI 设计构建器
tests/                     单元 + 安全 + 组件护栏测试
```

## 规则

1. **基础组件只写一份**：按钮、菜单行、弹窗遮罩、输入框、
   分段控件、折叠、空状态、Toast、加载圈，一律用
   `components/ui` 的组件，不再手写 `className="ui-btn …"`、
   `menu-item`、`dark-bar-btn`、`help-section` 等重复类名串。
   `tests/components.test.ts` 会拦住回潮。
2. **调用方只传布局类**：`className` 只放 margin / shrink /
   显隐等布局，不重写组件外观；外观差异走 variant / tone / sub
   等语义参数。需要新外观时先扩组件参数，不在调用处打补丁。
3. **设计令牌一处管理**（v1.6.29 颜色/字号/圆角/阴影，
   v1.6.30 间距/层级/动效/内联）：颜色（语义/状态/分类/
   深色条/实底墨）、字号阶梯（caption 11 为下限、label 13、
   body 15、title 22）、圆角（micro4/xs6/control8/sm10/row12/
   md14/card16/lg20/xl24/full）、阴影阶梯（xs–2xl +
   panel/drop/inset-line）、4pt 间距（任意 px 类禁用，面板宽
   w-85、偏移 top-18；比例值 max-h-[68%]/aspect/em 除外）、
   层级（--z-raised/sticky/rail/banner/panel/menu/dialog/
   toast/stage/tooltip，标记用 z-panel/z-menu…；画布世界用
   `CANVAS_Z`）、动效（micro 120/standard 220/panel 320/
   exit 180 + 三条曲线，标记用 trans-*/dur-*，禁 Tailwind
   transition 默认曲线与裸 duration-*）都在
   `styles/tokens.css` + `styles/components-*.css` 工具类；
   JS 侧镜像在 `lib/tokens.ts`（卡片色板、色板渐变、内容
   默认色、图标尺寸、CANVAS_Z、DUR_MS）。静态样式进组件
   类，内联 style 只留动态值（几何/用户色/进度/延迟），
   数量由门禁棘轮封顶。组件层禁原始色/调色板色/任意
   字号/任意 px/裸层级/裸时长，样式层禁字面字号/圆角/
   阴影色/z-index/时长，`scripts/check-tokens.mjs` 守门
   无白名单。改一处，全站生效；主题切换只换令牌值。
4. **图标统一 Lucide**：全站只用 `lucide-react` 一套，
   尺寸走 `ICON_SIZE` 阶梯（13/15/17/22，按实测主流
   修订：15 最多、17 次之；旧 18 档与实际用法脱节）。
   存量阶梯外尺寸（12/14/16/18/19/20）由
   `check-tokens` 棘轮封顶只降不升，`size={n}` 新值
   不在白名单内直接红；更大的 size 是头像/按钮/
   Spinner 几何，不是图标。禁止混用其他图标库、
   禁止在 ui 组件里手写 SVG 图标（画布图形 SVG 除外）。
5. **导出复用同一套**：UI 设计模式导出的 HTML/React/CSS
   令牌（`lib/ui-design-export.ts` 的 `exportTokens`）与画布共用
   令牌命名，导出代码不另发明一套颜色/圆角。
6. **新组件落位**：通用 → `components/ui`；应用框架（顶栏/
   左栏/缩放/右键菜单/画布层）→ `components/chrome`；画布专属
   → `components/canvas`（卡片内部按 kind → `canvas/cards`）；
   面板/弹窗 → `components/panels`（属性字段组 →
   `panels/inspector`）；纯逻辑 → `lib`；状态逻辑 → `hooks`；
   服务端接口按域 → `server/src/actions/`。新增 ui 组件必须
   同步更新本文件目录；ui 无 barrel 出口（审查 #350，index.ts 为空桩），
   使用方直引 `components/ui/<模块>`，护栏测试会检查。
7. **App.tsx 只做组合**：新功能优先拆到上述目录；
   全仓源文件 ≤600 行（App.tsx、NodeCard、Inspector、
   server actions 入口与各域同此上限，个别文件另有更严
   棘轮）都有护栏上限
   （棘轮，只降不升，见测试）。
8. **原生控件棘轮**（v1.6.22 起）：`components/ui` 之外裸
   `<button>` / `<input>` / `<select>` / `<textarea>` 数量由
   `scripts/lint.mjs` 封顶、只降不升（分批替换为 ui 组件：
   第一批 Select/ColorInput 已清零原生 select 与
   type="color"，第二批（v1.6.23）Input 变体/Slider/
   FileInput 已清零原生 input/textarea（inputCls 字符串
   与其 prop 传递链一并删除）；第三批（v1.6.24）169 处
   静态类名药丸按钮收敛为 Button（surface 变体 + sm 尺寸
   补齐规格），button 上限 428→259；第四批（v1.6.25）剩余
   259 处图标方钮/行按钮/模板类名按钮全部收敛为按钮家族
   （IconButton 变体+尺寸 / ToggleChip / RowButton /
   SwatchButton / TileButton / TextButton，6 处一次性画布
   几何用 Pressable），chipBtn/segBtn/iconBtn/tabBtn/chipCls
   类名字符串与其 prop 传递链一并删除，button 上限 259→0）。
   至此库外原生控件全部清零，棘轮转为零容忍护栏。新代码
   直接用 ui 组件，不新增原生控件。`main.tsx` 错误边界
   按钮除外（应用崩溃时也要能渲染）。

## 组件目录

| 组件 | 用途 | 关键参数 |
|---|---|---|
| `Button` | 弹窗/面板胶囊按钮 | `variant: primary/ghost/surface/danger/dangerSoft/overlay/glass`，`size: sm/md`，`loading` |
| `IconButton` | 图标按钮（关闭/工具/行内动作） | `variant: ghost/plain/rail/row/surface/accent/danger/dangerHover/overlay/overlayStrong/overlayGhost/toggle/bordered/toolbar`，`size: 16/24/28/32/36/40/44`，`width/shape/active/loading`，必须有 `aria-label`；密集尺寸粗指针保宽 |
| `ToggleChip` | 可选药丸（筛选/页签/模式） | `active`（视觉，语义走 aria-pressed/selected），`tone: accent/warning/selection/accentSoft/surface/overlay`，`inactive: surface2/surface/transparent/overlay/dimText`，`size: xs/sm/md/lg` |
| `RowButton` | 列表行按钮（资产/项目/书签/搜索行） | `variant: plain/bare/surface/accentSoft/dangerSoft/selected`，`size: xs/sm/md/lg`，宽度走 `className` |
| `SwatchButton` | 颜色色板点 | `size: 24/28/32/44`，颜色走 `style`（background/borderColor） |
| `TileButton` | 缩略图/瓦片按钮（候选图/相册/日历日） | `variant: plain/surface/accentSoft/accent`，`selected` 选中环，几何走 `className` |
| `TextButton` | 行内文字动作 | `tone: accent/dim/danger/inherit`，`size: xs/sm/md` |
| `Pressable` | 裸语义按钮（一次性画布几何：连线端口/小地图/热点/任务勾选） | 原生 button 属性，零 chrome，重复形态必须用上面的变体 |
| `DarkBarButton` | 深色悬浮顶栏按钮 | `iconOnly` 方形图标位 |
| `DarkBarDivider` | 深色顶栏分组竖线 | — |
| `MenuItem` | 菜单行 | `sub` 缩进、`tone: danger/confirm` |
| `MenuGroup` / `MenuDivider` | 菜单分组标题 / 分隔线 | — |
| `ContextMenuItem` | 右键菜单行 | `label / hint / danger` |
| `DialogShell` | 弹窗遮罩壳（Esc 关最上层、Tab 陷阱、焦点进出） | `onClose`，`closeOnEscape` 可关 Esc，`leaving` 离场动画，子节点为面板 |
| `DialogPanel` | 弹窗面板（全站唯一 sheet：尺寸/内边距变体、滚动区） | `label`，`size: md/lg/xl/3xl/6xl`，`scroll/column/roomy/compact/flush/leaving` |
| `DialogHeader` | 弹窗固定顶栏（标题/副题/关闭吸顶，滚动不消失，发丝线分隔） | `title/subtitle` 或 `children` 自定义左槽（页签/搜索框），`onClose/closeLabel`，`flush` 配 flush 面板 |
| `Input` / `Textarea` | 文本输入 | `variant: field/pill/compact（面板规格）/dense（UI 设计检查器密度）/bare（自有几何）` |
| `Select` | 下拉选择（原生 picker + 统一 chevron 规格 `.ui-select`） | `variant: compact/dense` 可选，原生 select 属性，`option` 作子节点 |
| `ColorInput` | 取色（色板/令牌/自定义色唯一入口） | `value`（#rrggbb）/`onChange`，几何走 `className` |
| `FileInput` | 隐藏文件选择（导入唯一入口，按钮触发 ref） | `accept/multiple/onChange/ref`，恒隐藏 |
| `Spinner` | 加载圈（全站唯一旋转图标） | `size` |
| `EmptyState` | 空状态（徽章+标题+提示+下一步；`compact` 菜单/面板版，`inline` 小节一行版；错误态 compact+重新读取） | `icon/title/hint/compact/inline/actionLabel/actionAriaLabel` |
| `SkeletonRows` | 面板加载骨架行 | `rows/label` |
| `SkeletonBlock` | 图片/预览加载骨架块（同微光） | `label/className` |
| `FavoriteStar` | 收藏星（--favorite 填充/描边，全站唯一） | `size/filled/label` |
| `Toast` | 类型化提示（成功/错误/信息+动作） | `notice/leaving/onDismiss` |
| `Segmented` | 分段选择行（速度/循环…） | `label/value/options/onChange` |
| `Switch` | 开关（51x31 轨道、44 触控） | `checked/onChange/label` |
| `Checkbox` / `Radio` | 勾选/单选行（22px 盒、整行 >=44） | `checked/onChange/label` |
| `Slider` | 滑杆（规格归 `.ui-slider` 组件类） | `value` 或 `defaultValue+ref`（预览 scrub）/`onChange/label/min/max/step` |
| `AdvancedFold` | 高级设置折叠（默认收起） | `label/hint` |
| `HelpSection` | 帮助折叠节（受控展开、条数提示） | `title/hint/open/onToggle` |
| `ScrollRow` | 全站统一横滑行：箭头与内容同行居中、到头占位隐藏；裸 `overflow-x-auto` 禁止（护栏测试钉住） | `label/regionLabel/role/arrows/tone/size/className/contentClassName` |
| `SafeImage` | 画布图片（重试/渐进加载） | `src/alt/placeholderSrc/priority` |
| `SidePanelHeader` | 右侧面板头 | `icon/title/subtitle/onClose` |
| `ExportMenuItem` | 导出菜单行 | `icon/title/subtitle/ext/busy` |
| `OnboardingGuide` | 三步新手引导 | `step/onStep/onSkip/onFinish` |
| `OverlaySvg` | 图形卡/叠加层 SVG（CurvedTextSvg/OverlayShapeSvg/ShapeSvg） | `layer/node` |
| `Minimap` | 画布小地图，点击/拖动跳转 | `nodes/viewport/onJump` |
| `GlobalSearch` | Ctrl+K 全局搜索面板 | `nodes/boards/onJump/commands` |
| `KIND_META` | 卡片类型注册表（标签/图标/默认尺寸/字段，唯一来源） | `lib/kind-meta.tsx` |
| `NodeCard` | 画布卡片（按 kind 渲染） | `components/canvas/NodeCard.tsx` |
| `Inspector` | 右侧属性面板 | `components/panels/Inspector.tsx` |
| `GeneratePanel` / `AiChatComposer` | 生成面板 / AI 对话输入 | `components/panels/AiPanels.tsx` |
| `LayersPanel` / `AssetList` | 图层 / 资产列表 | `components/panels/` |
| `EditorWorkspace` 五区 | 剪辑窗壳（顶栏/媒体池/节目监视器/检查器/全宽时间线）；MediaPool/ProgramMonitor/EditorInspector/EditorTimeline/EditorToolsDialog + usePlayback + lib/editor-model（画幅推导/角色过滤/单一线性几何/吸附/裁剪）；质检配乐字幕流畅导出在工具大弹窗，无内嵌第二时间线 | `components/editor/` + `components/chrome/EditorWorkspace.tsx` |
| `ImageEditor` / `PngExportDialog` / `DataPanel` | 图片编辑 / PNG 导出 / 数据面板 | `components/panels/` |
| `FIELDS` | 表单字段限制（镜像服务端 schema，唯一来源） | `lib/fields.ts` |
| `TopBar` / `LeftRail` / `ZoomBar` | 顶栏 / 左侧工具栏 / 缩放栏 | `components/chrome/` |
| `ContextMenu` / `CanvasWorld` | 右键菜单 / 画布世界层（连线/节点/框选） | `components/chrome/` |
| `CardTopBar` / `CardBody` | 卡片顶栏（含菜单）/ 按 kind 分发卡体 | `components/canvas/cards/` |
| `InspectorSection` | 属性字段组折叠壳 | `components/panels/inspector/` |
| `useCanvasUiState` | 全部 UI 状态（App 只解构使用） | `hooks/useCanvasUiState.ts` |
| `useCanvasPointer` | 拖拽 / 缩放 / 框选 / 平移 | `hooks/useCanvasPointer.ts` |
| `useKeyboardShortcuts` | Figma 式快捷键 | `hooks/useKeyboardShortcuts.ts` |
| `useGenerationQueue` | 生成队列（排队/重试/ETA） | `hooks/useGenerationQueue.ts` |

## 顶栏宽度预算（v1.6.35，审查项 80-85/90）

常驻按钮有硬预算，加钮先算账、再谈升顶栏：

- **移动端（<640px）**：右胶囊最多 4 钮（撤销/搜索/导出/更多），
  本轮只加撤销 1 钮；演示/主题/版本历史的顶栏钮 `hidden sm:flex`，
  菜单行 `sm:hidden` 互斥。左胶囊项目名 `max-w-[24vw]` 兜底。
- **桌面端（sm+）**：右胶囊最多 6 钮，现 5 钮（演示/主题/搜索/
  导出/更多）；左胶囊项目名+资产+版本历史+同步状态。
- **只读 pill** 只在手动只读开启时出现，平时零占位，不计入预算。
- 一功能一入口：升顶栏者同轮删/互斥菜单行；命令面板属检索入口，
  不算重复。智能整理不升顶栏（低频且与资产管理图标易撞脸，
  菜单内已换 WandSparkles）。
- 验证档位：320/360/390/768 四档宽度不溢出、项目名可读；
  真机确认前只报「待查」，不报已修复。

## 验证

```bash
bun scripts/check.mjs   # 全部生产门禁（见 docs/ENGINEERING.md）
bun run typecheck       # client + server 严格类型
```

## 拆分完成（v1.0.0）

组件工程化完整计划第 4–6 轮已执行完：

1. 第 4 轮 前端拆完：App.tsx 9672→508 行（只剩组合层）；
   框架组件进 `components/chrome/`，状态与逻辑进 `hooks/`
   （拖拽/缩放/框选/快捷键/生成队列各成 hook）；NodeCard 按
   kind 拆到 `components/canvas/cards/`；Inspector 按字段组
   拆到 `components/panels/inspector/`。
2. 第 5 轮 服务端拆完：`server/src/actions.ts` 按域拆到
   `server/src/actions/`（boards / nodes / media / generation /
   library / ai / ops），入口只合并；schema / validation 独立
   （`schema.ts` / `shared.ts` / `core.ts`）。
3. 第 6 轮 规范收尾：本文档补全、护栏棘轮收紧（App ≤600、
   NodeCard ≤600、Inspector ≤700、actions 入口 ≤40、各域
   ≤700）、重复代码扫描无大块逻辑重复、版本升到 1.0.0。

后续新功能按「规则」落位；每轮改动跑 `bun scripts/check.mjs` +
typecheck 全过才升版本同步仓库。

## 生产工程化（v1.1.0）

组件拆分之上补齐生产门禁：零依赖 lint/format/依赖/覆盖率/
性能预算脚本 + pre-commit + CI 同一套、全局错误上报与日志
脱敏、API 文档自动生成、运维手册、未用依赖清零。
总览见 `docs/ENGINEERING.md`。

## hooks 按域归档（v1.2.3）

新 hook 先归域、再落文件；跨域逻辑拆开，不往大 hook 里塞。

- 画布交互：`useCanvasUiState`（UI 状态与锁定参考线）/
  `useCanvasPointer`（拖拽缩放框选吸附）/
  `useAnimatedViewport`（视角动画）/ `useKeyboardShortcuts` /
  `useCanvasDerived`（派生几何与可见集）
- 数据与可靠性：`useWorkspaceData`（查询与同步）/
  `useReliability`（离线队列重试）/ `useHistory`（撤销）/
  `useAutoSnapshots` / `usePresence`
- 卡片操作：`useBoardActions`（节点/连线/快照）/
  `useSelectionActions`（多选/编组/收藏）/ `useLayers` /
  `useLibraryActions` / `useTimelineActions`
- 生成与媒体：`useGenerationQueue` / `useImageUpload` /
  `useAudioUpload` / `useLottieAndImport` / `useExports`
- 面板渲染：`useRightPanelRenderers`（属性/生成/AI 对话
  面板的拼装，组件本体在 `components/panels/`）

共享类型集中在 `lib/types.ts`（CanvasNode / Viewport /
SnapGuides / BatchDialogMode / GenOrientation 等），组件与
hooks 不再内联重复声明同一形状。

## 常量集中与继续拆分（v1.2.4）

- 上限/阈值常量统一定义在 `lib/constants.ts`（预设/历史/
  参考线/图层/缓存等 cap、Inspector 宽度、重复检测距离），
  原模块转发导出，现有导入不变；新常量先进 constants。
- `UiDesign.tsx` 1165→993 行：AI 生成对话框与原型预览拆到
  `UiGenerate.tsx`；`Inspector.tsx` 570→513 行：字段行拆到
  `inspector/FieldRow.tsx`。lib 不再反向依赖组件
  （parseDesign 等直指 `lib/ui-design`）。
- 新功能纯逻辑各归其位：`lib/minimap.ts`（小地图几何）、
  `lib/style-presets.ts`（风格库/批量变体）、
  `lib/asset-compare.ts`（重复分类/版本对比）、
  `lib/ui-glyphs.ts`（图标库/间距标尺）、
  `lib/video-rhythm.ts`（节奏分析/导出预检）。

## 工具归档与再拆分（v1.2.5）

- NodeCard 再拆：`cards/CardLabel.tsx`（标题+颜色标记色点）、
  `cards/CardPorts.tsx`（连线端口）；生成面板的模板变量与
  风格/构图预设折叠拆 `panels/GenerateExtras.tsx`，设计
  走查面板拆 `panels/UiChecklist.tsx`。
- 服务端按域再细：书签视角动作独立为
  `server/src/actions/bookmarks.ts`，`library.ts` 只留
  模板与资产库。
- 工具函数归档（纯逻辑一域一文件，v1.6.54 起 lib/core.ts 已按域拆完删除）：
  `lib/batch-edit.ts`（批量重命名/颜色/尺寸）、
  `lib/prompt-template.ts`（模板变量/构图预设）、
  `lib/watermark.ts`（水印几何/绘制）、
  `lib/ui-checklist.ts`（走查清单）、
  `lib/music-suggest.ts`（配乐建议/分镜包清单）。

## 面板再拆与样式分层（v1.2.7）

- 快捷键面板从 `chrome/TailOverlays.tsx` 拆
  `chrome/ShortcutPanel.tsx`（改绑 + 网格密度）；水印与
  格式选择从 `panels/PngExportDialog.tsx` 拆
  `panels/PngExportExtras.tsx`；UI 导出页签拆
  `panels/UiExportTab.tsx`；生成强度滑杆独立
  `panels/GenerateStrength.tsx`。新模块全部进 lint 棘轮。
- 新纯逻辑归档：`lib/shortcuts.ts`（改绑/网格密度）、
  `lib/gen-strength.ts`（参考权重/风格强度提示词）、
  `lib/image-format.ts`（PNG/JPEG/WebP 编码）、
  `lib/shot-numbering.ts`（编号规则）、
  `lib/ui-grid.ts`（栅格几何/吸附）、
  `lib/ui-docs.ts`（组件文档生成）。
- 样式分层进护栏：`scripts/check-tokens.mjs` 校验
  index.css 导入顺序、tokens.css 无类选择器、base.css
  无 keyframes、motion.css 只动画合成器属性。

## 弹窗再拆与 lib 按域归档（v1.2.8）

- 一句话建项目弹窗从 `panels/GenerateDialogs.tsx`（750→644
  行）拆 `panels/StoryProjectDialog.tsx`，原文件转发导出，
  调用方导入不变。生成面板的提示词收藏/参数对比拆
  `panels/GenerateFavorites.tsx`；资产标签云/智能清理拆
  `panels/AssetInsights.tsx`；UI 安全区/触控检查拆
  `panels/UiSafeArea.tsx`；时间线情绪曲线/导出命名拆
  `panels/TimelineInsights.tsx`；快捷键面板的网格+背景色
  控件拆 `chrome/CanvasAppearanceControls.tsx`。
- lib 按域一文件：画布外观与批量叠放
  `lib/canvas-appearance.ts`、资产洞察
  `lib/asset-insights.ts`、UI 安全区
  `lib/ui-safe-area.ts`、镜头情绪 `lib/emotion-curve.ts`、
  导出命名 `lib/export-naming.ts`；提示词收藏归
  `lib/prompt-history.ts`、参数对比归
  `lib/generation-presets.ts`，偏好读写统一走
  `lib/prefs.ts`。
- 护栏：新模块全部进 `scripts/lint.mjs` 行数棘轮；
  `package.json` 补 version 字段，版本一致性检查
  （VERSION / package.json / APP_VERSION / CHANGELOG）
  真正四方对齐。

## 面板再拆与服务端校验集中（v1.2.9）

- 书签视角从 `panels/AssetPanels.tsx`（998→815 行）拆
  `panels/BookmarkMenu.tsx`，原文件转发导出，ZoomBar 改直连
  新模块。新功能各自成件，不往大面板里堆：资产健康/封面/
  状态筛选 `panels/AssetHealth.tsx`、提示词评分
  `panels/PromptScore.tsx`、组件状态矩阵
  `panels/UiStateMatrix.tsx`、台词统计/打印版
  `panels/TimelineDialogue.tsx`、演示条
  `chrome/PresentationBar.tsx`。新模块全部进 lint 棘轮，
  AssetPanels 棘轮 1000→830。
- 纯逻辑按域一文件：`lib/card-status.ts`（状态标记）、
  `lib/presentation.ts`（演示顺序）、`lib/prompt-score.ts`
  （提示词评分）、`lib/gen-size.ts`（生成尺寸）、
  `lib/project-health.ts`（健康度/智能封面）、
  `lib/ui-state-matrix.ts`（状态矩阵/导出预检）、
  `lib/dialogue-stats.ts`（台词统计）、
  `lib/shot-list-print.ts`（打印版 HTML）。
- 服务端校验集中到 `server/src/validation.ts`：id / 项目名 /
  标题 / 标签 / 指令 / 卡片宽高 / 生成方向等跨域 schema 一处
  定义，`server/src/actions/*` 与 `shared.ts` 全部引用；
  域内专属形状仍留在各 actions 文件，坐标/blob key/数据上限
  等纯守卫仍在 `server/src/core.ts`。

## 大面板再拆与 hooks 归档（v1.3.0）

- UI 编辑器令牌页签从 `panels/UiDesign.tsx`（1041→913 行）拆
  `panels/UiTokensTab.tsx`，`TOKEN_LABELS` 随迁并回供属性
  页签的填充/文字色下拉。新功能各自成件：看板
  `chrome/KanbanBoard.tsx`、A/B 测试 `panels/PromptAbTest.tsx`、
  使用统计 `panels/UiUsageStats.tsx`、依赖图/成片清单
  `panels/TimelineDeps.tsx`。
- 纯逻辑按域一文件：`lib/card-due.ts`（截止日期）、
  `lib/kanban.ts`（看板分组）、`lib/prompt-ab.ts`（A/B 对比）、
  `lib/outpaint.ts`（扩图预设）、`lib/board-archive.ts`
  （项目归档）、`lib/backup-reminder.ts`（备份提醒）、
  `lib/ui-usage.ts`（使用统计）、`lib/ui-tokens-export.ts`
  （令牌多格式）、`lib/shot-deps.ts`（依赖图）、
  `lib/final-checklist.ts`（成片清单）；本机偏好（归档集合、
  提醒间隔/延后）统一走 `lib/prefs.ts`。
- hooks 归档：演示模式从 App 抽 `hooks/usePresentation.ts`；
  批量扩图与 A/B 测试进 `hooks/useGenerationQueue.ts`，
  与批量出图/变体共用队列引擎，不另起生成通道。
- 护栏：新模块全部进 lint 棘轮，UiDesign 1045→930、
  App 600→590；package.json version 与依赖卫生以
  `scripts/check.mjs` 全量验证为准。

## 看板/日历独立与生成历史拆分（v1.3.1）

- 顶栏「更多」的视图入口（演示/看板/日历）从
  `chrome/TopBar.tsx`（951→933 行）拆 `chrome/TopBarViewMenu.tsx`；
  看板/日历/批量水印三个弹窗的渲染从 App 拆
  `chrome/BoardDialogs.tsx`，App 只持 boardView / 水印目标状态。
- 生成历史条（缩略图/并排对比/放回/设为本卡/首尾帧/删记录）
  从 `panels/AiPanels.tsx`（696→523 行）拆
  `panels/GenerationHistory.tsx`，状态与 mutation 留在生成面板。
- 新功能各自成件：日历 `chrome/CalendarBoard.tsx`、批量水印
  `chrome/BatchWatermarkDialog.tsx`、版本对比
  `panels/PromptVersionCompare.tsx`、流程检查
  `panels/UiFlowCheck.tsx`、时长分布/配音稿
  `panels/TimelineVoice.tsx`。
- 纯逻辑按域一文件：`lib/card-calendar.ts`（月格/提醒）、
  `lib/prompt-versions.ts`（版本 diff）、
  `lib/style-transfer.ts`（迁移预设）、
  `lib/search-suggest.ts`（搜索建议）、
  `lib/batch-watermark.ts`（批量水印导出）、
  `lib/ui-flow.ts`（流程图/跳转检查）、
  `lib/shot-duration.ts`（时长分布）、
  `lib/voice-script.ts`（配音稿）；提醒延后走 `lib/prefs.ts`。
- 护栏：新模块全部进 lint 棘轮，TopBar 965→940、
  AiPanels 700→545、MultiSelectBar 405→400；package.json
  version 与依赖卫生以 `scripts/check.mjs` 全量验证为准。

## 视图组件独立与批量分组拆分（v1.3.2）

- 甘特图/卡片依赖新件 `chrome/GanttBoard.tsx`，经
  `chrome/BoardDialogs.tsx` 调度（boardView 增加 gantt），
  顶栏视图入口 `chrome/TopBarViewMenu.tsx` 增加甘特一项。
- 批量编辑弹窗从 `panels/GenerateDialogs.tsx`（663→457 行）
  拆 `panels/BatchEditDialog.tsx`（含智能命名模式）；
  多选「更多」的预设分组（状态/扩图/风格统一/生成尺寸）从
  `chrome/MultiSelectBar.tsx`（406→376 行）拆
  `chrome/MultiSelectBatchGroups.tsx`。
- 批量生成 runner（扩图/A/B/风格统一）从
  `hooks/useGenerationQueue.ts`（311→209 行）拆
  `hooks/useBatchGeneration.ts`，共用同一队列引擎。
- 项目模板种子从 `server/src/actions/library.ts`（405→344 行）
  拆纯数据模块 `server/src/project-templates.ts`，新增
  UI 应用/产品视觉/音乐 MV 三个模板；客户端目录
  `lib/project-templates.ts` 与服务端种子由测试钉住一致。
- 新功能各自成件：提示词翻译 `panels/PromptTranslate.tsx`、
  变体矩阵 `panels/UiVariantMatrix.tsx`、评审条
  `panels/UiReviewBar.tsx`、镜头核对/字幕微调
  `panels/TimelineCheck.tsx`。
- 纯逻辑按域一文件：`lib/card-gantt.ts`、`lib/card-deps.ts`、
  `lib/prompt-translate.ts`、`lib/style-unify.ts`、
  `lib/smart-name.ts`、`lib/ui-variant-matrix.ts`、
  `lib/ui-review.ts`、`lib/shot-check.ts`、
  `lib/subtitle-timing.ts`（字幕偏移由
  `lib/timeline-keyframes.ts` 的 cue 构建统一应用）。
- 护栏：新模块全部进 lint 棘轮，GenerateDialogs 660→470、
  MultiSelectBar 400→385、useGenerationQueue 290→220、
  BoardMenu 650→640。

## 审查拆分：四大文件下 800（v1.3.3）

- `panels/ImageEditor.tsx` 1389→769：状态/指针/画布合成/保存
  逻辑拆 `hooks/useImageEditor.ts`（617 行，返回状态包，
  组件只留对话框 JSX）；`CutoutSlider` 拆
  `panels/CutoutSlider.tsx`，PNG 导出两处改直引新文件，
  ImageEditor 保留 re-export 兼容。
- `hooks/useExports.ts` 1041→596：文档类导出拆
  `useExportDocs.ts`（315 行），UI 代码导出拆
  `useExportCode.ts`（171 行），主 hook 只留 ZIP/PNG/导入/
  自动备份并 spread 三段返回值；Props 类型导出为
  `ExportsProps` 共用。
- `hooks/useBoardActions.ts` 1015→67：拆
  `useBoardMutations.ts`（385 行，含 centerWorld/
  findFreeSpot/revealSpot 以断开与 layout 的环）、
  `useBoardLayout.ts`（307 行）、`useBoardFocus.ts`
  （309 行，重复检测+定位+首开适配）；Props 导出为
  `BoardActionsProps`，子 hook 以 mutations/fitAll 显式传参。
- `chrome/TopBar.tsx` 935→254：导出菜单拆
  `TopBarExportMenu.tsx`（391 行）、更多菜单拆
  `TopBarMoreMenu.tsx`（331 行），Props 导出为
  `TopBarProps`，菜单组件收同一 props 包。
- 新功能纯逻辑 `lib/card-critical.ts`（关键路径最长链+
  里程碑状态），只在 `chrome/GanttBoard.tsx` 渲染，
  不新增入口。
- 包体积结论：SDK `buildClient` 无 splitting 选项，实测
  动态 import 内联进单文件，懒加载不减包；本轮移除未用
  依赖声明 recharts/zod，预算门不涨。下一轮拆分名单：
  useCanvasPointer（958）、UiDesign（927）、
  server shared（888）、lib core（873）、AssetPanels（815）、
  LayersPanel（810）。
- 护栏：新模块全部进 lint 棘轮；目录上限 components
  1450→950、hooks 1100→980、lib 1400→900、server 950→910。

## 审查拆分：全部文件下 800 + 状态/HIG 走查（v1.3.4）

- `hooks/useCanvasPointer.ts` 958→773：吸附几何拆纯函数
  `lib/canvas-snap.ts`（nodes/guides 显式传参，测试钉几何），
  滚轮/按钮缩放拆 `hooks/useCanvasZoom.ts`。
- `panels/UiDesign.tsx` 927→736：状态/自动保存/撤销重做/
  元素拖拽/AI 改稿品评拆 `hooks/useUiDesignEditor.ts`
  （Props 导出为 `UiDesignEditorProps`），组件只留 JSX。
- `server/src/shared.ts` 888→744：KIND_LABELS/活动日志/
  观测/限流拆 `server/src/shared-ops.ts`，shared re-export
  兼容 action 导入，内部回收站直引新文件。
- `lib/core.ts` 873→787：ZIP 写入拆 `lib/zip.ts`，
  core 以 `export *` re-export（与既有拆分同模式）。
- `lib/ui-design.ts` 820→707：parse/serialize/design.json
  拆 `lib/ui-design-io.ts`（纯函数模块，与 ui-design 的
  循环导入不触碰求值期绑定），ui-design re-export 兼容。
- `panels/AssetPanels.tsx` 815→650：跨项目资产库拆
  `panels/LibraryPanel.tsx`；`panels/LayersPanel.tsx`
  810→741：色板/类型标签拆 `panels/LayerSwatches.tsx`。
  全仓源文件至此无一超过 800 行（测试逐文件钉住）。
- 交互状态：`styles/components-*.css` 全局补禁用/加载
  （aria-busy）/错误（aria-invalid）态，`ui/Button.tsx`
  原语加 `loading`（spinner+禁用+aria-busy），Chip/
  Segmented 补 disabled；lint 新增交互状态样式门。
- HIG：浅色令牌 accent `#b54502`、success `#047857`、
  info `#0369a1`、danger `#c81e1e`、selection `#0878c8`
  （小字 ≥4.5:1、选中 ≥3:1，测试按令牌实测）；粗指针
  表单/summary 44px、芯片 36px（`styles/chrome.css`）。
- 新功能各自成件：提示词结构化编辑
  `panels/PromptStructured.tsx` + 纯逻辑
  `lib/prompt-structured.ts`（只在生成面板折叠区）；
  智能相册 `panels/SmartAlbumGrid.tsx` + 纯逻辑
  `lib/smart-album.ts`（只在资产面板筛选区）。不新增入口。
- 护栏：lint 目录上限全降 800（actions 650），新模块
  全部进棘轮。

## 审查拆分：全部文件下 700 + 参考图标注/批量压缩（v1.3.9）

审查发现 10 个源文件在 700 行以上（方案估 9 个，实测
AnimSections 701 也在列），逐个拆到 700 内，lint 目录上限
800→700（actions 650 不变），新模块全部进棘轮：

- `lib/core.ts` 787→405：离线队列/重试/ops 日志/看板 diff/
  性能评估拆 `lib/reliability.ts`，core re-export。
- `lib/ui-design.ts` 707→351：30 个组件库模块拆
  `lib/ui-components.ts`，ui-design re-export。
- `server/src/shared.ts` 744→545：生成提示词拼装/参考图
  视觉描述拆 `server/src/shared-generation.ts`，shared
  re-export。
- `panels/AnimSections.tsx` 701→453：Lottie 播放器/面板拆
  `panels/AnimLottieSections.tsx`，AnimSections re-export。
- `panels/PngExportDialog.tsx` 787→442：状态与画布操作拆
  `hooks/usePngExport.ts`（同 useImageEditor 模式）。
- `hooks/useCanvasPointer.ts` 773→647：长按菜单/边缘自动
  滚动拆 `hooks/useCanvasPointerAux.ts`，共享 CanvasDrag 类型。
- `panels/ImageEditor.tsx` 769→506：文字/图形层面板拆
  `panels/ImageTextPanel.tsx`（收 hook 状态对象）。
- `panels/LayersPanel.tsx` 741→366：单层编辑器拆
  `panels/LayerEditor.tsx`，Props 类型导出为 LayersPanelProps。
- `panels/UiDesign.tsx` 737→637：左面板（组件库/图层树）拆
  `panels/UiDesignLeftPanel.tsx`。
- `chrome/CanvasWorld.tsx` 703→494：连线层（路径/标签/插入
  菜单）拆 `chrome/CanvasEdgeLayer.tsx`，Props 导出为
  CanvasWorldProps。
- 新功能各自成件：参考图标注纯逻辑
  `lib/reference-annotations.ts`（位置词/编号行/圈注绘制，
  生成链路在 image-tools + server core/shared-generation
  接入，不新增入口）；批量压缩 `lib/batch-compress.ts` +
  `chrome/BatchCompressDialog.tsx`（入口只在多选「更多」
  菜单，与批量水印共用 App 的 batchImageTool 状态，
  App 行数不涨）。

## 审查拆分：全部文件下 600 + 性能剖析/生成成本统计（v1.4.0）

审查发现 14 个源文件在 600 行以上（最大 kind-meta 670），
逐个拆到 600 内（最大 UiDesign 599），lint 目录上限
700→600（actions 650→600），新模块全部进棘轮：

- `lib/kind-meta.tsx` 670→395：IP-Adapter/InstantID 条目拆
  `lib/kind-meta-adapter.tsx`，KIND_META spread 合并，
  条目类型导出为 KindMetaEntry。
- `panels/DataPanel.tsx` 668→479：运行状态页签拆
  `panels/OpsTab.tsx`（含本轮性能剖析/生成成本统计）。
- `panels/AssetPanels.tsx` 650→577：资产行拆
  `panels/AssetRow.tsx`。
- `hooks/useCanvasPointer.ts` 647→592：Props 类型与平移
  拖拽工厂进 `hooks/useCanvasPointerAux.ts`。
- `panels/UiDesign.tsx` 637→599：AI 页签拆
  `panels/UiDesignAiTab.tsx`（收 ed 状态对象，同左面板）。
- `panels/BoardMenu.tsx` 632→422：卡片模板/资产头拆
  `panels/CardTemplatesPanel.tsx`，BoardMenu re-export。
- `panels/AiChatComposer.tsx` 622→511：发送记录/AI 结果拆
  `panels/AiChatResult.tsx`，结果类型导出为 AiChatResultData。
- `lib/video.ts` 620→488：台词/字幕/音频拆
  `lib/video-audio.ts`，video re-export。
- `lib/animation.ts` 619→304：GIF/WebP 编码拆
  `lib/anim-encode.ts`，animation re-export。
- `lib/ui-critique.ts` 617→288：助手函数/一键修复/间距
  检查拆 `lib/ui-critique-fix.ts`，ui-critique re-export。
- `panels/TimelinePanel.tsx` 617→412：预览/主体面板拆
  `panels/TimelinePreview.tsx`，TimelinePanel re-export。
- `hooks/useImageEditor.ts` 611→592：画笔栅格化拆
  `lib/brush-paint.ts`。
- `server/src/actions/ai.ts` 608→397：UI 设计/发到对话拆
  `server/src/actions/ai-ui.ts`，aiActions spread 合并。
- `canvas/cards/CardTopBar.tsx` 602→565：Props 类型拆
  `canvas/cards/CardTopBarProps.ts`，CardTopBar re-export。
- 新功能各自成件：性能剖析纯统计 `lib/perf-profile.ts`
  + OpsTab 内 3 秒 rAF 采样（入口只在运行状态，与画布
  性能同页）；生成成本统计纯聚合
  `server/src/generation-stats.ts` + generationStats 动作
  + OpsTab 展示（按生成次数，不估算金额）。
- 包体积预算收紧：CSS 110KB→90KB、合计 1.66MB→1.64MB，
  JS 守 1.55MB。

## 壳层几何统一（v1.6.68）

- 画布外框锚定宿主根容器的 padded content box（`base.css`），
  不再 `fixed + 100dvh` 绕过宿主顶栏/底栏占位；生成根与
  hatch 根封死滚动。
- `lib/shell-layout.ts` 只负责根滚动复位（focus / dialog /
  visualViewport / resize 后）与 chrome 几何契约；面板和侧栏
  内部滚动不归它管。软键盘被遮条由 `lib/visual-viewport.ts`
  纯逻辑计算、守卫发布 `--kb-inset`，底部槽位统一加该 inset
  （v1.6.97，键盘关闭/桌面为 0）。
- 顶栏、侧栏、横幅、侧面板、小地图、时间线、底栏与 AI 胶囊
  共用 `tokens.css` 的 `--chrome-*` 几何令牌和 `chrome.css`
  的槽位类；侧栏高度按画布实际高度百分比计算，打开/缩放时
  回到首个工具。
