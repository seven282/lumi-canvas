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

依次跑：版本一致性 → lint → format → 依赖卫生 → API 文档
新鲜度 → 性能预算 → 全部测试 + 覆盖率门槛。任一红，整体红。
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
  文件行数棘轮（App ≤600、NodeCard ≤600、Inspector ≤700、
  actions 入口 ≤40、各域 ≤700、组件 ≤1500、hooks ≤1100、
  lib ≤2200），只降不升。
- `scripts/format-check.mjs`：LF、无行尾空白、无 Tab 缩进、
  文件末尾换行；`--fix` 自动修复。
- 编辑器侧：`.editorconfig` + `.prettierrc.json` +
  `eslint.config.mjs`（镜像同一套规则，装了 ESLint/Prettier
  的编辑器直接生效；加规则时两边同步）。

## 类型安全

- `tsconfig.base.json`：`strict` + `noUncheckedIndexedAccess`
  + `noUnusedLocals/Parameters` + `verbatimModuleSyntax` 等
  全开，client/server 共用。
- `any` 清零（v1.1.0 修掉最后一处），lint 防扩散。
- 服务端边界：58 个 action 全部有 Zod request/response
  schema（冒烟测试守卫），坐标/数据/blob key 有边界校验。

## 测试与覆盖率

- `bun test tests`：单元 + 安全 + 组件护栏 + 可观测 + 冒烟。
- 覆盖率门槛：核心纯逻辑（client lib + server core）行/函数
  均 ≥90%（`scripts/check-coverage.mjs`），棘轮只升不降。
  v1.1.0 实测约 95% / 97%。
- E2E 冒烟分两层：`tests/smoke.test.ts` 静态层（启动路径、
  action 注册表、迁移序号、门禁文件齐全，CI 可跑）；真实
  浏览器层是每次 Space 构建的审计探针（桌面 + 手机视口、
  控制台错误、溢出、截图）。

## 性能预算

- `scripts/check-bundle.mjs`：JS ≤1.4MB、CSS ≤110KB、
  合计 ≤1.55MB（按 v1.0.0 实测 1.25MB/77KB 定，留余量）。
  无本地构建时跳过并明示（CI 场景）。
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
- `README.md` / `CONTRIBUTING.md` / `SECURITY.md` /
  `CHANGELOG.md` / `TEST-REPORT.md`

## 冗余清零（v1.1.0）

- 未用依赖：recharts、直连 zod 移除，lint + 依赖门禁防回潮。
- 死代码：`any` 清零；重复工具函数扫描后仅剩 props 名单
  与导出模板（结构性重复，非逻辑重复）；日志脱敏双镜像
  是跨 bundle 的有意镜像，规则与测试保持一致。
- 版本一致性修复：package.json 恢复 version 字段 +
  scripts 入口（check/test/lint/format/coverage/bundle/docs）。
