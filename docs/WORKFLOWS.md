# GitHub 工作流

三套自动化，文件都在本仓库源码里，由每轮优化自动维护
（`scripts/check-workflows.mjs` 护栏已并入
`bun scripts/check.mjs` 全门禁，改坏了门禁直接红）。

| 工作流 | 文件 | 触发 | 做什么 |
| --- | --- | --- | --- |
| CI | `.github/workflows/ci.yml` | 推送 `main`、提 PR、手动 | 跑全部生产门禁：版本一致性、lint、令牌覆盖、format、依赖卫生、工作流护栏、API 文档新鲜度、包体积预算、测试 + 覆盖率。只读权限，同一分支新推送取消旧运行 |
| Release | `.github/workflows/release.yml` | 推送 `vX.Y.Z` tag | 先校验 tag 与 `VERSION` 一致，再跑全部生产门禁，然后取 `CHANGELOG.md` 对应小节作说明，用 GitHub 自带 `gh` 发布 Release（已存在则更新说明，可重跑） |
| Dependabot | `.github/dependabot.yml` | 每周一 09:00（上海时间） | 只更新 GitHub Actions 的 minor/patch（合并一个 PR）；major 忽略、人工确认。npm 生态停用：`file:` 绝对路径依赖在 GitHub 上不存在、updater 解析即红（Updates #7），且门禁清单钉版，npm 升级走人工轮次 |

说明：

- 门禁脚本本身零依赖（`scripts/*.mjs` + `bun:test`），
  但 typecheck 与行为测试要真实依赖包：两套工作流共用
  composite action `.github/actions/gate-deps/action.yml`
  显式 `npm pack` 装齐 drizzle-orm（集成测试）、
  typescript + @types/bun + bun-types + @types/node +
  @types/react + @types/react-dom + csstype（typecheck；
  `npm pack` 解压不装传递依赖，bun-types/csstype 必须
  单独装）、react + react-dom + scheduler +
  lucide-react + @tanstack/react-query +
  @tanstack/query-core（.tsx 行为测试的导入图）。安装
  清单只此一份，由 `check-workflows` 钉死——v1.6.37 前
  只装前三包，门禁在 CI 从未真正跑通。第三方 action
  （checkout/setup-bun）钉全长 commit SHA，Dependabot
  的 github-actions 生态负责更新。typecheck 在 CI 以
  sdk-type-shim 跑 client+server 全量源码；真实 SDK
  类型精度与真实包体积预算（CI 构建不出产物，SDK 是
  `file:` 依赖、未发布到 npm）由本地 / pre-commit 守，
  CI 以 `BUNDLE_BUDGET_SKIP=1` 显式声明并跑源码体积
  近似预算，摘要明示未覆盖范围，缺声明门禁直接红。
  测试经服务端 core/validation 导入 SDK 的 `z`：
  v1.3.8 起 SDK 未安装时门禁自动生成转发到
  `tests/sdk-shim.ts` 的 stub 跑同一套用例，本地装有
  真实 SDK 时不生成、跑真实 zod；stub 同时转发
  `/client` 的 `createActionClient`（访问即抛错，防
  CI 渲染误调真实 API）与 `/fields` 的
  `actionFields` macro（按源码 `FIELDS.*` 用法生成
  同形空属性对象，限值仍由本地真实 macro 守）。
  v1.6.37 改动了两个工作流文件的安装步骤。
- 远端现状（v1.6.55）：ci.yml/release.yml 已是新版
  （gate-deps composite + 第三方 action 钉全长 SHA），
  2026-12-21 经浏览器直接更新（提交 `5b4832b` /
  `48b92b7`），CI #238 全绿（约 50 秒；#237 被新推送
  按 concurrency 取消，属预期），无需再手动粘贴。
  Muse 的 GitHub App 仍无 Workflows 权限，源码同步
  排除 `.github/workflows/` 以免覆盖远端新版；今后若
  改工作流文件，仍需经浏览器更新远端。CI typecheck
  用真实 React 类型 + sdk-type-shim 跑 client+server
  全量源码，工作流护栏按严格口径（composite/钉 SHA）
  执行。托管 CI 新 run 结果以 Actions 页面为准，
  不预判。
- Bun 版本在工作流里固定（与 `package.json` 的
  `packageManager` 对齐），不用 `latest`，保证 CI 与
  本地结果一致。v1.6.99 起钉 1.4.4（与本地工具链
  一致）：旧钉 1.3.10 的 lcov 把类型标注行计入可
  执行分母，覆盖率口径与本地测量下限不一致，CI
  #413 因此全红（total 87.34% vs 同环境 1.4.4 的
  95.03%）。本地 ci.yml/release.yml 已改 1.4.4，
  远端两文件须经浏览器同步改 `bun-version: 1.4.4`
  后 CI 才能变绿；升级 bun 时同轮重测覆盖率下限。
- CI 只有只读权限；只有 Release 工作流能写仓库。
  不使用 `pull_request_target`。

## 生效方式

已生效（见上「远端现状」）：两套工作流与 gate-deps
composite 都在仓库里，推送 `main` 自动跑 CI。源码同步
时排除 `.github/workflows/`（GitHub App 无 Workflows
权限，且远端已是新版不得覆盖）；`.github/actions/` 与
`.github/dependabot.yml` 随源码同步正常推送。今后改动
工作流文件时，经浏览器把新内容更新到远端同名文件，
或等 GitHub App 获得 Workflows 权限后自动同步。

## 发布一版

1. 升版本并同步 `VERSION`、`APP_VERSION`、
   `CHANGELOG.md`、README 徽章（门禁校验一致）。
2. 同步源码到仓库后打 tag：`vX.Y.Z`（必须与
   `VERSION` 一致，否则 Release 工作流直接红）。
3. Release 自动生成，说明即 CHANGELOG 本版小节。

可选加固：仓库 **Settings → Branches** 给 `main` 开
分支保护，要求 CI 的「生产门禁」通过才能合并。
