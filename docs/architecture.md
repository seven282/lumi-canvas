# 架构

- 前端: React 19 + TypeScript + Tailwind CSS 4, Lucide 图标, TanStack React Query
- 画布: 手写 Pointer Events, viewport {x,y,k}, 无 tldraw/Excalidraw 依赖
- 后端: Hatch Space SDK server actions, Zod 校验
- 数据: Drizzle ORM + SQLite (boards/nodes/edges/snapshots/trash/activity/templates/generations/bookmarks/ops_log)
- AI: 平台 inference 扩写提示词, generate_media 生图 (文本提示词 + 视觉描述参考, 非原生图生图)
- 构建: Bun
