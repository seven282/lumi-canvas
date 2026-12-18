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
- `docs/`：架构、功能、开发、设计规范、发布流程
- `CONTRIBUTING.md`：分支、测试、版本与发布约定
- `SECURITY.md`：安全策略与已有防护
- `TEST-REPORT.md`：质量审计与测试报告

## 工程化
- GitHub Actions：push/PR 自动跑版本检查 + 测试；
  打 `vX.Y.Z` tag 自动发 Release（说明取自 CHANGELOG）。
- Issue/PR 模板在 `.github/` 下。
