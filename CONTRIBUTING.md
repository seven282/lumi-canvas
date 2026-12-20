# 贡献指南

无限画布工作台是双许可开源项目（AGPL-3.0 + 商用授权，
见 `LICENSE` 与 `LICENSE-COMMERCIAL.md`）。改动遵循下面
的约定，对齐大厂工程习惯，但不搞形式主义。

## 贡献者授权（双许可必需）

双许可要求版权持有人有权把全部代码按 AGPL-3.0 与商用
条款两种方式授权。因此提交贡献（PR、补丁等）即表示：

- 你保留自己贡献的版权；
- 你授予版权持有人（Junyu Ning）一项永久、不可撤销、
  全球范围、免版税的权利，可将你的贡献按 AGPL-3.0
  以及单独的商用授权条款使用、复制、修改、分发与
  再授权（sublicense）；
- 你确认自己有权作出上述授予（贡献为原创，或已取得
  足够授权；雇佣作品请先取得雇主同意）。

不能接受上述授予的，请不要直接提交代码，先开 Issue
讨论。未经此授予合并的贡献会使商用授权无法覆盖该部分
代码，维护者可拒绝合并。

## 开发流程
1. 从 `main` 开分支：`feat/xxx`、`fix/xxx`、`docs/xxx`。
2. 改代码时同步补测试：纯逻辑进 `client/src/lib/` 或
   `server/src/core.ts`，测试放 `tests/`（bun:test）。
3. 提交前跑全部生产门禁：`bun scripts/check.mjs`
   （版本/lint/format/依赖/API 文档/性能预算/测试/覆盖率）。
   启用 pre-commit 钩子后自动跑：
   `git config core.hooksPath .githooks`。
4. 提 PR 用模板写清改了什么、怎么验证、怎么回滚。
5. CI（GitHub Actions）自动跑同一套门禁，红了不合并。
   工作流文件由门禁护栏维护，生效/发布方式见
   `docs/WORKFLOWS.md`。

## 版本与发布
- 语义化版本：功能 `0.x.0`，修复 `0.0.x`。
- 每次发布同步：`VERSION`、`package.json`、
  `client/src/lib/core.ts` 的 `APP_VERSION`、`CHANGELOG.md`、
  `README.md` 与 `README.en.md`（中英文徽章/功能同步），
  `bun scripts/check-version.mjs` 会校验一致。
- 打 tag `vX.Y.Z`（须与 `VERSION` 一致）后 Release
  工作流自动生成发布说明（取 CHANGELOG 本版小节）。

## 代码约定
- 禁 `any`/`console`/TODO 进 src，图片带 alt+懒加载，
  文件行数棘轮只降不升（lint 守卫，见 docs/ENGINEERING.md）。
- 一个功能一个入口，不重复堆按钮（Figma/即梦标准）。
- 手机优先：触摸目标、旧 WebView 兼容（无 CSS translate 属性依赖）。
- 不虚构数据：成本、时间、状态只显示真实测得的值。
- 用户数据不进仓库：`app.db`、图片资产、密钥都不提交。
