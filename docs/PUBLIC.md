# 公开版（双版本边界）

一份代码、两个版本，不维护两份源码。随代码分发的配置是
空的——没有预填任何人的密钥；每个使用者填自己的。

| | 原版（自用 Space） | 公开版（单独 Space） |
| --- | --- | --- |
| BYOK 填密钥 | 有，owner-only，可自定义 baseUrl | **有，owner-only；只留预设厂商官方固定地址，无自定义 baseUrl** |
| 密钥归属 | 存自己空间服务端，遮蔽不回显 | 同左：填自己的密钥、仅存自己空间、作者看不到、服务端遮蔽不回显 |
| sendToChat | 发到主对话 | **发到使用者自己的聊天**（界面明示，不会发给作者） |
| 视频模型生成 | 填自己的 Key 逐镜生成 | 同左（预设视频厂商官方固定地址） |
| 外部 fetch | 按配置请求厂商 | 白名单：只读自己 blobs/资产；模型请求只去预设官方地址 |
| 打开时 | 作者的项目与资产 | **空画布，无作者 lumi 资产** |
| 许可 | AGPL-3.0 + 商用授权 | 同左 |

预设厂商（对话）：OpenAI、DeepSeek、通义千问、Kimi、
智谱 GLM、OpenRouter；视频：可灵、即梦 Seedance、Vidu、
通义万相、海螺、Veo。官方固定地址清单在
`server/src/provider-presets.ts`（服务端白名单）与
`client/src/lib/ai-models.ts`（界面预设），门禁校验两份
不漂移。服务端在保存、测试连接、对话/AI 助手/视频调用
三处强制白名单：自定义厂商或非官方地址直接拒绝，存量
行调用时也只去官方地址。原版不受此限，自定义 baseUrl
保留。

## 生成

```sh
bun scripts/make-public.mjs <目标目录>
```

脚本复制源码树（排除数据库/blobs/构建产物），只把
`client/src/lib/flavor.ts` 与 `server/src/flavor.ts` 的
`PUBLIC_BUILD` 打开，其余代码与原版完全一致——不桩替换、
不排除模块。原版树不改动。

然后用目标目录建单独 Space 并分享公开链接。验收：公开
链接能过内容审查、打开为空画布、BYOK 配置可用（选预设
厂商填自己的 Key，地址固定只读、无自定义入口）、
sendToChat 明示发到自己聊天；原版自定义 baseUrl 不受
影响。被审查拦截时按提示整改，不绕过。

## 门禁

- `scripts/check-public.mjs`（进 `check.mjs`，本地+CI）：
  开关默认原版、公开版不拦截 BYOK/sendToChat、服务端
  白名单三处接线、client/server 预设清单不漂移、配置
  界面去自定义+自己密钥文案、sendToChat 发自己聊天
  说明、fetch 白名单、README 无资产图。
- `scripts/check-leak.mjs`：数据库/blobs/.env/白名单外
  媒体/密钥样式不得进仓库。
- 导入校验沿用既有文件分类与大小守卫（`import-files`），
  公开版不放宽。
