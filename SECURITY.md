# 安全策略

## 支持范围
只维护最新版本（见 `VERSION`）。旧版本的问题升级到最新版再确认。

## 报告漏洞
仓库已公开。发现安全问题不要在公开 Issue 里讨论细节，直接联系仓库所有者，
说明复现方式与影响范围。确认后优先修复并发布补丁版本。

## 已有防护
- 上传文件魔数校验，声明类型与实际字节不一致直接拒绝。
- 坐标、卡片数据、blob key 全部有边界校验，拒绝路径穿越。
- 导出 HTML 字段转义、颜色白名单、CSV 公式注入中和。
- 外链打开策略（v1.3.5）：卡片文字/备注/提示词里的链接只
  允许 http/https/mailto/tel 与相对链接，javascript:/data:/
  vbscript:/file: 及未知 scheme（含空白/控制字符混淆、协议
  相对 // 归一化为 https）一律拦截并提示；判定纯函数在
  `client/src/lib/link-safety.ts`，渲染只走 `LinkifiedText`
  一个组件（新标签页 + noopener），全站无 window.open。
- SQL 全参数化（Drizzle），无硬编码密钥。
- 生成/AI 接口有速率限制与操作日志（画布内「运行状态」可查）。
- 69 个 action 全部有 Zod 请求/响应 schema，边界校验全覆盖
  （冒烟测试守卫）；lint 禁硬编码密钥模式与原始 HTML 注入。
- 日志脱敏：邮箱、token/bearer、data URL、长串 ID 掩盖后
  才落 ops/activity 日志（`redactLogText` 双镜像 + 测试）。
- 依赖卫生门禁（声明必在用、版本锁定）+ Dependabot 每周
  更新与漏洞告警；未用依赖 recharts/直连 zod 已移除。

## 只读 / viewer 角色契约（2026-12-20 核实）

画布内的「只读」是纯客户端状态（手动开关 + 离线缓存），
服务端 action 目前不做角色校验。平台契约已查 SDK 类型
（`node_modules/@hatch/space-sdk/dist/server-contract.d.ts`）：

- `ctx.viewer` 存在，类型为 `LocalViewer | CloudflareViewer
  | PeerViewer`；角色 `SpaceRole = "view" | "use" | "edit"`
  只出现在 `PeerViewer`（经 Muse Network 分享进来的
  connection）与 `LocalViewer.onBehalfOf`（所有者的 Muse
  代 connection 执行时）上；所有者本人与 Cloudflare 分享
  链接不带 role，只有 `isOwner`。
- SDK 文档明确把授权责任放在 action 一侧：对
  `onBehalfOf` 的要求是「allow only what their role
  allows」——即平台**不**替 action 拦截越权调用，
  view 角色的 connection 若能调到写 action，服务端
  必须自己拒绝。
- 因此风险成立但范围有限：仅当本 Space 被分享给
  view 角色的 connection 时，对方绕过客户端只读开关
  直接调用写 action 可改数据。v1.6.34 已落地服务端
  守卫（`server/src/viewer-guard.ts`）：action 统一入口
  对角色为 view（PeerViewer.role 或 onBehalfOf.role）
  只放行纯读 action（get*/list*/generationStats）与两
  个有界遥测入口（reportOps/logClientActivity，脱敏+
  限流、不改画布数据），其余写 action 一律拒绝；新
  action 默认按写处理，纯读需显式加入白名单。集成
  测试覆盖 view 读/写、edit 写、onBehalfOf view 三
  条路径。use/edit 角色可运行 action；所有者本人、
  Cloudflare 分享链接与无 viewer 的 agent/定时任务
  不受影响。
