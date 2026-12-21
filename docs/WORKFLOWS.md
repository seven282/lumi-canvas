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
- 远端现状（v1.6.51，托管 CI 待查）：仓库里仍是旧版
  ci.yml/release.yml（内联 11 包安装清单、actions 用
  标签、未装 @types/react/@types/react-dom/csstype），
  gate-deps composite 已随源码同步进仓库但旧工作流
  不引用它。v1.6.48 把 CI typecheck 扩到 client 全量
  后，旧清单缺 React 类型声明导致 382 个错误红在
  typecheck。v1.6.49 起不依赖粘贴也能绿：缺失的类型
  包由仓内 shim（`scripts/react-type-shim.d.ts`、
  `scripts/react-dom-type-shim.d.ts`、
  `scripts/csstype-type-shim.d.ts`）补齐，client+server
  全量源码照常 typecheck（日志明示 shim 与未覆盖的
  类型精度）；工作流护栏在 CI 按旧版精确指纹
  （`scripts/workflow-shape.mjs`）豁免 composite/钉
  SHA 两项并打印警告，安全子集仍强制。粘贴新版后
  自动恢复严格护栏、改用真实 React 类型并钉 SHA，
  仍建议按下面步骤粘贴一次。v1.6.49 的 CI #217
  typecheck 已绿，改挂 hooks 行覆盖率（托管 runner
  1.32% vs 本地/干净模拟 1.60%，同文件集同 bun
  版本，属 runner 方差吃掉贴线余量）；v1.6.50 真补
  hooks 行为测试把实测抬到 9.32/14.12 并上调下限
  棘轮（8/12），余量不再贴线。v1.6.52 的 CI #225
  挂测试步 `Cannot find module '@space/privileged'`：
  生成契约已在仓内、旧 stub 条件因此跳过，而 CI bun
  1.3.10 运行时不解析 tsconfig paths；v1.6.53 改为
  CI（真实 SDK 缺失）时无条件 stub 该模块进
  node_modules，本地仍走真实契约。托管 CI 新 run
  结果以 Actions 页面为准，不预判。
- Bun 版本在工作流里固定（与 `package.json` 的
  `packageManager` 对齐），不用 `latest`，保证 CI 与
  本地结果一致。
- CI 只有只读权限；只有 Release 工作流能写仓库。
  不使用 `pull_request_target`。

## 生效方式（手动粘贴一次）

Muse 的 GitHub App 没有 Workflows 权限，推不了
`.github/workflows/` 下的文件，所以 CI 与 Release
需要在 GitHub 网页上粘贴一次，之后长期生效：

1. 打开仓库 `seven282/lumi-canvas`（私有），点
   **Add file → Create new file**。
2. 文件名填 `.github/workflows/ci.yml`（输入 `/` 会
   自动建目录），把本地同名文件内容整段粘贴进去，
   **Commit changes** 提交到 `main`。
3. 同样再建 `.github/workflows/release.yml` 并粘贴；
   `.github/actions/gate-deps/action.yml` 已随源码同步
   在仓库里（两工作流共用的门禁依赖安装 composite，
   含 @types/react/@types/react-dom/csstype），若缺失
   再按同样方式建一次。
4. 打开仓库 **Actions** 页，应能看到 CI 与 Release
   两个工作流；点 CI → **Run workflow** 手动跑一次，
   绿了即生效。
5. `.github/dependabot.yml` 不在 workflows 目录里，
   随源码同步自动推送，无需粘贴；若仓库里没有，
   按同样方式建一次即可。漏洞告警另在
   **Settings → Security** 开启 Dependabot alerts。

之后每轮优化若改动了工作流文件，本地文件仍是准绳，
需要按上面步骤把新内容粘贴覆盖一次（或等 GitHub App
获得 Workflows 权限后自动同步）；没改动的轮次不用管。

## 发布一版

1. 升版本并同步 `VERSION`、`APP_VERSION`、
   `CHANGELOG.md`、README 徽章（门禁校验一致）。
2. 同步源码到仓库后打 tag：`vX.Y.Z`（必须与
   `VERSION` 一致，否则 Release 工作流直接红）。
3. Release 自动生成，说明即 CHANGELOG 本版小节。

可选加固：仓库 **Settings → Branches** 给 `main` 开
分支保护，要求 CI 的「生产门禁」通过才能合并。
