# 开发

- Space slug: wu-xian-hua-bu-gong-zuo-tai, 运行在 Muse Space
- 改动流程: 给方案 -> 用户确认 -> 执行 -> 跑测试 -> 报告检查位置
- 测试: bun test, 当前 175 pass; 类型检查 client+server
- 兼容: 旧 Android WebView 优先, 避免 color-mix/独立 translate/100dvh 单独使用
- 安全: 上传魔数校验/坐标边界/CSV 注入防护/文件名清洗
- 自动进化: 每周一查 GitHub 给方案, 确认后执行
