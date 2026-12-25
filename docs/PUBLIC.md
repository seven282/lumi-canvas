# 公开版（双版本边界）

一份代码、两个版本，不维护两份源码。

| | 原版（自用 Space） | 公开版（单独 Space） |
| --- | --- | --- |
| BYOK 填密钥 / 自定义 baseUrl | 有，owner-only | **无界面，服务端拒绝** |
| sendToChat | 发到主对话 | **改复制提示词文本** |
| 视频模型生成 | 填自己的 Key 逐镜生成 | 无配置入口，复制分镜提示词到自己的工具 |
| 外部 fetch | 按配置请求厂商 | 白名单：只读自己 blobs/资产 |
| 打开时 | 作者的项目与资产 | **空画布，无作者 lumi 资产** |
| 许可 | AGPL-3.0 + 商用授权 | 同左 |

## 生成

```sh
bun scripts/make-public.mjs <目标目录>
```

脚本复制源码树（排除数据库/blobs/构建产物），把
`client/src/lib/flavor.ts` 与 `server/src/flavor.ts` 的
`PUBLIC_BUILD` 打开，并把 10 个密钥模块（BYOK、自定义
baseUrl 请求、视频厂商调用、模型设置 UI，清单见
`scripts/check-public.mjs` 的 `SECRET_MODULES`）物理替换
为拒绝桩——真实密钥代码不进入公开版打包。原版树不改动。

然后用目标目录建单独 Space 并分享公开链接。验收：公开
链接能过内容审查、打开为空画布、无填密钥界面、AI 助手
发送键是「复制提示词」；原版 BYOK/sendToChat 不受影响。

## 门禁

- `scripts/check-public.mjs`（进 `check.mjs`，本地+CI）：
  开关默认原版、服务端拒绝清单、入口裁剪、复制提示词、
  fetch 白名单、密钥模块隔离清单、README 无资产图。
- `scripts/check-leak.mjs`：数据库/blobs/.env/白名单外
  媒体/密钥样式不得进仓库。
- 导入校验沿用既有文件分类与大小守卫（`import-files`），
  公开版不放宽。
