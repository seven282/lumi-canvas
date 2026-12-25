# 生产工程化总览

对齐大厂生产标准（shipwright），v1.1.0 全部落地。原则：
门禁必须能在本仓库的真实约束下运行——依赖含 `file:` 路径
（Space SDK 未发布到 npm），GitHub CI 无法 `bun install`，
所以全部检查是零依赖脚本（`scripts/*.mjs` + `bun:test`），
本地、pre-commit、CI 跑同一套；类型检查与构建在 Space
运行时执行（每次构建自动跑）。

## 一条命令

```bash
bun scripts/check.mjs   # 全部生产门禁
```

依次跑：版本一致性 → lint → typecheck → 令牌覆盖 → format
→ 依赖卫生 → 工作流护栏 → API 文档新鲜度 → 性能预算 →
全部测试 + 覆盖率门槛。任一红，整体红。typecheck 在本地/
pre-commit 以真实 SDK 类型跑全量 client+server；CI 装不了
file: 的 SDK，改用 scripts/sdk-type-shim.d.ts 建模 SDK
表面 + gate-deps composite 装 @types/react，跑
client+server 全量源码（components/hooks/App/main 全含，
scripts/check-typecheck.mjs）；CI 未覆盖的只有真实 SDK
类型精度与真实包体积预算，工作流摘要明示。
启用提交前检查（每 clone 一次）：

```bash
git config core.hooksPath .githooks
```

## 代码规范

- `scripts/lint.mjs`（权威门禁）：禁 `any`、`@ts-ignore`、
  `console`、`debugger`、`eval`/`new Function`、
  `dangerouslySetInnerHTML`、src 内 TODO/FIXME、硬编码密钥
  模式；每个 `<img>` 必须有 `alt` + `loading` + `decoding`；
  图标只用 lucide-react；禁直连已移除的 recharts/zod；
  文件行数棘轮（全仓源文件 ≤600，CSS 文件同样纳入行数
  棘轮、按现值只降不升），只降不升。另有评审棘轮：值导入
  循环零容忍、未用导出零容忍、hooks 依赖数组启发式检查
  （无 react-hooks 插件，死禁用注释已删）、:hover 必须在
  hover 媒体内、color-mix/:has/dvh 兼容计数、rgba 字符串、
  truncate 须带 title、text-caption 用量、i18n 未全译文案
  数、带插值模板串未全译片段数、title= 用量（触摸端
  不可达）、裸 menu-panel 类、仅测试引用导出数、>550 行
  文件数、测试文件 ≤600 行、await touchBoard 零容忍
  （rev 同批）、opacity-0 颜色入口焦点补偿——上限均为
  落地时实测值，只减不增。未用导出范围含
  lib/components/hooks/server（actions 注册表除外）。
- `scripts/format-check.mjs`：LF、无行尾空白、无 Tab 缩进、
  文件末尾换行、import 双引号、行尾双分号；`--fix`
  自动修复行尾空白/末尾换行。
- 编辑器侧：`.editorconfig` + `.prettierrc.json`。无
  ESLint 配置（旧配置引用了从未安装的插件，评审 164 已
  删除）；`scripts/lint.mjs` 是唯一 lint 权威。盲区明示：
  lint 是正则规则集不是 AST，react-hooks exhaustive-deps
  靠启发式（缺依赖数组/重复依赖/无依赖 useEffect 计数），
  漏报误报都可能；format 不强制分号/行宽/尾逗号
  （.prettierrc 仅编辑器参考）。零依赖约束（CI 装不了
  file: 依赖）解除后优先 vendor prettier/eslint 或用
  bun 内置能力把 format --check 与 hooks 规则纳入
  check.mjs。

### 大文件拆分清单（审查 #407/#547）

行数棘轮（`scripts/lint-file-ratchets.mjs`，上限只降不升、
重复登记与失效条目直接报错）防增长；当前 >500 行文件
由 lint 的 over-500 棘轮计数并在超限时列名，本文不再
写死行数清单（曾与实测脱节，#547）。拆分时按域抽出、
原文件保留 re-export 兼容导入，拆完同轮下调棘轮；
App 装配层与 server shared/board-guard 已按此拆分。

## 类型安全

- `tsconfig.base.json`：`strict` + `noUncheckedIndexedAccess`
  + `noUnusedLocals/Parameters` + `verbatimModuleSyntax` 等
  全开，client/server 共用。
- `any` 清零（v1.1.0 修掉最后一处），lint 防扩散。
- 服务端边界：85 个 action 全部有 Zod request/response
  schema（冒烟测试守卫），坐标/数据/blob key 有边界校验。
  集成测试经每个 action 自己的 request schema 解析后调
  handler（与运行时一致），覆盖 85/85 个 action（生成类
  用可注入假实现：generate_media/inference/spawnTask/
  BYOK fetch，含源卡生成中被删与失败清理路径）；底部
  覆盖断言下限 83 只升不降。

## 测试与覆盖率

- `bun test tests`：单元 + 安全 + 组件护栏 + 行为 + 可观测
  + 冒烟。行为测试（`tests/behavior-*.test.*`）测状态迁移
  （键盘/菜单导航/拖拽吸附/本地存储校验等纯逻辑层）；
  未装 happy-dom/jsdom（CI 装不了 file: 依赖），DOM 事件
  层暂以逻辑层覆盖。源码字符串断言（tests 里
  `readFileSync` 次数）由 lint 棘轮封顶只降不升，新覆盖
  写行为测试。`optimize-*`/`review-*` 按轮次命名的存量
  文件每份混多个域，逐份 describe 标题即域索引
  （`grep describe tests/optimize-*.test.ts`），合并改名
  留到无并行改动的轮次整批做，避免与在途编辑冲突。
