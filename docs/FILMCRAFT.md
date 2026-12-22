# FilmCraft 专业剪辑：托管验证与降级记录

验证日期：2026-12-22。锁定版本：FilmCraft v0.21.1（alpha，
官方最新 release，含 `filmcraft-web-0.21.1.zip`）。

## 官方要求（storytold/filmcraft docs/web.md + packaging/web）

- Web 版是独立静态站：`index.html` + wasm-bindgen JS +
  `filmcraft_web_bg.wasm`（约 13 MB，gzip/Brotli 后约 5 MB）
  + AudioWorklet + 图标；相对 URL，可挂子路径。
- `.wasm` 必须 `application/wasm`；JS/WASM/HTML 开压缩；
  WASM/JS 长缓存 immutable、index.html no-cache。
- HTTPS 安全上下文才有 WebGPU/剪贴板；WebGPU 优先，
  WebGL2 回退（CPU 合成）。
- OPFS 存崩溃恢复快照与导入媒体副本；`?host=parent`
  桥接只对**同源** iframe 父页面开放（postMessage：
  ready/open/save/dirty 等），host 模式不恢复 OPFS，
  父页面负责发送文件与离开提醒。
- 简体中文界面字体是独立静态资产
  `filmcraft-cjk-sc.otf`，选中文时按需拉取；缺失则
  中文无法绘制。

## 平台验证结果：不通过（同源托管）

- 本 Space 是单包构建（`client/dist/index.html` 一个入口，
  JS 预算约 1.59 MB），没有独立静态站部署位；把 13 MB
  WASM + 中文字体塞进主包既超预算也违背「独立部署」。
- blob 响应带 CSP sandbox + nosniff，不能当同源 HTML
  文档在 iframe 里运行，更不能自设 MIME/缓存/压缩头。
- 因此 `?host=parent` 同源桥接、OPFS 恢复、字体按需
  拉取在本平台都无法成立；跨源 iframe 只能看不能桥接
  （官方桥接限定同源父页面），且官方未提供可嵌入的
  托管 Web 版地址（第三方镜像不作用户素材入口）。

## 降级（已落地 v1.6.89）

按批准的失败分支：不删轻量剪辑（保留分镜确认），
剪辑工作区顶栏唯一「专业剪辑」入口打开链接模式：
导出交接包（OTIO + FCPXML + SRT + media/ 逐镜视频/图/
音频 + README + NOTICE，缺失素材明示清单）→ 打开官方
FilmCraft 发布页（桌面版或自托管 Web 包）修剪/调色/
字幕 → 导出 H.264 MP4/WebM（≤24 MB）→ 回画布导入
成片回流成片卡；交接未回流时关闭有离开提醒。
`.fcproj` 项目留在用户本机在 FilmCraft 里重开。
归属见根目录 `NOTICE`，不使用第三方品牌作自有品牌。

## 未验证 / 待托管条件成立后复验

- 4 镜导入→修剪→字幕→导出→回流→项目重开的桌面
  全流程需在用户桌面 FilmCraft 实测（本环境无桌面
  FilmCraft，也不能替用户跑未知二进制）。
- 若平台将来提供同源静态托管（独立路径、MIME/压缩/
  缓存头、HTTPS），按顺序复验：托管 → 4 镜全流程 →
  全部成功才移除轻量剪辑并下调预算；不长期双模式。
