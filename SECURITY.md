# 安全策略

## 支持范围
只维护最新版本（见 `VERSION`）。旧版本的问题升级到最新版再确认。

## 报告漏洞
这是私有个人项目。发现安全问题不要公开讨论，直接联系仓库所有者，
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
- 58 个 action 全部有 Zod 请求/响应 schema，边界校验全覆盖
  （冒烟测试守卫）；lint 禁硬编码密钥模式与原始 HTML 注入。
- 日志脱敏：邮箱、token/bearer、data URL、长串 ID 掩盖后
  才落 ops/activity 日志（`redactLogText` 双镜像 + 测试）。
- 依赖卫生门禁（声明必在用、版本锁定）+ Dependabot 每周
  更新与漏洞告警；未用依赖 recharts/直连 zod 已移除。
