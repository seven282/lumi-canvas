# 无限画布工作台（lumi-canvas）

**简体中文** · [English](README.en.md)

为视频生成组织角色资产、并做 App/Web UI 设计的无限画布工作台：
人物、镜头、提示词、主体、UI 画板、Lottie 等卡片自由排布连线，
AI 生成、卡面播放、资产包与代码/工作流导出，一处完成。

[![CI](https://github.com/seven282/lumi-canvas/actions/workflows/ci.yml/badge.svg)](https://github.com/seven282/lumi-canvas/actions/workflows/ci.yml)
![版本](https://img.shields.io/badge/version-1.7.32-blue)
![运行时](https://img.shields.io/badge/runtime-Muse%20Space%20%2B%20Bun-lightgrey)
![许可](https://img.shields.io/badge/license-AGPL--3.0%20%2B%20Commercial-orange)

> 双许可开源项目：AGPL-3.0 + 商用授权（见下「许可证」）。
> 当前版本见 `VERSION`（与本页及
> [`README.en.md`](README.en.md) 徽章、`package.json`、
> 画布内 `APP_VERSION`、`CHANGELOG.md` 由
> `scripts/check-version.mjs` 强制一致）；变更记录见
> [`CHANGELOG.md`](CHANGELOG.md)。

> **资产边界**：本仓库只分发代码。从 GitHub 安装打开的是
> **空画布**——项目、卡片、图片、视频等用户资产存放在
> 各自 Space 的数据库与 blobs 里，**不随仓库分发**，
> 仓库里没有作者的资产文件（`scripts/check-leak.mjs`
> 门禁拦截数据库/blobs/.env/白名单外媒体/密钥样式，
> 本地与 CI 同跑）。商用闭源/SaaS 须另行取得书面商用
> 授权（见「许可证」）。
>
> **双版本**：随代码分发的模型配置是空的，不预填任何
> 人的密钥。原版 BYOK 可自定义接口地址；公开版由
> `scripts/make-public.mjs` 从同一份代码生成——保留
> BYOK 配置（填自己的密钥、仅存自己空间、作者看不到、
> 服务端遮蔽不回显），但只留预设厂商官方固定地址、
> 无自定义 baseUrl，sendToChat 发到使用者自己的聊天，
> 打开为空画布。边界与生成步骤见
> [`docs/PUBLIC.md`](docs/PUBLIC.md)。

## 目录

- [功能总览](#功能总览)
- [快速开始](#快速开始)
- [架构](#架构)
- [工程化](#工程化)
- [文档索引](#文档索引)
- [贡献](#贡献)
- [安全](#安全)
- [许可证](#许可证)

## 功能总览

### 画布

- 多项目无限画布：平移/缩放、框选多选、分组、对齐吸附、
  书签视角、小地图、全局搜索、命令面板
- AI 助手弹窗顶部去白条、标题上移，拖动热区不可见保留
- 卡片翻转：图片/形状卡水平/垂直翻转（Shift+H/V，多选绕
  选区中心镜像，文字不镜像），画布与 PNG 导出一致
- 多选对齐键盘：Alt+A/D/W/S/H/V 对齐左/右/上/下/水平居中/
  垂直居中（与对齐菜单同一逻辑，锁定卡不参与）
- 锁定/隐藏键盘：Ctrl/Cmd+Shift+L 锁定/解锁、Ctrl/Cmd+Shift+H
  隐藏/显示选中卡（与顶栏锁、眼睛同一逻辑，混合状态先全锁/全藏）
- 编组/解组键盘：Ctrl/Cmd+G 编组、Ctrl/Cmd+Shift+G 解组选中卡
  （与多选栏菜单同一逻辑，编组至少 2 张、解组整组解散）
- 15 种卡片：文字、人物、图片、提示词、镜头、备注、主体、
  画框、形状、音频、UI 画板、Lottie、评论及参考图类卡片，
  卡片间连线表达关系；卡内图层（文字/图片/背景/描边/形状）
- 视图：画布、看板、日历、甘特图（关键路径、里程碑、
  截止日期、卡片依赖）
- 安全网：撤销/重做、版本快照（自动/手动/恢复前备份）、
  回收站、活动日志；选中只显示描边与顶栏，不自动弹窗
- 数据一致性：项目乐观锁（旧设备整板恢复被原子拒绝）、
  外键与枚举 CHECK 约束、容量与字节预算守卫、截断明示
- 中英文双语：顶栏「…」菜单一键切换中文/English，全站
  即时一致（菜单/弹窗/面板/帮助/toast），记住选择、首次
  跟随系统，用户卡片内容不译，日期数字按语言格式化
- 性能剖析：运行状态里 3 秒帧采样算 FPS/P95/卡顿帧，
  给流畅模式建议；与画布性能、生成成本统计同一入口
- 大板全量视口化：超过 400 张卡只加载当前视口与相关连线，
  平移/缩放增量加载、远卡淘汰（常驻上限 900，选中/编辑/
  拖拽不丢）；导出/全选/撤销确需整板时分页拉全并可取消，
  切板中止旧请求，不再后台整板回填；小板保持整板直读。
  运行状态显示首屏/平移增量/淘汰/整板分页/取消指标

### AI 生成

- 文生图生成与生成队列、生成历史、失败重试、批量生成
- 提示词工程：结构化编辑（主体/场景/动作/风格/光线/镜头）、
  版本对比、A/B 测试、翻译、评分、模板与收藏
- 参考图与主体一致性卡片（画布内生成时参考图先转成
  文字描述再出图，不直接传图、不能锁脸；强度与种子
  只是提示词措辞）、风格预设/迁移/批量统一、
  扩图预设、ComfyUI 工作流导出
- 参考图标注：定稿图上圈注写意见，生成时编号圈烧进送去
  转文字描述的参考图副本、意见拼进提示词，导出资产包同步列出
- 生成成本统计：运行状态里按生成次数看今天/近 7 天/
  近 30 天、近 14 天趋势、方向与项目排行（不估算金额）
- 对话模板库：「与 AI 对话」按引用卡类型出模板
  （改图/镜头/UI/提示词/通用），点选填入输入框可改再发，
  收藏与最近使用存本机，快捷标签优先显示
- 主体资产包：主体卡主图+最多 3 张辅助图+音色+@名整包
  存入主体资产库，跨项目整包放入（辅助图自动连线挂回）
- 对话 @引用：输入 @ 按 @名引用主体（自动带主图与辅助图）
  或任意卡片，发送走既有引用通道
- 风格描述强度：生成时选一张风格参考图，先转成画风文字
  描述只借画风，强度滑杆改提示词措辞的强弱，可与主体
  参考图同时用

### UI 设计

- UI 画板编辑：iOS/HIG 与 anti-slop 设计模式、走查检查与
  自动修复建议、安全区/状态矩阵/变体矩阵
- 设计令牌管理与导出、组件使用统计、原型流程跳转检查
- 代码导出：只导出选中卡片，图标内联 SVG，产物可直接改

### 视频

- 分镜卡：镜号排序、景别/机位/动作/台词/时长等字段，
  镜头角色（分镜/参考/封面/成片）分开计数，参考与成片
  不计入分镜导出；图片不回填成视频
- 节点分离与自动连线：提示词独立成卡（单一数据源）、
  主体参考图/分镜图/视频片段/成片五类节点；生成回填自动
  建链 提示词/主体→分镜图→视频片段→成片（幂等），手动
  连线按类型校验方向、非法双语拒绝，点选连线可删/改指向；
  「智能整理→节点分离」幂等迁移存量项目，改提示词重生成
  落新卡成分支、不覆盖旧图
- 卡面播放与下载：分镜卡、成片卡在卡面直接播放单条真
  视频，右上角下载这一条；画布不做剪辑与合并，成片在
  画布外逐镜生成合并，精剪走外部剪辑工具
- 图生视频：镜头卡顶栏逐镜生成（自己的视频模型 Key），
  首尾帧与主体定妆图随镜提交，状态存镜头卡
- 多关键帧镜头：每帧可写描述，生成提示词与剪辑清单
  自动带上；转场/关键帧/字幕等已存字段保留并随导出带出
- 导出交接：剪辑清单、EDL、FCPXML、OTIO、FCP7 XML、
  SRT/ASS 字幕、视频包与分镜批量 ZIP 都在「导出」里，
  字幕无背景条（描边/阴影）
- 代码审查执行：回填/下载安全、快照限流、字段防伪、
  搜索服务端化（详见 CHANGELOG 1.6.61）
- AI 助手底部抽屉（半屏/全屏/收起拖拽吸附、记住高度、
  键盘只压缩不移位）；Web 端底边与底部栏同一水平线、
  限宽避让左下小地图与底栏，助手打开时左下簇保持可见；
  移动端底栏只留撤销/重做/缩放/适应/AI/更多
- 字幕拆条：长台词导出 SRT/ASS 自动拆成可读短条
- 图片动画：12 种预设，导出 GIF/WebP/MP4；Lottie 播放与导出
- 镜头清单核对、音频响度检查、视频资产包导出

### 资产

- 资产列与跨项目素材库、卡片模板、智能相册、智能命名、
  智能搜索建议、重复资产清理、资产健康检查
- 图片工具：透明 PNG 精细抠图（自动去白边/脚下阴影、羽化/收缩/扩张、笔刷修补、三底预览、批量打包）、批量水印、
  批量压缩（预设/长边/格式/质量，报体积节省）、格式转换；
  导出可选保存文件夹（浏览器支持时）
- 项目归档与模板、备份提醒、整项目 JSON 与 JSON Canvas（.canvas）导入导出

## 快速开始

画布运行在 Muse Space 运行时中（React 客户端 + 类型化
server actions + SQLite + blob 存储），不在本地起服务。
本地可跑全部生产门禁与纯逻辑测试（零依赖脚本，只需 Bun）：

```bash
bun scripts/check.mjs   # 全部生产门禁（版本/README 双语同步/lint/format/依赖/API 文档/包体积/测试/覆盖率）
bun test tests          # 只跑测试（项数以输出为准，不写死）
git config core.hooksPath .githooks   # 启用 pre-commit 门禁（每 clone 一次）
```

## 架构

```
client/src/
  App.tsx              组合层：hooks 调用 + 页面拼装，不写业务
  components/ui/       基础组件库（按钮/菜单/弹窗/输入/反馈，只写一份）
  components/chrome/   应用框架（顶栏/左栏/缩放栏/右键菜单/画布层/视图）
  components/canvas/   画布专属组件（cards/ 按 kind 拆卡片）
  components/panels/   面板组件（属性/生成/UI 设计…，inspector/ 按字段组）
  hooks/               状态与逻辑 hooks（拖拽/快捷键/生成队列/导出…）
  lib/                 纯逻辑、设计令牌、类型（可单测，无 DOM 依赖为主）
  styles/              CSS 分层：tokens/base/motion/components/chrome
server/src/
  actions.ts           入口：合并 actions/ 二十二个域文件（boards/boards-viewport/boards-snapshots/nodes/
                       nodes-clone/nodes-edges/nodes-flow/media/generation/
                       generation-place/library/ai/ai-ui/bookmarks/
                       subject-assets/subject-aux/ops/ops-trash/
                       ai-models/import-cards/video-gen/video-final/i18n，共 87 个 action），viewer 角色
                       写守卫在此包裹
  schema.ts            Drizzle 数据模型（见下）
  shared*.ts / core.ts 校验、限流、日志脱敏与服务端纯逻辑
tests/                 单元 + 安全 + 组件护栏 + 行为测试（bun:test）
scripts/               零依赖生产门禁（check.mjs 串联全部）
drizzle/               数据库迁移（只向前，不改已应用迁移）
```

**数据模型**（SQLite，`server/src/schema.ts`）：`boards` 项目
（含乐观锁 `rev`）、`nodes` 卡片（kind + 位置尺寸 + JSON 字段 +
图片 blob key）、`edges` 连线、`snapshots` 版本快照、
`generations` 生成历史、`card_templates` 模板、
`view_bookmarks` 书签视角、`trash_items` 回收站、
`activity_log` 活动日志、`ops_log` 可观测/限流、
`ai_models` 自有 AI 模型配置（BYOK，Key 明文存服务端、
导出/备份不含，见 SECURITY.md）。卡片与连线
随项目级联删除，连线两端由复合外键保证同项目；快照/生成/
书签在项目进回收站时保留、恢复时重挂。图片与音频字节存
blob 存储，数据库只存 key；用户数据（`app.db`、资产图片）
不进仓库。

**分层规则**：基础组件只写一份、设计令牌一处管理、图标只用
Lucide、一个功能一个入口（Figma/即梦标准）、纯逻辑进 `lib/`
并配测试。细节见 [`docs/COMPONENTS.md`](docs/COMPONENTS.md)。

## 工程化

- **门禁**：`bun scripts/check.mjs` 一条命令跑完版本一致性
  （含中英文 README 徽章与 action 数同步）、lint（禁
  any/console/密钥、图片 alt+懒加载、交互状态样式、文件
  行数棘轮）、typecheck、设计令牌覆盖、format、依赖卫生、
  工作流护栏、迁移备份表期限、API 文档新鲜度、包体积
  预算、全部测试与覆盖率门禁。任一红，整体红。
- **文件上限**：全仓源文件 ≤600 行，目录护栏同步收紧
  到 600，棘轮只降不升。
- **类型安全**：TypeScript strict + noUncheckedIndexedAccess
  等全开；87 个 action 全部有 Zod 请求/响应 schema，
  客户端经 `client/src/api.ts` 类型化调用。
- **安全**：上传魔数校验、坐标/blob key 边界校验、导出转义
  与 CSV 公式注入中和、外链打开策略（只允许 http/https/
  邮箱/电话，不安全 scheme 拦截）、生成接口限流、日志脱敏、
  viewer 角色服务端写守卫。见 [`SECURITY.md`](SECURITY.md)。
- **版本规则**：语义化版本，修订号满 100 进次版本
  （如 1.6.99 → 1.7.0）；每轮优化同步 `VERSION`、
  `package.json`、`APP_VERSION`、`CHANGELOG.md` 与中英文
  README 的版本徽章和功能总览，门禁校验一致后打
  `vX.Y.Z` tag。
- **工作流**：CI（推送/PR 跑全门禁，只读权限）、
  Release（打 tag 校验版本后自动发版，说明取自
  CHANGELOG）、Dependabot（每周一依赖更新 PR）三套
  已自动生成并由门禁护栏维护；因 GitHub App 无
  Workflows 权限，源码同步排除 `.github/workflows/`；
  远端工作流已生效（经浏览器更新），无需再手动粘贴，
  今后改工作流文件仍经浏览器更新远端，见
  [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md)。
  CI 装不了 SDK（`file:` 依赖）时，测试自动用
  `tests/sdk-shim.ts` 替身跑同一套用例（v1.3.8），
  本地仍跑真实 SDK；工作流文件改动后需按
  docs/WORKFLOWS.md 经浏览器更新远端。

## 文档索引

| 文档 | 内容 |
| --- | --- |
| [`docs/ENGINEERING.md`](docs/ENGINEERING.md) | 生产工程化总览（规范/类型/覆盖率/预算/安全/可观测） |
| [`docs/COMPONENTS.md`](docs/COMPONENTS.md) | 组件工程化规范（目录、组件库、令牌、护栏、拆分记录） |
| [`docs/API.md`](docs/API.md) | API 文档（自动生成，87 个 action，勿手改） |
| [`docs/I18N.md`](docs/I18N.md) | 中英文双语实现与词表维护 |
| [`docs/MIGRATIONS.md`](docs/MIGRATIONS.md) | 数据库迁移模型（外键/CHECK/乐观锁） |
| [`docs/E2E.md`](docs/E2E.md) | 端到端路径与行为测试说明 |
| [`docs/RUNBOOK.md`](docs/RUNBOOK.md) | 运维手册（日常检查、故障、发布与回滚） |
| [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md) | GitHub 工作流（CI/Release/Dependabot 与远端生效状态） |
| [`CHANGELOG.md`](CHANGELOG.md) | 变更记录（每版功能、拆分与门禁实测） |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | 分支、测试、版本与发布约定 |
| [`SECURITY.md`](SECURITY.md) | 安全策略与已有防护 |
| [`TEST-REPORT.md`](TEST-REPORT.md) | 质量审计与测试报告 |

Issue/PR 模板在 `.github/` 下。

## 贡献

欢迎 Issue 与 PR。提交前请读
[`CONTRIBUTING.md`](CONTRIBUTING.md)：分支命名、测试要求、
生产门禁与版本发布约定都在里面；其中「贡献者授权」是
双许可成立的前提，提交贡献即表示同意贡献可按
AGPL-3.0 与商用条款再授权，不能授予者请先开 Issue 讨论。

## 安全

漏洞报告方式与已有防护见 [`SECURITY.md`](SECURITY.md)。
请不要在公开 Issue 里贴漏洞细节、密钥或用户数据。

## 许可证

Copyright (C) 2026 Junyu Ning (GitHub: seven282)

本项目采用**双许可**，任选其一：

- **AGPL-3.0-only**（[`LICENSE`](LICENSE)）：可自由使用、
  修改、分发，包括商用；但分发修改版须以 AGPL-3.0 提供
  完整对应源码，修改版通过网络提供服务时须按第 13 条向
  用户提供对应源码。第 11 条含贡献者专利授权，提起专利
  诉讼者授权终止。
- **商用授权**（[`LICENSE-COMMERCIAL.md`](LICENSE-COMMERCIAL.md)）：
  想闭源分发、嵌入专有产品，或以 SaaS 形式提供服务而不
  公开对应源码，须先向版权持有人取得单独书面商用授权；
  专利与商标条款以签署协议为准，两种许可均不授予商标权。
