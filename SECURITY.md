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
- 83 个 action 全部有 Zod 请求/响应 schema，边界校验全覆盖
  （冒烟测试守卫）；lint 禁硬编码密钥模式与原始 HTML 注入。
- 日志脱敏：邮箱、token/bearer、data URL、长串 ID 掩盖后
  才落 ops/activity 日志（`redactLogText` 双镜像 + 测试）。
- 批量导入（v1.6.56）：`importCards` 图片走 base64 +
  魔数与 12MB 校验（同单图上传），`importKey` 幂等去重；
  viewer 写守卫同其他写 action，只读角色不可导入。
- 依赖卫生门禁（声明必在用、版本锁定）+ Dependabot 每周
  更新与漏洞告警；未用依赖 recharts/直连 zod 已移除。

## 只读 / viewer 角色契约（2026-12-20 核实）

画布内的「只读」是纯客户端状态（手动开关 + 离线缓存），
服务端 action 做角色校验（v1.6.34 起，见下）。平台契约
已查 SDK 类型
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
  条路径。use/edit 角色可运行 action；所有者本人与
  无 viewer 的 agent/定时任务不受影响。Cloudflare
  分享链接访客没有 role，但 `isOwner=false`，不能
  当所有者用（v1.6.40 审查 107 修复前曾被误放行）。
- **只读访客可见范围（v1.6.51 审查 11 轮明示）**：
  白名单内的跨项目读（`getWorkspace` 项目列表、
  `listTemplates` 模板、`listLibrary` 资产库、
  `listSubjectAssets` 主体资产）对只读访客开放——分享
  视图本身要渲染它们，且不含已删内容与运维细节；
  `listTrash`/`listOps` 不在白名单（已删跨项目标题/
  限流细节）。`listActivity` 只读访客必须带 `boardId`
  只看当前项目，无 boardId 的全项目活动日志拒绝。

## BYOK 自有模型（v1.6.39 起，v1.6.41 加固）

- **owner-only**：`listAiModels` / `saveAiModel` /
  `deleteAiModel` / `clearAiModelKeys` / `testAiModel`
  与对话里用 Key 都要求所有者：有 `ctx.viewer` 时查
  `viewer.isOwner === true` 且无 `onBehalfOf`（peer
  edit/view、Cloudflare 分享访客一律拒绝）；无 viewer
  是所有者自己的页面任务/agent/定时任务（SDK 契约：
  这类工作不带 viewer），按所有者放行。
- **Key 存储（#515 调研结论）**：`ai_models.api_key`
  仍是普通 text 列、**明文存 app.db**。已核实平台 SDK
  （`server-contract.d.ts` 全文）与 privileged 通道均无
  secret/密钥托管接口；privileged 只有自声明契约
  （现仅 DNS 解析），没有平台保管的密钥材料。所谓
  「owner 派生密钥」在本平台没有稳定高熵来源：
  `viewer.ownerUserId` 仅 LocalViewer 有、agent/定时
  任务无 viewer，slug/spaceDir 是已知低熵值——用它们
  派生 AES-GCM 只是混淆，拿到 app.db 的人同样能派生，
  给出虚假安全感，故本轮**不落地伪加密**。弹窗已
  明示；导出与自动备份只含画布数据、不含
  `ai_models`；0019 的 `ai_models_bak_20261221` 明文
  副本已由 0021 删除，后续迁移备份敏感表须排除
  api_key 列或加密（docs/MIGRATIONS.md #548）。
  **残余风险**：app.db 文件级泄露 = 全部供应商 Key
  泄露。不要把 app.db 备份/拷贝给不可信的人；怀疑
  泄露时先在供应商侧轮换/吊销 Key，再用弹窗「清空
  全部 Key」抹掉存量，最后重新填新 Key（只清本地
  不等于供应商侧失效）。
  **加密迁移路径（平台提供 secret store 后执行）**：
  1) 新增 `api_key_enc`/`api_key_nonce` 列，写入时
  以平台密钥做 AES-GCM 信封加密（随机 nonce、AAD 绑
  model id+provider）；2) 读取兼容旧明文：有密文走
  解密、只有明文走旧值并在下次保存时迁移；全部读
  路径（ai-models/ai/video-gen/byok-reply）同批切换，
  任一漏改都会把密文当 Key 发出；3) 存量行后台逐行
  加密后清零明文列，验证 keyHint 不变；4) 轮换 =
  平台密钥版本字段 + 重加密任务，旧版本保留一个
  发布周期。
- **SSRF 守卫**：接口地址强制 https、拒凭据与重定向；
  host 按 IP 解析判定，拒绝 IANA 非全局网段（私网/
  回环/CGNAT/链路本地/文档/基准/组播/保留、IPv4
  映射与 NAT64/6to4 嵌入地址、localhost 与
  *.localhost/*.local/*.internal，含尾点形态）；
  调用前解析 DNS 并校验全部 A/AAAA，任一落内网即
  拒绝。残余风险：DNS 校验与 fetch 自身解析之间有
  TOCTOU 窗口（rebinding 二次解析），靠 https 证书
  与拒重定向兜底，无法在平台 fetch 上做 IP 钉扎。
- **Key 不重定向**：已存 Key 只发往保存时的地址；
  改地址必须重新填 Key，测试连接同理（改模型名可
  用已存 Key 测新名）。响应体流式限长 1MB 并校验
  content-type；回落原因（auth/timeout/http/shape/
  config-gone）记 ops 日志，只记状态码与耗时，绝不
  记 Key 与正文。
- **数据流向**：选自有模型时，卡片标题/内容/连线
  上下文发往用户填的第三方地址；失败回落内置时
  同一内容再发内置模型。弹窗已明示，自定义域名
  首次保存要确认 host。
