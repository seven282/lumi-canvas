# 组件工程化规范

目标：HTML（结构）/ CSS（样式）/ JS（逻辑）分别统一管理，
一个功能一个组件，避免重复造轮子。功能不变，只拆结构。

## 目录

```
client/src/
  App.tsx                  组合层：画布逻辑 + 页面拼装（不再放基础组件）
  components/
    ui/                    基础组件库（只写一份，全站复用）
      Button.tsx           Button / IconButton / DarkBarButton / DarkBarDivider
      Menu.tsx             MenuItem / MenuGroup / MenuDivider / ContextMenuItem
      Dialog.tsx           DialogShell（遮罩 + 手机底部 sheet / 桌面居中）
      Input.tsx            Input（field / pill）/ Textarea
      Feedback.tsx         Spinner / EmptyState / Toast
      Controls.tsx         Segmented / AdvancedFold / HelpSection
      index.ts             统一出口：从 "../ui" 导入，不深挖文件
    canvas/                画布专属组件（NodeCard 卡片 / SafeImage /
                           OverlaySvg …）
    panels/                面板组件（Inspector 属性 / AiPanels 生成与
                           AI 对话 / BoardMenu 项目菜单 / LayersPanel
                           图层 / TimelinePanel 时间线 / AssetPanels
                           资产与书签 / HistoryPanel 历史 / AnimSections
                           动画与 Lottie / GenerateDialogs 生成弹窗 /
                           ImageEditor 图片编辑 / PngExportDialog /
                           DataPanel 数据 / SidePanelHeader /
                           OnboardingGuide / ExportMenuItem / UiDesign /
                           Minimap / GlobalSearch …）
  hooks/                   React hooks（usePresence …）
  lib/                     纯逻辑与数据（core / ui-design / animation /
                           video / lottie / tokens / types / motion / prefs /
                           kind-meta 卡片类型注册表 / node-utils 卡片
                           摘要与排序 / text-style 文字卡 / prompt-pack
                           提示词包 / export-pack 导出包 / comfy-workflow /
                           save-file 保存对话框 / overlay-canvas /
                           image-canvas / drop-files / fields 表单字段
                           宏（唯一来源）/ canvas-png 画布导出图 /
                           image-tools 图片处理与抠图 / anim-export
                           动画导出 / app-shared 共享类型与小工具）
  styles/                  CSS 分层（见下）
    index.css              入口：按级联顺序导入各层
    tokens.css             设计令牌：颜色 / 圆角 / 动效 / 状态色（唯一来源）
    base.css               文档、壳、玻璃拟态、画布点阵、旧 WebView 兜底
    motion.css             动效系统：关键帧与进出场类
    components.css         ui 组件规格（.ui-btn / .menu-* / .dark-bar-* / .ui-input）
    chrome.css             应用框架：工具条、资产栏、提示、触控区
server/src/                actions（接口面）/ shared（schema 与
                           helper，唯一来源）/ schema / core（服务端
                           纯逻辑）/ ui-design-build（UI 设计构建器）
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
3. **设计令牌一处管理**：颜色、圆角（10/14/20/24）、字号、
   间距、阴影、动效时长/曲线都在 `styles/tokens.css`；
   JS 侧镜像在 `lib/tokens.ts`（卡片色板、图标尺寸、动效毫秒）。
   改一处，全站生效；主题切换（深/浅）只换令牌值。
4. **图标统一 Lucide**：全站只用 `lucide-react` 一套，
   尺寸走 `ICON_SIZE`（13/15/18/22）；禁止混用其他图标库、
   禁止在 ui 组件里手写 SVG 图标（画布图形 SVG 除外）。
5. **导出复用同一套**：UI 设计模式导出的 HTML/React/CSS
   令牌（`lib/ui-design.ts` 的 `exportTokens`）与画布共用
   令牌命名，导出代码不另发明一套颜色/圆角。
6. **新组件落位**：通用 → `components/ui`；画布专属 →
   `components/canvas`；面板/弹窗 → `components/panels`；
   纯逻辑 → `lib`；状态逻辑 → `hooks`。新增 ui 组件必须
   同步更新本文件目录与 `components/ui/index.ts` 出口，
   护栏测试会检查。
7. **App.tsx 只做组合**：新功能优先拆到上述目录；
   App.tsx 行数有护栏上限（棘轮，只降不升，见测试）。

## 组件目录

| 组件 | 用途 | 关键参数 |
|---|---|---|
| `Button` | 弹窗/面板胶囊按钮 | `variant: primary/ghost/danger` |
| `IconButton` | 圆形图标按钮（关闭/工具） | `variant: ghost/plain`，必须有 `aria-label` |
| `DarkBarButton` | 深色悬浮顶栏按钮 | `iconOnly` 方形图标位 |
| `DarkBarDivider` | 深色顶栏分组竖线 | — |
| `MenuItem` | 菜单行 | `sub` 缩进、`tone: danger/confirm` |
| `MenuGroup` / `MenuDivider` | 菜单分组标题 / 分隔线 | — |
| `ContextMenuItem` | 右键菜单行 | `label / hint / danger` |
| `DialogShell` | 弹窗遮罩壳 | `onClose`，子节点为面板 |
| `Input` / `Textarea` | 文本输入 | `variant: field/pill` |
| `Spinner` | 加载圈（全站唯一旋转图标） | `size` |
| `EmptyState` | 空状态（徽章+标题+提示+下一步） | `icon/title/hint/actionLabel` |
| `Toast` | 类型化提示（成功/错误/信息+动作） | `notice/leaving/onDismiss` |
| `Segmented` | 分段选择行（速度/循环…） | `label/value/options/onChange` |
| `AdvancedFold` | 高级设置折叠（默认收起） | `label/hint` |
| `HelpSection` | 帮助折叠节 | `title` |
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
| `LayersPanel` / `TimelinePanel` / `AssetList` | 图层 / 时间线 / 资产列表 | `components/panels/` |
| `ImageEditor` / `PngExportDialog` / `DataPanel` | 图片编辑 / PNG 导出 / 数据面板 | `components/panels/` |
| `FIELDS` | 表单字段限制（镜像服务端 schema，唯一来源） | `lib/fields.ts` |

## 验证

```bash
bun test tests                  # 含组件护栏测试
bun run typecheck               # client + server 严格类型
bun scripts/check-version.mjs   # 版本一致性
```

## 剩余拆分路线（按方案逐轮推进，每轮跑测试防回归）

第3轮（v0.11.0）已完成：App.tsx 22937→9672 行。NodeCard、
Inspector、全部面板与弹窗、图片/动画工具、FIELDS 宏、服务端
shared.ts 均已独立成文件，App.tsx 只剩组合层（画布状态与拼装）。

后续轮次顺序：

1. App 组合层内部再拆 hooks：拖拽/缩放/框选/快捷键/生成队列
   从 App 抽到 `hooks/`（useCanvasDrag、useSelection、
   useShortcuts、useGenerationQueue）。
2. 服务端：`server/src/actions.ts`（约 2970 行）按域拆
   `actions/boards.ts`、`actions/nodes.ts`、
   `actions/generation.ts`、`actions/export.ts` 后在入口合并
   （shared.ts 已先行抽出）。
3. NodeCard 按 kind 再拆 `components/canvas/cards/`
   （人物/镜头/图片/UI/音频…）；Inspector 按 kind 拆字段组。
4. 每拆一轮：App.tsx 行数棘轮只降不升，`bun test tests` +
   typecheck 全过才升版本同步仓库。
