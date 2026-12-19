# 无限画布工作台（lumi-canvas）

为视频生成组织角色资产的无限画布：人物、镜头、参考图、主体、
UI 设计、Lottie 等卡片自由排布连线，AI 生成、时间线预览、
资产包与 ComfyUI 工作流导出。

当前版本见 `VERSION`，变更记录见 `CHANGELOG.md`。

## 快速开始
画布运行在 Muse Space 运行时中（React 客户端 + 类型化
server actions + SQLite）。本地可跑纯逻辑测试：

```bash
bun test tests                  # 全部单元 + 安全测试
bun scripts/check-version.mjs   # 版本一致性检查
```

## 文档
- `docs/COMPONENTS.md`：组件工程化规范（目录、组件库、令牌、护栏）
- `docs/`：架构、功能、开发、设计规范、发布流程
- `CONTRIBUTING.md`：分支、测试、版本与发布约定
- `SECURITY.md`：安全策略与已有防护
- `TEST-REPORT.md`：质量审计与测试报告

## 工程化
- GitHub Actions：push/PR 自动跑版本检查 + 测试；
  打 `vX.Y.Z` tag 自动发 Release（说明取自 CHANGELOG）。
- Issue/PR 模板在 `.github/` 下。

## 源码结构

```
client/src/
  App.tsx            组合层（508 行）：hooks 调用 + 页面拼装
  components/ui/     基础组件库（按钮/菜单/弹窗/输入/反馈，只写一份）
  components/chrome/ 应用框架（顶栏/左栏/缩放栏/右键菜单/画布层）
  components/canvas/ 画布专属组件（cards/ 按 kind 拆卡片）
  components/panels/ 面板组件（属性/生成/UI 设计…，inspector/ 按字段组）
  hooks/             状态与逻辑 hooks（拖拽/快捷键/生成队列…）
  lib/               纯逻辑、令牌、类型
  styles/            CSS 分层：tokens/base/motion/components/chrome
server/src/          actions 入口 + actions/ 按域拆 / schema / shared / core
tests/               单元 + 安全 + 组件护栏测试
```

规则见 `docs/COMPONENTS.md`：基础组件只写一份、设计令牌一处
管理、图标只用 Lucide、App.tsx 只做组合。