- 覆盖率三档报表（`scripts/check-coverage.mjs`）：核心档
  （client lib 全部文件全枚举 + server core/validation，
  未被测试触达按 0%+估计分母计）按 bun lcov 可执行行/
  函数计数（评审 18 改口径，旧文件行数加权含注释/类型
  已废弃）硬门槛行 ≥96.4%、函数 ≥92.3%，低于 50% 行
  覆盖的核心文件数棘轮只减不增且每轮列明文件名。其余
  档同法全枚举并强制下限（实测-0.5）：
  components+hooks 行 ≥93.3%、函数 ≥78.3%；
  components 行 ≥94.1%、函数 ≥75.6%；
  hooks 行 ≥91.0%、函数 ≥86.1%；
  server/actions 行 ≥95.4%、函数 ≥91.6%；
  server/all 行 ≥94.7%、函数 ≥88.1%；
  total 行 ≥94.5%、函数 ≥83.9%；entry 行 ≥99.0%、函数 ≥55.7%（total 实测行 95.07% 达标）（v1.6.95 probe95
  批次实测后上调，91.18% → 95.07%；分片运行 DA 并集，
  函数为分片 FNH 最大值合并的保守下界）。旧的 90/90 是
  未加权均值且只算 bun 输出里出现的文件，会被小文件
  稀释、盲区不扣分，已废弃。
- E2E 冒烟分两层：`tests/smoke.test.ts` 静态层（启动路径、
  action 注册表、迁移序号、门禁文件齐全，CI 可跑）；真实
  浏览器层是每次 Space 构建的审计探针（桌面 + 手机视口、
  控制台错误、溢出、截图）。

## 性能预算

- `scripts/check-bundle.mjs`：JS ≤1.68MB、CSS ≤112KB、
  合计 ≤1.792MB，另有 gzip 预算（JS ≤544KB、CSS ≤21.5KB、
  合计 ≤565KB；v1.7.10 去冗余后新鲜构建实测小步，理由见 check-bundle 与 CHANGELOG）与按目录/模块体积 Top10 的源码体积报表。预算
  只降不升、新重量须等量置换（v1.6.48 第 9 轮 37 项净增后
  按实测小步上调 gzip/源码预算，见 CHANGELOG，此后棘轮
  只降）；CI 构建不出产物，两套
  工作流以 `BUNDLE_BUDGET_SKIP=1` 显式声明，脚本改跑
  client/src 源码体积近似预算（评审 145），缺声明直接
  红（本地/pre-commit 守真实包预算），报表照常打印。
- 图片：卡片图经 SafeImage 懒加载 + 缩略图优先；全部
  `<img>` 带 `loading`/`decoding="async"`（lint 守卫）。
- 首屏：index.html 启动兜底 + 慢首屏（>4s）记一条运行
  状态，数据面板可见。

## 安全

- 依赖：`scripts/check-deps.mjs` 守卫「声明必在用、版本
  锁定、已移除的不回来」；漏洞扫描走 GitHub Dependabot
  （`.github/dependabot.yml` 每周更新 PR + 仓库 Security
  页开启 alerts）。v1.1.0 移除未用依赖 recharts 与直连
  zod（z 统一从 SDK 导入）。
- 输入校验：见「类型安全」；上传魔数校验、导出转义、
  CSV 公式注入中和、SQL 全参数化（见 SECURITY.md）。
- 日志脱敏：`redactLogText`（client/server 双镜像、同
  测试）掩盖邮箱、token/bearer、data URL、长串 ID 后才
  落 ops/activity 日志。
- 限流：生成/AI 等贵操作有分钟/小时上限，触发记日志
  并给用户可读提示。

## 可观测

- 运行状态日志（ops_log，有界修剪）：限流、保存冲突、
  错误、慢操作；画布内「数据与安全」面板可查，含服务
  健康（getHealth）、近 1 小时生成/AI 次数、离线队列。
- 全局错误上报（v1.1.0）：`window error` /
  `unhandledrejection` / 慢首屏经去重限流（每会话 ≤5 条）
  + 脱敏后上报同一日志；本机另存一份离线可查。
- 慢操作：编辑操作 >4s 自动记 slow（useReliability）。

## 文档

- `docs/COMPONENTS.md` 组件工程化规范
- `docs/API.md` API 文档（自动生成，勿手改；
  `bun scripts/gen-api-docs.mjs`）
- `docs/RUNBOOK.md` 运维手册
- `docs/MIGRATIONS.md` 数据库迁移策略（forward-only、破坏性迁移备份/回滚规范）
- `README.md` / `CONTRIBUTING.md` / `SECURITY.md` /
  `CHANGELOG.md`；`TEST-REPORT.md` 是 v1.0 时期的历史
  审计报告，已标注归档，当前门禁以本文与 check 脚本为准。
  README 不再放测试数/覆盖率徽章（无门禁能保证其新鲜，
  check-version 会拦下重新出现的此类徽章）。

## 冗余清零（v1.1.0）

- 未用依赖：recharts、直连 zod 移除，lint + 依赖门禁防回潮。
- 死代码：`any` 清零；重复工具函数扫描后仅剩 props 名单
  与导出模板（结构性重复，非逻辑重复）；日志脱敏双镜像
  是跨 bundle 的有意镜像，规则与测试保持一致。
- 版本一致性修复：package.json 恢复 version 字段；
  scripts 只有 build/typecheck，门禁一律
  `bun scripts/*.mjs` 直跑（不依赖 package scripts）。
