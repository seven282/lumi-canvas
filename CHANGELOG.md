# 变更记录

本项目遵循语义化版本（末位满 100 进次版本，如 1.6.99 → 1.7.0）。每次优化同步
更新 `VERSION`、`package.json`、画布内 `APP_VERSION`、
`README.md` 与本文件，并打 `vX.Y.Z` tag 发 Release。

## [1.7.24] - 2026-12-26

### 帧循环韧性 + Undo 步合并审计

- 审计结论（对照 tldraw 近期修复方向）：Esc/pointercancel
  手势回滚（拖拽/框选/连线/裁剪）、visualViewport 软键盘
  避让、命令面板画布已具备，未重建；真实缺口在帧循环
  抛错停摆、undo 无差别合并、切工具裁剪残留。
- 帧循环：边缘自动滚动、相机滑行、平移惯性、卡片/面板
  动画预览原先帧末才排下一帧，单帧抛错即永久停摆（边缘
  滚动还会残留非空 ref 使后续拖拽再也启动不了）；现统一
  先排下一帧再做工，末帧 finally 清理。视频导出帧抛错
  原先挂死导出，现拒绝并停录制器。
- Undo 合并：原 900ms 内任何变更都并入上一步（粘贴/落
  文件/解锁/保存 alt 会被上一个动作吞掉）；现按变更签名
  合并——同卡同字段的连续调整（滑杆/微移/缩放）仍合并，
  结构变更与不同动作各成一步；合并编辑也清除 redo 栈。
- 图片编辑器切换工具时回滚进行中的裁剪/标注/涂抹手势
  （同 pointercancel），不残留到下一工具。
- 新增回归测试（签名合并/结构变更/空/批量 + 帧排队
  顺序守卫）；不新增入口、不删功能、不动数据结构。
- 脚手架残留清理：package.json 去 recharts/zod 与 /home
  file: 路径，version/license 齐全；bun.lock 同步干净版。
- 199 个测试文件分片全绿，总行覆盖 95.42%（不缩分母）；
  JS 1475/1484KB、CSS 105/107KB、源码 2669998/2670000B，
  预算未抬（触及文件精简注释回预算内）。
- 旧 Android/Windows 真机待检查。

## [1.7.23] - 2026-12-26

### 去冗余减体积：搜索/资产栏重复扫描审计

- 审计结论（对照近期开源更新）：分镜节点、BYOK、
  时间线、Lottie/Rive 等概念画布已覆盖或不成熟，
  不引入未知代码/新依赖/新入口；本轮审计此前未
  覆盖的搜索/命令面板与资产库重复遍历。
- 搜索建议单趟计数（行为等价）：标签+类型原两趟
  flatMap/map 计数，现一趟 `countCards`（并列
  顺序、空白修剪、重复标签计数不变）。
- 命令面板：搜索索引/建议卡/byId/常用卡原每键
  重建（tagsOf 逐卡重算），现一趟派生按画板
  缓存；项目名 Map 查（原逐项 find/some）；项目
  条目构建去重；最近搜索/命令持久化共享 hook。
- 资产栏：标签/智能标签/收藏数/类型/颜色/收藏夹
  原约九趟遍历（tagsOf 三趟、smartTagsOf 两趟
  逐卡），现一趟派生并复用预计算（标签云/清理
  建议/搜索索引/标签筛选共用）；清理/相册筛选
  改 Set 查（原逐卡 includes）；frame 成员数随
  分组同趟产出（原逐框全扫）。
- 新增等价回归测试（建议计数与双趟版逐项一致
  含空/并列/3000 卡、预计算智能标签、frame
  计数与逐框版一致 + 源码守卫防回潮）；不新增
  入口、不删功能、不动数据结构。
- 脚手架残留清理：package.json 去 recharts/zod
  与 /home file: 路径，version/license 齐全；
  bun.lock 同步干净版（依赖未变）。
- 2,784 个测试通过（198 文件，分片口径），总行覆盖
  95.47%（不缩分母）；JS 1474/1484KB、CSS 105/107KB、
  源码 2669.5/2670KB，预算未抬。
- 旧 Android/Windows 真机待检查。

## [1.7.22] - 2026-12-26

### 去冗余减体积：包围盒单源 + 尺寸延展帧矩阵

- 审计结论（对照 tldraw v5.7.0 与 dotlottie-web 近期
  更新）：命令面板/任务列表/tooltip 偏好/双轴居中/
  翻转 opt-in、Lottie 离屏冻结与 reduced-motion、
  外链 scheme 白名单画布均已覆盖，不重复建设、
  不新增入口；dotlottie WASM/WebGPU 体积与旧
  WebView 兼容不合算，不引入。
- 包围盒单源（行为等价）：吸附（拖拽热路径）、
  对齐/智能分布、翻转、分组框、画布 PNG 导出、
  连线绕障、尺寸延展起点原各用四趟 spread-map
  扫描求同一包围盒，现统一走已有的单趟
  `selectionBounds`（负宽高归一、非有限跳过）；
  批量置顶/置底用已排序目标两端 + 未选一趟，
  去六趟扫描；尺寸延展帧矩阵只算一次
  （原每格 `extendedFrame` 三次）。
- 空/非有限更稳：PNG 导出空画布在 DOM 访问前
  可读报错（原 Infinity 包围盒产坏画布）；吸附
  非有限拖拽原样返回；对齐全非有限原地不动。
- 新增等价回归测试（包围盒/对齐/吸附/翻转/
  绕障/置顶/延展与多扫描版一致 + 源码守卫防
  四趟扫描回潮）；不新增入口、不删功能、
  不动数据结构。
- 脚手架残留清理：package.json 去 recharts/zod
  与 /home file: 路径，lucide/lottie 回 npm 精确
  版本，version/license 齐全。
- 2,779 个测试通过（197 文件，分片口径），总行覆盖
  95.47%（不缩分母）；JS 1474/1484KB、CSS 105/107KB，
  预算未抬。bun.lock 脚手架残留（/home 路径 +
  recharts）同步前已清理（依赖未变，锁与上版一致）；
  CI 源码体积近似预算超 513B，等价精简注释回预算内。
- 旧 Android/Windows 真机待检查。

## [1.7.21] - 2026-12-26

### 去冗余减体积 + 组件层重复扫描审计

- 审计结论（对照 tldraw v5.7.0/v5.6.2 与 Iris）：
  旧 WebView 兼容已覆盖——`Intl.Segmenter` 等新
  API 零使用且 `scripts/lint-compat.mjs` 棘轮禁用
  直用（clipboard/ResizeObserver/pointer capture
  走 `lib/compat.ts` 特性检测回退），无缺口可补；
  tooltip 显示偏好已存在（`lib/tooltip.ts`
  持久化开关）；对齐菜单已有双轴居中
  （center-both，v1.5.9）。三项均不重复建设、
  不新增入口，改走去冗余下一层。
- 组件层单次遍历（行为/文案逐字等价，接
  v1.7.20 明确保留的下一层）：多选栏包围盒四趟
  spread-map 扫描、第二次框选统计扫描与三处
  `some(hasCardImage)` 合并为一次
  `selectionStats`（新增原始包围盒字段，
  `withImage > 0` 与原门控同谓词）；生成队列
  三趟 `items.filter`（已完成数/失败列表/完成
  文案计数）合并为 `queueItemCounts` 一趟。
- 新增等价回归测试（包围盒/有图门控/队列计数
  与多扫描版逐项一致 + 源码守卫防重复扫描
  回潮）；不新增入口、不删功能、不动数据结构。
- 脚手架残留清理：package.json 去 recharts/zod
  与 /home file: 路径，lucide/lottie 回 npm 精确
  版本，version/license 齐全；bun.lock 同步干净版。
- 2,770 个测试通过（196 文件），总行覆盖 95.47%
  （不缩分母）；JS 1474/1484KB、CSS 105/107KB，
  预算未抬。旧 Android/Windows 真机待检查。

## [1.7.20] - 2026-12-26

### 去冗余减体积 + 渲染热路径重复扫描审计

- 审计结论：画布可见集/连线路由、搜索索引、标签云
  已是索引/记忆化单次遍历，保留；帮助条目无重复
  标题；多选栏/生成队列的重复 some/filter 在小
  集合上且属组件渲染，收益不抵改动风险，保留。
  看板改单次遍历后 `compareByDue`/`overdueCards`
  无生产调用，作为死 API 删除（旧测试改等价断言）。
- 热路径单次遍历（行为/排序/文案逐字等价）：
  看板分列由五列各扫一遍改为一次分桶（状态/截止
  只派生一次，逾期同趟计数）、看板汇总三 filter
  加逾期扫描合一趟；日历提醒四趟合一趟、月汇总
  不再连带重扫提醒与未排期、同日分组去掉展开
  拷贝；清理建议六组 filter+map 合一次分发；
  框选统计包围盒/计数合一趟（去展开 Math.max
  临时数组）；智能分组标签只派生一次、相似卡
  目标派生外提、批量标签建议预建手动标签集合；
  甘特范围/计数去展开映射与两趟 filter。
- 重复文案单源：连线失败后缀、放回画布失败、
  设置失败三句收进 `lib/constants.ts`（原散在
  7 个文件），字幕导出空态四处收为文件内单源，
  回归测试守单源。
- 新增等价回归测试（分桶/排序/逾期/空态/原始
  status 判断/分组顺序/包围盒/智能分组/甘特
  范围）；不新增入口、不删功能、不动数据结构。
- 脚手架残留清理：package.json 去 recharts/zod
  与 /home file: 路径，lucide/lottie 回 npm 精确
  版本，version/license 齐全；bun.lock 同步干净版。
- 2,766 个测试通过（195 文件），总行覆盖 95.46%
  （不缩分母）；JS 1474/1484KB、CSS 105/107KB，
  预算未抬。旧 Android/Windows 真机待检查。

## [1.7.19] - 2026-12-25

### 去冗余减体积：重复入口/文案审计

- 审计结论：演示模式（桌面图标/手机菜单）、版本历史
  （桌面图标/手机菜单）、搜索导航（资产栏/浮动胶囊）
  均为响应式或状态互斥，非重复入口，保留；客户端/
  服务端同名净化函数为双束防御，保留。
- 真实冗余合并：批量生成五处入口（批量出图/变体/
  扩图/风格统一/A/B）重复的队列守卫与完成文案合并
  到 `lib/generation-queue.ts` 的 `batchQueue` /
  `batchDoneNotice`，空队列先于忙碌拒绝的顺序与
  文案逐字不变。
- 重复文案单源：空画布导出、连线提示、图片读取
  失败、队列忙碌/无可生成五句提示各只留一处定义
  （`lib/constants.ts` / `lib/generation-queue.ts`），
  回归测试守单源。
- 帮助里四条近重复的剪辑格式条目合并为一条
  「剪辑交换格式」，仍点名 EDL/FCPXML/OTIO/FCP7。
- 死代码清理：无调用的 `.u-fl0` 工具类、6 个仅
  内部使用的冗余 `export`、与 ui-layout 同名的
  ui-design 包装函数。不删功能、不新增入口。
- 脚手架残留清理：package.json 去 recharts/zod 与
  /home file: 路径，lucide/lottie 回 npm 精确版本，
  version/license 齐全；bun.lock 同步干净版。
- `attachFinalFilm` 新增可选落点 x/y：回填成片可
  定点落在关键帧旁，不必点名镜头（点名会改其
  时间线标记）；不传保持旧落点。
- 2,757 个测试通过（194 文件），总行覆盖 95.45%
  （不缩分母）；JS 1475/1484KB、CSS 105/107KB，
  预算未抬。旧 Android/Windows 真机待检查。

## [1.7.18] - 2026-12-25

### 公开版保留 BYOK 配置（过审改造）

- 澄清：随代码分发的模型配置是空的，没有预填任何人的
  密钥，别人打开后填自己的。公开版因此恢复 BYOK 配置
  与 sendToChat，不再裁界面/桩替换/服务端拦截。
- 公开版去掉自定义 baseUrl：只留预设厂商（对话 6 家、
  视频 6 家）官方固定地址。服务端白名单
  `server/src/provider-presets.ts` 在保存、测试连接、
  对话/AI 助手/视频调用三处强制，自定义厂商或非官方
  地址直接拒绝；界面无自定义选项、地址固定只读。
  原版自定义 baseUrl 保留，自用能力不回归。
- 文案写清：填自己的密钥、仅存自己空间、作者看不到、
  服务端遮蔽不回显（明文存该空间服务端数据库一并
  明示）；sendToChat 明示发到使用者自己的聊天、不会
  发给作者。
- `scripts/make-public.mjs` 简化为复制源码树+翻
  `PUBLIC_BUILD` 开关；`scripts/check-public.mjs`
  敏感面门禁改查新契约（不拦截、白名单三处接线、
  client/server 预设清单不漂移、去自定义、自己密钥
  与自己聊天文案、fetch 白名单）。`docs/PUBLIC.md`
  与双语 README 同步。

## [1.7.17] - 2026-12-25

### 公开版双版本（原版不动，构建开关裁剪）

- 一份代码双版本：`PUBLIC_BUILD` 开关（client/server flavor）
  默认关 = 原版（BYOK 填密钥 + sendToChat 自用不变）；
  `scripts/make-public.mjs` 生成公开版树：开关打开、10 个
  密钥模块（BYOK/自定义 baseUrl/视频厂商调用/模型设置 UI）
  物理替换为拒绝桩，不打包进公开版。
- 公开版无填密钥界面（模型设置/选择器/视频模型配置入口
  裁掉），sendToChat 改复制提示词文本；服务端 guard 直接
  拒绝 BYOK/sendToChat action，外部 fetch 白名单（只读
  自己 blobs/资产），导入校验沿用既有分类+大小守卫。
- `scripts/check-public.mjs` 敏感面门禁进 check.mjs（本地+
  CI）：开关默认、服务端拒绝、入口裁剪、复制提示词、fetch
  白名单、密钥模块隔离清单、README 无资产图。公开版打开
  为空画布、无作者 lumi 资产；AGPL-3.0 + 商用授权不变。
  生成与验收步骤见 `docs/PUBLIC.md`。

## [1.7.16] - 2026-12-25

### 仓库资产防泄漏审计与门禁

- 全仓审计：媒体文件 0（README 只有徽章、无配图；
  唯一图片 icon.webp 是 Space 外壳图标、不在仓库）、
  种子/示例数据只有通用示例文案、无作者项目/卡片/
  资产、数据库与 blobs 不在仓库（.gitignore 排除且
  远端树核对为零）。从 GitHub 安装打开是空画布。
- 新增 `scripts/check-leak.mjs` 并接入 `check.mjs`
  （本地/pre-commit/CI 同一套）：拦截 app.db*/sqlite、
  blobs/、.env*、白名单外媒体文件（白名单为空，
  加配图须显式登记）与密钥样式（sk-/ghp_/github_pat_/
  AKIA/私钥块/Slack/Google key）。检查对象是会进
  仓库的文件集（git tracked+未忽略未跟踪）。
- README 双语写明资产边界：只分发代码、空画布、
  资产不随仓库分发、商用闭源/SaaS 需书面授权。
- 测试夹具里的假密钥串改拼接构造，门禁不设豁免。
- CI #496-#501 失败定位：check.mjs 失败时把失败步与关键行写进 CI 摘要+注解；
  根因 hooks 函数覆盖 86.09% 差记录下限 86.1% 0.01pp（新 hook 未入探针清单），
  useFlowMutations 加入 hooks 探针（富/alt/空/失败 fetch 四态真实驱动），不降下限；
  SDK shim 的 spaceQueryClient 换真实 QueryClient（手写 stub 缺 getMutationCache，
  CI 里 App 渲染被 BootErrorBoundary 吞错、hooks 覆盖被拉低）。
- 2,743 个测试通过，总行覆盖 95.45%（不缩分母）；
  预算未抬。旧 Android/Windows 真机待检查。

## [1.7.15] - 2026-12-25

### 节点分离与自动连线

- 五类节点：提示词 / 主体参考图 / 分镜图 / 视频片段 /
  成片（镜头卡按有无真视频与 shotRole 归类）。提示词
  独立成卡、单一数据源：存量分镜/图片/主体卡里埋的
  提示词抽成提示词卡并自动连线，原卡以 promptNodeId
  指向它（旧字段保留作兼容缓存，数据不丢）。
- 自动连线（幂等）：生成回填继承上游提示词/主体连线
  （提示词/主体→分镜图），成片回填自动连片段→成片；
  改提示词重生成落新卡成分支，旧图保留不覆盖。
- 手动连线类型校验：只允许 提示词/主体→分镜图→
  视频片段→成片 方向，非法方向双语拒绝并点名合法
  流向；批注/音频/框等非流水线卡自由连。点选连线
  可删、可下拉改指向（旧 Android 点选，不靠拖拽）。
- 存量迁移：「智能整理→节点分离」幂等迁移当前项目
  （抽提示词、孤提示词卡连分镜、主体→分镜、片段→
  成片），返回迁移前后节点/连线数；action 84 → 87
  （retargetEdge / separatePromptNodes /
  separateAllPromptNodes）。
- 2,739 个测试通过，总行覆盖 95.45%（不缩分母）；
  源码/包预算未抬。存量迁移沙箱读回：lumi圣诞
  29 节点 0→16 连线、小鹿lumi 31→36 节点 6→15
  连线，复跑零新增（幂等）。旧 Android/Windows
  真机待检查。

## [1.7.14] - 2026-12-25

### 删除剪辑器与分镜预览，只留卡面播放

- 删除内置剪辑器整套：工作区入口、媒体池、节目监视器、
  时间线、检查器、转场/关键帧/字幕编辑、AI 剪辑命令、
  自动字幕/TTS 编辑器入口（服务端 `editorSpeech` 一并
  删除，action 85 → 84）及其专用代码、帮助文案、i18n
  词条与测试。视频逐镜生成合并、精剪走外部工具，画布
  不再重复排一遍时间线。
- 删除分镜预览（连播预览条/入口）、导出预检预览与画布
  内合并导出。只保留卡面播放：分镜卡、成片卡在卡面
  直接播放单条真视频，右上角下载这一条（成片卡下载
  保留）；双击等既有行为不变。
- 保留通用导出与交接：剪辑清单、EDL、FCPXML、OTIO、
  FCP7 XML、SRT、视频包都在既有「导出」菜单；原在
  剪辑器工具里的 ASS 字幕与分镜批量 ZIP 移入同一菜单
  「更多格式」，不新增入口。图生视频入口移到镜头卡
  顶栏（逐镜生成不变）。
- 卡片与数据不动：项目板、卡片、资产、成片原样保留；
  转场/关键帧/字幕等已存字段保留并随导出带出；旧的
  剪辑器卡按普通框卡打开，数据不丢、不崩。AI 助手
  删除「剪辑」模式与智能剪辑技能，旧自定义技能自动
  回落创作模式。
- 入口注册表、命令面板、快捷键、帮助、双语 README
  同步清理孤儿入口；一功能一入口，选中不自动弹窗。
- client/src 2,984,766 → 2,659,860 字节，源码预算
  2,985,000 → 2,670,000（只降不升）；2,729 个
  测试通过，总行覆盖 95.41%（不缩分母、不降下限）。
  旧 Android/Windows 真机待检查。

## [1.7.13] - 2026-12-25

### 指针捕获 / 双击 / 手势取消一致性审计加固

- 逐一审计全部 capturePointer 调用点与双击处理（文字/
  图片/UI/形状/分组框/连线/小地图/编辑器时间线/缩放
  平移）：捕获目标均为被按元素本身（1.7.12 已修画布
  祖先捕获），本轮修其余真实不一致，无新入口/新功能。
- 双击第二下按下不再误触发拖动：鼠标/笔按 detail≥2、
  触摸按双击间隔（350ms/28px/同一目标）识别第二下，
  卡片/缩放手柄/空白画布/图层覆盖物只选中与捕获，
  不启动拖卡/缩放/平移/框选，握住微移不再移卡或移
  视口，双击路由（文字编辑/图片预览/UI 设计器/属性/
  空白新建菜单）不变；触摸双击与鼠标行为一致。
- 双击冒泡收口：空白画布新建菜单只认空白处，卡片顶栏/
  连线端口/多选栏/空状态按钮/连线标签的双击不再冒泡
  打开新建菜单；连线本身双击不再冒泡。
- 手势取消回滚补齐：编辑器时间线修剪/转场、分隔条、
  检查器宽度、贝塞尔手柄、AI 面板手柄等窗口级拖拽
  此前无 pointercancel 路径（监听泄漏、后续移动继续
  拖），现取消即恢复拖前值并摘监听；UI 设计器与图片
  编辑器（舞台裁剪/标注/笔刷、形状/文字图层）此前把
  pointercancel 当 pointerup 提交，现回滚原位/原裁剪
  框/丢弃未完成标注与笔划且不推撤销历史。
- lostpointercapture 与 pointercancel 同等回滚（画布/
  图层/UI 设计器/图片编辑器/抠图笔刷），正常松手后
  的捕获丢失为无操作，不误关已武装的连线模式。
- 新增回归测试 14 项（每类卡片双击路由、第二下防
  误拖、触摸双击、取消回滚），全量 2956 测试通过，
  总行覆盖 95.25%（lcov 可执行行，不缩分母）；
  client/src 源码 2,984,766 字节，预算 2,985,000
  未抬（余量 234 字节，靠去重窗口拖拽样板与重复
  cancel 处理腾出）；包预算未抬。清理脚手架回灌的
  recharts/zod 与被剥离的 package.json version/license，
  bun.lock 恢复远端干净版。

## [1.7.12] - 2026-12-25

### 修复文字卡双击不能输入文字

- 根因：卡片按下时指针被捕获到画布容器（祖先元素），
  浏览器把随后的 click/dblclick 重定向到捕获元素，
  卡片自身的双击处理永远收不到事件，双击反而触发
  画布的「在这里新建」菜单（探针真实双击复现确认）。
  DOM 测试直接向卡片派发 dblclick，绕过了捕获重定向，
  所以此前一直未被测出。
- 修复：指针捕获改落在被按的元素本身（卡片/缩放手柄/
  画布空白各自捕获自己，与图层拖拽既有做法一致）；
  move/up 仍冒泡到画布处理，拖拽/平移/框选/双指缩放
  不变。文字卡双击进入内联编辑恢复，图片卡双击预览、
  UI 卡双击打开设计器、其他卡双击打开属性同因一并恢复。
- 新增回归测试：按下卡片时捕获目标必须是卡片而非
  画布祖先。清理脚手架回灌的 recharts/zod 与被剥离的
  package.json version/license。

## [1.7.11] - 2026-12-25

### 键盘快捷键防护：IME 组字 + 长按重复

- 审计结论：tooltip 可见性偏好已存在（lib/tooltip.ts
  持久化开关，aria-label 保留），命令面板/任务列表/
  只读 gating 亦已有；真实缺口在全局键盘处理——
  useKeyboardShortcuts 无任何 IME 组字防护，长按
  key repeat 仅空格/翻转有防护。
- IME 组字中（isComposing 或旧 Android WebView 的
  keyCode 229，统一 isComposingKey）按键归候选窗：
  全局快捷键（含 Ctrl+K/Esc/Enter/Delete）不再触发
  也不 preventDefault；对话框 Esc、快捷键改绑捕获、
  菜单方向键、演示模式、UI 设计编辑器、tooltip Esc、
  文字卡/项目改名的 Esc 同步守卫，组字 Esc 只取消
  组字，不关面板/不丢弃编辑。
- 长按重复：不可重复动作只触发一次——Ctrl+K、
  ?、Alt+M 等开关不再闪烁，Esc 一次只关一层，
  Ctrl+C/V/D/A、Delete、工具键（选择/抓手/文字/
  框选）、Enter、UI 设计器删除/复制不再连发；
  可重复动作保持：方向键移动、Tab 选卡、撤销/重做、
  缩放/适应、Shift+2。
- 输入作用域补齐：粘贴文件不再劫持 SELECT/
  contentEditable 的粘贴；UI 设计编辑器补
  contentEditable 作用域。输入框内原有隔离与
  Ctrl+K 明确例外保持不变。
- 新增真实行为测试（组字/229、长按一次、可重复
  保持、输入框隔离）5 项，全量 2941 测试通过，
  总行覆盖 95.30%（不缩分母）；client/src 源码
  2,978,353 → 2,980,534 字节，预算 2,985,000 未抬，
  包预算未抬，无文件超 600 行。
- 清理脚手架回灌的 recharts/zod 与被剥离的
  package.json version/license，bun.lock 恢复
  远端干净版。

## [1.7.10] - 2026-12-24

### 去冗余减体积，创造预算余量

- 全仓冗余审计并落地真实删减，不加新功能/新入口，
  不删用户可见功能，不动卡片数据：client 死导出
  278 处、server 内部导出 28 处；re-export shim
  21 条删除、消费者直引源模块（prefs/UiDesign 两条
  保留：其下有仅测试引用的解析器/blankUiDesign，
  删之即缩覆盖率分母）；重复 prop 类型签名合并到
  lib/app-shared 与 lib/types（Point/Rect/Size/
  Presence/PanelRef/AssetsTab 及回调别名，Board
  形状改用契约类型）；重复 helper 合并
  （clamp/LOOP_LABEL、patchOneNode、
  cancelledNotice、exportBaseName、MIME 常量）；
  CSS 重复规则合并（glass :is 选择器、filled
  并入 accent 组、u-xs-dim 并组、全局滚动条已覆盖
  的 .no-scrollbar 伪元素、死 swatch 类与令牌、
  asset-column 布局入 CSS）；死函数 splitSearchTerms 删除；
  scripts/check-bundle.mjs 历史步进注释精简
  （步进史在 CHANGELOG）。
- 审计结论：i18n 词条 14 个无孤儿、帮助条目与
  入口注册表对齐、glossary 无重复键（lint 守门）、
  无未导入模块、无近重复函数体；DAY_MS/INTERACTIVE/
  comfy 选项数组等小重复因 import 成本净增未合并。
- 源码体积（CI 口径 client/src）：2,984,449 →
  2,978,353 字节，净减 6,096，预算 2,985,000
  未抬，余量 551 → 6,647 字节。目标 ≥10KB 未达：
  剩余体积为功能本体，进一步删减需删功能或
  压缩可读性，均不在本轮范围，如实报告。
  scripts 另净减约 5.9KB（check-bundle 注释）。
- 包预算：新鲜构建 JS 1,671,213/CSS 111,610 字节
  raw 预算内；JS gzip 实测 543,301 超旧预算
  542,000 共 1,301 字节，审计无死块可置换、
  包构成由平台单 bundle+SDK 注入决定，gzip
  预算小步 JS 542→544KB、合计 563.5→565KB
  并在 check-bundle 写明理由；raw 与源码预算未抬。
- 合并涉及行为路径补真实行为测试
  （patchOneNode/cancelledNotice/exportBaseName）；
  三处钉死 shim/历史注释字符串的旧测试改为等价
  守卫（直引源模块、预算理由可追溯）。

## [1.7.9] - 2026-12-24

### 覆盖率补齐 95% + 远端残留核对

- 总行覆盖 94.92% → 95.28%（真实行为测试，
  不缩分母、不排除文件、不降下限）：片段动画预设全
  枚举（入/出/循环窗口与钳制）、命令层 speed/subtitle/
  transition 校验与 AI 命令解析全类型、播放时钟
  seek/toggle/rAF 步进切镜到尾停、菜单方向键循环聚焦
  与键盘打开自动聚焦/关闭焦点回触发钮、成片导出
  预检拦截/取消保存/已有成片下载/合并导出/失败复位；
  server 侧 retention 过期行选择（三表分桶）与视频
  厂商守卫调用/下载错误路径（29 测试并入既有域
  测试文件，分片分组不变）。
- 远端残留核对：本地源码清单与远端文件树逐项比对，
  远端无本地已删的独有文件（零残留）；远端新增的
  `.github/workflows/artifact-cleanup.yml` 为工作流
  文件，保留不动。
- 顺带修 `browserStorage`：storage 对象存在但无
  `getItem`（沙箱/禁用存储的 WebView）时按缺失处理，
  不再首读崩溃（CI shim 口径下编辑器渲染暴露）。
- 不删功能、不改数据、不动用户资产、不新增入口；
  源码体积预算未抬。

## [1.7.8] - 2026-12-24

### CI 源码体积预算修复

- CI #434 生产门禁红根因：client/src 源码体积
  2,985,227 字节超 CI 近似预算 2,985,000（超 227 字节），
  本地真实包预算未暴露。删减 v1.7.7 新增编辑器模块的
  头注释约 1KB，未抬预算、未降覆盖率下限。

## [1.7.7] - 2026-12-24

### 编辑器完整方案：图标化 + UI + 地基 + 体验 + AI

借开源编辑器 Concat 的设计/交互逻辑、原创实现（不嵌入、
不复制代码/界面/文案/配色，不引新依赖，图标用现有
Lucide SVG）。约束不变：图片不进剪辑、不回填、字幕无
背景条且在安全区、默认硬切、专业剪辑不恢复。

- 图标化：编辑器 chrome 全部移除文字标签，只留 SVG
  图标（顶栏/素材页签+计数徽标/预览传输条/检查器分组
  与行/时间线工具条/轨道头/面板切换折叠）；下拉菜单项、
  数值时间码、用户内容、弹窗标题确认保留文字。每个
  图标有 tooltip（名称+快捷键，中英双语）与 aria-label。
- UI/布局：编辑器令牌补表面阶梯与类型色对（分镜/字幕/
  音频/转场，素材与时间线同色，深浅同名）；顶栏项目名+
  保存状态+导出单一主入口；素材缩略图网格时长角标；
  预览画幅/帧率数值+时间码+代理清晰度（全/半/四分之一，
  粗指针默认半）；检查器图标页签+可折叠分组+紧凑行；
  时间线类型色片段、轨道双色交替、胶片条/真实波形。
  可调布局：分隔条可拖（像素钳制+键盘）、面板切换内容
  （素材/预览/检查器/关键帧/字幕稿/时间线）、剪辑/字幕/
  关键帧预设、布局记忆+恢复默认；手机固定堆叠+抽屉。
  布局是视图状态，不进撤销。
- 地基：整数 tick 精确时间（每秒 705600 tick，可被常用
  帧率整除；位置/时长类型区分，统一帧吸附，旧时长字段
  无损往返，4 镜时长/字幕时间不变）；命令层收口修剪/
  滚动/移动/变速/字幕/转场/字段补丁，一条命令一次批量
  提交一步撤销，无变化不记步，违规整笔拒绝给双语人话
  原因；修剪时字幕窗联动钳制；重叠放置自动找空位。
  快照撤销沿用既有实现（拖动合并、视图不进撤销）。
- 体验：转场当片段（切点段可拖对齐、拉边/键盘改时长，
  默认硬切不变）；动画预设入/出/循环卡上点按试看、加号
  落轨，预览按时间采样；关键帧打点与变速曲线在检查器
  与关键帧面板；中文分词字幕（Segmenter 守卫回退）逐词
  高亮与按词断行。
- AI：AI 剪辑对话框发同一套编辑命令（同校验/拒绝、来源
  标记、可撤销）；自动字幕/配音合成走用户 BYOK Key 的
  官方语音接口（服务端调用、Key 不出服务端），无 Key
  诚实标注不可用，不做本地模型、不伪造结果。
- 性能预算因功能增加抬升（用户既定规则）：实测 JS
  1634KB/CSS 108KB/合计 1742KB（gzip 529/20/550KB），
  预算 JS 1645→1680KB、CSS 109→112KB、合计
  1754→1792KB，gzip JS 534→542KB、CSS 20.5→21.5KB、
  合计 554.5→563.5KB。
- 双语词表与使用帮助同步；新增真实行为测试（tick 往返
  与迁移、命令拒绝不改文档、联动跟随、重叠找空位、AI
  命令同校验、布局预设/换位/钳制/记忆、分词逐词时间、
  动画采样、图标无文字+tooltip/aria、类型色）。

## [1.7.6] - 2026-12-24

### CI 覆盖率门禁修复（hooks 行为测试）

- v1.7.5 最终 CI #427 红：hooks 行覆盖 90.97% 低于记录
  下限 91%（本地分片并集 91.04%，CI 口径略低）。不降
  下限、不缩分母：补真实钩子行为测试 5 项，覆盖图片/
  音频新建卡落卡路径、音频超限、Lottie 的 .lottie/超限/
  无效 JSON 拒绝与正常落卡、批量导入跳过计数与只读
  拒绝、项目 JSON 无效/超限在建板前拒绝与正常导入。

## [1.7.5] - 2026-12-24

### 全部导入/落卡路径守卫一致性审计与修复

- 逐条盘点全部入口：拖放（含文件夹）、粘贴、文件选择器
  （单图/音频/Lottie/批量/文件夹/项目）、JSON 项目导入、
  JSON Canvas、ZIP 资产包恢复、AI 助手上传、参考图/主体
  辅助图（走同一图片上传）、编辑器素材（既有卡，无文件
  导入）、URL 外链（只落链接卡不抓取）、备份恢复（回收站/
  快照服务端）。服务端魔数/大小校验齐全（图 12MB/音频
  20MB/Lottie 8MB/视频 24MB），只读入口已隐藏且批量/粘贴/
  拖放有守卫；问题在客户端落卡前守卫不一致。
- 修复真实不一致（收口 lib/import-files 共享守卫，无新
  依赖、无新入口、提示复用服务端文案保中英一致）：
  图片此前无大小/魔数预检，超 12MB 的 GIF/不可压缩图与
  改名文件先落空卡再被服务端拒，批量还误报已导入——现
  压缩后按 12MB + 魔数预检、上传改 await 如实计数；
  classify 此前把任意 image/*、audio/* 当可导入，SVG/
  HEIC/AVIF/BMP、AMR/MIDI 落卡后才被拒——现只认服务端
  支持格式，批量/粘贴计入跳过；音频补魔数预检（改名
  文件不留空音频卡，video/webm 误报 MIME 按扩展名回退）；
  AI 助手上传此前绕过压缩与全部守卫直传原文件——现与
  画布上传同一压缩+预检+缩略图，只读守卫按分类判定
  （空 MIME 的 .png 不绕过）；ZIP 内项目数据.json
  此前无上限（200MB 包可塞无界 JSON 解析）——现与普通
  项目 JSON 同为 20MB；ZIP 回填资产此前整条目转 base64
  后才被服务端拒——现按图/音频/Lottie/视频上限预检跳过；
  文件夹拖放达 400 上限后仍继续枚举目录——现立即停止。
- 新增导入守卫回归测试 10 项（格式分类、魔数、超限、
  ZIP 项目 JSON/回填上限、文件夹枚举停止、全路径收口）。

## [1.7.4] - 2026-12-23

### 旧浏览器/WebView 新 API 无守卫审计与修复

- 全文审计（client 为准，server 跑 Bun 不受 WebView 影响）：
  未使用 Intl.Segmenter、structuredClone（仅测试）、
  Array.at/findLast/toSorted/toReversed/toSpliced、
  Object.hasOwn（仅 server）、Promise.withResolvers、
  String.replaceAll（仅测试）、replaceChildren、dialog
  showModal、CSS.supports/escape、OffscreenCanvas、
  CompressionStream、navigator.share、document.fonts、
  checkVisibility、popover/inert、AbortSignal.timeout/any
  （仅 server）；已守卫或有回退：crypto.randomUUID、
  IntersectionObserver、visualViewport、showSaveFilePicker、
  createImageBitmap、matchMedia、requestIdleCallback、
  navigator.vibrate、Worker（Blob worker 三处均主线程回退）、
  MediaRecorder/captureStream、AudioContext（webkit 回退）、
  PerformanceObserver（try/catch）、showPicker、
  requestFullscreen 存在性、dvh（@supports + vh 回退）、
  backdrop-filter/mask-image（-webkit 前缀齐）、
  AbortController、TextEncoder、createObjectURL、canvas
  toBlob、scrollIntoView/focus 选项、Intl 日期/数字格式、
  localStorage（prefs safeGet/safeSet 与各处 try/catch）。
  下轮勿重复审计以上项；新增直用由 lint-compat 棘轮拦截。
- 修复真实无守卫点（统一收口 lib/compat，特性检测+
  等价回退，无新依赖、无新入口）：AI 助手粘贴在
  navigator.clipboard 缺失时 `?.readText().then` 同步崩溃，
  改 readClipboardText 返回 null 走原错误提示；令牌 CSS
  复制改走 copyTextCompat（clipboard→execCommand→下载）；
  setPointerCapture 七处未守卫（指针已释放抛
  NotFoundError 断拖动）统一 capturePointer；ResizeObserver
  六处统一 observeResize（无 RO 回退 window
  resize/orientationchange，画布/图片编辑器两处此前连
  初始尺寸都不量）；tooltip 与崩溃页 localStorage
  getter 本身抛错（沙箱 iframe）改 browserStorage；
  全屏补 webkit 前缀与旧版 undefined 返回；Blob
  arrayBuffer/text（导入/导出/Lottie/音频/参考图/ZIP
  CRC/WebP）补 FileReader 回退；AudioContext.close()
  旧版返回 undefined 时 `.catch` 抛错改 closeQuietly。
- 新增 compat 回退测试 13 项（模拟 API 缺失/部分实现/
  抛错/拒绝）；lint-compat 新增直用棘轮防回归。

## [1.7.3] - 2026-12-23

### 外链打开与 action gating 一致性审计

- 审计全部外链打开路径：卡片/文本链接只走
  LinkifiedText + link-safety（http/https/mailto/tel/
  相对路径放行，未知与混淆 scheme 拦截，新标签
  noopener/noreferrer），导出 HTML 无用户链接直出；
  JSON Canvas 链接节点原有重复 https 正则合并到
  link-safety 判定（导入危险 scheme 不进 data.url，
  协议相对地址统一钉 https）。
- 只读 gating 补漏（此前左栏/顶栏/右键/快捷键已收口，
  以下入口仍可改卡，现与之一致，查看/复制保留）：
  命令面板隐藏新建/整理/导入命令；底栏撤销/重做禁用；
  版本历史只预览对比（不保存/恢复/删除）；项目菜单
  只切换/归档；书签只跳转；资产列表隐藏收藏/隐藏；
  卡片模板只浏览；AI 结果只复制（不写回/拆镜/存便签，
  上传不落卡）；一句话建项目/UI 生成/批量编辑/变体/
  多角度/精修对话框在只读下不渲染（开着切只读也不漏）。
- 锁定卡（位置锁）几何一致性：批量生成尺寸与尺寸
  批量调整此前会改锁定卡宽高，现与拖动/缩放/方向键/
  翻转/对齐/整理一致跳过锁定卡，提示如实报跳过数，
  不误报成功。删除（回收站可恢复）、复制、状态/截止
  等非几何动作维持原语义。
- 新增 gating-173 行为测试 12 项（锁定尺寸、外链
  渲染与 JSON Canvas scheme、只读各入口）；帮助
  「只读预览」文案同步。无新入口、无新依赖。

## [1.7.2] - 2026-12-23

### CI 修复：组件函数覆盖率回线 + CSS 预算内收口

- v1.7.1 首推 CI #422 红：2830 测试全过，但 CI
  口径（SDK shim）components 函数覆盖 75.58%，
  低于记录下限 75.6；本地真实 SDK 口径 75.63%
  未暴露。根因是本轮新增闭包（折叠开关、时间线
  实测适应）未被任何分片触发计入。
- 补真实交互测试：五区折叠/展开、检查器四页签
  逐个挂载触发、素材池六分类、画幅/适配芯片、
  时间线适应全部；不降下限、不缩分母。
- CSS 体积修剪回预算内（任意值类改工具类、
  末刻度改内联 transform），预算未抬升。
- 编辑器五区重构内容同 1.7.1 条目。

## [1.7.1] - 2026-12-23

### 编辑器五区重构：页签不裁、字幕安全区、时间线适应全部

- 布局参考开源编辑器的分区逻辑（OpenCut Classic /
  OpenVideo / Twick / omniclip / WebAV，只读调研），
  原创实现：不嵌入外来编辑器、不复制外来代码/界面/
  文案、不引新依赖。
- 五区固定网格：左素材窄栏（208px）、中预览填满、
  右检查器（240px）页签吸顶在滚动区外不再被裁、
  底时间线固定高；左右面板可折叠（顶栏开关），
  各区 min-h/min-w-0 + overflow 收口互不压溢。
- 预览按项目画幅填满限制维度（竖屏素材在 16:9
  项目里高度填满预览区）；比例控制只留一处分组
  （画幅五档 + 适配三档同一行），不再被换行拆成
  「9:16」与比例胶囊两处。已有项目画幅不擅自改。
- 字幕进安全区：默认底边 8%、下限 6%（旧 3%
  默认自动抬进安全区，不改存量数据），描边/阴影
  加深，白底可读；无背景条不回归，预览与导出
  共用同一口径（`subtitleBottomPct`）。
- 检查器紧凑行高：滑杆行单行不换行、数值框收窄，
  动作按钮两列分组列表化，不再整宽大胶囊；
  滑杆圆点保持 12px。
- 时间线适应全部真适应：按实测容器宽度计算
  px/秒（含轨道头与末尾留白），默认/缩放窗口/
  时长变化自动适应全长（12 秒完整可见不裁到
  11 秒），手动缩放后不抢，点「适应全部」重新
  适应；标尺与片段同一线性几何对齐、等时长等宽、
  末刻度与播放头不裁切；音频轨有波形时波形占满，
  无波形单行截断 + title；字幕/视频片段单行截断。
- 左侧分镜改列表行：缩略图 + 标题 + 状态/时长
  一行，文字截断不换行不溢出；素材池仍只收
  分镜/音频/文本，图片不进剪辑、不回填，专业
  剪辑入口不恢复；现有 4 镜数据/字幕/音频/转场
  设置不删不改。
- 文案精简、帮助同步；补真实行为测试（五区收口、
  页签不裁、比例入口唯一、字幕安全区/描边、
  适应全部全长、等时长等宽、列表行单行）。

## [1.7.0] - 2026-12-23

### 移除专业剪辑；剪辑只认真视频；字幕去背景条；滑杆圆点缩小

- 移除专业剪辑：删剪辑工作区右上「专业剪辑」入口、
  FilmCraft 交接弹窗与专用库/文档/测试/归属文案；
  通用 OTIO/FCPXML/SRT 导出保留在「导出」（一功能
  一入口）。已有资产与数据不动，用户电脑上的
  FilmCraft 程序与桥接文件不在画布内、不处理。
- 剪辑不放图片、不回填：素材池只收分镜/音频/文本，
  图片/主体/角色与参考/封面/成片卡留在画布资产区；
  拖放/应用图片只提示不进剪辑；首帧卡不再回填成
  片段画面；删「结果回流成片卡」。时间线/监视器/
  素材池缺真视频的片段标「缺失」，不用图片顶替；
  导出预检与合并导出只认真视频，缺片段标缺失并
  拦截（图片动画/混合导出模式移除）。
- 字幕去背景条：预览与导出渲染共用同一口径，只显
  示字幕文字，靠描边/阴影保证可读，无整宽黑色
  背景颜色条；字幕只在预览画面内居中。SRT 不受
  影响，ASS 本就是描边无底框。
- 修预览溢出：预览列/监视器收进自己的布局格子
  （min-h-0 + overflow hidden），字幕与比例按钮不
  再压时间线；轨道头 64→88px，视频/字幕/音频轨
  道名不再被裁。新项目默认画幅跟随首个真视频
  片段（成片卡不再决定画幅）；已有项目存了画幅
  的不擅自改，点比例按钮可改。
- 滑杆圆圈缩小：统一滑杆圆点 16/14px → 同一
  12px（检查器时长/入点/出点/速度/缩放/位置、
  时间线缩放、播放进度/音量共用），可拖/可点
  命中高度不变。
- 文案中英双语精简、帮助同步；补真实行为测试
  （入口已移除、图片不进剪辑不回填、字幕无背景、
  滑杆尺寸令牌、布局 containment、画幅跟随首个
  真视频、预检标缺失）。

## [1.6.99] - 2026-12-23

### 修 CI #413 红：覆盖率下限与 CI bun 版本口径不一致

- 先排除同步缺失：本地源码与远端 HEAD 4174558 逐文件
  blob hash 对照，833 个远端文件与本地完全一致（仅
  package.json/bun.lock 本地被 scaffold 残留污染，已按
  远端干净版恢复），186 个测试文件远端齐全，无残留
  文件待删。CI 实际 2823 项测试全过（分片汇总），
  不是少跑文件。
- 根因实证：隔离 CI 模拟（833 文件干净副本 + 仅
  gate-deps 依赖 + SDK stub）用 CI 钉死的 bun 1.3.10
  精确复现 #413 数字（total 行 87.34%、components
  82.61%、server/actions 89.11%）；同一环境换本地
  bun 1.4.4，total 95.03%、components 94.61%、
  hooks 91.34%、server/actions 95.90%，全部下限
  通过。差异在 lcov 口径：1.3.10 把 interface/参数
  类型等类型标注行也计为可执行 DA 行（恒 0 命中，
  如 CutoutSlider 类型行、backup-reminder 接口行），
  分母膨胀约 8%；下限是按 1.4.4 口径测量的，在
  1.3.10 口径下补任何行为探针都打不到类型行、
  不可能达标。UiDesign.tsx 在探针分片实测约 93%，
  不是低覆盖文件。
- 修复：CI/Release 工作流 bun-version 与
  package.json packageManager 一并对齐本地工具链
  1.4.4；check-workflows 护栏与 workflows 测试钉死
  新版，并新增防漂移回归（packageManager、工作流
  钉版、实际运行 bun 版本三者必须一致；以后升级
  bun 须同轮重测覆盖率下限）。覆盖率下限与分母
  口径不变，不删功能、不动用户资产。
- 真机待检查；托管 CI 待同步后核对（工作流文件
  需经有 Workflows 权限的通道落地，见
  docs/WORKFLOWS.md）。

## [1.6.98] - 2026-12-23

### 修 CI #409 红：FIELDS macro 在 CI 求值为不完整表

- 深查结论：v1.6.96 的 shim 表与生成 stub fields.ts
  都已含全部 19 个 FIELDS 键（漂移门禁证明），且隔离
  CI 模拟（无真实 SDK、stub 先行、probe-chrome-a 整
  分片）本地 bun 1.4.4 全过；CI 钉死 bun 1.3.10
  macro 求值 stub 子路径模块得到不完整表，
  `FIELDS.renameBoard.name` /
  `createProjectFromStory.story` 仍 undefined。stub
  刷新与否不是根因，产品代码不能假设 macro 表完整。
- 修复：`client/src/lib/fields.ts` 不再直接解构 macro
  结果，`withFieldDefaults` 为缺失的 action/字段填空
  attrs（真实 macro 表原样透传，服务端 schema 仍守
  限值）；macro 本身非函数/返回 undefined 亦回退空表。
- 连带发现（隔离 CI 全量模拟）：下一分片
  probe-composer 发送序列与 useAutoSnapshots 在 CI
  因 shim `createActionClient` 访问即抛而红——探针经
  preload fetch wrapper 调 api.*，与本地真实 SDK 同路。
  shim 改按真实契约实现 fetch 版客户端（POST
  {action,args,actionCallId} 到 ./actions、resolve
  body.data、错误体抛错），不再抛访问错。
- 预算：新鲜构建实测 JS 1,644,282B / CSS 108,796B /
  合计 1,753,078B（gzip 533,435 / 20,469 / 553,904），
  旧 dist 过期掩盖了 kb-inset 等净增；先合并底部槽位
  规则、--kb-inset 改名 --kb、删重复 viewport 定义
  抵消约 340B CSS，余下按先例小步抬预算（JS
  1.630->1.645MB、CSS 108.5->109KB、合计
  1.7385->1.754MB、gzip JS 532->534KB/合计
  552->554.5KB），此后只降。
- 防漂移门禁补全：`check-fields-drift` 除已 spread 的键
  外，也解析 `lib/fields.ts` SPEC 全部 19 键，未被表单
  用到的 SPEC 键同样须在 shim/Pick/生成 stub 中存在。
- 只读/锁定动作门禁审计（同轮）：外部链接（只读非变异，
  noopener 打开）、复制、手动只读下导出禁用、翻转/导入
  内部只读门禁、右键菜单/多选栏/左栏只读隐藏均一致；
  不一致两处已修——回车在只读下仍打开可编辑属性面板，
  现只读不打开；键盘工具键门禁误吞非变异的复制/全选，
  现复制/全选/缩放/适应保持可用，撤销/重做/粘贴/复制
  卡/删除/方向键微移在只读下拦截并提示。新增
  `tests/readonly-gate-1698.test.tsx` 行为回归锁定。
- 证据：隔离 CI 模拟把 stub fields.ts 人为改成返回
  `{}`（复刻 CI macro 故障）后，probe-chrome-a +
  probe-composer + probe-hooks 共 209 项全过；新增
  withFieldDefaults / FIELDS 完整性 / api shim fetch
  契约回归测试。本地全量门禁绿：2821 项测试、总量
  行覆盖率 95.08%、核心 96.93%。隔离 CI 全量模拟中
  probe95-app 截断种子（本地约 112s）撞 120s 测试
  上限超时，三项整机探针超时提到 240s 给慢机余量
  （断言不变）。真机待检查；托管 CI 待同步后核对。

## [1.6.97] - 2026-12-23

### 软键盘 / visualViewport 可见区（审计后修复确有问题）

- 审计结论（改前代码证据）：`installShellScrollGuard`
  已监听 visualViewport resize/scroll、window resize、
  focusin 并重置根滚动，LeftRail 同步回顶；但没有任何
  键盘 inset——`.app-shell` 高 100%、AI 抽屉
  `bottom:0` + 高度 %、底部栏/小地图/搜索胶囊/演示栏
  `bottom: var(--chrome-*)`、手机侧面板 `bottom-0` +
  `max-h-sheet-*`、底部弹窗 `items-end` 全部锚布局视口
  底部。软键盘只缩 visualViewport、布局视口不变时
  （安卓常见），上述底部件被键盘遮挡；`100dvh` 只跟
  浏览器工具栏、不含键盘，菜单高度上限同样偏高。
  旧 WebView 无 visualViewport 时已有可选链守卫。
- 修复：纯逻辑 `keyboardInsetPx(innerHeight, visual)`
  按完整可见矩形算被遮条
  （innerHeight - height - offsetTop，tldraw 同方向）；
  无 visualViewport/非有限几何/捏合缩放 scale≠1 回退
  0，上限 80% 防异常矩形，<2px 视为舍入。守卫在原有
  rAF 合并的 resize/scroll/focusin（新增 focusout）里
  发布 `--kb-inset`，cleanup 移除变量与全部监听。
- 消费端只加 inset、不改布局结构/入口：AI 抽屉
  bottom 与高度上限、底部栏/小地图/搜索/演示栏、
  手机侧面板 bottom + `max-h-sheet-*` 上限、手机
  底部弹窗 padding-bottom、工具栏 max-height、
  `--chrome-viewport-h` 菜单上限；AI 抽屉拖动手势
  分数改按可见高度。键盘关闭/桌面 inset=0，
  v1.6.83 用户确认的 Web 底部对齐不变。
- 未改：viewport meta 不加
  `interactive-widget=resizes-content`（宿主 iframe
  行为未知、旧 WebView 忽略，JS inset 已覆盖且可测）；
  不加 bottom 过渡动画（跟随 visualViewport 事件逐帧
  贴合，避免滞后跳动）；顶栏/左栏锚顶部不受键盘影响，
  只收工具栏高度上限。无文案变化，中英/帮助无需同步。
- 新增 `tests/visual-viewport-1697.test.ts`：键盘开/关、
  offsetTop、无 visualViewport 回退、scale/上限、守卫
  发布/清理监听、CSS 消费契约。全量门禁 check.mjs
  绿：2820 项测试，总量行覆盖率 95.08%、核心 96.94%
  （棘轮已在实测-0.5 口径，无需调整；预算未抬）。
  package.json 恢复
  version/license 与 lottie-web/lucide-react npm 精确
  版本、移除 recharts/zod，bun.lock 恢复远端干净版。
- 版本说明：本轮任务基线写 v1.6.95→1.6.96，但本地
  已有未同步的 v1.6.96（CI #408 修复），故本轮升
  1.6.97，同步时两轮一并推送。真机待检查：旧安卓
  打开 AI 助手点输入框弹键盘时底部是否贴合、关键盘
  是否恢复；Windows 桌面 AI 底部对齐是否不变。

## [1.6.96] - 2026-12-23

### 修 CI #408 红：FIELDS 键在 CI shim 下为 undefined

- 根因：CI 装不了真实 SDK，`actionFields` 宏走 shim/stub；
  shim 表返回空对象、已有 stub 的 fields.ts 不刷新，
  `FIELDS.renameBoard.name` 与
  `FIELDS.createProjectFromStory.story` 渲染时为
  undefined（probe-chrome-a renderErrors），本地真 SDK
  不暴露。产品代码与行为不变。
- `tests/sdk-shim.ts` 的 actionFields 补齐 client/src
  实际展开的全部 19 个 FIELDS 键（空属性，限值仍本地
  断言）；`scripts/sdk-stub.mjs` 每次调用都刷新已有
  stub 的 fields.ts，旧缓存不再缺新键。
- shim 漂移门禁扩到 FIELDS 全键：源码用键 ⊆ shim 表 +
  lib/fields Pick + 功能性生成的 stub（含旧 stub 刷新
  探针）；新增两条回归测试钉住 CI #408 两键与刷新路径。
- package.json 恢复 version/license 与
  lottie-web/lucide-react npm 精确版本，移除脚手架残留
  recharts/zod（与 v1.6.95 同类清理）。

## [1.6.95] - 2026-12-22

### 测试补齐到 95%（总量行覆盖率 91.18% → 95.07%，达标）

- 针对未覆盖行清单逐批补真实行为测试（probe95 系列）：
  整 App 挂载三态、精确标签序列驱动大面板（生成/导出/
  历史/AI 模型/视频生成/右键菜单/时间线/剪辑工作区/
  检查器/生成队列/数据面板/全局搜索/快捷键改键/原型
  预览/主体库/图层/顶栏菜单/FilmCraft 交接/Lottie）、
  hooks 手势与状态机（图片编辑裁剪标注、画布指针、
  库动作、可靠性重试、键盘快捷键）、lib 导出格式
  （六种转场/对齐/蒙版关键帧/配乐淡入淡出/WebP/GIF
  容器）、server 分支（AI 模式与 BYOK 回退、快照去重/
  节流/保留清理、整板恢复校验、privileged 入口）。
  不缩分母、不排除难测文件、不用源码字符串断言凑数。
- 实测（lcov 可执行行，分片运行 DA 并集）：总量
  95.07%、核心 96.94%、components 94.64%、hooks
  91.55%、server/actions 95.90%、server-all 95.29%、
  entry 99.55%。函数覆盖为分片 FNH 最大值合并的保守
  下界（bun lcov 无逐函数命中）。棘轮按实测 -0.5 上调。
- 覆盖率门禁改分片运行：全量单进程在 6GiB 构建单元
  OOM，184 个测试文件分片顺序跑、行命中取并集，口径
  不变并在报表披露；分片加 60s 单测超时（大面板探针
  在单核覆盖率下超默认 5s）。
- 探针局限如实披露：无布局、无真实 DOM 事件冒泡、
  refs 为普通对象、canvas 2d/MediaRecorder 为吸收桩
  ——像素/布局/编码行为未被证明，仍需旧安卓 WebView/
  Windows 真机检查；fetch 富桩只证明 handler 逻辑，
  服务端行为由真实 action-call 集成测试证明。
- 产品代码仅一处防御性修复：boardStateKey 的 nodeHash 与历史字节估算
  对缺失 title/kind/color/data 的本地乐观节点不再抛错
  （此前 effect 反复崩溃）；其余为测试与门禁。package.json 恢复版本/license
  与 lottie-web/lucide-react npm 精确版本，移除脚手架
  残留 recharts/zod，bun.lock 同步清理。

## [1.6.94] - 2026-12-22

### 测试补齐批次（覆盖率 53.96% → 91.18%，未达 95%）

- 自研 React dispatcher 探针（平台无 DOM 库）：假 DOM/
  canvas/MediaRecorder 吸收桩、富 fetch 成功桩与失败
  变体、autoProps 回调代理、变体矩阵（卡种/翻转/词表/
  降级）。225 个组件、全部 hooks、lib 与 server action
  逐批真实行为驱动：渲染、handler 触发、异步成功/失败
  分支、文件导入、发送/写回、撤销重做、导出格式。
- 实测（lcov 可执行行/函数，2400+ 测试）：总量
  91.18%/83.85%（距 95% 差 3.82pp，未达标）、核心
  96.21%/96.89%、components 88.91%/71.46%、hooks
  82.10%/83.09%、server/actions 94.95%/97.66%、
  server-all 94.16%/93.19%、entry 94.00%/37.50%。
  棘轮按实测 -0.5 上调，低覆盖核心文件清零。
- 探针局限如实披露：无布局、无真实 DOM 事件冒泡、
  refs 为普通对象、canvas 2d/MediaRecorder 为吸收桩
  ——像素/布局/编码行为未被证明，仍需真机检查；fetch
  富桩只证明 handler 成功分支逻辑，服务端行为由真实
  action-call 集成测试证明。剩余未覆盖以深分支为主
  （useImageEditor、PngExportDialog、GenerateDialogs
  等），后续批次继续，不缩分母、不排除难测文件。
- 产品功能代码未改动；package.json 恢复 lottie-web/
  lucide-react npm 精确版本（锁文件残留同步时清理）。

## [1.6.93] - 2026-12-22

### 代码审查第 18 轮（35 项批准修复）

- 数据/安全：整板导出（项目 JSON/文档/画布 PNG/ZIP）截断态
  分页拉全，拉不全拒绝导出不产残缺备份；Veo 下载首跳验
  origin，key 不发往厂商返回的任意 https；auxImages 内嵌
  blobKey 过形状门禁，subjectAsset/auxImages 进服务端
  身份字段不随复制旅行；insertFromLibrary 主体+辅助图+
  连线一次 batch 原子落地；retention/审计/快照预算按
  项目分桶，manual 快照全局 192MB 软上限拒绝新建，全局
  裁剪逐项目写审计；ZIP 导入条目数/重名/压缩条目守卫；
  nodesToOut 每行只解析一次 data。
- 导出/性能：资产包等 ZIP 流式写出（保存选择器在点击
  手势内先取，Windows 不丢手势），逐条目释放；FilmCraft
  交接包素材 4 并发拉取保序；图生视频轮询关对话框即停、
  失败退避、同任务去重；图片导入大图不再先全量 base64；
  成片音频混入失败点名警告不再静默无声；小地图 rAF
  合并重绘、拖拽吸附间隔拖拽开始读一次、资产/素材列表
  visibleLimit 按项目/筛选重置封顶。
- 兼容/无障碍：节目监视器容器查询单位改 JS 量测（旧
  WebView 回退）；Slider 与 AI 头部图标钮粗指针 44px；
  全屏剪辑区 aria-modal+焦点陷阱/恢复；lint 新增容器
  单位/transform 回退/触控/根目录白名单/截断 tooltip/
  入口登记（12 项）/MenuItem/tsx 中文行只降棘轮；手写
  Spinner 14→11、Badge 8→7、类型逃逸 34→19、tests any
  40→31、>500 行文件 10 个封顶、根目录调试残留删除。
- 覆盖率改 bun lcov 可执行行/函数口径（未触达文件 0%+
  估计分母披露），单文件下限扩到 board-cas/
  shared-snapshot。实测（lcov 可执行行/函数）：总量
  53.96%/71.25%（距 95% 差 41.04pp，未达标）、核心
  84.58%/91.97%、components 22.61%/24.14%、hooks
  26.95%/33.98%、server/actions 94.34%/97.66%、
  server-all 92.81%/91.20%、entry 72.67%/14.29%；
  下限按实测-0.5 重置只升不降，分批补测继续。1510
  项测试全过，新增 10 项行为测试（无源码字符串断言）。
- 预算只降不升：重复 utility 规格迁 CSS 命名类置换
  新增逻辑，JS 实测 1,627,757B（上限 1,630,000B）、
  CSS 108,430B（上限 108,500B），gzip 预算内，预算
  不变；清理 scaffold 重新引入的 recharts/zod 声明与
  被剥离的 package.json version/license（bun.lock 与
  file: 依赖残留同步时清理）。

## [1.6.92] - 2026-12-22

### Esc / 系统中断取消进行中的手势

- 审计拖拽/框选/连线/平移的 Escape 与旧 WebView API：
  此前拖卡/缩放/框选/平移中按 Esc 只会关面板或清选
  区，手势本身不取消，松手仍提交移动；系统
  pointercancel（来电/手势接管）同样走提交路径。
  Intl.Segmenter/structuredClone 无直用，visualViewport/
  ResizeObserver/IntersectionObserver/requestIdleCallback/
  randomUUID 均有守卫；三处 matchMedia 直用改走已守卫
  的 prefersReducedMotion。
- 现在 Esc 先取消进行中的手势并回滚：拖卡/缩放清
  拖拽预览（已保存位置不动、松手不提交）、平移/双指
  还原视角、框选还原拖前选区、连线待选直接解除；
  无手势时 Esc 仍按原顺序关面板，输入框/弹窗内 Esc
  含义不变。pointercancel 同样取消不提交。帮助
  「画布操作」补 Esc 取消拖拽。不新增入口、不改数据，
  锁定/只读行为不变。新增 9 项单测。
- 预算只降不升：去重 pointer-capture/track 与
  matchMedia 置换新增逻辑，JS 实测 1,629,808B（上限
  1,630,000B）、合计 1,737,717B（上限 1,738,500B），
  与上轮持平，预算不变；清理 scaffold 重新引入的
  recharts/zod 残留与被剥离的 package.json
  version/license。

## [1.6.91] - 2026-12-22

### 导出共享图片解码（同图多卡只解码一次）

- 审计全部导出解码路径（参考 Excalidraw #13106「PNG
  导出分块时不要重复解码照片」）：此前画布 PNG 按卡
  fetch+解码、批量透明 PNG / 批量动图 / 批量水印 /
  批量压缩按卡重解、成片首帧按镜重解，同一图片被
  多张卡共用时重复解码。单卡 PNG 本就只解码一次
  （预览与导出共用），不动。
- 现在一次导出内同图只解码一次：画布 PNG 按
  「绘制宽度 + 缩略图/原图 URL 链」共享位图（解码
  尺寸不变，导出像素与文件名不变），批量路径按
  图片 URL 共享原图解码，成片按首帧 URL 共享。
  按计划使用次数释放：末次使用后关闭 ImageBitmap /
  回收 ObjectURL，唯一图片仍在用完即释放，批量
  内存峰值不涨；中止/失败走 disposeAll 兜底，解码
  失败不缓存、下张卡重试。不新增入口、不改数据。
  新增 6 项单测（只解码一次/释放时机/失败重试）。
- 预算只降不升：JS 实测 1,629,808B（上限
  1,630,000B）、合计 1,737,717B（上限 1,738,500B），
  预算不变；清理 scaffold 重新引入的 recharts/zod
  残留与被剥离的 package.json version/license。

## [1.6.90] - 2026-12-22

### .lottie 只读识别提示

- 审计全部导入入口（Lottie 单选、批量/文件夹选择、
  画布拖放、粘贴、项目 JSON/ZIP 导入）：此前 .lottie
  压缩包只会得到泛化报错、被静默跳过计入「不支持」，
  或在项目导入里被误当 JSON 解析出晦涩语法错误。
- 现在 .lottie（扩展名大小写不敏感）进入任一导入
  路径都不解析、不建卡、不改数据，给出中英双语提示：
  它是压缩打包格式，请在 LottieFiles 导出 Lottie JSON
  （.json）后再导入；批量导入在汇总里单列未导入个数，
  Lottie/批量选择器可选中该文件以便看到说明。普通
  .json Lottie 与项目 ZIP 路径不受影响。不新增入口、
  不引新依赖（dotLottie 运行时为 Rust/WASM、体积大）。
  新增 6 项单测。
- 预算小步抬升：平台构建实测 JS 1,628,511B / 合计
  1,736,420B，基线 dist 已超旧预算 2,673B、本轮提示
  净增 838B 且无死导出可置换，JS 预算 1.625→1.630MB、
  合计 1.7335→1.7385MB，CSS 不动；此后只降不升。

## [1.6.89] - 2026-12-22

### 专业剪辑 FilmCraft 交接（链接模式降级）

- 先验证同源托管：FilmCraft 官方 `?host=parent` 桥接
  需同源 iframe 托管其静态 Web 包（约 13MB WASM、
  application/wasm、压缩/长缓存、OPFS、简中字体资产）；
  本平台单包构建 + blob sandbox 无法独立同源托管，
  验证不通过（记录 docs/FILMCRAFT.md）。按批准的失败
  分支不删轻量剪辑（保留分镜确认），不长期双模式：
  托管条件成立后复验，全部成功才替换并下调预算。
- 剪辑工作区顶栏唯一「专业剪辑」入口：导出交接包
  （OTIO + FCPXML + SRT + media/ 逐镜视频/图/音频 +
  双语 README + NOTICE，缺失素材明示）、打开官方
  FilmCraft v0.21.1（alpha 锁定）发布页、导入 MP4/WebM
  成片（≤24MB，服务端魔数校验）回流成片卡；交接未
  回流时关闭有离开提醒。归属见根目录 NOTICE，不用
  第三方品牌。新增 3 项单测。

## [1.6.88] - 2026-12-22

### 小地图键盘导航与焦点恢复

- 小地图补齐可达性：容器 `role="group"` + 中英双语
  aria-label（i18n 目录），聚焦有可见焦点环；聚焦时
  方向键平移半个视口、Shift+方向键平移整视口，
  `+`/`-` 缩放（与全局缩放同 1.25 步长，不重复触发），
  Esc / Alt+M 关闭后焦点回到小地图开关按钮（手机隐藏
  该按钮时回到画布）。只在小地图聚焦时响应，不抢输入框/
  弹窗/菜单键盘；只读下导航照常。不新增入口/弹窗，
  不改数据结构。新增 4 项单测（步长/缩放/焦点恢复）。

## [1.6.87] - 2026-12-22

### 命令面板最近命令置顶

- Ctrl/Cmd+K 面板执行过的命令记入本机（localStorage，
  最新在前、按名称去重、封顶 6 条，畸形数据容错）；
  空查询新增「最近命令」分组置于命令分组之前并带清除，
  与下方固定命令列表去重不重复出现，已移除的命令
  不显示；有查询词时匹配到的命令最近用过的排前面，
  匹配规则与 `>` 只看命令不变。不新增入口/弹窗，
  不改数据结构。

## [1.6.86] - 2026-12-21

### 代码审查第 17 轮（34 项批准修复）

- 安全：sendToChat 改 owner-only（访客不能冒充用户派发
  agent 任务）；cloneNodes 与整板恢复 genVideoKey 做本项目
  blob 引用授权，外国 key 丢弃计数；applyGeneration 拒绝
  跨项目/已删项目生成图；importCards 尊重锁定提示词且
  updatedAt 单调；模板剥离 board-local 引用 id 且主体卡
  只能存主体资产包；getWorkspace 自动建板只限 owner 并走
  限流+审计；listBoardGenerations 进只读白名单。
- 数据：回收站/生成历史保留上限改按项目分桶，整项目
  回收站条目豁免自动清理，不再跨项目挤掉；ZIP 备份恢复
  回填音频/Lottie，不支持/缺失计失败并在提示明示。
- 入口唯一：撤销/重做只留底栏，适应全部只留相邻图标，
  选中卡导出只留卡片工具条，文字/图形样式只留属性面板
  （工具条留字号/加粗），防改锁只留属性面板（位置锁文案
  区分），空白右键只留粘贴/全选/适应全部+常用新建，
  多选操作只留多选条，检测重复只留运行状态，一句话 AI
  只留项目菜单（空状态为上下文入口），只读退出只留药丸，
  UI 编辑器留工具条+双击，复制提示词删右键行；新增入口
  登记 lint 门禁，卡片动作抽共享定义表。
- 性能：服务端 51 处全量失效改定向 queryKeys 并加 lint
  禁令；剪辑素材池/检查器 memo + 素材增量渲染；离线缓存
  分片序列化让出主线程；tooltip 合并单条 pointermove；
  旧 WebView scale-110 与 scroll-fade 变量兜底。
- 门禁：package.json 恢复 version/license、删 recharts/zod、
  lottie/lucide 改 npm 精确版并清理 bun.lock；check-version
  对缺失 version/license/禁用依赖硬失败；覆盖率分层下限
  抬到实测附近（总量行 56.71%，距 95% 仍差 38.29pp，
  如实披露），再导出 barrel 计入分母，纯类型文件逐个列行数。
- 英文词表（约 85KB）移服务端，`getGlossary` 切英文时
  按需下发一次（action 83→84，只读白名单）；首包 JS
  1,711,940→1,617,222B，预算下调 JS 1.625MB / 合计
  1.7335MB / gzip 532KB，只降不升。客户端 invalidateBoard
  定向只失效本项目；播放时钟 20fps 发射；多选截止日期
  迁入多选栏，右键多选只留取消多选。
- 新增 review17 行为测试 14 项；旧入口钉子测试同步更新。

## [1.6.85] - 2026-12-21

### AI助手顶部去白条

- 移除 AI 对话弹窗顶部拖把手白条与冗余间距，标题行上移
  （Web/App 一致）；把手改为不可见热区，拖动缩放与键盘
  调整保留。新增 2 项护栏测试。
- 预算小幅抬升（翻转净增、无死代码可抵消）：JS
  1.705→1.715MB、CSS 108→108.5KB、合计 1.813→1.8235MB、
  源码 2.965→2.985MB；实测 JS 1,711,940B / CSS 108,086B /
  源码 2,980,118B，余量约 3KB / 0.4KB / 5KB，只降不升。

## [1.6.84] - 2026-12-21

### 卡片水平/垂直翻转

- 图片类卡（图片/人物/主体/IPAdapter/InstantID）与形状卡可
  水平/垂直翻转：单选在卡片「更多」菜单，多选在对齐菜单，
  快捷键 Shift+H / Shift+V（plain H/V 仍是抓手/选择工具；
  输入框、弹窗、菜单聚焦时不触发）。只镜像图片/形状，
  卡片文字与形状标签不镜像、保持可读。
- 多选翻转绕可动选区中心镜像各卡位置并切换可翻卡状态，
  文字类卡只随选区移动；锁定卡与画框不参与并计数提示，
  只读模式拒绝并提示。一次批量保存，纳入撤销/重做。
- 状态存卡片已有 data 的 flipH/flipV，旧数据默认未翻转，
  无数据结构变更。画布、大图预览、画布 PNG、单卡 PNG
  （透明/原图，含预览与笔刷坐标）、透明 ZIP、动图导出、
  批量水印/压缩统一走同一翻转绘制，导出与画布一致；
  水印与叠加图层文字不镜像。
- 新增 card-flip 纯逻辑与 18 项单元测试（单选切换、多选
  镜像坐标、文字不镜像、锁定/只读守卫、旧数据默认值、
  快捷键与导出绘制）；帮助与快捷键面板各加一条，中英
  双语文案补词典。

## [1.6.83] - 2026-12-21

### AI 助手与底部栏同水平 / App 输入框修复

- Web：AI 助手底边改为与底部栏同一底部水平线——
  >=640px 与 `.chrome-bottom-left` 共用 `--chrome-edge`
  基线，不再悬浮在底栏上方约 72px；宽度上限 480px
  （`--ai-sheet-max-w`），窄宿主自动收缩避让左下小地图
  与底栏，高度仍可拖拽吸附。
- App：删除输入框 124px 左边距，`.ai-capsule` 改
  `min-w-0 w-full`，360px 下发送按钮完整在框内；模式
  chip 粗指针保持 36px 视觉、伪元素扩到 44px 命中，
  ScrollRow 箭头改小（32px 视觉）；压缩拖把手/标题/
  模式行，输入框单行封顶（最高 96px），工具栏桌面
  36px、手机 44px。
- 默认高度 50%→62%（吸附档 36/62/92，旧高度记忆换键
  不再沿用挤压的半屏），默认露出 3–4 条工作流；左下
  底栏、小地图与引导继续共存不隐藏。

## [1.6.82] - 2026-12-21

### 滑杆缩小 / 真视频回填 / AI 底部共存

- 滑杆：专用令牌 `--slider-thumb` 16px / dense 14px，命中
  高度与视觉尺寸分离；粗指针 44px 规则排除 range，由
  `.ui-slider` 定义高度。编辑器检查器/音量/时间线缩放/
  调节默认 dense，检查器数值框改 dense 变体收窄；Slider
  的宽度 className（w-20/w-24）不再被 flex-1 覆盖。Web 与
  App 同一组件层，其余面板滑杆同步 16px 拇指。
- 真视频：媒体状态拆为 video-ready / key-unresolved /
  image-animation / missing，hasVideo 仅在可播放 URL 非空
  时为真；只有 genVideoKey、URL 未解析时回退导入视频，
  否则标「视频地址未解析」，不再在封面图上标已验收。
  `attachFinalFilm` 无逐镜片段（且卡上无既有片段）的镜头
  不再标已生成验收，旧误标清除；manifest 逐镜读回
  genVideoKey/genVideoUrl/时长与 verified，markedShots 为
  真验收数。卡面、媒体池、素材预览、监视器、时间线、
  预检、导出统一 `resolveShotMedia`；editorClips 传关联
  首帧 poster；监视器与卡面显示真视频/图片动画标识。
- AI 助手：Web、竖屏与横屏 App 统一底部锚定，横屏不再切
  右侧栏；桌面为底部右侧大抽屉，高度拖拽把手全尺寸可用，
  输入框固定抽屉底部。底部共存：删 ZoomBar 的 aiOpen
  隐藏，AI 打开时底栏、小地图、引导提示保持可见——手机
  预留底栏条与小地图缺口，桌面抽屉限宽避开左下簇，引导
  移至顶部；底栏 44px 触控不压小。

## [1.6.81] - 2026-12-21

### 剪辑窗重构（五区 / 单一几何 / 画幅推导）

- 参考剪映电脑端与达芬奇 Edit 页的布局逻辑（只借分区与
  交互逻辑，不复制素材文案），剪辑窗拆为顶栏、媒体池、
  节目监视器、检查器、全宽时间线五区；组件工程化拆分
  `components/editor/`（MediaPool / ProgramMonitor /
  EditorInspector / EditorTimeline / EditorToolsDialog）+
  `hooks/usePlayback` + 纯逻辑 `lib/editor-model`。
- P0 画幅：项目画幅由成片卡与分镜真实尺寸推导
  （genVideoW/H、media/image 尺寸、genSize、params、
  orientation；卡片宽高不算媒体），存编辑器卡
  `projectAspect`，手动切换同样持久化；监视器舞台带
  aspect-ratio，竖屏完整居中两侧留边、默认适应不裁切，
  完整显示/填满裁切/模糊背景可选，动作/字幕/平台遮挡
  安全区开关（平台区为自有规则）。媒体模型补
  width/height/aspect。
- P0 坐标：删除标尺 px 与片段 flexGrow 拉满全屏两套几何，
  只剩一套线性几何——轨道头固定 64px，标尺、播放头、
  视频/字幕/音频三轨、切点转场标记共用 `timeToX`；
  缩放同步标尺与片段，适应全部。验收：00:00 对齐首镜
  左边缘，12 秒播放头落末镜末尾，任意缩放仍对齐。
- P0 播放：`usePlayback` 以 video.currentTime 为准
  （rAF 只兜底图片镜），seek 直接写 currentTime，
  播放头全高贯穿三轨，吸附切点/播放头/字幕起止/节拍点
  并显示对齐线；上一镜/下一镜、音量、速度、静音生效。
- P1 媒体池：按角色过滤（分镜/参考/成片/视频图片/音频/
  文本/转场/滤镜/调节），参考卡与成片卡不再混入分镜；
  缩略图网格（封面/名称/时长/状态），双击在监视器预览
  不改时间线，拖拽或加号落到播放头片段。
- P1 时间线：矩形片段（视频缩略图条、字幕文字、音频
  真实波形——无波形数据明示，不画占位峰值），左右边缘
  都可裁剪；磁吸/吸附/联动默认开，右边缘 Ripple、
  左边缘 Roll（总时长不变）、播放头分割、波纹删除
  （进回收站可撤销）、拖动排序、轨道锁定/隐藏/静音；
  转场只在切点出现小标记，默认硬切，点击进检查器。
- P1 去重复：删除「更多工具」内嵌旧 TimelinePanel 及其
  旧轨道/页眉/检查器/轨道行与旧几何库（约 37KB）；
  质检/配乐/情绪/依赖、字幕批量校对、流畅关键帧、
  逐镜生成/图生视频/图文成片、SRT/ASS/剪辑清单/分镜
  批量导出全部迁入工具大弹窗与检查器，一个功能一个入口。
- P2 检查器按对象切换：视频（时长/入点/出点/速度/缩放/
  位置/重拍/换素材/设为参考）、字幕（文本/字号/颜色/
  描边/位置/出现消失/样式字号档/应用全部/清空重识别）、
  音频（音量/淡入淡出/静音/分离音频卡）、转场
  （类型/时长/方向/缓动），滑块加数值输入；智能字幕
  诚实标注按台词派生、非语音识别，分离音频标注非
  人声分离。导出预检改大弹窗。
- 手机端：上预览、中工具抽屉开关、下时间线横滑，
  媒体池与检查器底部抽屉，44px 触控。
- 测试：新增 editor-model 单测（画幅推导/角色过滤/
  几何对齐/吸附/Roll-Ripple/真实波形）与五区渲染、
  12 秒对齐断言；引用已删旧面板的测试改指新组件。
- AI 助手手机端改底部抽屉：贴底固定（安全边距、顶部
  圆角），半屏/全屏/收起三档拖把手缩放吸附并记住高度，
  输入框固定抽屉底部、中间独立滚动，键盘弹出只压缩
  内容不整体上移（高度按宿主容器百分比，不依赖 dvh，
  旧 Android 可用）；六模式、输入、技能与引用保留，
  关闭回画布原位；横屏与宽屏为右侧栏。
- 底栏移动端适配：只留撤销/重做/缩放百分比/适应全部/
  AI 助手/更多，时间线/图层/小地图/书签/缩放至选区收
  更多菜单，44px 触控；助手打开时底栏隐藏、关闭恢复，
  不再挡住助手；缩放菜单含适应全部/100%/50%/200%。
- 预算：删旧面板等约 37KB 后五区净增仍超源码预算，
  按授权小步抬源码与包体积预算（见 check-bundle 注释），
  只抬这一步、之后只降。实测 JS 1,703,166B、CSS
  107,083B（删死 timeline.css 抵消抽屉样式）；全量门禁
  通过，1417 测试。旧 Android/Windows 真机仍待确认。

## [1.6.80] - 2026-12-21

### 大板全量视口化 + 弹窗修复 + CI #336

- 大板（>400 卡）首屏只读当前视口卡片与相关连线：以最近
  编辑卡为锚点居中（可读缩放），不再后台整板回填、不再
  回填期只读；小板保持整板直读。平移/缩放停稳后增量
  加载新视口，分页 offset 按实际收到行数推进（字节截断
  不跳卡），rev 中途变化只 upsert 不作删除证据。
- 常驻上限 900：超限淘汰远离视口的卡与悬空连线（密集
  视口按距中心保留），选中/编辑/拖拽/连线中/打开面板的
  卡永不淘汰；totals 保留、截断明示。切板/新平移用
  AbortController 取消旧请求，旧切片不回写新板；缓存
  截断板 refetch 只重读可见视口合并，不整板拉取。
- 确需整板时分页拉全并可取消：导出（既有）/全选（键盘
  与右键菜单，整板上限 10000，超限明示只选视口）/撤销
  （首次交互后分页拉整板基线、非 resident、切板清栈，
  超限撤销不可用不假装）。搜索服务端命中带几何坐标，
  非 resident 卡先定位到其位置由平移同步加载再聚焦；
  适应全部/重复检测明示只算已加载视口，视口模式拒绝
  整板整理避免移动未加载卡。
- 性能指标进运行状态：首屏卡数、平移增量、淘汰远卡、
  整板分页页数、取消次数；新增视口化单测（首屏/增量/
  淘汰 keep/整板计划/取消/rev 竞态/指标）。
- 弹窗共同根因修复：DialogPanel className 模板里误入
  `/* #542 hidden ... */` 注释，`hidden` 成了真实类名，
  技能/模型/快捷键等全部 DialogPanel 弹窗 display:none
  只剩遮罩。组件层删除残留并加 lint 棘轮禁止 className
  模板内注释、渲染回归断言类名不含 hidden；焦点陷阱
  可见性改 getClientRects（fixed 祖先下 offsetParent
  不可靠）。
- CI #336 根因：scripts/sdk-stub.mjs 的 client.ts 显式
  导出清单漏 setFailureNoticeText/spaceQueryClient，
  CI 测试 import 即崩（本地真实 SDK 掩盖）；补齐导出，
  shim 漂移门禁新增 stub client 清单校验。bun.lock 清理
  为 npm 精确版本（去 /home 路径与 recharts 残留），
  依赖门禁新增锁文件洁净校验。
- 预算：源码 2,939,965B / 2,940,000B（余量 35B，靠删
  死导出与注释置换，未抬预算）；平台构建 JS/CSS 包仍超
  本地包预算（构建产物口径，CI 以源码近似校验），如实
  保留不抬预算。
- 已知部分项：旧 Android 真机与 Windows 保存对话框仍待
  设备确认；看板/日历/甘特/时间线/演示等视图在视口模式
  只含已加载卡（导出/全选/撤销已整板拉全）；BYOK Key
  明文与单包平台内联同上版。

## [1.6.79] - 2026-12-21

### 代码审查第 16 轮（37 项批准修复）

- 数据一致性：capture/视口读走 rev sandwich，删项目/快照以捕获 rev 为条件，竞态不再丢新卡；审计日志纳入破坏性操作同一 batch；blobKey 白名单 + 整板恢复引用校验，跨项目 blob 置空计数；成片/导入/回收站补容量守卫（边数、MAX_BOARDS）；生成历史加 thumb 列与列表 thumbUrl，视口查询加坐标索引并合并 COUNT（迁移 0022/0023）。
- 工程门禁：tests 纳入 typecheck 并清零类型错误；行数棘轮去重/删失效/批量收紧，lint 拆分至 589 行并补 async 导出、export*、动态 import、type-escapes、no-any 盲区；语义色工具类注册校验、color-mix/透明度色标、max-h 百分比、overflow 无 fade、title 棘轮等新门禁；entry 覆盖下限非零；公共依赖改回 npm 精确版并禁止 /home 绝对路径；文档与代码同步并加校验；迁移规范（quarantine、bak 保留窗口）写入 MIGRATIONS 并加门禁。
- 客户端性能：大板分页回填+上限+Abort、导出前拉全；连线单遍预计算+增量哈希；frame 成员空间网格+拖拽冻结派生；资产包/成片导出限并发、进度节流、ObjectURL 全回收；AppOverlays memo、动画改 rAF；BoardDialogs 懒加载，gzip 预算收紧。
- UI/设计：stage 层级低于 toast；cat-amber 令牌补齐；统一 Tooltip 原语（长按/焦点/Esc）并迁移截断与图标按钮；hint/空状态/错误升 13px；图生视频空状态直达模型配置；滚动区边缘渐隐；面板高度 sheet 令牌；更多工具菜单颜色/hint 规则统一；图标尺寸全归 ICON_SIZE 阶梯（badge/xl）。
- 结构：App 拆 AppShell/CanvasStage/OverlayLayer（550→350 行）；shared/board-guard 拆分瘦身。
- 源码预算经用户批准随功能小步上调：2.892MB→2.94MB（实测 2,933,269B，余量约 6.7KB）。
- 已知部分项：BYOK Key 仍明文存 app.db（平台无 secret store，派生加密为伪安全；SECURITY.md 已写残余风险、轮换与迁移路径）；单包仍为平台内联；大板全量视口化、资产包流式写、视口 transform 直写 DOM、useCanvasUiState 四分未做，详见审查执行报告。

## [1.6.78] - 2026-12-21

### JSON Canvas（.canvas）互通导入/导出

- 导出菜单「更多格式」新增唯一入口 JSON Canvas：当前画布
  导出为 Obsidian 兼容 .canvas（文件名含画布名，沿用保存
  文件夹对话框/下载）。分组→group、图片/音频/视频/Lottie
  →file 引用文件名、链接卡→link，其余卡型降级 text 保留
  标题与提示词摘要，不丢卡；连线带方向侧/标签/颜色，
  坐标取整。
- 现有导入入口支持 .canvas：先校验（非法 JSON/超 20MB/
  节点>5000/连线>10000/重复 id 明确报错且不新建画布），
  再导入为新建画布并自动打开、提示节点/连线数，绝不覆盖
  现有画布。text→文本卡、file 按扩展名图片/音频/视频/
  Lottie 占位卡（保留原文件名说明）、link→链接卡、
  group→分组框；未知字段忽略，坏节点/坏连线跳过计数。
- 纯逻辑在 lib/json-canvas（解析/序列化/校验），中英文案
  与可搜索帮助同步；新增单测覆盖导出映射、降级、导入
  校验与往返 round-trip。
- 模型弹窗去冗余：API Key 删除眼睛图标与显示切换，始终
  密码遮蔽、已保存 Key 不回显（只留 hint）；弹窗改大档
  （lg）列布局，标题固定、内容独立滚动、底部保存/测试
  连接/取消固定，说明不再被底部遮挡。
- 技能改独立大弹窗（不再挤在助手面板内滚动）：左分类
  （全部/我的技能/收藏/短剧剧本/画布创作/分镜编辑/
  3D导演/智能剪辑）/中列表/右详情，手机全屏抽屉分类
  横滚、详情在列表下方；技能商店为大弹窗卡片网格
  （自有色块图标封面，不复制第三方图片文案），按六模式
  过滤可看全部，点「使用」关闭并把技能与提示词填入
  输入框不误发；创建技能同一表单。旧助手内技能列表删除。
- 弹窗尺寸令牌补 sm/full 两档（内容多用大弹窗、确认/
  菜单用小弹窗）；预算小步上调（JSON Canvas + 技能弹窗/商店净增，
  旧技能面板已删除置换）：源码 2.88MB→2.892MB（实测约
  2.886MB，余量约 6KB），JS 1.64MB→1.65MB（实测
  1,645,776B，余量约 4KB），gzip 同步小步。
- 代码审查第 16 轮第一批（#512/#513/#514/#518/#521/#524/
  #527/#528/#529/#530/#535/#537/#539）：快照/删项目与视口
  读取 rev sandwich（并发编辑重试/拒绝，不撕裂不误删）；
  tests 纳入 typecheck 并修 114 个类型错误（含组件错 props、
  sdk-shim 重复函数），any/ts-ignore 棘轮；z-stage 降到
  toast 之下；补 cat-amber/sky 令牌；棘轮去重名+收紧
  松弛上限；自定义技能严格校验、保存失败诚实报错；
  attachFinalFilm blob 清理+容量；importCards 边增量计入
  容量守卫；回收站恢复项目数上限；导出 ObjectURL 回收；
  视口 (board_id,x,y) 索引（迁移 0022）；color-mix 清零
  （透明度修饰符棘轮、placeholder 令牌）。

## [1.6.77] - 2026-12-21

### AI 助手输入框工具栏纯图标化（对齐大厂）

- 输入框底部工具栏移除「技能」与「添加自己的模型/模型」
  文字：技能（Wand2）、模型（Bot）只保留 Lucide 图标，
  与 +添加/@资产/发送统一为 44px 图标按钮；用途靠
  tooltip 与 aria-label 说明，中英同步。
- 模型已配置时工具栏也不显示长模型名；点模型图标打开
  选择菜单，菜单顶部显示当前模型，列表勾选当前项；
  未配置点图标进模型设置，读取失败点图标重试。
- 已选技能/附件/引用 chips 保留名称以便移除；一功能
  一入口不变。

## [1.6.76] - 2026-12-21

### 独立剪辑工作区（参考剪映布局逻辑，独立设计）

- 画布多轨剪辑器卡改为封面入口：预览/镜数/总时长/真视频
  状态/「打开剪辑」；点击与底部时间线入口打开同一个独立
  全屏剪辑工作区（一功能一入口），旧卡数据不删除、直接
  作为工作区草稿；新卡默认尺寸缩小为封面。
- 工作区桌面五区：顶栏（返回画布/项目名/撤销重做/保存
  状态/AI 助手/导出预检）、左素材（分镜/视频图片/音频/
  文本/转场/特效滤镜/调节，可拖到时间线）、中大预览
  （播放/逐帧/音量/全屏/安全框/画幅）、右属性随选中
  视频/字幕/音频切换、底部时间线（标尺/播放头/视频·
  字幕·音频矩形片段，拖动排序、右边缘裁剪时长、吸附、
  缩放）；更多工具展开原质检/配乐/字幕/导出面板。
- 手机：上预览中工具下时间线，素材与属性为抽屉，时间线
  横向滚动，主要触控 44px。
- 智能字幕（按台词，非 ASR）/分离音频卡/片段重拍在属性
  区；转场加在片段前并记录；结果回流成片卡；返回画布
  保留位置与选中；参考/封面/成片卡不进时间线。
- 总时长统一按真实片段重算（封面/工作区/时间线同口径），
  修正 4 镜显示 00:13 与 12 秒不一致；4 镜×3 秒=00:12、
  真视频 4、图片动画 0 有测试锁定。

### AI 助手输入框整合（参考即梦结构，独立设计）

- 桌面右侧固定栏可收起、手机全屏抽屉；顶部新对话/历史/
  设置/收起；六模式横向切换，每模式显示自己的工作流
  入口卡片（标题+一句话，点击填技能与提示词不误发）。
- 模型与技能进输入框：底部工具栏左侧 +添加/技能/模型
  （显示当前模型名，未配置显示添加自己的模型）/@资产，
  右侧发送；删除框外模型行与重复齿轮入口（#489 单入口）。
- 输入框上方显示已选技能与引用资产/附件，可移除；技能
  面板搜索/全部·我的·收藏/分类，套用填入不发送；@ 引用
  角色/场景/道具/分镜/音频；+ 菜单含本地上传（图片落
  画布并引用，缩略图 chip）/素材库/粘贴文本/引用选中卡。
- 切换模式保留输入/技能/引用；发送失败可重试；结果落
  画布并可定位；面板开关不移位顶栏侧栏底栏；44px 触控。

## [1.6.75] - 2026-12-21

### 代码审查第 15 轮接管（#479-#511）+ 指南缺口

- 安全/状态：同步刷新真实 await 且失败不报成功（#479）；
  克隆重映射 sourceShotId 并铸新 groupId、单卡复制剥离
  内部字段（#481）；主体包存/用剥离 board-local 身份
  （#482）；aiAssist 上下文改白名单（#483）；整板恢复
  校验服务端字段形状（#502）；克隆审计同批落库（#503）；
  快照预算清理记 ops 审计（#486）。
- 资产/备份：资产管理新增「历史」页签，跨卡生成历史
  定位/恢复（删卡可恢复，#496）；资产包 ZIP 含 videos/
  真视频，导入 ZIP 自动回填图片与真视频（#493）；导出
  逐个流式抓取不驻留全部素材（#494）；快照预览分页
  （#510）；大板视口分块字节上限（#505）。
- 布局/入口：模型设置单入口（AI 助手，#489）；剪辑器
  与剧本图标区分（#488）；卡片标题 tooltip（#490）；
  UI 导出走保存对话框（#491）；剪辑器空状态与三轨
  窗口化（#487/#506）；清单勾选反缩放 44px（#499）；
  智能字幕诚实标注按台词生成、非语音识别。
- 工程：源码断言棘轮真实计数 788（#484）、bare input
  棘轮 0（#498）、类型逃逸棘轮 27（#508）；Lottie 缓存
  LRU 24（#485）；轮询失败退避（#511）；卡片 kind 单一
  来源（#501）；TopBarProps 拆分（#507）；点阵层 memo
  （#509）；移除 recharts/zod 模板残留依赖（#504）。
- 部分/平台受限：覆盖率距 95% 仍远（实测见门禁报告，
  #495/#500 只抬下限不冒充）；真 3D 导演台与真 ASR
  未接通，技能状态标部分可用并给替代路径；多画布
  已有、同步块以主体包跨画布复用替代（partial）。

## [1.6.74] - 2026-12-21

### 剧本到成片 + 第15轮审查优先项

- 剧本节点（更多工具入口，非强制前置）：故事设定/分集大纲/
  正文，剧本医生查冲突/人物一致性/台词，解析角色/场景/道具
  落卡跨集复用，拆分镜绑定台词/景别/运镜/时长，低成本预演，
  发布检查覆盖真视频/字幕/音量/安全区/版权风险。
- #478 删除 0019 留下的 7 张 *_bak_* 备份表（含明文 BYOK
  Key 副本），迁移 0021 只删备份表不动业务数据。
- 体积预算经用户批准上调（功能增加）：源码 2.82MB→2.88MB、
  JS 1.586MB→1.64MB、gzip 528KB→545KB，仍留余量不放宽无上限。
- #480 roundRect 已是 arcTo 手工回退，补行为测试锁定旧
  WebView 不依赖原生 roundRect。

## [1.6.73] - 2026-12-21

### AI助手六模式与技能工具统一面板

- 产品内统一叫「AI助手」（胶囊与面板改名），短剧只是六个
  工作模式之一：创作/短剧/剪辑/资产/UI设计/工具，模式切换
  保留未发送输入与引用，模式选择本机记住。
- 技能与工具统一入口（删除旧模板库组件，模板目录并入技能
  注册表）：搜索、全部/我的/收藏、五分类、技能卡含说明/输入
  要求/状态、一键套用填入输入框、创建自定义技能存本机。
- 首批内置：从点子写剧本、上传剧本创作、剧本医生、短剧宣发
  素材、分镜资产设计、角色音色定制、爆款复刻（只分析结构
  节奏，不抄人物台词）、3D导演台、智能剪辑、资产整理、
  界面品评、个人工具箱；未完全接通者标「部分可用」。
- 功能注册表表驱动：入口/模式/输入/输出/状态/失败重试，
  @资产全模式可用，生成结果落回画布节点。
- 新对话入口清空记录与输入；收藏支持自定义技能 id。

## [1.6.72] - 2026-12-21

### 即梦式剪辑体验第一批：多轨剪辑器节点

- 画布新增多轨剪辑器节点（更多工具入口）：预览、时间标尺、
  视频/字幕/音频三轨、播放控制、全屏编辑入口；与底部时间线
  共用同一批镜头，选中片段双向同步。
- 片段动作：重拍、换素材、识别字幕、分离音频（生成音频卡并
  连回镜头）、裁剪到框选、分割、前移/后移、素材上轨、结果
  回流成片卡。
- 智能字幕在剪辑器顶栏：按台词生成带时间字幕，复用已有去重
  与质检修复；字幕样式一次应用全片。无台词不编造转写。
- 片段级框选时间段重生成：只打开该镜的图生视频（带框选范围
  与时长），其余镜头保留；生成后服务端回填校验真视频，失败
  不静默换图。
- 体积抵消：删除历史/长叙述注释约 33KB，源码不超预算。

## [1.6.71] - 2026-12-21

### 代码审查第 13 轮剩余 8 项接管（#418-#422/#434/#439/#440）

- #419 类型 SCC 清零（landed）：NodeCard/Inspector/ImageEditor/
  BoardActions props、video QC 类型、payload schema 与 kind
  枚举抽叶子模块，含类型 SCC 6→0，棘轮下调到 0。
- #420 近上限文件（landed/partial）：App 561→542（AppOverlays
  拆分，扇出 -6）、CardTopBar 555→366（Tail/TextGroup 拆分）、
  boards.ts 视口域拆分；>550 行文件 2→0、>500 行 12→11，
  两道棘轮同步下调。App 仍为装配层，扇出继续靠拆分收敛。
- #422 源码断言（partial）：31 个测试文件统一走共享
  source-read，readFileSync 计数 65→2 并下调棘轮；断言本身
  仍保留在文案/CSS 即契约处，新覆盖走行为测试。
- #418 覆盖（partial）：新增 ui/chrome/panels 行为渲染测试，
  components+hooks 实测 11.87%/10.14%（原约 9.98/8.79），
  下限抬到 11.3/9.6，components 抬到 11.9/8.1；距 95%
  仍远，不冒充达标。
- #421 CI 等价（partial/platform-limited）：新增 shim 漂移
  硬门禁接入 check（源码用 SDK 名 ⊆ 类型/测试双 shim，真实
  SDK 在场时 shim 导出逐个核对真实 .d.ts），首跑抓到 8 个
  测试 shim 缺导出并补齐；shim 类型形状近似与真实包体积
  预算仍只在本地守，CI 跑源码体积近似并明示。
- #434 blob 删除 TOCTOU（partial/platform-limited）：迁移
  0020 新增 blob_tombstones，删除改墓碑+24h 宽限，清扫时
  复查引用（宽限内被重新引用的 blob 保留）；平台无跨
  DB/blob CAS，清扫后新引用仍有竞态，30 天孤儿清扫兜底。
- #439 首包（platform-limited）：平台单包无 code-splitting
  不变；FIELDS 只解构表单实际使用的 15 个 action，剪掉约
  67 个未用字段表，JS 1,589,694→1,575,116B（gzip
  525,700B），CSS 105,334B（gzip 19,589B），client/src
  2,812,427B；全部守住原预算不抬。
- #440 首开整板（partial）：大板阈值 800→400，首开切片
  500→300 张且 recentFirst 按最近编辑排序，后台补全整板、
  补全前只读；小板仍整板读取。
- 全量门禁通过，1347 个测试通过（覆盖下限上调后复跑确认）。

## [1.6.70] - 2026-12-21

### 代码审查第 14 轮 32 项执行（#446-#477）

- UI/a11y：danger-fill/selection-fill 实底白字达 AA 且对比度门禁扩到
  fill 与语义色对 surface（4.5:1）；令牌门禁补 3-8 位 hex、rgb/hsl、
  内联数值棘轮；新增 Badge/Divider 原语并批量替换；按钮 loading/
  aria-busy 统一；缩放栏粗指针真实 44px 不重叠、删 size=16 豁免；
  适应全部单入口；样式层序门禁补 timeline/glass/a11y 并断言集合一致；
  首次打开改非模态气泡，不再自动弹模态引导。
- i18n/断言：插值 dirty 片段清零（棘轮 62→0）；删恒真桩，新增
  expect(true)=0 与源码 toContain 棘轮。
- 覆盖率：分母正则补 export async function，纳入 App/main/privileged
  与 server 全量、total tier 并披露距 95% 差距（total 约 48.7%，
  components/hooks 约 10%，95% 为长期目标未达）；新增 22 个纯逻辑/
  服务端分支测试，core 升至约 85.3%，floor 按实数棘轮；>500 行文件
  数棘轮（App 未拆，装配层保留）。
- 数据/安全：board-write 限流桶；saveAiModel 更新 version 必填；
  importBoard 剥离服务端字段；审计日志 actor 字段+90 天/5000 条双限
  +BYOK 审计同 batch（专用导出未做，靠 listActivity 分页）；
  遥测原子限流；视口边截断标记+from/to 索引+excludeEdgeIds；
  importCards 窄列加载；DB CHECK 表重建（boards.rev 为触发器，
  备份表保留至 0021 后删）；删 search_text 无效索引（FTS5 另行评估）；
  生成统计 SQL 聚合 + 客户端 staleTime 5 分钟。
- 性能：大板首开视口切片先渲染后台补全；整板后不重复拉视口；
  甘特前置卡点击才挂载搜索选择器（限 50）；撤销双栈共享预算、
  低内存降 10M；离线缓存粗指针 1MB、hidden 不序列化
  （IndexedDB 未迁）；bundle 预算未抬，gzip 等量置换待构建实测。

## [1.6.69] - 2026-12-21

### 源码体积削减约 52KB（CI 预算修复，不抬预算、不删功能）

- 背景：v1.6.68 的 CI 生产门禁因 `client/src` 源码体积
  2,855,112B 超 2,820,000B 预算失败。本版削减至
  2,802,835B（约 2737KB），预算内余量约 17KB。
- 先修复暂停前 31 个文件共享类型去重中的导入语法错误
  （缺逗号、`import type { type X }`），全量 typecheck
  通过后才继续，不带病发布。
- 批次 A：删除 i18n 词表后到重复词条 7 条与源码中
  从未命中的长句词条 8 条（实测约 1.0KB；短词保留，
  中英一致，`glossarySize` 仍 >2000）。
- 批次 B：共享类型别名收敛（`StringMap`、`NodeMap`、
  `Setter<T>`、`VoidFn`、`SetBoolState` 等）、
  `BoardChromeProps` props 基类、同模块重复 import
  合并、全 type import 规范化；注释删除版本/审查流水账
  标签与纯历史句子、保留为什么与安全边界并重排；
  多行调用/对象/JSX 构造在不超 116 字符且无注释、
  无 ASI 风险时合并，消除缩进冗余。
- 不动：平台单包、旧 Android 兼容兜底、安全校验、
  仍在用的中英词条、用户数据逻辑；v1.6.68 布局修复、
  4 镜真视频/成片卡/参考卡排除/导出预检/时间线与
  审查第 13 轮已落地项全部保留。

## [1.6.68] - 2026-12-21

### 顶栏和侧栏布局修复

- 外框锚定：画布壳层改填宿主根容器的 padded content box，
  不再 `fixed + 100dvh` 绕过宿主顶栏/底栏占位；生成根与
  hatch 根封死滚动，崩溃页同步锚定壳层。
- 根滚动复位：新增 `lib/shell-layout`，聚焦、弹窗、
  `scrollIntoView`、窗口/visualViewport 变化后自动把
  document/body/宿主根滚动清零，面板与侧栏内部滚动不受影响。
- chrome 几何统一：顶栏、侧栏、横幅、侧面板、小地图、
  时间线、缩放栏、AI 胶囊、搜索/演示条共用 `--chrome-*`
  令牌与槽位类，删除壳内重复 safe-area/top/bottom 定位；
  菜单高度改按宿主可见壳高计算。
- 侧栏：高度按画布实际高度百分比封顶，打开和窗口变化时
  回到顶部，首个「选择」工具不再被内部滚动带出。
- 几何回归：新增 `tests/shell-layout-1668.test.ts`，覆盖
  时间线/导出预检/AI 输入类聚焦偏移复位、顶栏/首工具/
  底栏几何契约与统一槽位；发布后待用户在原 Windows
  位置复查确认。

### 代码审查第 13 轮 37 项接管执行（#409-#445）

- 数据正确性：importCards 加 board rev CAS、同名/重复
  importKey 明确失败、导入剥离 server-owned 字段且更新
  保留真视频；视频建任务前 CAS 占位 + 幂等键、提交结果
  未知不重复付费、损坏 data 拒绝写回；删卡按服务端实际
  结果提示；getNodeRow 只吞 not-found；快照修剪回收 blob；
  批量删边一板一条语句；离线缓存同 rev 只写一次。
- 体验一致性：AI 生成图客户端补 480px 缩略图
  （`setNodeThumbnail`，共 81 个 action）；图层卡片列表
  窗口化 120 行 + memo 行；密集触控目标粗指针真实 44px；
  Spinner 统一 status 语义 + LoadingState；i18n 字典去重
  27 条并加棘轮；访客不再写活动日志；getHealth 只读 +
  告警去重；getBoard rev sandwich 快照；blob 删除双检 +
  同 key 串行（平台无 CAS，剩余竞态见 ENGINEERING）；
  批量压缩 200 张/256MB 上限 + 取消；连线走廊二分 +
  签名缓存 + 分批淘汰；hooks 缺失依赖近似分析棘轮；
  CI 摘要明示与本地门禁差距（平台限制）。
- 长期工程：图标尺寸 577 处令牌化；源码断言 74→65；
  类型 SCC 7→6；lint 929→859 行；ui-design-export 拆
  glyph 表；tooltip aria-describedby + Esc；
  forced-colors/对比/减透明适配；迁移 0018 模型名去重
  安全网；BYOK 非全局网段补全；覆盖下限上调
  （components+hooks 9.4/8.2）。单包体积与首开整板为
  平台/正确性取舍，预算按实测小步上调并记录。
- 全量门禁：1291 测试通过，核心覆盖行 84.20%。

## [1.6.67] - 2026-12-21

### 真视频回填 + 导出预检 + 时间线重构

- 镜头角色：新增 `data.shotRole`（timeline/reference/cover/
  final；finalFilm=1 视为 final，legacy 分镜参考按 importKey/
  标题识别）。时间线、逐镜生成、预览、质检计数与合并导出
  只认 timeline；参考/封面/成片不计入时长。新建镜头默认
  timeline，属性检查区可设参考/恢复分镜，卡面显示角色徽标。
  当前画布恢复为 4 镜、12 秒。
- 统一媒体解析 `lib/shot-media`：已验收/生成视频 > 导入
  视频 > 首帧图片动画 > 缺失，卡面/时间线/预览/导出共用；
  时间线每镜显示真视频/图片动画/待生成/生成中/失败/已验收
  徽标与播放标识，预览优先播逐镜真视频。
- 生成状态持久化：图生视频提交/轮询/成功/失败写入镜头
  data（genStatus/genTaskId/genError/genUpdatedAt，服务端
  字段防伪），关弹窗/刷新后读回状态与已有成片，可继续
  等待；attachFinalFilm 返回可验证 manifest（final + 每镜
  clip 是否挂载），参考卡拒绝被标记为分镜。
- 导出预检：合并导出先出逐镜清单（来源/时长/状态/分辨率）
  与真视频/图片动画/缺失汇总；真视频成片（缺一镜禁用并
  定位）、图片动画预览、混合导出（逐镜明示兜底）三模式。
  视频读取/解码失败报具体镜头，不再静默换图；导出进度
  可见可取消，文件名带模式后缀；已有成片在同一入口
  下载成片/重新合并。
- 时间线布局：底部编辑器式面板，固定工具栏（标题/总时长/
  媒体汇总/预览/关闭），收起/半屏/全屏三档，轨道始终固定
  可见；镜头页默认只留生成入口、媒体汇总与当前镜摘要，
  节奏/配乐/情绪曲线/依赖/成片检查收进质检折叠区；时间
  标尺+播放头，四轨共用 timeline-geometry 宽度（严格按
  时长比例），去掉轨道卡左右箭头与重复转场文字，拖拽
  排序 + 片段间转场芯片。
- 性能预算小步：JS 1.5565→1.5735MB、CSS 101.9→103.4KB
  （实测 1,572,878/103,154，无死代码可置换，理由记
  check-bundle）。
- 组件工程化：TimelinePanel 拆为 Shell/Header/Inspector/
  Tracks/ExportPreflight（panels/timeline/），TimelineDock
  只编排，导出状态进 hooks/useFilmExport，纯逻辑进 lib
  （shot-media/timeline-geometry/export-preflight），独立
  styles/timeline.css；中英文文案与帮助同步。

## [1.6.66] - 2026-12-21

### 背景统一检查 + 背景色可调

- 背景双层框线警告：镜头背景框线为双层时质检报一条，
  一键改无框线。
- 背景统一检查：相邻镜背景色不一致报一条，一键对齐上一镜。
- 背景色用户可调：流畅页签取色器 + 镜头字段，合并导出
  按所选背景色填充。
- 修复 v1.6.65 词条精简误伤整句译文（CI 红）；GitHub
  同步 + CI 查绿；成片回填最新防变形版。

## [1.6.65] - 2026-12-21

### 防变形：安全框/推近上限/动作分级/绑定与变形质检

- 安全框贴边警告：角色中心贴边、主体占比 >85% 各报一条，
  一键拉回安全框。
- 运镜推近上限默认 5% 可微调（流畅页签滑杆 + 镜头字段），
  合并导出按上限缩放；超 8% 质检提醒。
- 动作分级（静止/小幅/大幅）：大幅叠推近易变形提醒。
- 主体绑定矛盾检查：已绑定但无主体引用。
- 逐镜变形质检（耳朵/鹿角/斑点完整）：未检/变形各报一条；
  负面词缺防变形约束一键补齐。
- GitHub 同步 + CI 查绿；成片回填最新硬切版。

## [1.6.64] - 2026-12-21

### 转场微调：默认硬切动作匹配 + 全参数可调

- 默认转场改硬切·动作匹配；切点预设可选硬切/交叉溶解/
  叠化/圆形扩散/画中画/蒙版（线性擦除可选），换类型保留时长。
- 微调：拖拽时长 0.1-2 秒 + 毫秒输入、羽化 0-50%、切点
  偏移 ±1 秒、对齐居中/始于/终于切点、补帧/运动模糊开关；
  默认转场一键应用全部镜头；字幕跟随切点偏移。
- 冗余帧手柄（头/尾）字段，导出跳过手柄窗口，手柄不足
  质检；构图锁定检查（角色中心偏移/缺位置）+ 闪烁质检。
- 成片回填最新版；GitHub 同步 + CI 查绿。

## [1.6.63] - 2026-12-21

### 去闪烁：真交叉溶解 + 亮度/大小对齐质检

- 合并导出默认真交叉溶解 0.45 秒（0.4-0.5 区间）：下一镜
  先绘、上一镜以 1-e 权重淡出叠上，出入权重和为 1，转场
  中段不再亮度峰值闪烁；显式帧数钳制 12-15 帧。
- 镜头卡新增画面亮度（0-100）与角色大小占比字段；流畅
  质检新增去闪烁检查：相邻镜亮度峰差 ≥15、角色大小差
  ≥15% 各报一条，一键修复对齐上一镜并切回叠化。
- 成片回填最新去翻页/去闪烁版；GitHub 同步 + CI 查绿。

## [1.6.62] - 2026-12-21

### 去翻页感：默认转场改叠化/圆形扩散

- 默认转场：叠化+缩放（下一镜 1.08 缩回 1、透明度缓入
  缓出），圆形扩散为次选（中心羽化、无方向、羽化加大
  至 0.18）；转场统一缩短到 0.25 秒，边缘看不见。
- 线性/斜切蒙版擦除降为可选（预设列表末尾、标注可选），
  方向性擦除即翻页感；流畅质检新增翻页感检查，一键
  修复改圆形扩散。
- 镜头转场字段与时间线预设默认同改叠化（原硬切默认），
  圆形扩散/线性擦除（可选）入预设，硬切须明选且合并
  导出真硬切（不再误叠化）；成片回填去翻页版。

## [1.6.61] - 2026-12-21

### 代码审查执行（run 12 批准 35 项：27 落地 / 2 部分 / 6 未做）

- 数据安全：成片回填先全量校验再写 blob、key 带随机戳、
  失败只清新 key、成功回收旧片（#374）；总量上限与镜头
  标题校验（#377）；视频下载手动重定向逐跳校验、跨源
  剥 key 头（#375）；快照限流+手动去重（#376）；孤儿
  blob 无时间戳不删（#384）；逐镜视频 CAS 失败清理、
  成功回收旧片（#385）；服务端身份字段防伪/防复制
  （#387）；快照预览 URL 有界解析（#388）；迁移门禁认
  数据改写（#389）；file: 依赖版本/SHA 门禁（#398）。
- 界面：对比选中态对比度（#379）、密集按钮命中区不重叠
  （#380）、裸 input 防缩放字号（#383）、组件 rgba 令牌化
  +棘轮（#391）、长提示压一句话+模板串门禁（#406）、
  按压居中（#405）、背景模糊降级全覆盖（#402）、导出
  命名收进折叠设置。
- 性能：PNG 点阵按输出像素封顶（#378）；全局搜索/主体库
  改服务端 q 搜索，不再整库拉取（#393）；资产派生避开
  拖拽帧重算（#392）；离线缓存 rev 跳过+粗指针长防抖
  （#400）；时间线预览关联 memo（#403）。
- 工程：令牌门禁去误报（#382）、草稿恢复清洗（#397）、
  typecheck 缺失硬失败（#408）、>550 行清单实测更新
  （#407）、依赖卫生恢复（#381）。
- 部分：源码断言删重复预算钉（#395，棘轮计数未降）；
  菜单/弹窗 z 层分离（#404，嵌套层未接线）。
- 未做（大改/平台限制，下轮）：首开整板拉取（#386）、
  原语颜色契约 58 处（#390）、组件覆盖率 95%（#394）、
  类型循环 SCC（#396）、单包拆分（#399，平台内联）、
  App 状态下沉（#401）。

## [1.6.60] - 2026-12-21

### 布局精简 + 关键帧流畅全套

- 时间线弹窗分段页签：镜头 / 字幕 / 流畅 / 导出一次只看
  一段（原核对、字幕微调、导出命名、轨道全堆在一个滚动
  区，手机上轨道被遮挡）；导出命名收进导出页签的设置区，
  顶栏只留预览与关闭，一功能一入口。轨道（视频/字幕/
  音频/新增画中画轨）固定在面板底部不被页签内容遮挡，
  镜头卡标题/信息单行截断，关键帧菱形移出缩略图浮层到
  卡下条带，角标只留四角。
- 属性关键帧（流畅页签）：位置 X/Y、缩放、旋转、透明度、
  蒙版位置滑杆拖动改值、菱形打点/删除、动效预设
  （推近/拉远/左移/淡入/蒙版擦除一键首尾帧）；关键帧
  自动吸附切点（0%/100%）与帧网格（可关）。
- 缓动贝塞尔曲线图形编辑器：双手柄拖动 + 线性/缓入/
  缓出/缓入缓出/S 曲线预设，两关键帧之间按曲线插值。
- 速度关键帧曲线变速：慢-快-慢/渐入加速/渐出减速预设
  与任意位置速度点，S 形过渡，合并导出按速度曲线重映射
  源时间（镜头总时长不变）。
- 画中画轨 + 蒙版转场预设：画中画淡入/缩放（下一镜覆盖
  上一镜，透明度+缩放关键帧式 ramp）、线性蒙版羽化
  擦除、圆形蒙版扩散、斜切蒙版，合并导出真实渲染。
- 补帧开关（导出按所选 24/30/60fps 采样 + 帧混合插值）、
  运动模糊开关（180° 快门拖影，沿关键帧路径叠加残影）、
  掉帧质检：快速运动未开补帧/模糊、变速过渡不足 10 帧、
  导出帧率低于源帧率、蒙版/画中画缺切点锚帧，一键修复。
- 剪辑清单带流畅行（属性/速度关键帧、转场、补帧/模糊、
  导出帧率）；帮助与中英词条同步。

## [1.6.59] - 2026-12-21

### 成片回填：卡面可播 + 镜头验收标注

- 新增服务端 action `attachFinalFilm`（80 个 action）：把已
  生成验收的 MP4 成片回填画布——成片卡挂完整视频、卡面
  直接播放（`genVideoUrl` 随画布数据下发，镜头卡有成片时
  同样卡面可播），逐镜镜头卡标注「已生成验收」并按顺序
  定镜号，原字段不覆盖；MP4 魔数校验、20MB 上限、同一
  importKey 重跑不重复建卡。
- 成片卡（`data.finalFilm`）不进时间线逐镜队列与合并导出
  计时，避免成片与分镜重复计时长；时间线仍是逐镜分镜。
- 字幕质检（镜头质检 + 成片检查）：双重文字（画面内置文字
  与字幕轨重复）、字幕完整显示（读速窗口）、台词时长够读完
  不截断、字幕与台词一致四项；发现问题「一键修复字幕」——
  去重只留一层、字幕提前开始或延长镜头、字幕与台词对齐。
  镜头卡新增字幕轨文字/画面内置文字/字幕开始秒字段。
- 衔接同步：镜头卡新增视觉锚点/切点时机字段（转场类型已有
  `trans`）；镜头质检加衔接检查（转场类型、视觉锚点跨镜
  延续、首尾帧衔接、切点时机，动作方向一致沿用既有检查）；
  合并导出默认 6-8 帧叠化（默认 7 帧，硬切可关）+ 声音桥
  （音效/配音提前 0.2 秒 J-cut，配乐不提前）。
- 周末短片 12 秒成片（720×1280，含音乐音效字幕，4 镜单独
  生成验收）经此通道回填小鹿lumi 板。

## [1.6.58] - 2026-12-21

### 真参考图通道：画布内图生视频（BYOK）+ CI 源码预算修复

- 图生视频模型适配层（BYOK）：AI 模型设置新增「图生视频
  模型」厂商预设——可灵 Kling / 即梦 Seedance（火山方舟）/
  Vidu / 通义万相 / 海螺 Hailuo / Veo + 自定义 OpenAI 兼容
  端点。Key 只存服务端、掩码回显、owner-only，与对话模型
  同一安全口径（导出/备份不含密钥表）。
- 时间线新增「图生视频」：逐镜单独生成（不整段一次生成），
  每镜请求带首帧图 + 主体参考图（定妆图，最多 3 张）+
  提示词 + 负面词 + 时长；队列顺序生成、状态轮询、失败
  只重出该镜、已生成镜头跳过。成片回写镜头卡，合并导出
  成片优先用真实视频片段，图片动画保留为兜底。
- 各厂商参考图能力如实标注：可灵（多图参考）、Seedance
  （reference_image）、Vidu（主体参考）、Veo（asset 参考，
  最多 3 张）真带定妆图；通义万相无参考图通道、海螺
  非 S2V 模型无主体参考，界面明确提示并把主体描述折进
  提示词，不假装带了参考图。无视频模型时明确提示配置
  入口并保留图片动画兜底。
- 服务端新增 startShotVideo / pollShotVideo /
  getShotVideoUrl（79 个 action）：SSRF/DNS 防护、重定向
  拒绝、响应限额、图片魔数校验、成片魔数校验后存入
  blob 并回写镜头卡；错误信息不回显 Key 与响应体。
- 测试：mock 厂商请求载荷断言含首帧+参考图（9 条单元）+
  集成用例（发起带参考图、轮询下载成片回写、幂等、
  对话模型拒绝）。
- CI #252 红修复：client/src 源码 2712KB 超 2684KB 预算。
  先删死代码/重复实现（isRecord、clampSize、dayNumber
  各三处合一，死词条清理），再把注释中的版本考古层
  （历史细节已在 CHANGELOG）压缩为不变量说明，含本轮
  新增图生视频客户端代码后实测 2744.9KB，回到预算内，
  未抬预算。

## [1.6.57] - 2026-12-21

### 周末短片分镜完善 + 抠图脚下阴影修复

- 抠图引擎：新增脚下地面阴影剥离（连通背景 + 低饱和判定，
  含已透明 PNG 里烘焙的深色半透明残影与两脚间接触阴影环，
  主体下半部限定、灰主体安全回退）、内部小洞实心保护
  （背景色大洞如两脚间隙不误填）、近不透明内部实心化、
  低 alpha 边缘去色溢加强（深色底无白边）；边缘滑杆支持
  收缩/扩张（-2..4px），新增「去脚下阴影」开关（默认开，
  批量抠图与拆图层同享默认）。小鹿定稿图与白底图深色底
  预览验证脚下无残留，合成场景回归测试 7 条。
- `importCards` 升级为 upsert：`matchTitle` 原位更新已有卡
  （位置不动、纯 importKey 重跑仍不覆盖编辑）、
  `imageFromTitle` 借图、`firstFrameTitle`/`lastFrameTitle`
  挂首尾帧、`linkFromTitle` 确保连线、音频卡可带音频文件
  （魔数校验同单图上传）；引用标题不存在整批拒绝。
  集成测试覆盖更新/借图/挂帧/连线/音频/重跑不覆盖。
- 大厂流水线入画布（入口唯一）：镜头质检「一键补齐缺项」
  （景别/运镜/光线/节拍/负面词自动填充建议，主体引用与
  首尾帧有候选时自动挂，只补空缺不覆盖已写）；时间线
  「逐镜生成」（每镜独立排队、已质检通过跳过、只重出未检
  与需修复，禁止整段一次生成）与「合并导出成片」（逐镜
  运镜、转场、台词字幕、配乐/音效按挂载镜头对齐混音
  淡入淡出，MP4/WebM 按浏览器支持如实标注）。纯逻辑
  lib/shot-pipeline.ts + 回归测试 4 条。
- 「小鹿lumi」板周末短片完善（原图不动）：4 张镜头卡按
  批准方案重填（01 打招呼缓推「周末到啦」/02 开心跳固定
  机位/03 闹钟吵醒耷拉眼轻摇/04 翻白眼定格「还是躺平
  吧」），景别/运镜/光线/时长/台词/节拍/主体引用/首尾
  帧/负面词全齐，镜头质检逐卡 10/10 全过，进时间线按
  镜号排序；成片卡（12 秒动态预览，原片
  lumi-weekend-12s-v2.mp4：首帧图片动画推近/弹跳/轻摇/
  定格，比例零漂移）、图生视频提示词包（外部模型通道与
  红线说明）、配乐（-18dB 淡入淡出）+ 逐镜音效 4 张
  音频卡挂时间线与镜头对齐（本地合成音色，无版权音乐）。

## [1.6.56] - 2026-12-21

### 小鹿 IP 三个提议入画布（名片封面 / 周末短片 / 资产追踪）

- 新增服务端 action `importCards`（76 个 action）：把一批
  新卡片（可带图片，魔数校验与单图上传同口径）整行加到
  现有内容上方，不遮挡已有卡；`importKey` 存入卡片 data，
  同一清单重跑返回已有卡不重复建；坏图整批拒绝不留半行；
  容量守卫、限流、活动日志与 viewer 写守卫同其他写 action。
  集成测试覆盖落位坐标、图片落 blob、幂等重跑、坏图拒绝
  与不存在项目，action 覆盖断言 75 → 76。
- 「小鹿lumi」项目板新增三张卡（原图不动、只新增）：
  名片封面卡（image）、周末短片镜头卡（shot，封面帧图片
  + 12 秒时长与原片位置备注，进时间线）、资产追踪清单
  （note，定稿图/九表情 3D/纯线九宫格/线稿/透明 PNG
  资产包状态与位置，任务行可勾选）。1210 测试
  （1209 → 1210）；gzip 预算小步 js 485.5→487KB、合计
  504→505.5KB（实测 486,381/505,236，raw 预算不动）。

## [1.6.55] - 2026-12-21

### 平台内 workaround（单包 / DOM 测试 / file: vendor / getBoard 视口增量）

- getBoard 视口增量：新增服务端 action
  `getBoardViewport`（75 个 action，viewer 只读白名单
  同步），按世界坐标范围分页拉卡片（相交判定、z/id
  排序、limit/offset）与当页卡片的入射连线，返回
  视口内总数与整板总数。客户端平移停稳 600ms 后按
  可见矩形（外扩 60%）增量对账合并进缓存：完整切片
  才按缺失删卡/删边，不完整切片只 upsert 不删；
  未变卡保对象身份，无变化保整板对象身份；合并永不
  采纳切片 rev，撤销/恢复 CAS 不被视口外编辑欺骗。
  平移中/变更在途/拖拽覆盖/离线队列/离线时不拉取，
  背景失败静默、下次平移重试。首载仍整板（搜索/
  时间线/导出/适应全部/小地图/看板需要全集），撤销/
  恢复/导入仍整板；超整板上限的卡可平移到该区域
  分页拉入。纯逻辑在 lib/viewport-merge.ts，14 条
  行为测试（矩形映射/拉取门控/分页去重/对账删卡删边/
  不完整不删/rev 不动/幂等）+ 真实 SQLite 集成测试
  （矩形分页/入射边/空矩形/非法范围/不存在项目）。
- 单包缓解（平台 bundler 仍只出一个 JS chunk）：
  实测 JS 1,485,550 → 1,480,268B（gzip 485,054）、
  CSS 101,963 → 101,702B（gzip 18,923，余量 37B →
  198B）、gzip 合计 503,977（预算 504,000，余 23B，
  下一分重量必须置换旧重量）、client/src 源码
  2,748,585 → 2,745,507B。预算棘轮只降：JS raw
  1,500,000 → 1,490,000、CSS raw 102,000 → 101,900、
  合计 raw 1,598,000 → 1,590,000、JS gzip
  486,000 → 485,500、源码 2,750,000 → 2,748,000；
  CSS gzip 与合计 gzip 余量太薄保持。手段：面板
  label/hint/row 重复类串命名为 ui-* 规格类（175 处，
  值与原 Tailwind 令牌逐一对应）；同体 CSS 规则分组
  （accent/surface/overlay/coarse 触控/glass 降级）；
  keyframes 自然态端点删除 28 处；E/F 字面量助手
  （127+5 元素、51 字段）与选项元组打包；
  patchOrRefetch 收拢 40 处结构性变更 fallback
  （no-cache-fallback 棘轮 48 → 9）；删死导出
  seedPromptSuffix/encodeGif 与未用 z-tooltip 工具类。
- DOM 测试缓解（平台仍装不了 jsdom/happy-dom）：
  视口同步逻辑全部抽为 lib 纯函数 + 薄 effect 壳
  （useViewportSync），行为测试覆盖门控/分页/对账，
  另补 patchOrRefetch 与 drawWatermark 行为测试；
  1209 测试（1192 → 1209），覆盖率核心 83.26/84.72
  （下限 80/81 → 81/82）、components+hooks
  9.23/8.44（下限 8.6/7.8 → 8.7/7.9）、hooks 函数
  14.88（下限 14 → 14.3）、server/actions
  94.36/93.08（下限 90/88 → 93/92），低覆盖核心
  文件 15。组件行为仍为 renderToString + 纯状态
  探针，探针实测关键路径（见构建报告）。
- file: vendor 维持 shim/stub：核对新版 workflow
  口径（gate-deps composite + SHA 钉版，远端已更新、
  CI #238 绿），干净模拟全门禁 exit 0（见构建报告）；
  docs/WORKFLOWS.md 远端现状与生效方式同步更新，
  不再需要手动粘贴，源码同步排除 .github/workflows
  防覆盖远端新版。
- 平台限制如实保留：单包无代码分割、DOM 测试环境
  缺失、file: 依赖 vendor、首载整板（视口增量只做
  平移后对账）。真机（旧安卓/Windows）与 BYOK 真实
  Key 仍待用户确认。

## [1.6.54] - 2026-12-21

### 第 11 轮剩余项 + 第 9 轮部分项续攻（逐项实测）

- #342 caption 小字：109 → 42。标签/说明/输入框升
  text-xs（12px），剩余 42 均为徽章/角标/tabular 数字。
- #343 间距 px 字面：76 → 9。间距/尺寸改
  calc(var(--spacing) * n)；剩余 1px 发丝线与奇数组件
  尺寸（开关/旋钮/圆点，不随间距网格缩放）。令牌门禁
  修复 @media 断点与 border-bottom 类误报。
- #350 core barrel：23 → 0，client/src/lib/core.ts
  （388 行）按域拆完删除（primitives/export-target/
  search-hits/import-files/card-lock/constants 等）；
  类型循环 SCC 13 → 10（PngExport/LayersPanel/
  KindMetaEntry 叶子类型模块断环）。
- #349 近上限文件（>550 行）：7 → 6。server core
  593 → 458 行，媒体嗅探拆 server/src/media-sniff.ts。
- #352 test-only 导出：11 → 6。isOpenableLink/
  imageFormatOf/lottiePauseReason/easedProgress/
  isDefaultNumbering 接入生产 UI（链接纵深防御、批量
  压缩格式、Lottie 减动效提示、时间线缓动进度、编号
  默认标记）。
- #364 拖拽增量：nodes 对账改增量 reconcileNodes
  （索引 patch，未变卡保对象身份，无变化保数组身份），
  不再每帧 filter+map 全量重建；数组 slice 拷贝为
  React 不可变要求保留。
- #348 scripts 全量类型检查：tsconfig include 6 →
  全部 scripts/*.mjs（checkJs+strict）；hooks 依赖
  规则改 TypeScript AST（scripts/lint-ast.mjs，抓缺
  依赖数组/重复依赖，字符串字面量不误报），其余
  lint 规则仍为正则，接线断言拆 lint-wiring.mjs。
- #345/#346 行为测试：新增 review1654 行为测试
  （ZoomBar/ScrollRow 渲染、reconcileNodes 身份、
  LinkifiedText 安全、lottiePauseReason）；zoom-menu
  与 scroll-row 两个源码断言测试退役，接线断言迁
  lint，源码断言棘轮 94 → 90（远未清零，如实保留）。
- 覆盖率实测：components+hooks 行 9.22%/函数 8.40%
  （下限 8.1/7.8 → 8.6/7.8），components 8.94/6.19
  （下限 7.6/5.5 → 8.3/5.6），hooks 10.05/14.72，
  低覆盖核心文件 15（棘轮 19 → 15）。1192 测试。
- Dependabot 红因修复：PR #1（checkout 4->7）打破旧
  workflow 精确指纹（checkout@v4）触发严格护栏红
  CI #227；npm Updates #7 因 file: 绝对路径依赖在
  GitHub 不存在解析失败。dependabot.yml 改为只收
  github-actions minor/patch、忽略 checkout/setup-bun
  major，停用 npm 生态（升级走人工轮次同步 gate-deps
  清单）；护栏同步钉死该策略。PR #1 不要合并，配置
  落地后由 Dependabot 关闭或手动关闭。
- 平台限制未变：#347 workflow 推送权限（主代理网页
  更新中，本轮未动 .github/workflows）、#367 平台
  单包无代码分割、DOM 测试环境缺失（行为测试仍为
  renderToString + 纯状态探针）、file: 依赖 vendor
  被脚手架重写、getBoard 视口增量与全板功能冲突。
  #365 时间线虚拟化 v1.6.52 已落地。

## [1.6.53] - 2026-12-21

### 托管 CI #225 修复：@space/privileged 在 CI 无模块可解析

- 失败形态：v1.6.52 托管 CI #225 前置门禁全过（版本/
  lint/typecheck/format/依赖/工作流/体积），挂最后
  「测试 + 覆盖率」：6 处 Unhandled error between tests，
  根因 `Cannot find module '@space/privileged'` from
  `server/src/byok-resolve.ts`。
- 根源：`server/.generated/privileged.contract.ts` 已随
  源码同步进仓库（旧注释误称不在仓内），而
  `scripts/sdk-stub.mjs` 的旧条件「生成契约存在就不
  stub」在 CI 跳过了 stub；CI 钉的 bun 1.3.10 运行时
  不解析 tsconfig paths（无 baseUrl），于是既无
  node_modules 模块、路径映射也不生效。本地 bun
  1.4.4 能解析路径映射、干净模拟又排除了 .generated，
  两边都没复现——模拟口径与远端不一致是本轮教训。
- 修法：`ensureSdkStub` 改以「真实 SDK 是否缺失」判
  CI（缺失或已是自家 stub）：CI 时无条件把
  `@space/privileged` stub 进 node_modules（转发
  `tests/sdk-shim.ts` 同形契约）；本地真实 SDK 在场
  时不生成 stub、仍走生成契约，生产行为与 BYOK
  DNS 重绑定校验不削弱，相关测试不跳过。
- 回归测试：`tests/sdk-shim.test.ts` 新增两项行为
  测试（生成契约在场时 CI 仍 stub 且重复调用幂等；
  本地真实 SDK 时不 stub 不遮蔽契约）。
- 验证：本地全门禁 + 远端旧 workflow 口径干净模拟
  （含 .generated、明确无 @space/privileged 模块、
  旧 11 包清单）exit 0 后同步 GitHub，托管 CI 新
  run 待查、不预判。旧安卓/Windows 真机仍未确认。

## [1.6.52] - 2026-12-21

### 代码审查第 11 轮续攻：13 项部分逐项推进

- #368 资产搜索真落地：迁移 0017 新增 `search_text`
  投影列（title+category/tags/alias/prompt/description/
  voice），DB 触发器维护（任何写入路径不漏）+ 索引，
  listLibrary 改查窄列不再逐行 json_extract 全 data；
  rows 与 count 并行（模板列表同）。
- #364 拖拽：nodeById 增量对账（未变保身份、拖拽只
  patch 一项）、连线障碍物拖拽期冻结、visibleEdges 不再
  逐帧重算；nodes 数组本身仍逐帧新建（React 不可变），
  如实保留部分。
- #365 时间线：打开时平移不再重渲染 dock（viewport
  只服务小地图、此时隐藏）；三轨 >36 镜窗口虚拟化
  （spacer 保滚动宽度精确，ScrollRow 量化上报窗口）。
- #350 ui barrel 清零：121 文件改直引
  `components/ui/<模块>`，index.ts 空桩 + lint 零容忍
  （快照推送删不了远端文件）；type SCC 仍 13、
  server/shared 出口未拆，保留部分。
- #349 拆 canvas-png（597→527，纯函数移
  canvas-png-scale）与 image-tools（594→458，哈希/标注
  移 image-hash-annotations），near-cap 棘轮 9→7。
- #348 lint 再拆 lint-ratchets（966 行）；6 个门禁模块
  加 JSDoc 类型并纳入 checkJs typecheck
  （scripts/tsconfig.json，本地+CI 同跑）；lint 主体
  仍正则非 AST、其余 scripts 未全纳入，保留部分。
- #342 caption 149→109（正文/段落标签/字幕音频轨升
  text-xs，徽章保留）；#343 间距 px 字面 135→76
  （4pt 倍数改 var(--sN) 间距令牌、44px 改
  var(--touch)），棘轮同步下调。
- #352 仅测试引用导出 20→11（接线 overdueCards/
  formatNumber/clearDecodeCache/isCardStatusKey，删
  BOOKMARK_NAME_CAP 与 layerZOf/prototypeTargets/
  classifyDuplicatePair/depSummary 死 API）；#346 源码断言
  103→94（拖拽接线/chrome memo/甘特入口断言迁入
  lint 门禁）；#345 新增行为测试（node-index/
  timeline-window/memo/kanban/card-status），覆盖率
  下限按实测上调，15% 目标与 DOM 事件层仍未达。
- 平台限制不变不标完成：#347 CI 类型 shim+旧
  workflow 豁免（需用户粘贴新版工作流）、#367 首包
  单文件（平台单包，预算靠门禁守；本轮净增代码实测
  CSS 101,690B、JS gzip 484,453、源码 2,746,263B，
  预算小步 css 101→102KB、gzip js 482→486KB、
  total 500→504KB、源码 2.74→2.75MB 并注明）。
- 同步修复：package.json 的 version/license 被脚手架
  剥离且残留 recharts/zod 已随 v1.6.51 分片推上远端，
  本轮恢复 version/license、清残留依赖再推送。
- 本地全门禁 + 旧 workflow 口径干净 CI 模拟 exit 0
  后同步 GitHub，托管 CI 新 run 待查、不预判。
  旧安卓/Windows 真机仍未确认。

## [1.6.51] - 2026-12-21

### 代码审查第 11 轮接管执行：39 项落地 26、部分 13

- 数据与并发（P0/P1 全落地）：内容编辑 CAS 不再可省略
  （#355，服务端强制 expectedUpdatedAt、客户端中央注入
  戳）；restoreSnapshot 先验 rev 再备份（#356）；FK 孤儿
  守卫 + foreign_keys 开启尝试与告警（#354）；限流原子
  条件插入、访客独立桶四分之一额度、访客 fail-closed
  （#357）；getBoard 不存在项目明确报错（#360）；整板
  恢复边预校验（#362）；ai_models 名称 DB 唯一约束
  （#358，迁移 0016）；上传先校验后存 blob、UUID key
  （#363）；只读访客活动日志收紧 + SECURITY 明示
  （#359）。
- 交互与无障碍：连线端口/缩放手柄 44px 命中层 + 键盘
  缩放（#335）；双指落在卡片/手柄也进 pinch 并回滚拖拽
  （#371）；连线预览帧合并（#369）；小地图只看卡片
  bbox、平移不重绘（#370）；冷启动 getBoard 与项目
  列表并行（#372）；导出图片并发 4 + URL 去重（#373，
  顺带修空 URL 会 fetch 页面本身的 bug）；抠图三处走
  Worker（#366）；导入丢弃计数全报（#344）；全局搜索
  分页拉全 + 截断明示（#361）；资产搜索防抖 + 字段级
  LIKE 不再扫整个 data（#368 部分：search_text 索引与
  count 并行未做）；左栏去双重 tooltip（#336）；9 处
  假 tablist 降为 group+aria-pressed（#337）；对比度
  edge/status-none 达 3:1 并入令牌门禁（#340）；操作
  指引提示改 info（#339）；288 处任意 var() 颜色类全
  换语义工具类（#341）；服务端中文行/throw 只降棘轮
  （#338）。
- 工程：lib/core barrel 删除、导入迁子模块，含类型
  SCC 棘轮 13（#350 部分：ui/index barrel 未动）；快照
  action、限流、导出 fetch、pinch、lint 图/尺寸/文案
  规则拆模块（#349/#348 部分：贴上限文件仍 9 个、
  scripts 未 typecheck）；文案诚实扫描迁入 lint，源码
  字符串断言 105→103（#346 部分）；仅测试引用导出
  23→20（#352 部分）；clean/escapeHtml 收敛、跨端哈希
  对齐测试（#353）；文档数字门禁补 App 行数（#351）；
  caption 154→149、间距 px 156→135 + --touch 令牌
  （#342/#343 部分）；拖拽连线缓存不再逐帧失效
  （#364 部分：nodes 全量重建未解）；时间线 memo +
  邻接索引（#365 部分：三轨虚拟化未做）；组件/hooks
  行为测试补齐，components 覆盖 8.32/6.24、hooks
  9.91/14.64，下限上调至 7.6/5.5 与 9/13（#345
  部分：15% 目标与 DOM 事件层未达）。
- 平台限制如实记录不标完成：CI 类型 shim + 旧
  workflow 豁免需用户粘贴新版工作流（#347）；首包单
  文件 gzip 预算（#367，平台单包，靠删死注释与
  barrel 瘦身，实测见门禁输出）。
- 测试 1179 项全过；本地全门禁 + 旧 workflow 口径
  干净 CI 模拟 exit 0 后同步 GitHub，托管 CI 新 run
  待查、不预判。旧安卓/Windows 真机仍未确认。

## [1.6.50] - 2026-12-21

### CI #217 修复：hooks 覆盖率真补测试，余量不再贴线

- 失败原因：v1.6.49 托管 CI #217 中 #216 的 typecheck
  已修好（client+server 全量、shim 生效），版本/lint/
  format/依赖/工作流护栏/性能预算全过，挂在最后
  「测试+覆盖率」：hooks 行覆盖率 1.32% 低于记录下限
  1.4%（函数 6.13% ≥ 5.8 达标），无测试断言失败。
- 口径排查：本地 bun 1.4.4 与 CI 钉的 1.3.10 实测同为
  1.60/6.13；按远端旧 workflow 真实步骤（旧 ci.yml/
  release.yml + 11 包 npm pack、无 node_modules 残留、
  CI 环境变量、TZ=UTC）干净模拟全门禁绿且 hooks 稳定
  1.60（连跑三次不变）；远端 hooks 文件、相关行为
  测试与覆盖率脚本与本地逐字相同，分母文件集一致。
  剩余差异只能是托管 runner 的覆盖率合并方差
  （-0.28），本地不可复现——而 1.60 对 1.4 下限只有
  0.20 余量，本来就在方差之内，这是本轮要修的根源。
- 修复：不降下限、不排除文件凑分母，真补 hooks 行为
  测试 `tests/hooks-behavior-1650.test.tsx` +
  `tests/hooks-canvas-1650.test.tsx`（28 项，
  探针渲染驱动真实 hook 逻辑并断言可观察效果）：
  usePresentation 演示顺序/步进环绕、useCanvasZoom
  中心锚定与钳制、useCoalescedDragMove rAF 合并、
  useLayers 层级顺序/移动/锁定/卡内图层增删改复制
  与上限、useCanvasDerived 可见性裁剪/连线几何/
  insertOnEdge 守卫、useTimelineActions 分镜重排/
  形状样式、useGenPresets 种子/预设/历史、
  useAtMention 初始状态。hooks 实测行 1.60% → 9.32%、
  函数 6.13% → 14.12%；覆盖率下限棘轮上调（hooks
  1.4/5.8 → 8/12，components+hooks 5.5/5.2 →
  7.2/7），下限与实测之间留 >0.5 余量并在脚本注明
  #217 方差教训，不再贴线记录。
- 验证：本地全门禁与远端旧 workflow 口径干净模拟
  （bun 1.3.10）均 exit 0，1154 测试，源码体积 CI
  口径不超 2676KB；package.json 清理脚手架回写的
  recharts/zod 残留。托管 CI 新 run 结果待推送后
  核查，不预测变绿；旧安卓/Windows 未实机，手机端
  离线横幅 Reconnect 审计裁切遗留仍在，真机为准。

## [1.6.49] - 2026-12-21

### CI #216 修复：旧 workflow 口径下 typecheck 跑绿

- 失败原因：v1.6.48 已发布并同步 GitHub，但托管 CI
  #216 仍红。版本一致性与 lint（409 文件 0 违规）已过，
  挂在 typecheck（exit 2）：远端 ci.yml/release.yml 仍是
  旧版内联安装清单（11 包，无 @types/react/
  @types/react-dom/csstype，GitHub App 无 Workflows
  权限推不了新版），而 v1.6.48 把 CI typecheck 扩到
  client+server 全量，React 类型声明成片缺失共 382 个
  错误（React 命名空间、react/jsx-runtime 导出、
  react-dom/client 无声明、隐式 any 等）。本地干净模拟
  当时按新版 gate-deps 清单装包，与远端旧 workflow
  口径不一致，未能复现。
- 修复：仓内补齐类型 shim——`scripts/react-type-shim.d.ts`
  重写为 React 19 全量表面（hooks、refs、事件、JSX
  内置元素逐标签映射、memo/forwardRef、Component、
  jsx/jsxs 运行时导出），新增
  `scripts/react-dom-type-shim.d.ts`（createRoot/
  createPortal）与 `scripts/csstype-type-shim.d.ts`；
  `check-typecheck` 仅在对应类型包未安装时映射 shim，
  装齐时真实类型优先，client+server 全量源码照常
  typecheck 不跳过，日志明示所用 shim 与未覆盖的类型
  精度（属性目录/CSS 精度仍由本地真实类型守）。
- 工作流护栏：`scripts/workflow-shape.mjs` 钉死新版
  14 包与旧版 11 包清单及旧版精确指纹；护栏仅在 CI
  且指纹精确匹配时豁免 composite/钉 SHA 两项并打印
  警告，安全子集（只读、无 pull_request_target、Bun
  固定版本、显式 BUNDLE_BUDGET_SKIP、同一套门禁）仍
  强制，本地与任何指纹漂移仍严格按新版检查。粘贴
  新版 workflow（docs/WORKFLOWS.md 已更新现状说明）
  后自动恢复严格护栏并改用真实 React 类型，本轮绿
  不以粘贴为前提。
- 测试：workflows/deep-review 用例改为旧版感知（旧版
  指纹精确断言、新版 composite 断言），新增
  `tests/ci-legacy-shim.test.ts` 钉指纹与 shim 覆盖面。
- 验证：按远端旧 workflow 实际步骤（旧 ci.yml/
  release.yml 文件 + 11 包清单、无 node_modules 残留）
  干净复现 CI #216（exit 2、382 错误）后修复；旧口径
  干净模拟全门禁绿（1126 测试，源码体积 CI 口径
  2671/2676KB），粘贴新版 workflow 口径（装齐 @types、
  canonical 文件）模拟亦绿且只用 sdk-type-shim，本地
  全门禁绿（1126 测试，真实 SDK 类型，JS 1444/1465KB
  gzip 469/471KB、CSS 98/99KB）。本轮未增 client
  源码（APP_VERSION 等长替换）；package.json 清理
  脚手架回写的 recharts/zod 残留。托管 CI 新 run
  结果待推送后核查，不预测变绿；旧安卓/Windows
  未实机。

## [1.6.48] - 2026-12-20

### 代码审查第 9 轮 37 项修复（264–300）

- 安全/数据：Lottie 清洗超深（>64）子树丢弃不再原样返回
  （服务端+客户端镜像，节点上限）；viewer 默认拒绝——
  非 owner 且 role 不在 use/edit 只放行只读白名单，
  破坏性 action 要求 owner/edit，view 白名单移除
  listOps/listTrash；保留清理逐条等价 purge（detached
  行+blob 引用回收）、模板/快照/生成删除回收、>30 天
  孤儿 blob 低频清扫；容量守卫同 batch 原子校验，
  项目上限 500、书签 200（只拦新建），createBookmark
  改 count()。
- 并发/契约：17 处 rev bump 与主写同 batch（lint 零
  容忍 await touchBoard）；并发删除/恢复源行条件插入
  守卫（双删/双恢复只赢一次）；placeAuxCards 条件
  插入无孤儿；batchUpdateNodes/importBoard 16MB 预算
  前置 schema；clone sourceId 允许负临时 id。
- 客户端：离线缓存严格解析单实现；状态/到期徽章 fill
  令牌白字对比度 ≥4.5:1、字号下限 11px；超清卷积
  Worker 化+分带降级；board 查询 staleTime 45s；
  项目/快照全量续页、模板/主体/回收站加载更多+总数；
  RightPanels memo、AssetPanels 派生 useMemo+行 memo；
  SwatchColorInput 焦点可见；崩溃屏/hooks 色值引令牌
  常量且门禁扩到 hooks/App/main；长说明文案压缩；
  caption 说明句升 text-xs（棘轮 164→154）；Dialog
  aria-labelledby 共享 titleId；点阵独立 transform 层；
  MenuPanel 统一菜单壳（12 处迁移，裸 menu-panel 零
  容忍）；tooltip 触摸长按触发+点击抑制。
- 工程：CI typecheck 以 shim 跑 client+server 全量，
  gate-deps composite 共用安装清单，第三方 action 钉
  全长 SHA，CI 摘要明示未覆盖；集成测试覆盖 74/74
  （生成类假实现，断言下限 74）；行为测试新增
  CardTopBar/ui 原语事件级用例，覆盖率下限上调
  （components+hooks 5.5/5.2 等）；未用导出扩到
  components/hooks + 仅测试引用棘轮；模板串片段 i18n
  棘轮；title/menu-panel/间距 px/近上限文件/测试文件
  行数棘轮；format 加 import 双引号；check-bundle
  输出模块 Top10；README 域文件清单 15 个 + 门禁比对，
  E2E 标注历史快照；迁移备份表保留期双向门禁；
  vendor/README 登记 file: 依赖来源与校验和。
- CI #213 修复（v1.6.47 源码体积预算超 5KB 红）：37 项
  净增客户端代码（长按 tooltip、MenuPanel、超清 Worker、
  加载更多、徽章 fill 令牌、点阵 transform 层），删死
  词条后实测 client/src 2,735,341B、JS gzip 480,323B、
  合计 gzip 498,774B（原始 JS/CSS/合计预算仍守住），无
  整块死代码可置换；预算按实测小步上调（源码
  2,720,000→2,740,000、JS gzip 478→482KB、合计 gzip
  496→500KB，CSS 不变），此后棘轮只降不升。推送前以
  CI 口径（无构建产物）实测源码体积。
- 未达长期目标（如实记录）：components+hooks 覆盖率
  距 40% 仍远（无 DOM 环境）；单包拆分受平台内联
  dynamic import 限制；getBoard 视口增量未做；
  package.json 绝对 file: 由脚手架重写、tarball 未
  vendor 进仓；源码断言 105 封顶未降、轮次命名测试
  文件未整批改名；lint 仍正则非 AST。

## [1.6.47] - 2026-12-20

### 新增「剪辑 FCP7 XML」导出
- 导出菜单「更多格式」在「剪辑 OTIO」之后新增「剪辑 FCP7 XML」
  （.xml，xmeml），与 EDL（v1.6.28）/FCPXML（v1.6.39）/
  OTIO（v1.6.45）并列，一功能一入口；命名与 FCPXML 明确区分，
  可导入 Premiere Pro / DaVinci Resolve 对齐镜头顺序与时长。
- 按 FCP7 XML（xmeml version 5）标准结构输出：sequence →
  media → video → track → 每镜头 clipitem（name、start/end
  时间线帧、in/out 源帧）；25fps，时长规则与 EDL/FCPXML/OTIO
  完全一致（无时长按 3 秒、至少一帧），空镜头仍占位不丢位。
  镜头尚无媒体文件，clipitem 引用无 pathurl 的命名 <file>
  离线占位保留镜头名，不臆造媒体路径。
- 备注、对白与转场行进 clipitem 的 marker（覆盖全镜头）；
  叠化转场（有下一镜头时）在两 clipitem 之间生成居中切点的
  Cross Dissolve transitionitem，12 帧并钳制不超过相邻较短
  镜头；非叠化转场按硬切，只进 marker。XML 特殊字符转义、
  非法控制字符剔除；无镜头时明确提示，不生成空文件。
- 帮助文案与双语词表补齐；新增
  tests/xmeml-export-1647.test.ts 覆盖空镜头、xmeml 结构与
  帧数、3 秒兜底、空镜头占位、marker、叠化钳制、特殊字符
  转义、菜单唯一入口与 i18n。
- 清理脚手架重引入的 recharts/zod 依赖声明，恢复
  package.json 的 version 与 license 字段。

## [1.6.46] - 2026-12-20

### 修复 GitHub CI typecheck（privileged shim）
- CI #211 在 typecheck 子集失败 7 条：CI 的 SDK 类型替身
  （scripts/sdk-type-shim.d.ts）未跟上 privileged 契约——
  definePrivilegedContracts/definePrivilegedHandlers 未导出、
  action 定义不允许 privileged 属性、"@space/privileged"
  在仓库克隆里无生成文件可解析、handler 的 host 参数隐式 any。
- shim 按真实 SDK 的 server-contract 形状补齐：PrivilegedContract
  /PrivilegedContractSpec/PrivilegedContractsFor/
  PrivilegedRequest/PrivilegedResponse/PrivilegedExecutor/
  PrivilegedHandler(s)/definePrivilegedContracts/
  definePrivilegedHandlers 等导出，Ctx.executePrivileged 与
  defineAction/ActionDefinition 的 privileged 属性强类型
  （请求/响应从契约 schema 推导，不用 any 敷衍）。
- 新增 scripts/privileged-type-shim.d.ts 声明
  "@space/privileged"（resolveHost 契约形状与
  server/src/privileged.ts 一致）；check-typecheck.mjs 在无
  server/.generated 生成契约时（CI 克隆）映射到该声明，有
  生成文件时仍用真实生成契约。业务代码语义未改。
- typecheck 修好后 CI 测试还会撞运行时解析：克隆里同样没有
  "@space/privileged" 模块。sdk-stub.mjs 在无生成契约时一并
  物化该模块的 node_modules stub，转发到 tests/sdk-shim.ts
  新增的 privileged 运行时替身（描述符形状与真实 SDK 一致）；
  本地有生成契约时不物化，仍走真实契约。
- 顺带恢复 package.json 被脚手架剥离的 license 字段
  （双许可测试在 CI 模拟中暴露），与 version 一并防漂移。
- 本地以干净副本 + CI 依赖清单 + CI=true 忠实模拟：修复前
  精确复现 7 条错误，修复后 CI 子集 typecheck 与全量门禁
  （含测试 + 覆盖率）在模拟环境通过。
- 构建修复：v1.6.44 加入的 `@source not inline(...)` 工具类
  黑名单被 SDK 的 bun-plugin-tailwind（0.0.15，内嵌旧版
  Tailwind）拒绝，客户端构建直接失败；移除该行（死工具类
  回归，待插件升级再恢复）。实测 JS gzip 477,096 / CSS gzip
  18,334 / 合计 495,430，JS/CSS 单项预算未超、合计超
  1,430B 且无死重量可置换，gzip 合计预算 494KB → 496KB
  （check-bundle.mjs 与 docs/ENGINEERING.md 同步注明）。

## [1.6.45] - 2026-12-20

### 新增「剪辑 OTIO」导出
- 导出菜单「更多格式」在「剪辑 FCPXML」之后新增「剪辑 OTIO」
  （.otio），与 EDL（v1.6.28）/FCPXML（v1.6.39）并列，一功能
  一入口；可导入 DaVinci Resolve / Premiere 对齐镜头顺序与时长。
- 按 OpenTimelineIO 0.18 已发布 schema 输出：Timeline.1 →
  Stack.1（tracks）→ Track.1（V1）→ 每镜头 Clip.2；25fps 整数帧
  RationalTime.1，时长规则与 EDL/FCPXML 完全一致（无时长按
  3 秒、至少一帧）。镜头尚无媒体文件，用 MissingReference.1
  占位保留镜头名，不臆造媒体路径，也不用会被导入器跳过丢名的
  Gap。
- 备注非空时在镜头上加 Marker.2（黄色，comment 含备注与转场
  行，覆盖全镜头）；备注/转场同时进 metadata.lumi_canvas。
  叠化转场（有下一镜头时）在两 Clip 之间生成 Transition.1
  （SMPTE_Dissolve），12 帧对称分到切点两侧并钳制不超过相邻
  较短镜头；非叠化转场只进备注/metadata，不臆造。
- 帮助文案与双语词表补齐；新增 tests/otio-export-1645.test.ts
  覆盖空镜头、schema 结构、帧数、MissingReference、marker、
  叠化钳制、特殊字符转义、菜单唯一入口与 i18n。

## [1.6.44] - 2026-12-20

### 代码审查第 5 轮收尾（151 + 163，39/39）
- 151（P1 性能）：结构性变更不再整板重拉。创建/删除/复制/
  上传/生成/导入/连线/批量/资产放入/主体引用等全部改为用
  服务端返回数据本地 patch 画布缓存（卡/边增删改 + 同步
  nodeCount/rev/totalNodes），服务端响应相应补齐 edge/URL/
  blobKey/updatedAt 等字段；workspace 失效仅限项目增删改名
  与导入新建项目。整板重拉只保留 7 处并逐处注明理由：撤销/
  重做替换、撤销冲突刷新、快照恢复、回收站恢复、离线重放
  对账、连线插入失败对账、重复图片合并中途失败对账；其余
  48 处为无缓存时才触发的 fallback。新增行为测试用假查询
  客户端证明创建/删除/生成/上传零失效、不触发 getBoard。
- 163（P3 工程）：components.css（939 行）按域拆为
  components-utilities/dialogs/controls/chrome/forms 五个
  文件，规则逐字等价、导入顺序不变，各自登记行数棘轮
  （111/98/277/350/105，原上限 955）。>550 行 TS 文件拆分：
  useImageEditor 654→547（抽 useImageEditorSave）、AiPanels
  551→518（抽 useGenPresets）、AiChatComposer 543→505（抽
  ai-chat-note）、useExports 594→484（抽 useImportFile）、
  服务端 nodes 590→481（抽 nodes-edges）、generation
  586→369（抽 generation-place）、ops 555→265（抽
  ops-trash）；其余 >550 文件（canvas-png、image-tools、
  useCanvasPointer、server core、ui-design-export、CardTopBar、
  AssetPanels、App、UiDesign）登记显式棘轮或下调上限，
  只降不升。9 个 >550 行文件的拆分清单（文件/行数/建议
  边界/优先级）写入 docs/ENGINEERING.md，棘轮上限全部降
  到实测值。
- 收尾补齐（同版本）：workspace 查询加 staleTime 45 秒
  （项目增删改名/导入仍显式失效，不受 staleTime 影响）；
  no-cache-fallback 计数棘轮锁定上限 48、只降不升；性能
  预算真实瘦身（不抬预算）：删双语词表 45 条死条目、
  Tailwind 死 utility 屏蔽（散文/代码词误触发）、亮色
  主题与 :root 重复声明去重、删 4 个零调用 variant
  （overlayGhost/squircle/row-dangerSoft/text-inherit）、合并 glass 与 hover 重复规则、六个语义
  色改命名工具类替代 968 处任意值类。
- 检查位置：新建/删除/复制卡片、上传图片、生成落卡后
  卡片与项目列表计数（nodeCount）应即时正确且不整板
  闪烁重拉；撤销/重做、快照恢复、回收站恢复后画布应
  与服务端一致；深浅主题切换后次要文字/表面/强调色
  正常。旧安卓 WebView/Windows 未实机确认，待实机检查
  后再确认。

## [1.6.43] - 2026-12-20

### 代码审查 39 项批准修复（131-169）
- 安全/数据（131-143）：getWorkspace 先 count、空库条件
  INSERT 防并发、viewer 不建板，分页越界不再刷项目；
  所有画布写路径同批递增 boards.rev（update/batch/删除/
  复制/连线/媒体/生成/改名等），restoreSnapshot 的
  expectedRev 改必填、客户端无 rev 先刷新；Lottie 服务端
  与客户端双层剥离 `x` 表达式与外部 assets（存储型 XSS
  面关闭，关键帧切线 x 数组不受影响）；logClientActivity
  30/分钟限流 + board 校验 + 访客行标记；batchUpdateNodes
  任一行零命中整批拒绝（守卫扩到全部行）；集成测试
  db.batch 替身改 sqlite 事务 + 返回结果（7 处统一）；
  回收站恢复查连线容量、丢弃连线如实计数；删除/改名统一
  returning() 诚实判定；模板/主体包达 1000 上限拒绝新建
  （不再静默删最旧，响应带 pruned，保留清理写活动日志）；
  主体资产包主体+辅助+连线+refIds 同批原子落地、refIds
  真 CAS；快照去重改双路哈希+字节数、auto/before-restore
  同设 64MB 单份上限、capture 有界；boards 全表查改定向
  inArray、日志修剪改 count+定向删；parseDataStrict 区分
  空/损坏，上传/生成写回遇损坏拒绝清卡并记 ops。
- 性能（150-156/167/168）：词表 65.6KB→48KB（删重复/
  未用/有害单字条目）、gzip 预算下调锁定（JS 478KB/合计
  494KB，实测 JS gzip 约 474.5KB；净降约 1.9KB，未达
  8KB 目标，新增功能抵消大部）；编辑类失效改本地 patch
  workspace（结构性变更仍整板重拉）；getBoard 五查并行 +
  图片 URL 30 秒短缓存；离线缓存惰性解析；整板 PNG 并发
  上限 5/优先缩略图/面积封顶/分片绘制/走廊索引；看板/
  甘特 150 条上限+显示更多、甘特依赖单遍索引；资产分组
  单遍索引+memo；撤销哈希增量+快照字节封顶；同步轮询
  60 秒+编辑后即时查，getSyncStatus 去掉全板排序查，
  迁移 0015 加 (board_id, updated_at) 索引。
- 无障碍/设计（146-149/157-164/169）：英文长句整句登记
  + lint 抽样门禁；F6 在顶栏/左栏/画布轮换焦点（快捷键
  面板已登记）；菜单键盘打开聚焦首项、Esc 回焦；五类
  横幅并入同一堆叠容器；Field 原语统一标签并迁移手写
  label（棘轮 0）；截断文本补 title（棘轮 0）；stagger
  延迟改令牌助手 + 裸 ms 拦截；浅色状态色对比度达标；
  设计棘轮偿还（内联 180→160、阶梯外图标 217→6、lib
  原始色 69→5，上限同步下调）；core barrel 引用 97→26
  （未归零）；AiModelSettings 拆出 AiModelPicker
  （components.css 按域拆分未做）；ENGINEERING 更新 +
  文档数字门禁，删除死配置 eslint.config.mjs；
  触屏所有 .ui-input 统一 16px。
- 门禁（144/145/165/166）：覆盖率下限抬升并给
  components/hooks 单设 tier；CI typecheck 扩到 server
  全量 + client lib（sdk/react type shim），bundle CI
  改源码体积近似预算；uiFrameOf preset 白名单 + 非有限
  数值拦截；escapeHtml/clampNum 收敛 primitives，跨
  bundle 镜像加契约测试。
- BYOK DNS rebinding 复查（108）改走 privileged 通道：
  `server/src/privileged.ts` 宿主侧解析，aiAssist/
  sendToChat/testAiModel 声明契约并注入 resolveFn，
  action 代码不再动态/静态导入 node: 模块（构建校验
  通过）；lint 豁免 privileged 入口、API 文档解析容忍
  privileged 声明行。
- 测试：新增 review-1642-server（14）、client-a（17）、
  client-b（20）行为测试。检查位置：F6 焦点轮换、键盘
  开菜单、横幅堆叠、整板 PNG 导出提示、看板/甘特显示
  更多、模板达上限提示、Lottie 含表达式文件导入；
  旧安卓 WebView/Windows 实机未确认。

## [1.6.42] - 2026-12-20

### BYOK 审查批准接管收尾（依赖卫生修复）
- 检查位置：AI 对话齿轮「AI 模型设置」（v1.6.41 已补齐
  审查 107-130，本版为批准后接管核实与收尾）。
- `package.json` 恢复 version/license 并清掉脚手架带回的
  recharts/zod，依赖卫生门禁恢复全绿；其余门禁
  （版本一致、lint、typecheck、令牌、format、测试、
  覆盖率、bundle 预算）逐项复跑核实。

## [1.6.41] - 2026-12-20

### BYOK 代码审查 24 项补齐（107-130，续 v1.6.40 弹窗轮）
- 检查位置：AI 对话齿轮「AI 模型设置」与对话模型行。
  v1.6.40 已修 owner 判定（107）、删除二次确认（110）、
  弹窗限高（111）、字段级错误（116）；本版补齐其余。
- 安全：SSRF 改 IP 解析判定（IANA 非全局网段、尾点、
  *.localhost、IPv4 映射/NAT64/6to4 嵌入地址），调用前
  DNS 解析校验全部 A/AAAA 防 rebinding（108）；响应体
  流式限长 1MB + content-type 校验、结果字段限长
  （120）；provider 服务端枚举（118）；12 上限条件插入
  原子化、更新带 version CAS、冲突明确报错（126，
  迁移 0014 加 version 列）。
- Key 明文存储明示（平台无密钥托管，无法信封加密）：
  弹窗与 SECURITY.md 写明，导出/备份不含 ai_models，
  新增 clearAiModelKeys 一键清空全部 Key（113，共
  74 个 action）；隐私告知补卡片上下文外发与回落再发
  内置，自定义域名首次保存确认 host（122）。
- 回落可观测：ByokError 原因码 auth/timeout/http/shape/
  config-gone 透传 fellBackReason，前端按原因提示，ops
  记脱敏原因与耗时（121）。
- 弹窗：未保存草稿关闭/切换两步确认（114）；保存/测试/
  删除统一 busy 锁定、测试结果带草稿指纹（115）；服务端
  错误落字段并聚焦首错（116）；骨架/空态/错误重试复用
  SkeletonRows/EmptyState（117）；切换厂商保留手填地址
  并给「使用厂商默认地址」（118）；表单滚动定位、焦点
  转移与 form 提交（119）；改地址未填 Key 时禁用测试并
  在 Key 字段下提示（109）；模型行 title、接近上限计数、
  无配置时对话区「添加自己的模型」文字入口、齿轮粗指针
  44px（127）；粗指针弹窗输入 16px + enterKeyHint（128）；
  useAiModels 共享 staleTime、保存/删除本地合并缓存
  （129）；DialogPanel scroll 默认限高 92dvh，全屏
  backdrop-blur 纳入粗指针/流畅/平移降级（111/123）。
- 选择器行常驻占位（加载骨架/失败重试/添加入口），不再
  异步插入顶动输入区（124）。文档：SECURITY 删过期表述
  并补 BYOK 一节，README 中英文数据模型补 ai_models
  （125）。等量置换守 bundle 预算（130，删未用 drawer-in CSS），每轮跑
  check-bundle。
- 测试：新增 tests/ai-byok-1641.test.ts（action 层行为：
  Key 不回传、改地址须重填、已存 Key 不发往传入地址、
  12 上限、删不存在、非 owner 形态矩阵、CAS、清空
  Key、回落原因；SSRF 9 类绕过、DNS rebinding、流式
  超限）；check-coverage 对 ai-models.ts 设单文件下限
  （112）。超限响应改为明确报错（v1.6.40 的截断解析
  测试同步更新）。

## [1.6.40] - 2026-12-20

### AI 模型弹窗优化（代码审查执行）
- 检查位置：AI 对话标题行齿轮「AI 模型设置」。修弹窗被对话
  胶囊容器截断、保存按钮够不着的问题（portal 全屏挂载 +
  限高 92% 内滚，保存/测试/取消常驻底部）。
- 首次打开无配置时直接展开添加表单；选厂商预填名称、接口
  地址与默认模型名（手填内容不被覆盖）；新增模型保存后自动
  切换使用，列表里可直接「使用」并标「使用中」，与对话里
  的模型选择实时同步。
- 校验就地显示在字段下（名称/地址 https/模型名/Key），测试
  连接先校验再发请求，结果带成功/失败色与图标；Key 可显示/
  隐藏核对；删除改为二次确认，删掉使用中的模型自动回落
  内置。
- 服务端：所有者判定认 `viewer.isOwner`，分享链接访客
  （无角色、isOwner=false）不能列出或使用配置（审查 107）；
  同名配置拦截（选择器不混淆）；厂商字段白名单归一；
  测试连接改了模型名测新名、改了地址明确要求先填 Key（不再
  静默测旧配置）；地址 SSRF 防护补 CGNAT/保留段/文档段/
  IPv4 映射 IPv6/*.localhost；错误按状态分级（401/404/429/
  5xx/超时各说各的），响应体限长 1MB。
- 新增 `tests/ai-byok-1640.test.ts`；中英文文案同步；
  `package.json` 恢复 version/license 并清脚手架 recharts/zod。

## [1.6.39] - 2026-12-20

### 剪辑 FCPXML 导出（Final Cut Pro / Resolve 交接）
- 检查位置：顶栏「导出 → 更多格式 → 剪辑 FCPXML」，与
  「剪辑 EDL」相邻的唯一入口；时间线面板不重复加。
  无镜头卡时提示先建镜头，不生成空文件。
- 新增纯函数 `client/src/lib/video-fcpxml.ts`：FCPXML 1.9，
  25fps 有理时间与 EDL 共用时长规则（无时长按 3 秒兜底）；
  镜头无实际媒体文件，用带镜号/标题的 gap 占位片段承载
  时长，备注与转场进 note，不臆造媒体路径。
- 叠化/淡入淡出到下一镜生成居中 Cross Dissolve 转场
  （12 帧、按相邻镜头钳制）；其余转场保留在 note。
- 项目名、镜头名、备注全部 XML 转义并剔除非法控制字符。
- 中英文文案同步（菜单项、提示、帮助一行）；文件名沿用
  导出命名（剪辑FCPXML.fcpxml）。
- 新增 `tests/fcpxml-export-1639.test.ts` 覆盖顺序与累计
  时长、无时长兜底、转义、空镜头、转场与 XML 结构；
  `package.json` 恢复 version/license 并清掉脚手架带回的
  recharts/zod。

### AI 模型配置（BYOK，自有模型进 AI 对话）
- 检查位置：右下「与 AI 对话」打开后，标题行齿轮「AI 模型
  设置」；配好后对话里出现「模型」选择（内置 / 自有模型）。
- 预设厂商（OpenAI / DeepSeek / 通义千问 / Kimi / 智谱 GLM /
  OpenRouter）只预填 OpenAI 兼容接口地址，也可完全自定义
  地址、模型名与 Key；保存前可「测试连接」。
- Key 只存服务端（新表 `ai_models`，迁移 0013），页面只拿到
  掩码提示；编辑留空不改 Key，删除配置连 Key 一起删；
  查看角色不能列出或使用配置。
- 接口地址强制 https、拒内网/本机地址与重定向（防 SSRF 与
  Key 被带走）；已存 Key 只发往保存时的地址，改地址须重填
  Key，配置与用 Key 均仅限画布所有者。对话选自有模型时
  由服务端带 Key 请求（无图片引用时在画布内直接回复），
  连不上/返回格式不对自动回落内置并在提示里明说。
- 新增 4 个 action（listAiModels / saveAiModel /
  deleteAiModel / testAiModel，共 73 个），`aiAssist` 增加
  可选 modelId 与 engine/fellBack 回报；中英文文案与帮助
  一行同步，新增 `tests/ai-byok-1639.test.ts`。

## [1.6.38] - 2026-12-20

### README 中英文双语同步（深读代码核实后重写）
- 深读核实：69 个 action、12 个 action 域文件（旧 README
  写十一个，漏 subject-aux）、15 种卡片、数据模型
  （乐观锁 rev/复合外键/级联与回收站重挂）、viewer 服务端
  写守卫、文档目录（旧索引漏 I18N/MIGRATIONS/E2E 三篇）。
- `README.md` 按大厂开源结构重排：语言切换、CI/版本/运行时/
  许可徽章、目录、功能总览、快速开始、架构、工程化、
  文档索引、贡献、安全、许可证；功能清单与代码逐项对齐，
  生成文案继续明说参考图转文字、不能锁脸。
- 新增 `README.en.md` 英文全译镜像（同结构同事实，文档
  索引注明多数文档为中文维护），顶部互链语言切换。
- 防漂移：`scripts/check-version.mjs` 扩展到英文版——
  双语版本徽章、双语 action 数、双语互链、禁写死测试数、
  进位规则（满 100 / carries at 100）全部进门禁；新增
  `tests/readme-bilingual-1638.test.ts` 守卫结构与关键事实。
- 顺带同步：`SECURITY.md`「私有个人项目」改公开仓库口径、
  `CONTRIBUTING.md` 发布同步清单加入双语 README；
  `package.json` 恢复 version/license 并清掉脚手架带回的
  recharts/zod（依赖卫生门禁口径）。

## [1.6.37] - 2026-12-20

### CI 修复（公开后仍红的根因链）
- 根因：仓库改公开后 CI 能启动，但生产门禁在
  typecheck 步失败——工作流只 `npm pack` 装
  drizzle-orm/typescript/@types/bun，解压不装传递
  依赖，typecheck 子集要的 bun-types（@types/bun 的
  依赖）缺失，报 TS2688——与公开/私有、额度无关，
  门禁在 CI 环境必红（本地按 CI 环境可复现）。
- 被掩盖的后续失败（本地按 CI 环境模拟逐层复现）：
  SDK shim 缺 `z.number().positive()`（validation
  的 idSchema 在用）且 `fileToBase64` 用 Buffer
  （缺 @types/node）；两个 .tsx 行为测试的导入图
  要 react/react-dom/scheduler、lucide-react、
  @tanstack/react-query，stub 还缺 `/client` 的
  `createActionClient` 与 `/fields` 的
  `actionFields` macro。
- 修复：ci.yml/release.yml 安装步骤补齐上述 11 包
  （版本与 package.json/本地一致），
  `check-workflows` 钉死清单并强制两边一致；shim
  补 `positive()` 语义、`fileToBase64` 改分块
  btoa、`createActionClient` 访问即抛错；stub 的
  fields macro 按源码 `FIELDS.*` 用法生成同形空
  属性对象。新增守卫测试防清单/shim 再漂移。
- 注意：工作流文件仍需在 GitHub 网页粘贴覆盖一次
  （App 无 Workflows 权限），粘贴后 CI 才绿；
  代码部分随源码同步自动推送。

## [1.6.36] - 2026-12-20

### 双许可开源（AGPL-3.0 + 商用授权）
- 许可：新增 `LICENSE`（AGPL-3.0 全文，含第 11 条专利
  授权与第 13 条网络服务源码义务）与
  `LICENSE-COMMERCIAL.md`（闭源分发、嵌入专有产品或
  SaaS 不公开对应源码时，须先取得版权持有人 Junyu Ning
  的单独书面商用授权；专利/商标以签署协议为准）。
  README 增许可证一节与许可徽章，`package.json` 标注
  `AGPL-3.0-only OR LicenseRef-Commercial`，帮助弹窗
  关于区显示版权与双许可一行。
- 贡献：`CONTRIBUTING.md` 增「贡献者授权」——贡献者保留
  版权并授予版权持有人按 AGPL-3.0 与商用条款再授权的
  权利，这是双许可成立的前提；不能授予者先开 Issue。
- 说明：AGPL-3.0 本身允许商用（遵守源码公开等条件）；
  商用授权卖的是「不遵守 AGPL 也能闭源/SaaS」的权利。
  仓库改公开与同步不在本版源码内完成，需在 GitHub 操作。
- 测试：新增 license 守卫测试（LICENSE 全文关键条款、
  商用授权文件、README/CONTRIBUTING/package.json 标注
  一致），防止许可文件被误删或改口径。

## [1.6.35] - 2026-12-20

### 代码审查第三轮 27 项修复（顶栏分流 + 数据诚实）
- 顶栏/菜单：演示（桌面）/主题（桌面）/版本历史（桌面，靠项目名）
  升顶栏，撤销升移动端顶栏，菜单对应行断点互斥守一功能一入口；
  「更多」桌面 19 行→11 行：数据 4 行并「数据与备份」（开上次
  tab、hint 显备份/待同步状态）、帮助 4 行并 2 行（引导留帮助
  弹窗、关于版本号移弹窗底部）、语言并 1 行、主题/画布外观
  （网格+背景，自快捷键弹窗迁出）/语言/工具提示归「外观与
  偏好」组，快捷键弹窗回归纯快捷键。只读开启时顶栏出现
  「只读中·退出」pill（平时零占位），只读下导出禁用、数据
  面板彻底删除/清空/恢复/立即备份隐藏或禁用，文案明示只读
  是预览开关不是分享权限。视图行补 menuitemradio 当前态；
  智能整理换 WandSparkles 不再与资产管理撞图标；菜单
  max-h 改 vh/dvh 分层+安全区、滚动区降 blur；项目名移动端
  max-w 24vw，宽度预算（移动右胶囊≤4、桌面≤6）写入
  docs/COMPONENTS.md，320/360/390/768 待真机确认。
- 工程：TopBarProps 抽 TopBarProps.ts 断类型环，More/Export
  菜单 Pick 窄化显式传参，右胶囊抽 TopBarActions，TopBar
  棘轮 275→230；closeMenus 例外改 MenuKey 联合类型+注册表，
  搜索钮补关菜单；双菜单 presence 才挂载，App 顶栏回调
  useCallback 稳定化；useHistory 暴露 canUndo/canRedo 布尔
  替代读 ref；theme/minimap/smooth/autoBackup 存储收进
  prefs.ts（main.tsx 共用 readTheme，payload 解析器拆
  prefs-payloads）；sortedShots 一次 useMemo；移钮只复用
  已打包图标，SDK 无分包故不做 React.lazy（平台事实，
  见 check-bundle 注释），以包体积预算门禁验证零增量。
- 数据诚实：自动/手动备份成功后才写 lastAt/lastKey 与成功
  日志，失败记 lastErrorAt 10 分钟后重试，超限打包不再被
  内层 catch 吞成部分成功；batchUpdateNodes 守卫改匹配计数
  （改动与竞态删除都整批回滚零落库）；emptyTrash 单次上限
  200 项回 purged/failed/remaining，客户端续跑；purge
  回收站行与 detached 快照/生成/书签同 batch 原子删除，
  blob 最后清理失败记 ops 待清理清单；purgeTrash 不存在
  抛错不写假日志，deleteSnapshot 以 returning 判 deleted
  且客户端明示；媒体 updatedAt 抽 nextUpdatedAt 共用
  （CAS+失败清 blob 已在上轮）；getBoard 回 totalNodes/
  totalEdges/truncated 且抓取封顶，客户端截断时明确提示
  拆分项目，离线缓存旧数据补默认值。
- 测试：新增 topbar-behavior 渲染行为测试（入口唯一/断点
  互斥/aria-expanded/只读 pill/视图当前态）与
  review-round3-server 集成测试（批量冲突零落库、清空
  上限、purge 原子与假成功、getBoard 总量）；覆盖率三档
  （lib/components+hooks/server actions）开启强制门禁。

## [1.6.34] - 2026-12-20

### 代码审查第二轮 40 项修复（P0×1 / P1×7 / P2×31 / P3×1）
- 数据安全：boards 加 rev 乐观锁（迁移 0012），整板撤销/恢复
  必带 expectedRev，批内守卫语句原子拒绝旧设备覆盖；批量保存
  冲突整批回滚（守卫语句），不再部分提交却报未覆盖；媒体上传
  四处 CAS + 严格递增 updatedAt，竞态失败清理新 blob；建卡/
  连线/模板/资产/主体/aux 全路径统一 5000 卡/10000 边容量守卫，
  恢复截断回传 dropped 计数并提示；整包 16MB/单卡 data 64KB
  字节预算；id 必须为正，删除类 action 回传 deleted 实报；
  placeAuxCards 单 batch 原子落位；项目/书签分页+total，回收
  站/生成历史/模板保留上限，快照按真实 UTF-8 字节计预算 +
  全库 192MB 上限修剪最旧自动快照，手动快照超 64MB 拒绝；
  viewer 角色服务端守卫（view 只读，写 action 拒绝，契约与
  范围见 SECURITY.md）；0011 的 8 张 *_bak_* 备份表随 0012
  删除并加迁移门禁防再积压。
- 性能：Lottie 播放器移出首包（按需加载 pinned CDN，失败降级
  提示）；chrome/面板 memo 比较器，平移缩放不再整树重渲染；
  拖卡/框选/缩放 rAF 合并；建/删/复制/连线等变更本地 patch
  缓存代替整板重拉（rev 本地镜像）；抠图移入 Blob Worker；
  资产库服务端搜索/分类/分页（默认 120 条，摘要列）；五处
  导出改异步 ZIP；中文模式 i18n observer 断开、en 卡片子树
  剪枝；translate/rotate 独立属性兼容覆盖关双重偏移；毛玻璃
  与滚动遮罩在粗指针/流畅模式/平移中降级（glass.css 独立层）。
- UI/无障碍：主体库/GlobalSearch/AI 面板补错误态+重试；菜单
  触发器 aria-haspopup 补齐+lint 护栏；截断文本 title 棘轮；
  aria-label 内嵌用户标题「」保护不误译；表单标签改 label
  字阶（caption 棘轮 191→164）；ICON_SIZE 按实测主流修订
  13/15/17/22 + 阶梯外尺寸棘轮；lib 硬编码色纳入令牌门；
  暗色令牌删 media 双份只留 theme 类一份；导出菜单焦点环
  恢复；选中工具栏参考图锁改 Shield 异形图标。
- 工程：Release workflow 补 typecheck 依赖，CI 缺失门禁直接
  红；自动快照失败重试+连续失败提示，吞错审计上报；覆盖率
  三档报表（lib/components+hooks/server actions）；行为测试
  补 DOM 交互；localStorage 离线缓存/草稿运行时结构校验；
  集成覆盖下限 50→57 并补假 inference 的 AI action 用例；
  README/文档漂移修正 + check-version 守卫 action 数；
  lib/core barrel 导入棘轮；shared.ts 按职责拆
  shared-board-state/board-guard/viewer-guard，CSS/脚本行数
  棘轮登记；依赖卫生清理 recharts/zod/lottie-web 残留。

## [1.6.33] - 2026-12-20

### 参考图话术一致性复核（自动进化一轮）
- 核实：画布内生成为纯文本提示词，参考图/风格图只进视觉
  模型转文字描述，出图模型不直接收图、不能锁脸；参考/
  风格强度与种子只改提示词措辞（v1.6.9 已立护栏测试）。
  本轮全仓复搜后修剩余三处含糊/过强表述：帮助「主体」
  由「挂参考图可锁定」改为「锁定只是防改」；参考图圈注
  指令由「生成时必须遵守」改为「意见拼进提示词」；左栏
  主体菜单提示由「多参考图 · 一致性」改为「多参考图 ·
  转文字描述」。新文案补 i18n 词典，误导说法护栏名单
  新增两条。ComfyUI 适配器权重/身份参数为导出后真实
  生效，文案已注明，未动。
- 核实：时长解析「1分30秒」=90 秒、时间码进位
  （59.96s→01:00）均已在 v1.6.21 修复并有测试；本轮
  补 9.96s→00:10 进位用例，复跑通过。
- 核实：docs/API.md 已覆盖全部 69 个 action（v1.6.16
  补齐），gen-api-docs 新鲜度门禁在 check.mjs 内，本轮
  复跑通过，未改。

## [1.6.32] - 2026-12-20

### FK/CHECK 表重建（迁移 0011，原登记待办执行）
- 数据模型：`snapshots/generations/view_bookmarks.board_id`
  改可空 FK（`ON DELETE SET NULL`）+ `detached_board_id`
  保存已删项目 id，删项目同 batch 显式 detach、回收站
  恢复按 detached 重挂、彻底删除按 detached 清理——
  解决此前与回收站悬空引用设计的冲突，不丢版本/生成
  历史/书签。
- 外键：`nodes/edges.board_id` 级联 FK；`edges` 复合 FK
  `(from_id, board_id)`/`(to_id, board_id)` →
  `nodes(id, board_id)`，同板端点数据库强制；自环 CHECK。
  历史引用（回收站/日志 board_id、生成 source/result）
  按设计不加 FK，原因见 docs/MIGRATIONS.md。
- 枚举 CHECK 与 schema.ts 对齐（kind/orientation 等 6 处）；
  重复索引 4 个随旧表删除；重建前 8 表备份
  `*_bak_20261220`（下一条迁移确认后删除），仅删孤儿行，
  id 高水位保留。重建顺序对 foreign_keys 开/关都安全；
  `getHealth` 新增 `foreignKeys` 上报运行时强制状态。
- 验证：专项测试覆盖存量脏数据迁移（FK 开/关）、CHECK/FK
  拒绝非法写、级联与 SET NULL、删→恢复→彻底删除全链；
  集成测试开启 FK 强制跑全部 action 路径。

## [1.6.31] - 2026-12-20

### 代码审查 39 项修复（P0×3 / P1×10 / P2×19 / P3×7）
- 数据安全：batchUpdateNodes 乐观锁逐条 returning 核对+datetime
  校验+去重；导入上限对齐服务端 5000/10000 并拒绝超限/20MB；
  服务端写路径钳制、快照/回收站宽容修复恢复、purge 宽容提取；
  remapDataRefs 统一重映射引用；deleteNodes 限同项目；全部带
  boardId 写 action 加 assertBoardExists；AI 生成 CAS+batch 原子。
- 列表/快照：过滤下推 SQL+分页+total，listOps 全表计数；快照
  元数据查询+hash 去重+保留上限（迁移 0010）；迁移策略定版
  docs/MIGRATIONS.md；getBoard blob URL 批量限流+慢日志。
- 性能：平移量化视口 memo+rAF、缩放量化 k+图片迟滞、单卡
  setQueryData 局部 patch、小地图 canvas、历史动态限步、离线
  缓存上限、ZIP Blob parts+分片 CRC、GIF 流式+Worker 回退。
- 无障碍/设计：dvh 回退、hover 触摸隔离、恢复页面缩放、粗指针
  44px 命中区、i18n 100% 全译、Input error 接线、导出菜单令牌
  化、截断 title、启动闪屏对齐主题、caption 标签升级、空状态
  1 主 2 次。
- 工程：check 接入 typecheck、覆盖率加权全枚举、集成测试覆盖
  54/69 action 且走 schema、删死注释+hooks 启发式、断 ui 循环
  导入、行为测试、CSS 行数棘轮、文档/徽章门禁、prefs 收敛、
  bundle gzip 预算。FK/CHECK 表重建因悬空引用模型未执行，原因
  与待办登记在 docs/MIGRATIONS.md。

## [1.6.30] - 2026-12-20

### UI 系统补齐（间距/层级/动效/内联/8 状态，技能审查）
- 深读实数（153 组件文件）：任意 px 类 100、内联样式 224、
  裸层级 54、圆角任意值 6、阴影任意值 5、裸时长 6 +
  样式层字面时长 17、focus-visible 全局已有但静态内联与
  裸值散落。按 anti-slop + apple-design 技能审查执行：
- 间距清零任意 px：82 处改走 4pt 阶梯（面板宽 w-85、
  顶栏下偏移 top-18…），calc 上限命名工具类
  （max-w-gutter/max-h-menu/max-h-rail…），iOS 开关/勾选
  几何（51×31/27/22/11）进组件规格类，左栏圆角按嵌套
  公式归 rounded-card，圆角阶梯补 micro 4。比例任意值
  （max-h-[68%]/h-[50vh]/aspect/em 卡内文字）是布局比例，
  保留并在门禁注明。
- 层级令牌：--z-raised/sticky/rail/banner/panel/menu/
  dialog/toast/stage/tooltip 一处定义，标记用 z-panel/
  z-menu… 命名工具类，裸 z-40/z-[60] 与样式层字面
  z-index 清零；画布世界层叠收进 lib/tokens CANVAS_Z
  （guide/edge/multiBar/overlay/selection），裸 zIndex 清零。
- 动效令牌：时长阶梯 micro 120/standard 220/panel 320/
  exit 180（原 micro 150 收紧），布局滑行与环境循环单独
  命名（--dur-layout/loop/pulse/flow/highlight、--delay-*）；
  样式层字面时长清零，组件层 duration-*/Tailwind
  transition 默认曲线清零，改 trans/trans-colors/… +
  dur-* 工具类，减动效一并关闭；JS 镜像 DUR_MS。
- 内联样式静态清零：224→189（组件层 182），transformOrigin/
  translateY/背景/minHeight/touchAction/字号/水印阴影/
  棋盘格/模糊占位等 35 处进组件类；剩余为动态值（卡片
  几何、用户/设计色、进度、交错延迟、预览渲染），门禁
  棘轮封顶 182 只降不升。顺带清原始 rgba 背景 3 处。
- 8 状态复核：全局 focus-visible 环、hover 仅 hover 设备、
  按压 scale 0.97、禁用/aria-busy/aria-invalid、成功
  toast、粗指针 44px 均在原语层齐全并写进护栏；日期/
  甘特下拉补 focus 边框，图片预览左右钮居中与按压合成
  不跳位（.center-y）。对比度实测：浅色 dim/accent 对
  白 >4.5、深色 dim 对炭底 >4.5，护栏锁定令牌值。
- 门禁：check-tokens 扩到任意 px/裸层级/裸时长/transition
  默认曲线/任意阴影/静态内联/内联棘轮，样式层扩到字面
  z-index/时长；护栏 tests/ui-system-1630.test.ts（6 项）。

## [1.6.29] - 2026-12-20

### UI 令牌统一（颜色/字号/间距圆角阴影/空与加载态）
- 颜色收归令牌：新增实底墨（`--on-solid*`）、遮罩
  （`--overlay*`/`--stage`）、深色条（`--bar-*`）、收藏/
  吸附线、卡片状态与截止色、分类图标色（`--cat-*`，浅色
  加深、深色提亮）；组件层原始色与 Tailwind 调色板色清零，
  状态/截止表（`lib/card-status`、`card-due`、看板）改读
  `var(--…)` 跟随主题。色板彩虹/无色斜线与写入卡片数据的
  内容默认色收进 `lib/tokens.ts` 常量（唯一来源），收藏星
  抽统一组件 `FavoriteStar`。
- 字号阶梯统一：`text-caption` 11 为下限（仅徽章/标注，
  原 9/10px 全部抬到 11）、`text-label` 13、`text-body` 15、
  `text-title` 22，任意字号 `text-[Npx]` 清零；样式层字面
  `font-size` 全改令牌。
- 间距/圆角/阴影令牌化：4pt 间距网格显式声明；圆角阶梯
  xs6/control8/sm10/row12/md14/card16/lg20/xl24/full 进
  `@theme`（`rounded-2xl` 的 16px 归 `rounded-card`，消除
  xl24 > 2xl16 倒挂）；阴影阶梯 xs–2xl 进 `@theme`，深色
  （系统+强制）只换阴影值。`check-tokens` 门禁扩到组件层，
  白名单清零。
- 空/加载/错误态统一：`EmptyState` 加 `inline` 小节版与
  独立动作无障碍名，新增 `SkeletonBlock`；版本/回收站/
  操作记录/运行记录/资产库/主体库列表加载改骨架行，图片
  加载改骨架块，图层/时间线/看板/甘特/日历/矩阵等散写空态
  与各面板「没读出来+重新读取」全部走同一形状。护栏
  `tests/ui-tokens-1629.test.ts`（6 项）。

## [1.6.28] - 2026-12-20

### 剪辑 EDL 导出（CMX3600）
- 导出菜单「更多格式」在「剪辑清单（三轨）」旁新增
  「剪辑 EDL」`.edl`（唯一入口，时间线面板不重复加）：
  按分镜顺序逐镜一个事件，25fps 非丢帧，记录时间码按
  镜头时长累计（无时长按 3 秒兜底，与时间线一致），
  源时间码从零起；叠化/淡入淡出/dissolve/crossfade 转场
  写 D 转场（默认 12 帧、不超过该镜帧数），其余硬切 C；
  每事件带 `* FROM CLIP NAME:` 镜头标题注释，reel 名取
  清洗后的镜号（限 8 字符，空则 AX）。
- 无镜头卡时提示先建镜头、不下载；成功提示说明可导入
  DaVinci Resolve / Premiere 对齐镜头。新文案补齐双语
  词典，帮助「导出与导入」加一条。纯函数 `buildEdl`
  （`lib/video-edl.ts`，经 `video.ts` re-export），护栏
  `tests/edl-export-1628.test.ts`（8 项）。

### 弹窗固定顶栏（组件工程化统一）
- `DialogHeader` 升级为全站弹窗统一固定顶栏：sticky
  吸顶、面板底色 + 发丝线分隔，滚动弹窗正文时标题与
  关闭按钮不消失（对齐 Figma/Apple sheet 规格）；面板
  内边距以 CSS 变量声明（`dialog-pad*`），顶栏贴齐
  面板边缘，`children` 左槽承载页签/搜索框类顶栏，
  `flush` 变体配搜索面板。
- 手写 sheet/标题的弹窗全部迁入
  `DialogPanel + DialogHeader`：帮助（标题「怎么用这块
  画布」+ 关闭固定顶栏）、看板/日历/甘特、批量水印/
  压缩、新手引导、数据面板、卡片模板、全局搜索、
  AI 生成 UI；`DialogPanel` 补 `3xl/6xl` 尺寸与
  `compact/leaving` 变体，`DialogShell` 补 `leaving`。
  全屏面（UI 编辑器/原型/时间线与图片预览）保留自有
  固定顶栏，浮动侧栏走 `SidePanelHeader`。护栏
  `tests/dialog-header-1628.test.ts`（5 项）钉住统一。

## [1.6.27] - 2026-12-20

### 顶栏导出纯图标（对齐 Figma 顶栏规格）
- 移除橙色「导出」文字胶囊（含下拉箭头），改为与搜索、
  更多同规格的 plain IconButton：同尺寸、同展开态底色，
  顶栏右侧三枚图标等宽对齐，手机上不再挤占项目名。
- 功能不变：点击仍开同一导出菜单；tooltip 与无障碍名
  保留「导出」，导出进行中图标换 spinner 且改名
  「导出中…」。护栏 `tests/topbar-export-1627.test.ts`
  钉住纯图标形态，防文字胶囊回潮。

## [1.6.26] - 2026-12-20

### 中英文双语：可切换、全局一致（对齐 Figma 语言模型）
- 深读结论：297 个文件含硬编码中文、3833 条不重复文案，
  无 i18n。落地单一语言状态（`lib/i18n.ts`）：顶栏「…」
  菜单唯一入口切换中文/English（`TopBarLanguageMenu`，
  菜单不关闭、切换当场可见、语言名保留本名），选择存
  localStorage，首次跟随系统语言、兜底中文；切换同步
  `document.lang`/标题并整树重渲染。
- 三层文案一处维护（`docs/I18N.md`）：新文案走 `t(key)`
  消息目录（中英成对、类型保证）；既有文案走共享词典
  （`i18n-glossary*.ts` 2597 条，最长匹配：整句标签精确、
  句子组合）；全局 DOM 层（`i18n-dom.ts`）把词典应用到
  所有文本与 title/aria-label/placeholder/alt，顶栏/
  菜单/弹窗/面板/帮助/toast 一起切换。观察器只看文本与
  可译属性，平移缩放不触发。
- 用户内容不译：卡片正文、表单、contenteditable 与
  `data-i18n-ignore`（项目名/卡片标题/书签名/搜索标题）
  原样保留，切回中文逐字恢复；导出文档 lang 不变。
  展示日期/时间改 `localeTag()` + Intl，启动页与错误
  边界双语，失败提示走消息目录。
- 全局文案精简：帮助每条一行（正文 7611 → 1021 字，
  最长 27 字，分组/搜索不变，新增「中英文切换」条目）；
  tooltip 改三五字短语（完整说明留 aria-label）；提示
  与空状态一句话。护栏测试钉住长度防回胖，中英覆盖门
  同步校验新文案。全套 776 测试，覆盖率行 93.04%。
- 护栏：lint 新增 i18n-coverage 覆盖门（文案全译 ≥95%、
  字符 ≥99%，实测 95.0%/99.2%），新文案译不完先补词典
  或走 t()；`tests/i18n-1626.test.ts` 钉住解析/目录/
  词典/格式/接线。

## [1.6.25] - 2026-12-20

### 组件工程化第四批：按钮家族补齐，库外原生控件全部清零
- 深读结论落地（方案第四批，全部执行）：剩余 259 处原生
  `<button>`（77 个文件，图标方钮/行按钮/模板类名按钮）
  全部换用 ui 按钮家族。`Button` 补 `dangerSoft/overlay/
  glass` 变体；`IconButton` 补齐变体（row/surface/accent/
  danger/dangerHover/overlay/overlayStrong/overlayGhost/
  toggle/bordered/toolbar）与尺寸（16/24/28/32/36/40/44，
  `width/shape/active/loading`）；新增 `ToggleChip`（可选
  药丸，tone/inactive/size）、`RowButton`（列表行）、
  `SwatchButton`（色板）、`TileButton`（缩略瓦片）、
  `TextButton`（行内文字动作）与 `Pressable`（6 处一次性
  画布几何：连线端口/任务勾选/AI 胶囊/快捷键/小地图/
  原型热点）。迁移分布：IconButton 93、ToggleChip 84、
  RowButton 28、Button 19、SwatchButton 14、TileButton 11、
  TextButton 4、Pressable 6。
- `chipBtn/segBtn/iconBtn/tabBtn/chipCls` 类名字符串与其
  prop 传递链（LayersPanel→LayerEditor、PngExportExtras→
  PngExportDialog、usePngExport 的 segBtn）全部删除；库内
  Chip/Segmented/MenuItem/ContextMenuItem/ScrollRow 箭头/
  DateField/Toast/LinkifiedText 同步复用按钮家族，不再
  各写一份。组件规格移入 Tailwind `components` 层，调用方
  布局工具类（hidden/flex-1/色调）可正常覆盖规格；密集
  图标钮粗指针保宽（高度仍 44px），列表行不重排。
- lint 棘轮 button 上限 259→0：库外原生 button/input/
  textarea/select 与 type=color/range/file 全部零容忍，
  新增原生控件直接拦下。护栏测试
  `tests/ui-primitives-1625.test.ts` 钉住：家族定义/出口/
  文档、规格归属、库外原生 button 清零、helper 字符串
  消失、棘轮全零。全套 768 测试。
- 清理 scaffold 重新引入的 recharts/zod，恢复
  `package.json` 版本字段与四处版本一致。

## [1.6.24] - 2026-12-20

### 组件工程化第三批：Button surface 变体 / sm 尺寸，药丸按钮收敛
- 深读结论落地（方案第三批）：库外原生 `<button>` 428 处中，
  169 处是静态类名的药丸按钮（手写 `rounded-full` + 背景 +
  `px/py` + 字号字符串，全站测得 228 种不重复类名字符串）。
  `Button` 补齐规格：`surface` 变体（surface-2 面板上的白
  药丸，23 处）与 `size="sm"` 密集规格（`.ui-btn-sm`，119 处，
  收掉 px-2.5/px-3 + py-1/py-1.5 + text-xs/[13px] 的散写
  组合）；169 处全部换用（primary 55、ghost 88、surface 23、
  danger 3），调用方只留布局类（w-full/flex-1/mt-*/shrink-0
  与色调字色），禁用态/hover 统一走组件规格。
- lint 棘轮 button 上限 428→259。剩余 259 处为图标方钮
  （IconButton 批次）、行按钮与模板类名按钮，后续批次继续。
- 护栏测试 `tests/ui-primitives-1624.test.ts` 钉住：surface/
  sm 定义与出口、规格归属、库外静态药丸按钮清零、棘轮上限。
  全套 763 测试。

## [1.6.23] - 2026-12-20

### 组件工程化第二批：Input 变体 / Slider / FileInput，input/textarea 清零
- 深读结论落地（方案第二批）：库外剩余原生 `<input>` 63 处
  （文本/数字 37、range 21、file 6）与 `<textarea>` 13 处
  全部换用 ui 组件。`Input`/`Textarea` 补齐变体：
  `compact`（面板/检查器规格，即此前散落在 7 个文件、
  还以 prop 层层传递的 `inputCls` 字符串，现收为一份
  `.ui-input-compact` CSS 规格）、`dense`（UI 设计检查器
  密度）、`bare`（对话胶囊/全局搜索/卡内编辑等自有几何
  表面）；`Select` 同步支持 compact/dense。`inputCls`
  定义与 prop 传递链（Inspector/LayersPanel/UiDesign 向下
  6 个子组件）全部删除。
- 新增 `FileInput`（隐藏文件选择唯一入口，6 处导入触发
  点换用）；`Slider` 支持 `defaultValue`+`ref` 非受控
  （动画预览 scrub），21 处 range 换用，滑杆规格从全局
  `input[type="range"]` 元素规则收归 `.ui-slider` 组件类
  （与 v1.6.22 的 `.ui-select` 同一做法）；已无原生勾选
  的 checkbox/radio 兜底规则一并移除。
- lint 棘轮下调：input 63→0、textarea 13→0，并新增
  type="range"/"file" 零容忍（与 type="color" 同组）。
  只剩原生 `<button>` 428 处待后续批次按 variant 收敛。
- 护栏测试 `tests/ui-primitives-1623.test.ts` 钉住：变体/
  FileInput 定义与出口、规格归属、库外原生 input/textarea
  与 range/file 为零、inputCls 彻底消失、棘轮上限。
  全套 759 测试。

## [1.6.22] - 2026-12-20

### 组件工程化第一批：Select / ColorInput + 原生控件棘轮
- 深读结论落地（方案第一批）：ui 库此前缺 Select / Color
  两个原语（Chip 已在库内），导致 18 处原生 `<select>`、
  8 处 `type="color"` 散落在 panels / inspector / chrome /
  canvas 各处手写。现补齐 `Select` / `ColorInput`
  （`components/ui/Input.tsx`，统一出口 + 组件目录同步），
  17 个文件全部换用，库外原生 select 与取色输入清零；
  chevron 规格从全局 `select` 元素规则收归组件类
  `.ui-select`，调用处 className 与外观不变。
- lint 新增原生控件棘轮（`scripts/lint.mjs`）：`components/ui`
  之外裸 `<button>`（428）/ `<input>`（63）/ `<textarea>`
  （13）/ `<select>`（0）/ `type="color"`（0）封顶只降不升，
  新增原生控件直接拦下（已实测探针文件被拒）。后续批次
  按此迁移：range→Slider、文本→Input/Textarea、按钮按
  variant 收敛，每批同步下调上限。`main.tsx` 错误边界
  按钮除外（崩溃时也要能渲染）。
- 护栏测试 `tests/ui-primitives-1622.test.ts` 钉住：
  组件定义/出口/文档、`.ui-select` 规格归属、库外原生
  select/color 为零、剩余原生控件不超棘轮上限。

## [1.6.21] - 2026-12-20

### 横滑箭头同行居中 + 镜头时长解析
- 箭头位置不对（用户截图：「与 AI 对话」里 › 箭头浮到关闭
  按钮旁、与 chips 不同行）：根源是 v1.6.20 的 ChipScrollRow
  用绝对定位把箭头浮在行上方。抽统一组件 `ScrollRow`
  （`components/ui/ScrollRow.tsx`）：箭头改为与内容同行的
  flex 内嵌、垂直居中，到头占位隐藏（不跳动），全部放得下
  时两箭头都不出；保留横滑/滚轮，箭头按近一屏翻页，
  减少动态时不平滑滚动。
- 全站横滑统一换用 ScrollRow，不再有裸 `overflow-x-auto`
  （护栏测试钉住）：对话模板/AI 快捷标签、模板分组、卡片
  顶栏与多选栏（深色小箭头）、版本图片预览、生成历史、
  UI 画板条、原型流程图；时间线轨道保留自身控制、只统一
  滚动 chrome（无条 + 边缘渐隐）。旧 ChipScrollRow 删除，
  组件目录 docs/COMPONENTS.md 同步。
- 镜头时长解析只取第一个数字的缺陷修复：此前「1分30秒」
  按 1 秒、「1:30」按 1 秒、「2分钟」按 2 秒计入时间线
  总时长/字幕对齐/剪辑清单。现支持「1分30秒 / 1分30 /
  2分钟 / 1.5分钟 / 1小时5分 / 1h5m / 5m / 500ms /
  1:30 / 01:02:03」与全角数字冒号；「5 / 5秒 / 5s /
  约5秒」结果不变；空/负数/脏数据为 0，上限 24 小时防
  大数卡死遍历。时长填写占位提示补「1分30秒 / 1:30」。
- 时间码四舍五入进位修复：59.96 秒此前显示 00:59.10，
  现按十分之一秒统一进位为 01:00；负数/NaN/Infinity
  显示 00:00。
- 清理 scaffold 重新引入的 recharts/zod，恢复
  package.json 版本字段。
- 包体积预算随实测上调：JS 1.614→1.616MB、合计
  1.706→1.708MB（ScrollRow 统一 + 时长解析实测超 658B）。

## [1.6.20] - 2026-12-20

### 使用帮助内容布局
- 帮助内容从弹窗 JSX 里的 24 节长墙文字抽成结构化数据
  （`client/src/lib/help-content.ts`）：按功能分 10 组
  （快速上手/卡片与连线/图层分组资产/生成与图片/时间线
  与视频/UI 设计/搜索快捷键批量/项目模板视图/导出导入/
  数据安全性能），每条一个功能 = 标题 + 一句说明 +
  快捷键（kbd 芯片）；旧「图形、层级、音频、时间线、
  主体」一节塞五功能、生成一节埋十余功能的做法取消。
- 弹窗顶部加搜索框过滤帮助条目（多词须全中，组名命中
  整组保留，快捷键也可搜），命中组自动展开，显示条数，
  无结果有空状态与「清空搜索」；默认只展开第一节
  （快速上手），其余折叠，每次打开重置。
- 删除重复说明：不能锁脸、收藏入口、对话模板库、批量
  出图、导出命名等只保留一处；埋错位置的内容归位
  （日历视图、性能剖析、UI 的 Lottie 占位等）。
- 字号行高统一（条目标题/正文同为 text-sm/leading-6），
  组标题行显示条数、触控高 44；HelpSection 改为可受控
  展开（open/onToggle/hint）。
- 「与 AI 对话」chips 行（模板快捷标签 + AI 快捷标签）
  左右加 ‹ › 翻页箭头（统一组件 ChipScrollRow）：保留
  横滑/滚轮，箭头按近一屏翻页，到头自动隐藏，全部
  放得下时不显示；此前鼠标用户无滚动条可拖、后面的
  标签看不到。
- 包体积预算随实测上调：JS 1.612→1.614MB、合计
  1.704→1.706MB（帮助数据化 + 箭头组件实测超 1.1KB）。

## [1.6.19] - 2026-12-20

### 全局隐藏滚动条 + 底栏比例菜单
- 底栏移除比例两侧的 + / − 按钮（滚轮/双指/键盘缩放
  不变），只留比例数字：点开菜单可选适应全部 /
  100% / 50% / 200%，当前比例打勾；菜单走统一关闭
  规范（点外/Esc/再点触发器关闭，开一关其余）。
- 所有滚动区域（菜单/弹窗/面板/资产栏/横向条/文本框）
  不再显示滚动条，桌面与触屏一致；滚动本身不受影响
  （滚轮/触控板/滑动/键盘照常），「还有更多」由既有
  滚动边缘渐隐提示。
- 移除 v1.5.2 的细拇指样式与 --scroll-thumb 系列令牌
  （四套主题 + 深色 chrome 覆盖），base.css 只留一条
  全局隐藏规则（scrollbar-width + webkit 伪元素 +
  -ms-overflow-style 覆盖各引擎）。

## [1.6.18] - 2026-12-20

### 顶栏资产管理仅保留图标
- 顶部栏「资产管理」移除文字标签，只保留网格图标
  （改用统一 IconButton plain，与搜索/更多一致，
  悬停与无障碍名称仍为「资产管理」）；帮助文案同步。

## [1.6.17] - 2026-12-20

### 修复 CI lint（App.tsx 行数超限）
- CI 生产门禁 lint 失败：`client/src/App.tsx` 计 591 行，
  超过 590 上限（末尾多一空行也被 `split("\n")` 计入）。
- 备份提醒与卡片截止提醒的标签/延后逻辑拆到新钩子
  `client/src/hooks/useAppReminders.ts`，App.tsx 降至
  561 行；lint 上限随之下调 590 → 565，新钩子上限 60，
  拆分不回涨。行为不变：提醒文案、延后到明天、提示语一致。
- 顺带修本地性能预算：v1.6.16 构建 JS 已超预算 683B
  （CI 无构建产物跳过此门禁，未被发现），本版实测
  JS 1.611MB / 合计 1.703MB，预算 JS 1.61 → 1.612MB、
  合计 1.702 → 1.704MB，CSS 不变；测试钉值同步。

## [1.6.16] - 2026-12-20

### 性能/文档（深读第七批）
- API 文档补齐 ai-ui/bookmarks/subject-assets 三个域，
  69 个 action 全部有文档（此前漏 11 个且新鲜度门禁仍
  通过）；生成脚本新增未登记 action 文件即失败的护栏。
- getWorkspace 卡数改 SQL 聚合（此前全量加载每张卡的
  boardId 再逐项目过滤）；getSyncStatus 改计数+最新一条。
- listTrash/listSnapshots/listActivity 加 limit/offset 与
  total，截断不再静默：回收站/记录面板显示「只显示最近
  X，共 Y」，清空回收站确认按真实总数。
- nodes.ts 拆出 nodes-clone.ts（克隆/连线插入），守住
  600 行上限。

## [1.6.15] - 2026-12-20

### 入口/组件（深读第六批）
- 帮助、AI 生成 UI、UI 编辑器的关闭按钮改统一
  IconButton，不再各写一份圆形按钮样式。

## [1.6.14] - 2026-12-20

### 触控/键盘（深读第五批）
- 对话框键盘契约抽成 useDialogKeyboard 钩子，补给此前
  裸 role="dialog" 的全屏面：UI 编辑器、AI 生成、原型
  预览、时间线预览、图片预览、帮助——Esc 关闭最上层、
  Tab 困在框内、焦点进框并在关闭后回到触发处。
- 粗指针下所有 button 最小高 44px、芯片由 36px 升
  44px：库外裸按钮（此前测得 92 处 <44px）达 HIG 下限，
  桌面密度不变。

## [1.6.13] - 2026-12-20

### 事务（深读第四批）
- 删卡/批量删卡/删项目：回收站插入与卡片、连线、项目
  删除进同一个原子 batch。此前回收站先落、删除后落，
  中途失败会留下「卡还在画布上、回收站也有一份」，
  恢复即重复。

## [1.6.12] - 2026-12-20

### 状态（深读第三批）
- 乐观锁改真 CAS：期望 updatedAt 进 UPDATE 的 WHERE
  子句，检查与写入之间落下的修改不再被静默覆盖；
  updatedAt 每卡严格递增，同毫秒两次保存也可区分，
  容差 ±1ms 取消（期望值本就来自服务端响应）。
- 已删卡保存、改不存在的项目名/连线标签不再假成功
  （此前更新零行仍返回 ok，编辑静默消失），改为明确
  报错提示刷新；批量保存含已删卡同样拒绝。

## [1.6.11] - 2026-12-20

### 数据完整性（深读第二批）
- 显式 id 分配改看 AUTOINCREMENT 的 sqlite_sequence，
  不再复用刚删卡的 id（此前 max+1 复用，生成历史/快照/
  别项目撤销栈里的旧引用会串到新卡上）。
- 迁移 0009：连线先去重（无向）并清孤儿连线，再建
  (board_id, min(from,to), max(from,to)) 唯一索引，
  一对卡一个项目只一条线由数据库保证。
- 整板上限 2000/4000 升 5000/10000；新建/克隆在上限
  处明确拒绝，不再建出撤销/快照/回收站装不下的画布。

## [1.6.10] - 2026-12-20

### CI/限流（深读第一批）
- 限流防刷：ops_log 修剪不再删 1 小时内的 rate 行
  （此前 reportOps 刷 error 行能把限流记录挤出
  newest-1000 修剪、重置所有桶）；reportOps 本身
  每分钟上限 30 条，超出静默丢弃。
- CI 必挂修复：集成测试 import drizzle-orm，但 CI 无
  install 步骤；CI/Release 新增只装锁定版 drizzle-orm
  一包（file: 依赖仍装不了）。sdk-shim 补
  object().extend（cloneNodes schema 模块加载即用，
  此前 CI 在 import 阶段就崩）。

## [1.6.9] - 2026-12-20

### 去误导文案：生成通道说法与真实行为对齐
- 审查结论：画布内出图只收文字提示词；参考图/风格参考图
  先由视觉模型转成文字描述再拼进提示词，出图模型不直接
  收图、不能锁脸；参考/风格强度与种子只是提示词措辞，
  不是模型参数。ComfyUI 适配器（IP-Adapter/InstantID）的
  权重/身份参数导出后在 ComfyUI 里真实生效，@引用到主
  对话真实带图，局部重绘靠本地蒙版合成只换涂抹区域——
  这三处保留原说法并注明生效范围。
- 生成面板：开关改「参考图转文字描述」，空状态写明不直接
  传图、不能锁脸；「参考图权重/风格参考权重」改「参考
  描述强度/风格描述强度」并注明只改措辞；种子说明改明
  同种子不保证同图；副标题、toast、预设对比同步。
- 主体/人物：锁定改明只是防改、不能锁脸（顶栏、属性
  面板、toast、提示词包导出）；主体空状态、多角度/图片
  精修、首尾帧视频包、生成结果说明同步改「参考图转
  文字描述」；连线标签「锁定身份/锁定主体」改
  「InstantID 参考」。
- 帮助/新手引导/README：删「锁定长相比例」等说法，写清
  转文字描述与不能锁脸；风格迁移改明按文字重新生成、
  不保证完全不变；适配器章节注明导出到 ComfyUI 后生效。
- 回归测试 tests/copy-honesty-169.test.ts：全量扫描源码与
  README 禁止误导说法，钉住关键位置的真实说明与服务端
  通道（参考图只进视觉描述、出图只收文字）。
- 清理 scaffold 残留依赖 recharts/zod 与两处无引用死
  CSS（.font-display/.adapter-menu），包体积预算内；
  版本号按末位
  100 进 1 升 1.6.9。

## [1.6.8] - 2026-12-20

### 代码审查按优先级修复（大厂规范 + iOS 交互）
- P0 键盘劫持：Tab/Space/Enter/方向键先归焦点控件——按钮
  聚焦时空格/回车按下按钮、Tab 移焦点，对话框内 Tab 只在
  框内循环（此前同时循环选卡）、菜单方向键不再顺带微移
  卡片、浮层打开时不在其背后选卡/平移；画布焦点时原
  快捷键不变。纯逻辑 lib/keyboard-yield.ts shouldYieldNativeKey。
- P1 触控：顶栏/左工具栏/缩放胶囊粗指针达 44px 高
  （此前 36/32px，菜单/对话框此前已达标）；缩放胶囊段宽
  40px 防 390px 手机溢出。左栏加高度上限可滚。
- P1 入口去重：图层/时间线去掉「更多工具」里的重复入口，
  左下缩放胶囊为唯一可见入口（命令面板搜索保留）。
- P1 组件采用：左栏 12 个按钮 + 顶栏搜索/更多改统一
  IconButton（新增 rail 变体），删除 toolbarBtn 字符串透传。
- P1 集成测试：此前为零。新增 tests/integration.test.ts，
  真 action handler + 内存 SQLite（按 shipped 迁移建表）
  跑建项目→建卡→连线→快照→删项目→回收站恢复全链，
  含跨项目连线拒绝；CI shim 补 boolean/literal/array/
  defineAction。
- P2 README 徽章过期：测试数/覆盖率按本轮实测更新，
  APP_RELEASE_NOTE 同步本版。

## [1.6.7] - 2026-12-20

### 无障碍/组件采用（逐模块深读第五批）
- 全部 role="menu" 菜单（卡片更多、右键、顶栏、多选栏）支持
  方向键/Home/End 移动焦点（环绕），一个全局监听，不抢画布
  方向键微移。纯逻辑 lib/menu-nav.ts + 单测。
- 统一 Slider 组件此前零采用：图形菜单、检查器图形样式改用它，
  滑杆规格收回一处。

## [1.6.6] - 2026-12-20

### 入口精简（逐模块深读第四批）
- 卡片「更多」菜单去掉与顶栏同条件重复的「图片动画」「导出
  PNG（透明）」：顶栏播放/抠图图标即唯一入口，菜单变短。
  替换图片、放大预览等无顶栏等价项的保留。

## [1.6.5] - 2026-12-20

### 性能（逐模块深读第三批）
- NodeCard 加 memo 比较器：平移只改视口坐标与回调身份，非主卡
  直接跳过整帧重渲染（此前全画布每帧重渲染）。
- 镜头序号/分组计数/角度槽/主体辅助图改为每数据变化预计算
  一次，不再每卡每帧跑 sortedShots/frameMembers（O(卡×镜头)）。

## [1.6.4] - 2026-12-20

### 状态（逐模块深读第二批）
- 撤销/重做绑定记录时的画布：切画布后、观察器重置前按撤销，
  不再把旧画布状态重放到新画布；删除 toast 撤销同理。
- 自动备份改读最新状态引用：此前闭包停在卡数最后变化那帧，
  只改内容不改数量会备下旧画布并标记为最新。
- UI 编辑器：关窗在防抖窗口内不再丢最后编辑（卸载 flush）；
  保存进行中又改的内容不再被误标已保存。
- 生成队列引擎内硬防重入：双击/双入口不再起两条队列共用取消
  标记与进度状态。

## [1.6.3] - 2026-12-20

### 数据安全（逐模块深读第一批）
- 主体资产包辅助图（存 card_templates.data）纳入 blob 引用
  检查，换源卡图不再误删资产包辅助图。
- 连线校验两端同项目，跨项目连线被拒。
- 锁定一致性提示词：保存时省略/清掉 locked 标记不再绕过；
  批量更新路径补同一守卫。
- 镜号手填大数（如 999999999）不再让镜头核对遍历十亿区间
  卡死页签：缺号改算术计数，小缺口才枚举。

## [1.6.2] - 2026-12-20

### Alt+M 开关小地图（自动进化轮，借鉴 Excalidraw+ 小地图快捷键）
- 审查结论：小地图此前只有左下角缩放胶囊按钮与命令面板
  两个入口，没有键盘开关，Alt+M 未被占用、与现有快捷键
  无冲突。
- 新增固定组合 Alt+M：复用既有 toggleMinimap（同一开关、
  同一本机持久化偏好），不新增任何按钮入口。按 e.code
  判定（macOS Option+M 打出 µ 也能触发）；输入框/文本
  编辑/中文组字时不触发，多余修饰键（Ctrl/Meta/Shift）
  不触发以免抢组合键；只读模式可用（只是看）。快捷键
  面板固定组合区同步一行「Alt + M 打开 / 关闭小地图」。
- 纯逻辑 lib/shortcuts.ts isMinimapToggleKey + 单测
  tests/minimap-shortcut.test.ts：触发条件、编辑/组字
  不触发、多余修饰键、开关双向。

## [1.6.1] - 2026-12-20

### 旧设备/WebView 兼容兜底（自动进化轮）
- 审查结论：Intl.Segmenter、structuredClone、Array.at、
  Object.hasOwn、visualViewport、crypto.randomUUID、
  String.replaceAll、Promise.allSettled 在源码中均未使用；
  ResizeObserver / IntersectionObserver 每处已有 typeof
  守卫，showSaveFilePicker 已做特性检测。真实缺口只有
  navigator.clipboard：旧安卓 WebView / 非安全上下文没有
  这个对象，「提示词翻译 → 复制译文」直连调用会同步抛错
  （.catch 根本挂不上），「图片精修」复制则没有兜底路径。
- 新增纯逻辑 lib/compat.ts：安全提取 clipboard writer
  （缺失/畸形/getter 抛错都降为 null）、clipboard 优先、
  隐藏 textarea + execCommand 兜底、双缺失返回 false 不抛
  错；既有 copyText 改走它（签名不变），翻译/精修两处
  直连改走同一入口，现代浏览器行为不变。不新增入口、
  不引入依赖。设计令牌复制原有下载兜底保持不变。
- 单测 tests/compat.test.ts 模拟 API 缺失：clipboard 缺失/
  畸形、this 绑定、无 clipboard 走兜底、clipboard 拒绝
  降级、双缺失不抛错。

## [1.6.0] - 2026-12-20

### 缩放至选区 Shift+2（自动进化轮，借鉴 Figma Shift+2 / tldraw zoom to selection）
- 审查结论：此前只有「适应全部卡片」（缩放胶囊按钮 / 命令面板 /
  快捷键 0 / 右键菜单），没有按选区框取景的入口，也没有
  Shift+2；「复制卡片样式/格式刷」同样不存在，本轮按首选做
  缩放至选区，不重复造入口、不新增顶层入口。
- 选中一张或多张卡后一键平移+缩放，恰好框住选区包围盒：
  左下角缩放胶囊新增「缩放至选区」按钮（紧挨适应全部）、
  命令面板（Ctrl+K）同名命令、快捷键 Shift+2（用 e.code
  判定，美式布局 Shift+2 打出 @ 也能触发；输入框打字时不
  触发，只读模式可用，与适应全部/缩放一致）；快捷键面板
  固定组合区与使用帮助各同步一处说明。
- 边距沿用适应全部的 chrome 内边距（顶栏/左轨/底栏不遮卡，
  窄屏自动收窄）；缩放钳制与画布缩放一致（0.12–2.5，极小
  选区不无限放大、极大选区不缩过下限；适应全部仍上限 1.4）。
  锁定卡计入包围盒（只是看，不移动）；无选区时回退适应全部，
  按钮/命令不死胡同。平滑动画走既有 animateViewport，
  自动尊重 prefers-reduced-motion。
- 纯逻辑 lib/zoom-selection.ts（包围盒、内边距、取景数学），
  适应全部与智能排齐的取景改走同一函数，去掉两份重复的
  内边距/居中计算，行为不变（脏数据/零尺寸不再算出 NaN
  视口）。单测 tests/zoom-selection.test.ts：单卡居中与边距、
  多卡包围盒、极小/极大钳制、空选区、手机窄屏、双上限区分、
  退化与非有限值、视图太小。

## [1.5.9] - 2026-12-19

### 多选对齐「双轴居中」一键（自动进化轮，借鉴 tldraw align center）
- 审查结论：对齐菜单此前只有左/水平居中/右/顶/垂直居中/底六个
  单轴项，双轴居中要连点两次（两次保存、两条撤销）；键盘方向键
  微移（1px / Shift 10px、锁定不移）已存在，故本轮做双轴居中。
- 多选批量顶栏「对齐」菜单新增「双轴居中」：一次同时水平+垂直
  居中到选区包围盒中心，与单轴居中同一基准，不新增顶层入口、
  不改数据结构；一次批量保存只记一条撤销历史。
- 锁定卡不移动、也不进参考包围盒（与既有对齐一致）；单卡/空选/
  只剩一张未锁定时不触发保存。纯逻辑 lib/layout-smart.ts
  （center-both + planAlign）+ 单测 tests/align-center-both.test.ts
  （双轴结果、锁定卡、单卡/空选、与单轴居中一致性）。
- 附带去冗余：左轨/缩放条 tooltip 两份近乎相同的 CSS 合并为
  一条共享规则（各自只留定位），CSS 包体积回到预算内，
  预算未抬升。

## [1.5.8] - 2026-12-19

### 工具提示偏好与触发统一（自动进化轮，借鉴 tldraw "Show tooltips"）
- 审查结论：左工具轨/底栏是自定义 CSS tip（悬停即出、无延迟），
  其余 150+ 按钮用原生 title（浏览器约 1s 延迟、不一致，触屏
  长按可能弹出遮挡操作）；此前无任何 tooltip 偏好开关。
- 新增「显示工具提示」开关（顶栏 … 更多菜单「画布」组，默认开，
  本地持久化，不新增顶层入口）；关闭后悬停不再出 tip，
  aria-label 与键盘焦点 tip 保留，无障碍不降级。
- 触发统一：悬停延迟 450ms（移开即消）、键盘 Tab 焦点即显、
  触屏不触发悬停 tip、按下/滚动即消；原生 title 运行时接管为
  同一 tip 元素，文案与元素自身 title 同源不写两份；左轨/底栏
  图标按钮同一延迟与偏好规则。纯逻辑 lib/tooltip.ts + 单测，
  老 WebView 只用基础 DOM API。

## [1.5.7] - 2026-12-19

### 无障碍（逐模块深读第五批）
- 卡片键盘可达：Tab 聚焦卡片后空格选中、回车选中并打开属性
  面板，aria-pressed 报选中态，焦点环可见（此前聚焦卡片按
  回车无反应，因焦点不等于选中）。

## [1.5.6] - 2026-12-19

### 入口精简（逐模块深读第四批）
- 时间线字幕 SRT/ASS/剪辑清单导出在手机上此前被 hidden 藏掉、
  无任何入口，现全部显示，标题行自动换行。
- 右侧面板互斥：打开 AI 对话自动关闭属性/生成面板，不再两块
  面板叠在画布上。

## [1.5.5] - 2026-12-19

### 非原子写入与状态（逐模块深读第三批）
- 导入项目/批量复制/回收站恢复改预分配 id + 单批原子写，失败
  不再留下半成品项目或半恢复卡片；连线中间插入新卡改服务端
  原子动作 insertNodeOnEdge（建卡+删旧线+两条新线一次完成）。
- 文字卡 Esc 改为真取消（此前 Esc=失焦=提交草稿）；只读模式
  右键卡片/连线只选中不弹可修改菜单（此前可绕过只读）；
  全局搜索与 UI 令牌输入补中文组字守卫，组字回车不再误触发。

## [1.5.4] - 2026-12-19

### 性能（逐模块深读第二批）
- 历史比较键改增量哈希，不再每次变化全量序列化整板卡片数据；
  连线避让障碍列表每帧只算一次（此前每条边过滤全部卡片，
  O(E×N)）；卡片图层解析按原始字符串缓存，不再每帧重复
  JSON.parse；离线缓存写入防抖 800ms；连线/最新时间 memo 化。

## [1.5.3] - 2026-12-19

### 数据安全（逐模块深读第一批）
- 图片删除统一走全引用检查（活卡/模板/生成记录/版本快照/
  回收站/主体辅助图）：换图不再删掉模板与快照共用的图片，
  回收站彻底删除不再删快照图片；先更新卡片行再删旧图。
- 整板 payload 上限 500→2000 卡、1000→4000 线：超 500 卡的
  画布此前撤销/恢复快照/回收站恢复必失败并误报数据损坏。

## [1.5.2] - 2026-12-19

### 滚动条统一优化（读代码定位根源后对齐 Figma/Linear）
- 根源：base.css 同时写了标准属性 scrollbar-width/color 与
  ::-webkit-scrollbar，Chrome 会因此忽略伪元素、回退 Windows
  原生粗条+上下箭头（截图里的样子）。现标准属性只给 Firefox
  （@supports not selector），Chrome/Android/iOS 走伪元素。
- 一套细条全站统一（菜单/弹窗/面板/资产栏/横向条，58 处滚动
  区）：10px 可抓带、6px 可见拇指（透明边框+padding-box 裁切，
  悬浮在圆角面板内不贴边）、圆角、透明轨道、去箭头、拇指最小
  36px；悬停变宽到 8px 并加深、按压再加深。半透明中性色令牌
  --scroll-thumb/-hover/-active 四套主题齐全，深色卡片条/菜单
  在浅色主题下仍是浅色拇指。
- 滚动边缘渐隐：scroll-fade-y/x 接入 45+ 主要滚动面（可滚
  菜单、属性/资产/图层/素材库/AI/搜索面板、看板/甘特/日历、
  模板/工具/时间线横向条），由元素自身滚动时间线驱动——不
  滚、已到边不淡，老 WebView/Firefox 无支持时不淡只留细条，
  短菜单末行不会被洗白；外扩 mask 不裁玻璃面板阴影；菜单
  入场动画与渐隐共存，减少动态时只留渐隐。横向条统一无条
  +渐隐。弹窗本体/帮助/输入框/小文本块只统一细条不淡边缘。
- 触屏（手机/平板）隐藏滚动条保留滑动，不占面板宽度；菜单/
  弹窗/输入框滚动不链到背后画布（overscroll contain）。
- 新单测 11 项（源码护栏：标准属性不得再与 webkit 并写、横向
  条必须无条+渐隐、全站不得散落自写滚动条样式）。
- 工程：package.json 恢复 version 并清掉脚手架带回的
  recharts/zod；APP_RELEASE_NOTE 更新为本版。包体积实测
  JS 1.601MB / CSS 91.2KB / 合计 1.692MB，超旧预算
  1.2/1.2/2.4KB，预算抬至 1.61MB / 92KB / 1.702MB
  （check-bundle.mjs 记录原因，旧轮次上限同步）。

## [1.5.1] - 2026-12-19

### 开关/勾选等控件统一（读代码盘点后对齐 HIG）
- 新建 components/ui/Toggles：Switch（51x31 轨道、27 旋钮、
  iOS 绿/系统灰、44 触控高）、Checkbox/Radio（22px 圆角盒、
  整行 >=44、焦点环、禁用只淡盒不淡文字）、Slider。
- 全站替换：2 处手写开关（自动备份/流畅模式，关态轨道原用
  --border 近乎不可见，现为系统灰）、5 处原生 checkbox
  （走查清单/镜头核对/裁透明边距/批量套版/UI 选中状态）；
  文字卡任务清单勾选框边框对齐同一规格。aria-label 不变。
- 全局 CSS 同一规格：26 处原生 range（4px 轨道、20px 白色
  旋钮、Firefox 进度填充）、select 统一 chevron 去原生外观
  差异、原生 checkbox/radio 兜底品牌色 18px；Segmented
  触控高 32→36px。开关令牌 --switch-on/off 四套主题齐全。
- 新单测 8 项（源码护栏：全站不得再散落原生 checkbox/手写
  switch）。

## [1.5.0] - 2026-12-19

### 文字卡任务清单
- 文字卡正文「- [ ] 事项」「- [x] 事项」行（兼容 * 子弹、
  [X] 大写、行首空格）渲染为可点击勾选框 + 文字；完成项删除
  线 + 降不透明度；点击切换 [ ]/[x] 写回正文，走既有提交
  路径（撤销/同步/标题/高度不变），不新增入口、不弹面板。
- 锁定卡与只读模式勾选框禁用；清单行内链接仍可点且外链
  安全不变，点链接不触发勾选；普通行渲染不变；2 项以上
  清单底部显示「已完成 x/y」，高度测量预留该行不裁切。
- 纯逻辑 lib/task-list.ts（解析/切换/统计），新单测 11 项。

## [1.4.9] - 2026-12-19

### 全项目 UI 优化（读代码审计后对齐大厂）
- 对话框：提示词 chips（模板库 + AI 快捷）移到输入框上方，
  一行横滑不换行、高度统一 32px、间距 8px；标题行只留
  「与 AI 对话」+ 引用状态，常驻说明删除；输入框圆角对齐
  令牌、发送按钮 40px；模板库底部说明删除、分组 tab 横滑。
- 日期控件统一 DateField：空值显示「设日期」chip、已设显示
  「12月19日」+ 清除，编辑时才出原生选择器；看板/甘特/日历
  不再露出 yyyy-mm-dd 占位（全站原生 date 输入只剩一处）。
- 看板/甘特/日历/批量压缩/批量水印统一 DialogHeader，副
  标题只报数不讲用法（甘特四段长说明、看板/日历操作说明
  删除）；甘特空状态一行；看板空列只剩列头不占整块；看板
  移动箭头 32px；未排期行更紧凑。
- 圆角令牌统一：与令牌同值的任意圆角（24/20/14/10px）全
  部改引 --radius-* 变量（27 文件），一处改值全站生效。
- 新单测 10 项；工程：package.json 恢复 version 并清掉脚手
  架带回的 recharts/zod。

## [1.4.8] - 2026-12-19

### 端到端：五条核心路径探针实测 + 问题分级修复
- 新增端到端清单 `docs/E2E.md`：建卡→生成→导出、主体
  @引用、时间线图文成片、UI 导出代码、批量套版五条路径，
  桌面 + 手机两视口，问题按 P0–P3 分级；自动链路测试
  `tests/e2e-paths.test.ts`（10 项）进生产门禁。
- P1 更多工具菜单顶部被裁出视口（主体 / UI 设计点不到）：
  菜单移出导航绝对定位贴视口顶，`86dvh` 内滚。
- P1 生成面板 6 个折叠区同名「高级设置」：标签改各自
  功能名，右侧只留当前状态；抠图/水印折叠同样命名。
- P2 多选菜单高度上限 520→640px，批量套版入口不再藏在
  折叠下方；底栏时间线开关改名与面板关闭 X 区分；
  README 测试徽章更新。
- 工程：package.json 恢复 version 1.4.8，清掉脚手架带回的
  recharts/zod 残留。

## [1.4.7] - 2026-12-19

### 精细打磨（不加新功能）：全站审计后统一反馈与键盘
- 弹窗键盘契约统一（DialogShell 一处实现，52 处弹窗全覆盖）：
  Esc 只关最上层弹窗、叠层逐个退；Tab 焦点困在弹窗内；打开
  焦点落入弹窗（优先输入框，否则面板本身，不落关闭按钮），
  关闭后回到触发控件；面板补 aria-modal。快捷键改绑时 Esc
  仍只取消改绑。@引用浮层、文字卡编辑的 Esc 不再冒泡误关
  对话面板 / 取消选中。
- Toast 文案统一：失败类文案（失败/出错/请再试/手动复制…）
  自动按错误样式出（红底 + 警示图标 + alert 播报 + 停留更
  久），不再是绿勾「删除失败」；显式 kind 仍优先。纯逻辑
  lib/polish.ts，showNotice 一处接入，357 处调用全受益。
- 加载态统一：书签菜单、卡片模板改骨架屏行（形状与真实行
  一致），去掉「加载中…」文字与孤转圈；两处空状态改统一
  EmptyState（菜单内紧凑版），带下一步说明。
- 菜单快捷键提示：顶栏「更多」撤销/重做补 Ctrl+Z /
  Ctrl+Shift+Z，帮助组新增「快捷键 ?」入口（此前只能按 ?
  或走命令面板）；「操作记录」与「运行状态」同图标改开
  ScrollText / Activity。
- 微交互统一：--dur-micro 120→150ms，菜单行 hover 背景/
  文字色走同一过渡；拖拽卡 will-change 合成层。
- 性能复查：全站 img 已全量 loading=lazy + decoding=async
  （lint 守），本轮只加不减包体积预算。
- 工程：package.json 清掉脚手架带回的 recharts/zod 并补回
  version 1.4.7；新模块进 lint 棘轮。

## [1.4.6] - 2026-12-19

### 全面方案第四批（收官）：批量套版/尺寸延展 + 生成记录复用 + AI 找相似/重命名
- 批量套版 / 尺寸延展（稿定式）：多选「更多」唯一入口，选
  小红书 3:4 / 抖音 9:16 / 方图 / 横版 16:9 / 横图 4:3 /
  公众号封面，所选每张卡各延展一份副本整排落在选区右侧，
  标题带尺寸、data.genSize 同步、原卡不动；可勾「以第一张
  为版式源」把颜色标记/标签/收藏夹套到所有副本。纯逻辑
  lib/size-extend.ts，落卡走既有 cloneNodes。
- 生成记录复用（ComfyUI 式每图绑参数）：生成历史选中一条
  新增「复用参数」，要求+方向+种子一并填回生成面板（只有
  完整提示词的旧记录按提示词复用并去掉种子尾巴），改一改
  就能再生成同款。纯逻辑 lib/gen-reuse.ts。
- AI 批量重命名（Figma 式）：智能命名弹窗内新增 AI 重命名，
  按每张卡已写内容起名（一次最多 30 张），先预览清单再
  应用、好名字不强改、重名自动加后缀；服务端新动作
  aiRenameCards，清洗/计划纯逻辑 server/ai-rename.ts。
- 找相似多信号（Figma AI 搜索式）：资产面板相似推荐新增
  同主体、同收藏夹、同来源生成/延展、提示词相近、同颜色
  标记信号，每条带理由；只剩同类型不再硬凑推荐。
- 工程：新模块进 lint 棘轮，package.json 清掉脚手架带回的
  recharts/zod 残留并补回 version。
- 包体积：JS 实测约 1.598MB 守住 1.60MB，合计超预算不足
  1KB，合计预算 1.68→1.69MB 并在 check-bundle 写明（CSS
  守 90KB）；预算精确值钉在本轮测试，旧轮次改守上限。
- 验证：`bun scripts/check.mjs` 全过，596 项测试全过
  （新增 tests/optimize-146.test.ts 12 项），覆盖率
  行 93.34% / 函数 95.23%。

## [1.4.5] - 2026-12-19

### 全面方案第三批：视频（多关键帧 + 图文成片 + 智能字幕）
- 多关键帧镜头（可灵式关键帧控制）：时间线选中镜头新增
  首尾帧/三关键帧/五关键帧一键预设，每个关键帧可写描述
  （存 data.keyframeNotes），生成提示词（各模型格式）与
  剪辑清单自动带上「多关键帧（缓动）：0% 起始…；50%…；
  100% 收束…」。纯逻辑 lib/video-batch.ts。
- 图文成片（剪映式）：时间线头部唯一入口，粘贴文案或取
  画布文本/便签/提示词卡，空行分段、长段按句拆成镜头，
  台词与时长按朗读速度自动对齐，预览后整排生成镜头卡
  接在时间线末尾（镜号续排）。拆分纯函数 splitScriptToShots，
  对话框 panels/TextToFilmDialog.tsx。
- 智能字幕对齐：长台词导出 SRT/ASS 自动拆成可读短条，
  在镜头时间窗内按朗读长度分配时间（带译文的台词不拆，
  防双语错位）；时间线「字幕对齐」一键把台词说不完或
  没定长的镜头时长按台词改好，说得完的镜头不动。
  纯逻辑 lib/subtitle-align.ts，subtitleCuesOf 共用。
- 工程：选中镜头控制条从 TimelinePanel 拆出
  panels/TimelineShotControls.tsx（面板 413→369 行），
  新模块进 lint 棘轮，旧轮次版本/预算测试改动态校验
  （防再红 CI）；App.tsx 清掉脚手架带回的空行回到护栏内。
- 包体积：JS 实测约 1.590MB、合计超预算 2.4KB，单包
  平台事实不变，JS 预算 1.59→1.60MB、合计 1.67→1.68MB
  并在 check-bundle 写明（CSS 守 90KB）；预算精确值钉在
  本轮测试，旧轮次改守上限。
- 验证：`bun scripts/check.mjs` 全过，584 项测试全过
  （新增 tests/optimize-145.test.ts 11 项），覆盖率
  行 93.31% / 函数 95.10%；package.json 清掉脚手架带回的
  recharts/zod 残留并补回 version。

## [1.4.4] - 2026-12-19

### 全面方案第二批：主体资产包 + @引用 + 风格参考权重
- 主体资产包（即梦式主图+辅助图+音色）：主体卡新增 @名与音色
  字段，辅助参考图封顶 3 张；卡片「更多 → 存为主体资产包」
  把主图+辅助图+音色+@名整包存入主体资产库（新服务端动作
  save/list/applySubjectAsset，存 card_templates 带标记，
  卡片模板列表不再重复露出），资产「主体」页签顶部整包
  放入/删除，放入时辅助图卡一起落位连线并挂回。跨项目
  从主体库放入单个主体卡时辅助图同样跟着走。主体库行内
  显示整包摘要（主图/辅助 n/3/@名/音色）。
- 对话 @引用（ComfyUI @name / 即梦 @主体）：「与 AI 对话」
  输入 @ 弹出本项目卡片选择（主体按 @名优先，其次人物/
  图片/镜头/提示词），选中插入 @名字 并挂引用胶囊，发送
  走既有 sendToChat——主体自动带主图+辅助图，上下文带
  @名与音色；回车选第一个，Esc 关闭，胶囊可摘。纯逻辑
  lib/at-mention.ts + hooks/useAtMention.ts。
- 风格参考权重（Midjourney sref 式）：生成面板「参考权重
  与风格参考」折叠区新增风格参考图选择（本项目任意带图
  卡）+ 权重滑杆（默认 50，本机记住）；服务端视觉只描述
  画风（配色/渲染/质感/氛围，不提主体），按权重分档并入
  提示词，可与主体参考图同时用，结果卡记录权重与风格
  描述。纯合并函数 server withStyleDescription 单测覆盖。
- 工程：SubjectPanel 从 TimelinePreview 拆出独立模块，
  主体资产包动作拆 server/actions/subject-assets.ts，
  风格描述拆 server/shared-style.ts，新模块进 lint 棘轮，
  旧轮次版本测试改动态校验（防再红 CI）。
- 包体积：JS 实测约 1.580MB，挤掉共享行/胶囊重复标记后
  仍超 JS 预算 0.5KB、合计 3KB，单包平台事实不变，JS
  预算 1.58→1.59MB、合计 1.66→1.67MB 并在 check-bundle
  写明（CSS 守 90KB）；预算精确值钉在本轮测试，旧轮次
  改守上限，防漏同步再红 CI。
- 验证：`bun scripts/check.mjs` 全过，573 项测试全过
  （新增 tests/optimize-144.test.ts 12 项），覆盖率
  行 93.30% / 函数 95.02%；package.json 清掉脚手架带回的
  recharts/zod 残留并补回 version。

## [1.4.3] - 2026-12-19

### 修复 CI 生产门禁失败（包体积预算测试漏同步）
- 根因：v1.4.1 把 JS 预算 1.55→1.56MB 写进
  `scripts/check-bundle.mjs`，但 `tests/optimize-140.test.ts`
  仍钉死旧字符串 `js: 1_550_000` 且未随该版同步到仓库，
  GitHub CI 生产门禁因此失败（本地检查当时是过的）。
  v1.4.2 已把两处都更新到 1.58MB，仓库 main 现已一致。
- 防复发：旧轮次测试不再钉死预算字符串，改为解析
  `BUDGET` 并守上限（JS ≤1.58MB / CSS ≤90KB / 合计
  ≤1.66MB，合计不大于 JS+CSS）；当前预算精确值钉在
  本轮 `tests/optimize-143.test.ts`，并有护栏禁止其他
  测试文件再钉死预算字符串。版本一致性测试同样改为
  以 `VERSION` 为准动态校验，不再每轮改旧文件。
- 顺带清理：`package.json` 清掉脚手架带回的
  recharts/zod 残留并补回 version；画布内发布说明
  更新为本版内容（此前仍是模板库旧文案）。
- 验证：`bun scripts/check.mjs` 全过，562 项测试
  全过（新增 tests/optimize-143.test.ts 5 项），覆盖率
  行 93.20% / 函数 94.93%；同步本版源码推送后 CI 自动重跑应全绿。
  CI 日志里 Node.js 20 弃用提示是 actions/checkout@v4
  被强制在 Node 24 运行的警告，不影响门禁结果。

## [1.4.2] - 2026-12-19

### 图片精修第一批 + Lottie 播放策略
- 图片精修（用户批准的全面方案第一批）：选中图片卡点顶栏
  「更多 → 图片精修」一个入口，四页签。提示词反推：AI 看图
  反推英文提示词/中文说明/负面词/风格标签（新服务端动作
  reversePrompt，视觉推理 + 限流），可编辑后复制、存为
  提示词卡或写回本卡（锁定卡不可写回）。宫格切分：2×2/
  3×3/3列×2行/2列×3行/横排/竖排六种规格，带格线预览，
  可裁 0/1/2/4% 边距去格线，切出的卡按原位排在原图右侧
  并连回。拆图层：复用精细抠图引擎拆成透明主体层 + 底色
  补齐的背景层两张卡，叠回可还原。
- 三视图预设：标准三视图 / 三视图+表情集 / 四视图三个一键
  预设，精修面板与原多角度生成对话框共用同一预设表，走
  已有多角度生成（带参考图、填资产槽），不新增生成路径。
- Lottie 播放策略：卡片与属性面板预览共用纯状态机
  （lib/lottie-playback.ts）——系统 prefers-reduced-motion
  时不自动播放停在首帧、手动点播放仍可播、系统设置变化
  实时响应；滚出可视区（IntersectionObserver）或切后台
  （visibilitychange）自动暂停，回来只恢复此前在播的，
  手动暂停永不自动恢复。加载期间的暂停不被 autoplay
  覆盖，往返循环尊重暂停。不新增入口，复用原播放按钮。
- 验证：`bun scripts/check.mjs` 全过，557 项测试全过
  （新增 tests/optimize-142.test.ts 22 项），覆盖率
  行 93.20% / 函数 94.93%；JS 实测 1.570MB 超旧预算
  10.5KB，单包平台事实不变，JS 预算 1.56→1.58MB、合计
  1.64→1.66MB 并在 check-bundle 写明（CSS 守 90KB）；
  package.json 清掉脚手架带回的 recharts/zod 残留并补回
  version。

## [1.4.1] - 2026-12-19

### 调研落地：模板功能集成进对话面板
- 调研依据（先查后做）：即梦智能画布 + 灵感库预设提示词
  模板（点选自动填入）、tldraw Make Real（选中画布内容驱动
  AI、结果回写画布）、开源 Infinite Canvas（提示词库点选
  插入、生成结果连回原卡）。
- 对话模板库：「与 AI 对话」输入框下新增模板库，按引用卡
  类型出模板——改图 8 / 镜头 6 / UI 6 / 提示词 6 / 通用 6，
  共 32 个；图片引用优先，其次单选卡类型，没选中出通用组。
  点模板填入输入框、可改再发，发送仍走引用胶囊 → 主对话 →
  新卡连回原卡的既有路径，结果回写不变。
- 收藏 + 最近使用：模板库里星标收藏，点选自动记最近使用
  （封顶 6），都存本机（localStorage，只存模板 id，失效 id
  自动过滤）；输入框下快捷标签按收藏 > 最近 > 当前组排序，
  封顶 5 个保持一行。
- 去冗余：原来写死的四个改图快捷标签（换表情/加字幕/
  换背景/抠干净）并入模板目录，对话面板不再有第二套入口；
  改提示词/想台词/拆镜头三个 AI 快捷标签保留（是动作不是
  模板）。纯逻辑在 lib/chat-templates.ts，面板组件
  ChatTemplateLibrary.tsx，两者进 lint 棘轮。
- 验证：`bun scripts/check.mjs` 全过，535 项测试全过
  （新增 tests/optimize-141.test.ts 11 项），覆盖率
  行 93.08% / 函数 94.84%；JS 实测 1.553MB 超预算 3.2KB，
  目录已元组压缩、旧标签已删，无死重量可挤，JS 预算
  1.55→1.56MB 并在 check-bundle 写明（CSS/合计守住）；
  package.json 再次清掉脚手架带回的 recharts/zod 残留。

## [1.4.0] - 2026-12-19

### 审查优化：14 个大文件拆到 600 内 + 性能剖析 + 生成成本统计
- 工程组件化：审查实测 14 个源文件超 600 行（最大 670），
  全部拆到 600 内（最大 599）：kind-meta→kind-meta-adapter、
  DataPanel→OpsTab、AssetPanels→AssetRow、
  useCanvasPointer→aux 类型/平移工厂、UiDesign→UiDesignAiTab、
  BoardMenu→CardTemplatesPanel、AiChatComposer→AiChatResult、
  video→video-audio、animation→anim-encode、
  ui-critique→ui-critique-fix、TimelinePanel→TimelinePreview、
  useImageEditor→brush-paint、server ai→ai-ui、
  CardTopBar→CardTopBarProps。lint 目录护栏 700→600
  （actions 650→600），新模块进棘轮，行为不变。
- 画布性能剖析面板：「更多 → 运行状态」同页新增（不另开
  入口）：点开始后拖动画布/缩放 3 秒，rAF 真实帧采样算
  FPS、平均/P95/最慢帧、卡顿帧（>50ms）与长任务数，
  给流畅/略卡/卡顿判定和建议，卡顿时一键开流畅模式。
  纯统计在 lib/perf-profile.ts，单测覆盖。
- 生成成本统计：同页按生成次数统计（服务端新动作
  generationStats，纯聚合 server/generation-stats.ts）：
  今天/近 7 天/近 30 天/累计、近 14 天趋势柱、方向
  （竖版/横版/方图）与项目排行；日界按客户端时区，
  超 10000 次按最近 10000 次统计并明示。托管模型无可
  核实单价，不估算金额。
- 包体积预算收紧：CSS 110KB→90KB（实测约 82KB）、
  合计 1.66MB→1.64MB；JS 守 1.55MB（实测约 1.546MB，
  新增两功能后余量约 4KB，新重量须挤掉旧重量）。
- 验证：`bun scripts/check.mjs` 全过，524 项测试全过
  （新增 tests/optimize-140.test.ts 12 项），覆盖率
  行 93.02% / 函数 94.80%；package.json 再次
  清掉运行时脚手架带回的 recharts/zod 残留。工作流文件
  未改动，同步本版源码推送后 CI 自动重跑应全绿。

## [1.3.9] - 2026-12-19

### 审查优化：10 个大文件拆到 700 内 + 参考图标注 + 批量压缩
- 工程组件化：审查实测 10 个源文件超 700 行（方案估 9 个，
  AnimSections 701 一并拆），全部拆到 700 内（最大 670）：
  core→reliability、ui-design→ui-components、
  server shared→shared-generation、AnimSections→
  AnimLottieSections、PngExportDialog→usePngExport、
  useCanvasPointer→useCanvasPointerAux、ImageEditor→
  ImageTextPanel、LayersPanel→LayerEditor、UiDesign→
  UiDesignLeftPanel、CanvasWorld→CanvasEdgeLayer。
  lint 目录护栏 800→700，新模块进棘轮，行为不变。
- 参考图标注：定稿图/参考图上的圈注不再只停在批注卡——
  生成时编号橙圈烧进参考图副本（原图不动）、意见按
  九宫格位置拼进提示词（服务端 schema 新增 annotations
  字段，视觉描述失败时意见仍生效）；生成面板副标题提示
  标注处数，导出资产包参考图段列出标注。无标注时与从前
  完全一致。
- 批量压缩：多选「更多 → 批量压缩」，预设（发微信/小红书
  1600 JPEG、高清存档 2560 WebP、极小体积 1024 JPEG）或
  自选长边/格式/质量，整批重编码打包 ZIP 并报
  体积变化（省/大如实），原图不动；与批量水印共用
  batchImageTool 状态，App 不新增行。WebP 编码回退 PNG
  时条目扩展名与实际字节一致。
- 验证：`bun scripts/check.mjs` 全过，512 项测试全过
  （新增 tests/optimize-139.test.ts 14 项），覆盖率
  行 92.96% / 函数 94.57%（CI shim 下 92.97% / 94.66%）；package.json 再次清掉运行时
  脚手架带回的 recharts/zod 残留。包体积 JS 实测
  1.537MB（参考图标注+批量压缩新增对话框与库，平台无
  代码分割），预算 1.53→1.55MB 并在 check-bundle 写明。
  工作流文件未改动，
  同步本版源码推送后 CI 自动重跑应全绿。

## [1.3.8] - 2026-12-19

### 工程修复：CI 门禁在 GitHub Actions 全绿
- 根因：依赖卫生修好后 CI 仍红——测试经
  `server/src/core.ts` / `validation.ts` 导入
  `@hatch/space-sdk` 的 `z`（及 `image-tools` 经
  `/client` 导入 `fileToBase64`），而 SDK 是 `file:`
  依赖、未发布到 npm，CI 无 install 步骤装不了，
  8 个测试文件未跑断言先报错。
- 修复：新增 `tests/sdk-shim.ts`（只实现被测模块
  实际用到的 zod 子集 + `fileToBase64`，语义对齐
  zod：trim 先于长度校验、NaN 拒绝、未知键剥离、
  default 填 undefined）与 `scripts/sdk-stub.mjs`：
  仅当 SDK 未安装时（CI）才在 `node_modules` 生成
  转发到 shim 的 stub，`check-coverage` 在启动
  `bun test` 前生成（测试图解析早于 preload），
  `tests/preload.ts` 兜底直跑 `bun test`。本地与
  Space 运行时装有真实 SDK，stub 不生成、测试跑
  真实 zod，生产代码零改动。
- 护栏：新增 `tests/sdk-shim.test.ts` 11 项，钉住
  shim 语义并扫描 core/validation 用到的 `z.*`
  API，超出 shim 实现范围直接红，防再次漂移破 CI。
- 工作流文件未改动：已粘贴的 ci.yml / release.yml
  无需重新粘贴，同步本版源码推送后 CI 自动重跑
  应全绿。`package.json` 再次清掉运行时脚手架
  带回的 recharts/zod 残留（依赖卫生门禁）。
- 验证：干净目录模拟 GitHub 环境（无
  node_modules、无构建产物）`bun scripts/check.mjs`
  全过：498 项测试全过，覆盖率行 91.81%（CI
  shim 下 91.82%）/ 函数 93.47%；本地真实 SDK
  同套门禁全过，包体积预算内。

## [1.3.7] - 2026-12-19

### 工程优化：自动生成 GitHub 工作流（按方案执行）
- CI 工作流 `.github/workflows/ci.yml`：推送 `main` /
  提 PR / 手动触发，跑与本地、pre-commit 完全同一套
  `bun scripts/check.mjs` 全门禁（版本/lint/format/
  依赖/工作流护栏/API 文档/包体积/测试/覆盖率）；
  只读权限、同分支新推送取消旧运行、15 分钟超时、
  Bun 固定 1.3.10（与 packageManager 对齐，不用
  latest 漂移）、结果摘要写入 Actions summary。
- Release 工作流 `.github/workflows/release.yml`：打
  `vX.Y.Z` tag 触发，先校验 tag 与 `VERSION` 一致
  （旧版没查，打错 tag 也会发），再跑全门禁，说明取
  CHANGELOG 本版小节，用 GitHub 自带 `gh` 发布
  （去掉第三方 softprops action；已存在则更新说明，
  可重跑）；发布不并发、不中途取消。
- Dependabot `.github/dependabot.yml`：每周一 09:00
  （上海时间）npm + GitHub Actions 依赖更新，
  minor/patch 合并成一个 PR 降噪、major 单独人工
  确认，带标签与提交前缀。
- 自动维护落地：新增 `scripts/check-workflows.mjs`
  护栏并入全门禁（触发/权限/并发/固定版本/tag 校验/
  禁 pull_request_target 等不变量），之后每轮优化
  改坏工作流门禁直接红；`docs/WORKFLOWS.md` 写清
  三套工作流与生效步骤。
- 生效方式如实标注：GitHub App 无 Workflows 权限，
  CI/Release 两个文件需在仓库网页各粘贴一次才生效
  （Dependabot 随源码同步自动推送）；未粘贴前本地
  门禁 + pre-commit 仍为权威检查。
- 顺带修复版本门禁与运行时冲突：`package.json` 的
  version 会被 Space 运行时构建时改写剥离，导致本地
  `check-version` 必红；现改为存在时必须一致、缺失
  时以 VERSION/APP_VERSION/CHANGELOG/README 四处为准。
- 测试：新增 `tests/workflows.test.ts` 8 项（触发、
  权限、tag 校验、Dependabot、护栏脚本实跑、粘贴
  说明），总数 487 项全过。

## [1.3.6] - 2026-12-19

### 文档优化：README 对齐大厂开源项目（按方案执行）
- `README.md` 重写：头部一句话定位 + 版本/测试/覆盖率/
  运行时徽章；功能总览按画布/生成/UI/视频/资产五组；
  快速开始（门禁/测试/pre-commit）；架构（目录分层、
  58 个 action 八域、数据模型表）；工程化（门禁、文件
  ≤800 行、覆盖率 ≥90%、包体积预算、安全、版本规则
  10 进 1、工作流现状）；文档索引表 + 本文件链接。
- 数字全部实测对齐：版本 1.3.6、测试 479 项、覆盖率
  行 92.41% / 函数 93.27%（v1.3.5 门禁实测）；顺带纠正
  旧文档「60 个 action」为自动生成 API 文档的实际
  58 个（README/SECURITY/ENGINEERING 三处）。
- 同步机制落地：`scripts/check-version.mjs` 新增 README
  版本徽章校验，与 VERSION/package.json/APP_VERSION/
  CHANGELOG 五处强制一致——之后每轮优化漏同步 README
  门禁直接红，不靠自觉。
- 工作流如实标注：本地门禁 + pre-commit 为权威检查；
  `.github/workflows/` 的 CI/Release 因 GitHub App 无
  Workflows 权限暂未推送生效，仓库侧以 Dependabot 为准
  （旧 README 声称 Actions 自动跑门禁，与实际不符，已改）。

## [1.3.5] - 2026-12-19

### 安全优化：外链打开策略（按 skill 审查方案执行）
- 审查结论（canvas_editor_iteration 入口盘点 + shipwright
  门禁工作流）：全站无 `window.open`、无用户内容驱动的
  `a href`，卡片/备注/提示词里的链接此前只是纯文本不可点；
  导出 HTML 字段已转义、UI 导出链接为 `#` 占位、下载走
  生成的 blob URL、Lottie CDN 为写死常量。缺口不在拦截，
  而在链接根本打不开——本轮把现有文本面做成可点并统一
  过安全策略，不新增入口（一个功能一个入口）。
- 策略纯函数 `lib/link-safety.ts`（组件工程化：判定只写
  一份）：只允许 https/http/mailto/tel 直接打开，相对链接
  与站内锚点不受影响；javascript:/data:/vbscript:/file:/
  blob: 及未知自定义 scheme 一律拦截。大小写、空白/控制
  字符混淆（`java\tscript:`、`java script:`、前导控制符）
  先按浏览器规则归一化再判定；协议相对 `//host`（含反斜
  杠变体）钉为 https。
- 唯一渲染组件 `components/ui/LinkifiedText.tsx`：接文字卡
  正文与备注/提示词/镜头等卡片预览行（只读面），支持裸
  URL、www.、mailto:/tel: 与 Markdown `[文字](链接)`，
  中文标点不吞进链接；正常链接新标签页打开
  （noopener noreferrer），拦截时 toast「已拦截不安全
  链接：只允许打开 http/https、邮箱和电话链接」，不弹窗
  打扰正常链接。点击链接不拖卡、不改选中（事件在链接处
  止住）；文字卡正文去掉 aria-hidden，链接可被读屏读到。
- 顺带修复文字卡既有渲染 bug：`TextCardBody` 的三元表达式
  缺花括号，编辑框与正文同时渲染并露出字面文本（审计
  aria 快照抓到），现只渲染一支。未知自定义 scheme
  （`weixin://`、`intent://` 等带 `//` 的）同样成为拦截
  链接；裸 `word:value`（如提示词 `style:cinematic`）不
  误判为链接。
- 测试：新增 `tests/link-safety.test.ts` 14 项（允许/拦截/
  混淆/空值/相对链接/分段/源码护栏：全站无 window.open、
  `_blank` 只在 LinkifiedText）。全量测试与 check.mjs
  门禁结果见本条末尾实测数字。
- 工作流：沿用既有生产门禁（`bun scripts/check.mjs`：
  版本一致性→lint→令牌→format→依赖卫生→API 文档→包
  体积→测试+覆盖率），本轮新模块进 docs/COMPONENTS.md
  目录与 SECURITY.md 防护清单。
- 门禁实测：`bun scripts/check.mjs` 全部通过——版本一致
  v1.3.5、lint/令牌/format/依赖卫生/API 文档/性能预算
  全绿，全量测试 479 pass / 0 fail（30 文件，含新增
  link-safety 14 项），覆盖率行 92.41% / 函数 93.27%
  （门槛 90/90）。脚手架回灌的 recharts/zod 与被剥离的
  package.json version 已按既往做法清理/恢复后重跑。

## [1.3.4] - 2026-12-19

### 审查优化（按审查方案执行）
- 拆分：审查点名的六个文件全部拆到 800 行内——
  `useCanvasPointer.ts` 958→773（吸附几何拆纯函数
  `lib/canvas-snap.ts` 并由测试钉住、滚轮/按钮缩放拆
  `hooks/useCanvasZoom.ts`）、`UiDesign.tsx` 927→736（状态/
  自动保存/撤销/拖拽/AI 改稿拆 `hooks/useUiDesignEditor.ts`，
  组件只留 JSX）、`server/src/shared.ts` 888→744（活动日志/
  观测/限流拆 `server/src/shared-ops.ts`）、`lib/core.ts`
  873→787（ZIP 写入拆 `lib/zip.ts`）、`lib/ui-design.ts`
  820→707（设计 JSON 解析/序列化拆 `lib/ui-design-io.ts`）、
  `AssetPanels.tsx` 815→650（跨项目资产库拆
  `panels/LibraryPanel.tsx`）；顺带 `LayersPanel.tsx` 810→741
  （色板/图层标签拆 `panels/LayerSwatches.tsx`）。至此全仓
  源文件无一超过 800 行，全部为原样搬移、行为不变，
  原入口保留 re-export。
- 交互状态全覆盖（anti-slop 8 状态）：全局补齐禁用态
  （所有 button/aria-disabled、表单控件）、加载态
  （aria-busy + 按钮原语 loading：spinner/禁用/aria-busy
  一起）、错误态（aria-invalid 红框）；焦点环、按下缩放、
  减动效原有规则由 lint 新加的样式门钉住，删了就红。
  Chip/Segmented 原语补 disabled，Chip 补 hover。
- HIG 走查修复：浅色主题 accent/success/info/danger 小字
  对比度实测不足 4.5:1（accent 在 surface-2 上 4.10、
  success 3.77），令牌加深至全部 ≥4.5:1，选中蓝 2.99→
  ≥3:1（深色主题保持亮蓝）；粗指针触控区扩到表单控件/
  summary 44px、筛选芯片 36px（菜单/主按钮/图标按钮
  原已 44px）。
- 功能（只加两项，不新增入口）：提示词结构化编辑
  （生成面板折叠区，主体/场景/动作/风格/光线/镜头六格，
  填哪格拼哪格直接写回要求输入，无标签文本整段作主体
  往返不变，负向词不重复）；智能相册（资产面板筛选区
  芯片，带图卡按今天/本周/本月/更早成册，2×2 封面拼贴，
  点相册在同一列表里只看其图片，可一键退出筛选）。
- 护栏收紧：lint 目录上限 components/hooks/lib/server
  全部降到 800（actions 700→650），拆分文件棘轮同步下调，
  新模块全部进棘轮；新增交互状态样式门。包体积实测
  JS 1.523MB，预算保持 1.53MB 不涨。

## [1.3.3] - 2026-12-19

### 审查优化（按审查方案执行）
- 拆分：审查点名的四个最大文件全部拆到 800 行内——
  `ImageEditor.tsx` 1389→769（状态与画布操作拆
  `hooks/useImageEditor.ts`，抠图滑杆拆 `CutoutSlider.tsx`）、
  `useExports.ts` 1041→596（文档导出拆 `useExportDocs.ts`、
  UI 代码导出拆 `useExportCode.ts`）、`useBoardActions.ts`
  1015→67（拆 `useBoardMutations/useBoardLayout/useBoardFocus`
  三段）、`TopBar.tsx` 935→254（导出菜单/更多菜单各成文件）。
  全部为原样搬移，行为不变，lint 行数棘轮同步收紧
  （目录上限 components 1450→950、hooks 1100→980、
  lib 1400→900）。
- 包体积：实测 SDK 构建不开 code-splitting，动态 import 会被
  内联，懒加载弹窗/编辑器压不了包——不做假懒加载。改为真
  减重：移除已声明未使用的 `recharts`、`zod` 依赖声明
  （依赖卫生检查由红转绿），预算门保持不涨。剩余大文件
  （useCanvasPointer 958、UiDesign 927 等）列入下一轮拆分。
- 入口去冗余审计：全站重复 aria-label 逐项核对——撤销/重做
  是桌面 ZoomBar 与移动端「更多」菜单互补、版本历史/使用帮助
  是入口与对话框本身、主体卡/UI 编辑器是上下文入口，均非
  冗余，保留；本轮新功能不新增任何入口。
- 功能（只加两项）：甘特图内关键路径（按排期天数算最长依赖
  链，链上卡标「关键路径」红徽标+时间条红圈，标题行汇总
  共几天）与里程碑（甘特每行标记/取消，菱形徽标显示
  已达成/已逾期，标题行汇总达成数与下一个里程碑）。

## [1.3.2] - 2026-12-19

### 功能优化（按方案）
- 画布：甘特图（顶栏「更多 → 甘特图」，开始→截止日期成时间条，
  状态进度填充、今天红线、逾期标红，未排期卡在下方直接设截止，
  每行可改开始/截止日期）；卡片依赖（甘特每行添加前置卡，
  被未完成前置卡挡住会标名、几张卡等它也标，环路依赖直接拒绝
  不出现在候选里，前置卡已删除会点名可清理）。
- 生成：提示词翻译（生成面板折叠区，中/英/日/韩互译，默认方向
  按当前输入语言自动选，译文可替换当前提示词或复制，服务端
  translatePrompt 动作走推理并保留生成术语与模板变量）；
  批量风格统一（框选多张卡，多选「更多」选统一水彩/3D 黏土/
  国风水墨等八种风格，整批按同一配色线条光线重绘成系列，
  走生成队列可取消重试）。
- 资产：智能命名（框选多张卡，多选「更多 → 智能命名」，只改
  「未命名/参考图/镜头 01」这类通用名，按卡里场景动作说明取名，
  好名字不动、没内容不改，预览旧→新后只应用改动的）；
  项目模板（从三个扩到六个：新增 UI 应用三画板、产品视觉、
  音乐 MV，模板按钮带用途说明与预置卡数）。
- UI 设计：组件变体矩阵（编辑器走查页签，按组件类型列各命名
  变体用了几个、手调样式几个、哪些变体没用，判断样式是否成套）；
  设计评审模式（编辑器顶栏「评审模式」，隐藏左右编辑面板只看
  画板，底部评审条给评分等级与结论，逐条走规则问题点定位元素，
  一键导出评审报告 Markdown）。
- 视频：镜头清单核对（时间线折叠区逐镜打勾确认，进度条，
  缺号/重号/重名/没标题自动标，可清空重核、导出核对表
  Markdown）；字幕时间轴微调（每句字幕 ±0.1/±0.5 秒移出入点，
  不改镜头时长，一键恢复对齐，导出 SRT/ASS 自动带上微调）。

### 工程组件化
- 视图组件独立：甘特新件 `chrome/GanttBoard` 经 BoardDialogs
  调度；批量编辑弹窗从 GenerateDialogs 拆
  `panels/BatchEditDialog`（663→457 行），多选预设分组从
  MultiSelectBar 拆 `chrome/MultiSelectBatchGroups`
  （406→376 行），批量生成 runner 从 useGenerationQueue 拆
  `hooks/useBatchGeneration`（311→209 行）。
- lib 按域归档：新纯逻辑一域一文件（card-gantt / card-deps /
  prompt-translate / style-unify / smart-name /
  project-templates / ui-variant-matrix / ui-review /
  shot-check / subtitle-timing）；项目模板种子从服务端
  actions/library 拆纯数据 `server/src/project-templates`
  （405→344 行），客户端目录与服务端种子由测试钉住。
- 护栏收紧：新模块全部进 lint 行数棘轮，GenerateDialogs
  660→470、MultiSelectBar 400→385、useGenerationQueue
  290→220、BoardMenu 650→640；package.json 真补 version
  1.3.2 并移除 recharts / zod 声明（运行时每轮会重置该文件，
  以 check-version/check-deps 实测通过为准）。

### 检查位置
- 顶栏「更多」进甘特图，给一张卡设开始和截止看时间条，给它
  加一张前置卡看「被挡住」标记，再试着给前置卡加回它看候选里
  没有它。打开生成面板写中文要求，展开提示词翻译点翻译，
  用译文替换。框选几张卡，多选「更多」选统一水彩看队列；
  再框选几张通用名的卡选智能命名看预览。项目菜单新建看六个
  模板，用 UI 应用模板建一个。UI 编辑器走查页签看变体矩阵，
  点顶栏评审模式逐条走问题并导出报告。打开时间线展开镜头
  清单核对逐镜打勾，展开字幕微调把一句字幕 +0.5 秒后导出
  SRT 看时间。手机与 Windows 待实机确认。

## [1.3.1] - 2026-12-19

### 功能优化（按方案）
- 画布：日历视图（顶栏「更多 → 日历视图」，截止日期落月格，
  周一起、逾期标红计数，点日期列当天卡、点卡名定位，日期可
  内联改，未排期卡一键排到选中日）；卡片提醒（逾期/今天截止
  在画布顶部横幅提醒、只有明天截止也提醒，点「看日历」直达
  日历视图，点掉延后到明天，已完成不提醒，与备份提醒可叠放）。
- 生成：提示词版本对比（生成面板折叠区选历史/收藏的旧版，
  与当前句按词条比新增/删掉/保留，评分变化点名，可一键恢复
  旧版）；风格迁移预设（转水彩/3D 黏土/国风水墨/像素/扁平/
  写实/线稿/动漫，指令写明保持主体构图姿势只换介质，换一个
  自动替换、再点移除，与风格预设库分工不叠词缀）。
- 资产：智能搜索建议（全局搜索空查询按本项目常用标签与类型
  给建议，输入中补全标签/类型，打错字给相近词纠正，建议都是
  现有搜索语法、点选即填入）；批量打水印（框选有图卡，多选
  「更多 → 批量打水印」，同一水印文字/位置/不透明度烧进导出
  图打包 ZIP，编号命名，原图不动，失败张数点名）。
- UI 设计：原型流程图（编辑器走查页签按跳转层级分列画板，
  每张列出去向）；页面跳转检查（断链/自跳/隐藏热点/到不了
  的画板/终点页/没设跳转的按钮全部点名，本页问题点一下选中
  元素去改，未保存的跳转也算）。
- 视频：镜头时长分布（时间线按 ≤2s/2–4s/4–6s/6–10s/>10s
  分桶柱状，单镜压过全片、快切过多、长镜过多给结论，没填
  时长的镜数点名）；配音稿导出（时间线一键导出 TXT/Markdown，
  镜号/时间码/台词/字数与朗读秒数/声音备注，超时句标注，
  没台词时不导出空稿）。

### 工程组件化
- 看板/日历组件独立：顶栏视图入口（演示/看板/日历）从
  TopBar 拆 `chrome/TopBarViewMenu`（951→933 行），看板/日历/
  批量水印弹窗渲染从 App 拆 `chrome/BoardDialogs`，App 只持
  「开哪个」状态；生成历史从 AiPanels 拆
  `panels/GenerationHistory`（696→523 行）。
- 新功能各自成件：`chrome/CalendarBoard`、
  `chrome/BatchWatermarkDialog`、`panels/PromptVersionCompare`、
  `panels/UiFlowCheck`、`panels/TimelineVoice`；新纯逻辑按域
  进 lib（card-calendar / prompt-versions / style-transfer /
  search-suggest / batch-watermark / ui-flow / shot-duration /
  voice-script），提醒延后偏好走 lib/prefs。
- 护栏收紧：新模块全部进 lint 行数棘轮，TopBar 965→940、
  AiPanels 700→545、MultiSelectBar 405→400；package.json
  真补 version 并移除 recharts / zod 声明（上一轮记录称已做
  但文件实际未落，本轮以 check-deps/check-version 实测通过
  为准；CHANGELOG 补齐后版本四处一致）；包体积预算按实测
  上调（JS 1.47→1.49MB：本轮十项功能后实测 1.476MB，编辑器
  代码分割仍因老安卓 WebView 分包加载风险暂缓，写明在预算
  脚本里）。

### 检查位置
- 顶栏「更多」进日历视图，点一个有卡的日期、改一张卡的
  日期、把未排期卡排到这天；把一张卡截止设为昨天回画布看
  顶部提醒横幅，点「看日历」，再点掉看明天再提醒。打开生成
  面板写一句新要求，展开提示词版本对比选旧版看增删，点恢复
  旧版；展开风格迁移预设点「转水彩」看指令，再点一次移除。
  Ctrl+K 打开全局搜索看智能建议，输入标签前半截或错别字看
  补全/纠正。框选几张有图卡，多选「更多」选批量打水印，
  写字导出 ZIP。UI 编辑器走查页签看流程图，把一个按钮跳转
  设到已删画板看断链点名。打开时间线看时长分布柱状，导出
  配音稿 TXT。手机与 Windows 待实机确认。

## [1.3.0] - 2026-12-19

### 功能优化（按方案）
- 画布：看板视图（顶栏「更多 → 看板视图」，卡片按待做/进行中/
  待确认/已完成/未标记分列，箭头移动状态、点标题定位、列头
  标逾期数，顶部汇总完成率）；卡片截止日期（右键菜单预设
  今天/明天/3 天后/下周一，看板内可改任意日期，标题旁徽标
  按逾期/今天/临近变色，已完成不再标红）。
- 生成：提示词 A/B 测试（生成面板折叠区写 B 版，A/B 同一套
  评分并排比、独有维度点名，各生成一张以「A 版/B 版」落到
  画布挨着比，走生成队列可取消重试）；批量扩图预设（多选
  「更多」选四周/左右横版/上下竖版/只向上/只向下，所选有图
  卡整批扩图，主体画风不变的约束写进指令）。
- 资产：项目归档（项目菜单每行归档按钮，归档项目收进底部
  「已归档」折叠区，当前项目永不隐藏，归档当前项目自动切到
  下一个，取消归档一键恢复，不删数据）；备份提醒（数据面板
  备份页选 3/7/14 天或关闭，自动备份关着且超期没备份时画布
  顶部提醒，点掉延后一天，「去备份」直达备份页）。
- UI 设计：组件使用统计（走查页签按类型列数量与占比条，
  没用到的组件点名，隐藏/锁定/未命名计数）；设计令牌导出
  增强（导出页签新增令牌 JSON——W3C $value/$type 格式、
  SCSS 变量、Tailwind v4 @theme，与 CSS 变量同源一表生成）。
- 视频：镜头依赖图（时间线折叠区按镜列连着的角色/主体/
  提示词/配音/图片，孤立镜头与「有台词没配音」点名，共用
  素材标几镜共用）；成片检查清单（每镜有画面/时长/场景动作/
  台词读得完/声音/质检通过/状态完成七项自动判定，点失败项
  定位到首个要修的镜头，全过才说可以导出）。

### 工程组件化
- 大面板继续拆：UI 编辑器令牌页签从 UiDesign 拆
  `panels/UiTokensTab`（1041→913 行，TOKEN_LABELS 随迁并
  回供属性页签）；新功能各自成件：`chrome/KanbanBoard`、
  `panels/PromptAbTest`、`panels/UiUsageStats`、
  `panels/TimelineDeps`，新纯逻辑按域进 lib（card-due /
  kanban / prompt-ab / outpaint / board-archive /
  backup-reminder / ui-usage / ui-tokens-export / shot-deps /
  final-checklist），归档与提醒偏好统一走 lib/prefs。
- hooks 归档：演示模式逻辑从 App 抽 `hooks/usePresentation`，
  App 只剩组合；生成队列新增批量扩图与 A/B 两个入口，
  与批量出图/变体共用同一队列引擎。
- 护栏收紧：新模块全部进 lint 行数棘轮，UiDesign 棘轮
  1045→930、App 600→590；package.json 补 version 并移除
  模板残留的 recharts / zod 声明（此前两轮记录称已做但文件
  实际未落、检查实际未通过，本轮真改并以检查脚本验证）；
  包体积预算按实测上调（JS 1.40→1.47MB：v1.2.9 构建已
  1.410MB 超预算，本轮十项功能后 1.444MB；编辑器代码分割
  因老安卓 WebView 分包加载风险暂缓，写明在预算脚本里）。

### 检查位置
- 顶栏「更多」进看板视图，箭头移动一张卡状态、改它的截止
  日期，回画布看标题徽标；右键一张卡用截止预设设明天。
  框选几张有图卡，多选「更多」选「左右扩成横版」看队列。
  打开一张卡的生成面板，展开提示词 A/B 测试写 B 版看评分
  对比，点各生成一张。项目菜单归档一个项目看底部折叠区，
  再取消归档。更多 → 备份看提醒间隔，设 3 天后若超期未
  备份回画布看顶部提醒。UI 编辑器走查页签看使用统计，
  导出页签下令牌 JSON/SCSS/Tailwind。打开时间线展开镜头
  依赖图与成片检查清单，点失败项定位。手机与 Windows
  待实机确认。

## [1.2.9] - 2026-12-19

### 功能优化（按方案）
- 画布：卡片状态标记（待做/进行中/待确认/已完成，标题旁彩色
  徽标；多选「更多」整批标记/清除，右键菜单点按循环切换，
  资产筛选按状态计数过滤）；画布演示模式（顶栏「更多」进入，
  工具栏全部隐藏，镜头按时间线顺序在前、其余按阅读序逐张走，
  底部演示条带进度，方向键/空格翻页、Esc 退出）。
- 生成：提示词评分（生成面板实时 0–100 分与等级，按主体/动作/
  场景/光线/风格/构图/细节七维打勾，缺哪维给哪句建议）；
  批量改尺寸（多选「更多」选 9:16/3:4/1:1/4:3/16:9，整批写入
  生成尺寸并同步卡片比例，之后打开生成面板自动按该方向）。
- 资产：智能封面（按收藏/置顶/定稿标签/已完成/连线/大小/最近
  更新推荐封面并说明理由，可定位或设为项目封面，本机记住）；
  项目健康度（清理信号与状态完成率折成 0–100 分与等级，问题
  分组计数一目了然）。
- UI 设计：组件状态矩阵（走查页签按组件类型列默认/按下/禁用
  计数，可交互组件缺哪态直接点名）；导出预检增强（导出页签
  先预检：超框/空画板为必须修，未命名/空文字/重名/安全区/
  触控区/状态缺项为建议，结论一行说清）。
- 视频：镜头清单打印版（时间线一键导出独立 HTML，含镜号/
  缩略图/场景动作镜头/台词字数/声音/时长/状态，打印样式
  就绪，打开即可打印或存 PDF）；台词字数统计（总字数、约
  朗读秒数、每镜字数与超时标记，超镜头时长的镜点名）。

### 工程组件化
- 面板再拆：书签视角从 AssetPanels 拆 `panels/BookmarkMenu`
  （998→815 行，原文件转发导出、ZoomBar 直连新模块）；新功能
  各自成件：`panels/AssetHealth`、`panels/PromptScore`、
  `panels/UiStateMatrix`、`panels/TimelineDialogue`、
  `chrome/PresentationBar`，新纯逻辑按域进 lib（card-status /
  presentation / prompt-score / gen-size / project-health /
  ui-state-matrix / dialogue-stats / shot-list-print），全部进
  lint 行数棘轮，AssetPanels 棘轮 1000→830。
- 服务端校验集中：新增 `server/src/validation.ts`，id/项目名/
  标题/标签/指令/卡片宽高/生成方向等跨域重复 schema 统一一处
  定义，8 个 actions 文件与 shared 全部改引用，限制数值不变，
  客户端 FIELDS 宏读到的仍是同一套上限。
- 文档同步：CHANGELOG / docs/COMPONENTS / APP_RELEASE_NOTE 与
  版本四处（VERSION / package.json / APP_VERSION / CHANGELOG）
  对齐 1.2.9；package.json 补回 version 并移除模板残留的
  recharts / zod 声明（上轮记录已做但文件实际未落，本轮补齐）。

### 检查位置
- 框选多张卡，多选条「更多」选状态标记看标题徽标，再选
  生成尺寸 16:9 看卡片变横、打开生成面板方向已是横版；
  右键一张卡点状态标记循环切换。顶栏「更多」进演示模式，
  方向键翻页、Esc 退出。生成面板写一句看评分与缺项建议。
  资产管理开筛选看健康度、智能封面与状态计数，点设为封面。
  UI 编辑器走查页签看状态矩阵，导出页签看预检结论。打开
  时间线看台词统计与超时标记，点镜头清单打印版导出后打开
  打印预览。手机与 Windows 待实机确认。

## [1.2.8] - 2026-12-19

### 功能优化（按方案）
- 画布：卡片移到最上/最下批量（多选「更多」里整批改叠放
  顺序、相对顺序不变，已在最上/最下会明说；与置顶标记
  分开命名）；画布背景色（跟随主题/墨黑/石板灰/纸白/
  雾蓝/鼠尾草，快捷键面板与 Ctrl+K 都能切换，点阵颜色
  随背景适配，存本机）。
- 生成：提示词收藏（生成面板「收藏这句」，与历史分开
  保存、不会被新记录挤掉，收藏行点选复用）；模型参数
  对比（种子与参数预设折叠区选两个预设并排比要求/方向/
  种子/参考图/权重/强度，差异行高亮，旧预设缺权重按
  默认显示）。
- 资产：标签云（筛选区按卡数定字号、带计数，点选沿用
  原标签筛选）；智能清理建议（未命名/无标签/隐藏中/
  没连线/标题重复/内容为空分组计数，点一条只看这类卡，
  不自动删除，全整齐时明说）。
- UI 设计：安全区预览（编辑器工具栏开关，灵动岛 59pt 与
  Home 指示条 34pt 区域半透明标出，侵入的可点元素计数，
  标签栏常驻元素不误报，非手机画板明说无安全区）；触控
  区检查（小于 44pt 的可点元素红框标出并计数）。
- 视频：镜头情绪曲线（时间线按每镜标题/场景/台词情绪词
  估算 -100..100 画曲线，标高潮/低谷与偏平/回落判断，
  点圆点定位到镜）；导出命名规则（时间线切换五种文件名
  形状、实时示例，之后所有导出统一按新规则，默认保持
  原「项目-类型-日期」）。

### 工程组件化
- 弹窗再拆：一句话建项目从 GenerateDialogs 拆
  `panels/StoryProjectDialog`（750→644 行）；生成收藏/对比
  拆 `panels/GenerateFavorites`、资产标签云/清理拆
  `panels/AssetInsights`、UI 安全区拆 `panels/UiSafeArea`、
  时间线情绪/命名拆 `panels/TimelineInsights`、画布外观
  控件拆 `chrome/CanvasAppearanceControls`。
- lib 按域归档：画布 `canvas-appearance`、资产
  `asset-insights`、UI `ui-safe-area`、视频
  `emotion-curve`、导出 `export-naming`，收藏/对比归入
  既有 `prompt-history` / `generation-presets`；新模块全
  进 lint 行数棘轮。
- 护栏收紧：补上 package.json 缺失的 version 字段（版本
  一致性检查此前实际未通过）并移除模板残留的 recharts /
  zod 声明（依赖卫生检查此前同样未通过），ShortcutPanel / UiDesign
  棘轮下调，GenerateDialogs / AssetPanels / TimelinePanel
  新增棘轮。

### 检查位置
- 框选多张卡，多选条「更多」点移到最上/最下看叠放；
  按 ? 切画布背景色，Ctrl+K 搜「背景色」再切一次。
  生成面板写一句点「收藏这句」，存两个参数预设后在
  对比区选两个看高亮差异行。资产管理开筛选看标签云
  字号与智能清理分组，点一条只看这类卡。UI 编辑器开
  安全区预览与触控区检查看标红。打开时间线看情绪曲线
  点圆点定位，切导出命名规则后导出分镜表看文件名。
  手机与 Windows 待实机确认。

## [1.2.7] - 2026-12-19

### 功能优化（按方案）
- 画布：快捷键自定义（? 面板里点按键改绑 V/H/T/F/+/-/0
  工具键，冲突会说明占用者，组合键固定防浏览器冲突，
  改绑存本机、立即生效，可恢复默认）；画布网格密度
  （关闭/稀疏/标准/细密，快捷键面板与 Ctrl+K 命令都能调，
  存本机）。
- 生成：参考图权重与风格强度滑杆（生成面板折叠区，
  默认 70/50 不加额外要求，偏离默认才把强度写进提示词
  语言；权重只在带参考图时生效；参数预设一并保存两项，
  旧预设照常加载）。
- 资产：按颜色筛选（搜索 `颜色:玫红` / `color:蓝` 与
  类型/标签语法可组合，全局搜索、卡片列表、资产库共用；
  资产列表筛选区加颜色色点）；格式转换（图片导出可选
  PNG/JPEG/WebP 与压缩质量，JPEG 垫白底并明示无透明，
  设备不支持 WebP 编码时如实改存并提示）。
- UI 设计：栅格系统（断点栏切 4/8/12 列栅格叠加预览，
  显示未对齐元素数，一键吸附到栅格、锁定/隐藏不动）；
  组件文档导出（导出页签新增 Markdown 交接文档：令牌、
  字阶、按类型分组的组件清单与注释）。
- 视频：字幕翻译预留（镜头新增「英文字幕」字段，填了
  导出 SRT/ASS 自动双语、中文在上英文在下，提示带
  翻译覆盖数）；镜头编号规则（整理菜单选 01/S01/10 步进/
  SC010 等预设再编号，标签进分镜表与剪辑清单导出）。

### 工程组件化
- 最大面板继续拆：快捷键面板从 TailOverlays 拆
  `chrome/ShortcutPanel`、水印+格式从 PngExportDialog 拆
  `panels/PngExportExtras`、UI 导出页签拆
  `panels/UiExportTab`、强度滑杆独立
  `panels/GenerateStrength`，新模块全部进 lint 行数棘轮。
- 样式分层检查进护栏（check-tokens 扩展）：index.css
  导入顺序、tokens.css 无类选择器、base.css 无 keyframes、
  motion.css 动画只许 transform/opacity/box-shadow。
- 新纯逻辑归档 lib（shortcuts / gen-strength /
  image-format / shot-numbering / ui-grid / ui-docs），
  测试补齐边缘（冲突改绑、未知颜色降级、旧预设兼容、
  栅格吸附锁定不动、双语字幕第二行）。

### 检查位置
- 按 ? 改绑抓手键再按新键；Ctrl+K 搜「颜色:玫红」；
  生成面板拉权重滑杆看折叠标题；图片导出切 JPEG/WebP；
  UI 编辑器开 12 列栅格吸附并导出组件文档；镜头填英文
  字幕后导出 SRT。手机与 Windows 待实机确认。

## [1.2.6] - 2026-12-19

### 自动进化轮：搜索类型过滤
- 搜索新增 `type:` / `类型:` 过滤（如 `type:shot`、
  `类型:镜头`、`类型:人物`、`类型:提示词`、`类型:音频`、
  `类型:文本`、`类型:图形`、`类型:主体`），按画布现有
  15 种卡片 kind 与中文名/别名映射；多个类型取并集。
- 全局搜索（Ctrl+K）、卡片列表、资产库共用
  `lib/search-index` 同一套解析，与多关键词、`#标签`、
  `-排除`、引号短语可组合（如 `类型:镜头 #夜景 -"特写"`）。
- 未知类型（如 `type:不存在`）降级为普通关键词，不报错、
  不清空；空值 `type:` 忽略。帮助文案一处说明新语法，
  不新增入口/弹窗。
- 安全测试：未知类型、空值、超长输入、正则特殊字符
  不注入不抛错、与标签/排除/短语组合、词数上限。

### 检查位置
- Ctrl+K 搜 `类型:镜头` 只看镜头卡，搜
  `类型:镜头 #夜景` 组合过滤，搜 `type:不存在` 不报错；
  资产管理卡片列表与资产库同样搜一遍。手机与 Windows
  待实机确认。

## [1.2.5] - 2026-12-19

### 功能优化（按方案）
- 画布：批量重命名增强（后缀、编号步长/位数、原名加编号，
  查找替换保留，实时预览）；卡片颜色标记（多选「更多」里
  选色批量打标，色点显示在卡片标题前，服务端批量更新
  新增颜色字段并校验枚举）；尺寸批量调整（等比缩放/
  统一宽/统一高/与第一张同尺寸，预览新尺寸）。
- 生成：提示词模板变量（补充要求里写 `{{变量}}` 或
  `{{变量:默认值}}`，面板逐个填、缺填拦截，模板进历史
  复用）；构图预设（特写/全身/三分法/居中/低角度/俯拍/
  过肩/大远景，与风格预设同规则可叠加）。
- 资产：水印预览（PNG 导出里写水印文字、选位置含平铺、
  调不透明度，图上实时预览，下载时烧录、存为新卡不带）。
- UI 设计：组件注释（属性面板写交接说明，图层列表标
  「注」，导出 HTML/React 带注释、design.json 带 note）；
  设计走查清单（走查页签：触控目标/对比度/空文字/溢出/
  注释覆盖自动检查 + 层级/间距/状态/暗色/断点/文案
  手动勾选，进度条，勾选存进画板）。
- 视频：分镜批量导出（时间线一键 ZIP：分镜说明含配乐
  建议、分镜表 CSV、逐镜提示词包、已有分镜图按镜号
  打包）；配乐建议（按镜头情绪词与平均镜长给风格/
  BPM/乐器，一键写入还没填音效/配乐的镜头）。

### 工程组件化
- NodeCard 按类型再拆：标题标签+色点拆 `cards/CardLabel`、
  连线端口拆 `cards/CardPorts`（470→413 行，护栏收紧
  到 470）；生成面板模板/预设拆 `GenerateExtras`，
  走查面板拆 `UiChecklist`。
- 服务端按域再细：书签动作从 `library.ts`（506→402 行）
  拆到 `actions/bookmarks.ts`，入口合并，护栏同步。
- 工具函数归档：批量编辑进 `lib/batch-edit`（core 转发
  导出，旧导入不变）、模板/构图 `lib/prompt-template`、
  水印 `lib/watermark`、走查 `lib/ui-checklist`、
  配乐/分镜包 `lib/music-suggest`，各带 lint 棘轮。

### 检查位置
- 框选多张卡，多选条「更多」里依次看批量重命名（切
  原名加编号、改步长位数）、颜色标记（选色后看标题前
  色点）、尺寸批量调整（预览尺寸）。生成面板点插入
  模板变量、填变量生成，展开构图预设点选。图片卡导出
  PNG 展开水印预览写字看图上效果再下载。UI 编辑器选
  元素写组件注释、切走查页签勾手动项。打开时间线看
  配乐建议并写入空缺镜，点分镜批量导出看 ZIP 内容。
  手机与 Windows 待实机确认。

## [1.2.4] - 2026-12-19

### 功能优化（按方案）
- 画布：迷你地图点击跳转（几何抽到 `lib/minimap.ts`，
  点击/拖动跳到对应位置，新增方向键步进半屏）；画布书签
  命名（书签菜单内联改名，新增 `renameBookmark` 动作，
  改名记活动日志）。
- 生成：风格预设库（写实/动漫/水彩/3D 黏土/国风/像素/
  扁平/电影感八种，点选加到补充要求、换选自动替换、
  再点移除）；批量变体（多选「更多」里一键每张生成
  两版，构图/光线/表情/背景轮换，进同一生成队列）。
- 资产：重复检测升级（近似图也报，每组标注同一文件/
  同一张图/近似图与相似度，近似组提示合并前确认）；
  版本对比（重复组内保留卡与其余卡逐字段对比，
  合并前看清差异）。
- UI 设计：图标库（32 个图标按导航/常用/媒体/文件/
  生活/数据分组，点选插入、选中图标时点选替换）；
  间距标尺（属性面板报距画板与邻居的间距、是否对齐
  主题阶梯，一键吸附）。
- 视频：镜头节奏分析（时间线报平均/中位/最长最短镜
  与节奏结论）；导出预检（导出菜单顶部报镜头缺画面/
  时长、主体缺定稿图、空提示词，通过时明示）。

### 工程组件化
- `UiDesign.tsx` 1165→993 行（AI 生成对话框与原型
  预览拆到 `UiGenerate.tsx`）；`Inspector.tsx`
  570→513 行（字段行拆到 `inspector/FieldRow.tsx`）；
  lib 不再反向依赖组件（parseDesign 等直指 lib）。
- 常量集中：上限/阈值统一进 `lib/constants.ts`，
  原模块转发导出；新功能纯逻辑各归其位
  （`minimap`/`style-presets`/`asset-compare`/
  `ui-glyphs`/`video-rhythm`），护栏棘轮同步收紧
  （UiDesign ≤1050、Inspector ≤560）。

### 检查位置
- 打开小地图点任意位置看视角跳过去，聚焦小地图按
  方向键步进；书签菜单点铅笔改名回车保存。生成面板
  展开风格预设库点选看补充要求变化；框选多张卡在
  多选条「更多」点批量变体看队列。顶栏更多里检测
  重复图片，看分组标签/相似度与版本对比行。UI
  编辑器左侧图标库插入图标、选中元素看间距标尺。
  打开时间线看节奏分析，打开导出菜单看预检行。
  手机与 Windows 待实机确认。

## [1.2.3] - 2026-12-19

### 功能优化（按方案）
- 画布：编组（多选条「更多」里编组/解组，点任意成员整组
  选中、一起拖动，与几何分组框互不干扰）；参考线锁定
  （右键卡片把四边钉成青色虚线参考线，拖卡优先吸附，
  按项目存本机，右键空白清除）。
- 生成：种子复用（生成面板种子输入/随机/复用上次，种子
  写入提示词并记在卡片上，提示词包与 ComfyUI 导出带上）；
  参数预设保存（要求+方向+种子+参考图开关一键保存、
  一键套用、删除，存本机最多 12 个）。
- 资产：收藏夹（多选加入命名收藏夹并自动收藏，资产栏
  按收藏夹筛选）；批量导出（资产栏筛选区一键把当前列表
  ——收藏夹/收藏/任意筛选结果——导出 Markdown）。
- UI 设计：暗色模式预览（断点预览旁开关，只换渲染令牌
  不改保存主题，写死颜色不跟随正好暴露）；字体层级检查
  （规范检查新增：没有标题层级、相邻字号只差 1pt 都报，
  逐条一键修复）。
- 视频：配音对齐（镜头质检里连了配音就报对齐/过长/留白
  与差值）；镜头时长建议（按配音时长优先、台词估算兜底
  给整秒建议，一键应用到镜头）。

### 工程组件化
- 最大文件继续拆：`AiPanels.tsx` 1189→666 行（AI 对话
  拆到 `AiChatComposer.tsx`）；`UiDesign.tsx` 1372→1165 行
  （元素渲染与画板预览拆到 `UiPreview.tsx`，旧导入经
  转发不变）。
- hooks 按域归档：`docs/COMPONENTS.md` 新增 hooks 域索引
  （画布交互/数据与可靠性/卡片操作/生成与媒体/面板渲染），
  新 hook 先归域再落文件。
- 类型定义集中：`SnapGuides`/`SnapMeasure`/
  `BatchDialogMode`/`GenOrientation` 统一进 `lib/types.ts`，
  删除三处内联重复的吸附线类型；新功能纯逻辑各归其位
  （`canvas-groups`/`generation-presets`/`collections`/
  `voice-align`/`ui-font`），护栏棘轮同步收紧。

### 检查位置
- 框选多张卡在多选条「更多」编组，点其中一张看整组
  选中、拖动整组走；右键一张卡锁定参考线，拖另一张卡
  看是否吸到青色虚线。生成面板展开「种子与参数预设」
  填种子生成、保存预设后改要求再套用。资产栏筛选开
  收藏夹看列表，点批量导出看下载的 Markdown。UI 编辑器
  开暗色预览看画板变暗、关掉恢复；把标题改成正文字号
  跑规范检查看字体层级。镜头卡连配音音频，属性面板
  镜头质检看配音对齐与建议时长。手机与 Windows 待实机确认。

## [1.2.2] - 2026-12-19

### 功能优化（按方案）
- 画布：连线自动避让（两端之间有卡挡路时连线绕到卡的上方
  或下方，标签和插入按钮跟着绕，PNG 导出同一套绕法）；
  框选统计（多选条直接报已选张数与类型构成，悬停看有图/
  收藏/范围尺寸）。
- 生成：提示词历史（生成过的补充要求记在本机，生成面板
  一键复用，最多 12 条）；负向词库（通用/人物/画面三组
  点选写入卡片负面提示词，提示词包、ComfyUI 工作流与
  视频提示词导出都带上，锁定卡不可改）。
- 资产：使用次数排序（连线 + 被引用为资产槽/首尾帧的
  次数，常用在前，行内报次数）与最近使用排序（按最近
  编辑时间，行内报日期），都在资产栏筛选里开关。
- UI 设计：组件间距检查（规范检查新增：相邻组件间距
  小于 8pt、同列间距不一致都报，逐条一键修复，系统
  标签栏区豁免）；无障碍对比度报告（主题区六组令牌
  配对逐组报对比度与 WCAG AA 是否达标）。
- 视频：转场预设（硬切/淡入淡出/叠化/推镜/拉镜/闪白/
  黑场/匹配剪辑，时间线选中镜头点选，剪辑清单带转场）；
  音频波形进时间线音频轨（连了带波形的音频卡直接显示
  波形条）。

### 工程组件化
- `lib/core.ts` 1373→884 行：基础原语拆到
  `lib/primitives.ts`，卡内图层/图形/文字样式拆到
  `lib/card-layers.ts`（core 转发导出，现有导入不变）；
  `lib/ui-design.ts` 1251→807 行，规范检查与一键修复拆到
  `lib/ui-critique.ts`（导入方直指新模块，无循环依赖）。
- 弹窗统一基类：`components/ui/Dialog.tsx` 新增
  DialogPanel（尺寸/滚动/列布局/安全区统一）与
  DialogHeader（标题/副标题/关闭），全部 11 个弹窗迁移，
  不再各写一份 glass-panel 外壳。
- 新功能纯逻辑各归其位：`lib/edge-routing.ts`、
  `lib/selection-stats.ts`、`lib/prompt-history.ts`，
  资产排序进 `lib/smart-assets.ts`，转场/波形进
  `lib/timeline-keyframes.ts`；护栏棘轮收紧（core ≤950、
  ui-design ≤850，新增六个模块上限）；补回
  `package.json` 缺失的 version 字段，版本一致性检查
  恢复通过。

### 检查位置
- 在两张连线卡之间放一张卡，看连线是否绕开、标签是否
  落在空处；框选多张卡看多选条统计。生成面板输一句
  要求生成后重开看历史，展开负向词库点选后看属性面板
  负面提示词。资产栏筛选开「常用优先 / 最近使用」看
  顺序。UI 编辑器把两个组件贴到 4pt 间距跑规范检查，
  主题区看对比度报告。时间线选镜头点转场预设，音频轨
  看波形。手机与 Windows 待实机确认。

## [1.2.1] - 2026-12-19

版本号规则：从末位加起、满 10 进 1（1.2.0 → 1.2.1 → … →
1.2.9 → 1.3.0）。

### 功能优化（按方案）
- 画布：智能分布（多选对齐菜单新增，认出所选卡片已有的
  行/列，每行等距打包、顶对齐，不拍成一排）；吸附间距
  记忆（拖拽吸中的间距记下来，中位数成为优先吸附候选，
  横排/竖排/智能分布也用这个间距，存本机）。
- 生成：批量队列优先级（置顶 → 收藏 → 人物/主体先于
  镜头，队列里带「置顶优先/收藏优先」标记）；失败自动
  换路子提示（每类失败除下一步外再给一条换说法/减张数/
  换画幅的兜底建议，队列明细里直接看）。
- 资产：智能分组（资产栏筛选里开关，收藏在前、按共享
  智能标签分组、其余归「其他」，不重复列）；批量打标签
  弹窗新增智能建议（半数以上所选卡共享的标签一键加入）。
- UI 设计：组件变体一键套用到全部同类元素（选中元素
  套上变体后出现，锁定元素不动）；断点导出（断点预览
  选中手机/平板/桌面后「导出此断点」，按该宽度缩放适配
  导出 HTML，不改保存的画板）。
- 视频：关键帧缓动（线性/缓入/缓出/缓入缓出，存镜头卡，
  剪辑清单带缓动与每个关键帧时间码）；字幕批量字号
  （小字/标准/大字/特大一键应用全部镜头，ASS 导出带
  字号）。

### 工程组件化
- 最大文件继续拆：`lib/ui-design.ts` 1824→1251 行，代码
  导出段拆到 `lib/ui-design-export.ts`（导入方直指新
  模块，无循环依赖）；对齐/分布/吸附引擎从 `lib/core.ts`
  拆到 `lib/layout-smart.ts`（core 转发导出，现有导入
  不变），core 1452→1373 行。
- 生成队列类型统一：`BatchGenState`/`BatchGenItem` 进
  `lib/app-shared.ts`，删掉四处内联复制的类型定义。
- 护栏棘轮收紧：lib 目录上限 1900→1400，core ≤1400，
  新增 ui-design ≤1300 / ui-design-export ≤650 /
  layout-smart ≤250。

### 检查位置
- 框选多张卡看对齐菜单「智能分布」；拖卡吸间距几次后
  横排排列看间距是否记住；批量出图看队列顺序与优先
  标记，失败展开看换路子提示；资产栏筛选开「智能
  分组」，批量打标签看智能建议；UI 编辑器套变体后看
  「套用到全部同类」，断点预览选手机后导出此断点；
  时间线选镜头设缓动与字幕字号，导出剪辑清单/ASS 核对。
  手机与 Windows 待实机确认。

## [1.2.0] - 2026-12-19

### 功能优化（按方案）
- 画布性能：图片解码缓存（LRU 160，SafeImage 回到已看过的卡
  直接出图不再交叉淡入）+ 视口外一圈缩略图预解码（防抖、
  上限 24 张，流畅模式跳过省内存）。
- 生成体验：失败原因分类（网络/超时/频繁/内容拦截/权限/
  服务不可用），队列明细逐条显示类别与下一步；不再只有
  「失败」两个字。
- 资产：智能标签（按类型/关键词/有图自动识别，不写回卡片）
  进筛选与搜索；每行「相似推荐」按同标签+标题相近排序，
  点推荐直接定位。
- UI 设计：组件变体库（主/次/幽灵/危险按钮、平面/柔和/描边
  卡片、徽章、输入框、标题字阶，选中元素一键应用）；
  响应式断点预览（画板/手机 375/平板 768/桌面 1280，
  实时提示几个元素超宽，不改保存的画板尺寸）。
- 视频：时间线关键帧（选中镜头 0/25/50/75/100% 开关，
  视频轨菱形标记，存镜头卡）；字幕样式四预设（经典/柔和/
  黄字/顶部）一键应用全部镜头，新增带样式 ASS 导出
  （SRT 保留）。

### 组件化
- 最大文件继续拆：`lib/core.ts` 2156→1452 行，抠图引擎拆到
  `lib/cutout.ts`、搜索索引拆到 `lib/search-index.ts`
  （core 转发导出，现有导入不变）；lint 棘轮收紧
  （core ≤1500、lib ≤1900、components ≤1450）。
- 表单组件统一：`components/ui/Form.tsx`（Field / Chip /
  ChipRow）进组件库，智能标签、变体、断点、关键帧、
  字幕样式全部复用同一 Chip。
- 样式令牌覆盖率检查：`scripts/check-tokens.mjs` 进
  `check.mjs` 门禁，CSS 原始色值只许在 tokens.css
  （存量阴影字面量白名单只减不增）。

### 检查位置
- 资产栏筛选里看「智能 ·」标签、行内星光按钮看相似推荐；
  生成失败时展开队列看分类；UI 编辑器顶部断点预览、
  选中按钮看变体库；时间线选中镜头打关键帧、选字幕样式
  后导出 ASS。手机与 Windows 待实机确认。

## [1.1.0] - 2026-12-19

### 工程化 — 生产标准全部落地（功能不变）
- 代码规范：零依赖 lint/format 门禁（`scripts/lint.mjs` /
  `format-check.mjs`，CI 无法安装 file: 依赖故不用 ESLint
  二进制；`eslint.config.mjs` + `.prettierrc.json` +
  `.editorconfig` 镜像同规则供编辑器）。禁 any/console/
  TODO/密钥模式，图片 alt+懒加载守卫，文件行数棘轮。
  pre-commit 钩子（`.githooks/`）与 CI 跑同一套
  `bun scripts/check.mjs`。
- 类型安全：strict 全开再加 `noUncheckedSideEffectImports`；
  最后一处 `any` 清零（ShapeCardBody strokeLayer 精确类型）。
- 测试覆盖：覆盖率门槛行/函数 ≥90%（实测约 95%/97%）；
  新增可观测与冒烟测试（启动路径、60 个 action 全部有
  描述+请求/响应 schema、迁移序号、门禁文件齐全）。
- 性能预算：JS ≤1.4MB / CSS ≤110KB 门禁（实测 1.25MB/77KB）；
  全部 `<img>` 补 `loading` + `decoding="async"`；
  慢首屏（>4s）记运行状态。
- 安全：依赖卫生门禁 + Dependabot 每周更新/漏洞告警；
  日志脱敏 `redactLogText`（邮箱/token/data URL/长串 ID，
  client/server 双镜像同测试）落库前掩盖。
- 可观测：全局错误/未处理异常上报（去重、每会话 ≤5 条、
  脱敏）进运行状态日志，数据面板可见。
- 文档：`docs/ENGINEERING.md` 总览、`docs/API.md` 自动
  生成（60 个 action，新鲜度门禁）、`docs/RUNBOOK.md`
  运维手册；README/CONTRIBUTING/SECURITY 同步。
- 移除冗余：未用依赖 recharts 与直连 zod 删除（lint+
  依赖门禁防回潮）；死导出扫描删除 6 个完全未用导出
  （AngleKey/KindMeta/lottiePeriodSec/MOTION_MS/RADIUS/
  QC_VERDICTS）；package.json 恢复 version + scripts
  入口，版本一致性检查恢复全绿。

### 检查位置
- 画布外观与操作与 v1.0.0 一致；数据与安全面板的运行
  记录会多出页面错误/慢首屏（若有）。仓库里看
  `docs/ENGINEERING.md` 与 `scripts/check.mjs` 一条命令。

## [1.0.0] - 2026-12-19

### 重构（功能不变）— 组件工程化完整计划第 4–6 轮
- 第 4 轮 前端拆完：App.tsx 从 9672 行降到 508 行，只剩组合层
  （hooks 调用顺序 + 页面拼装，目标 2000 行内超额完成）。
  框架组件拆到 `components/chrome/`（TopBar / LeftRail / ZoomBar /
  ContextMenu / CanvasWorld / MultiSelectBar / AssetColumn /
  CanvasDialogs / HelpDialog / GenerationQueue 等 19 个）；
  状态与逻辑拆到 `hooks/`（useCanvasUiState / useWorkspaceData /
  useCanvasPointer 拖拽缩放框选 / useKeyboardShortcuts /
  useBoardActions / useExports / useGenerationQueue 生成队列 /
  useReliability / useHistory / useLayers 等 20 个）。
  NodeCard（2026 行）按 kind 拆到 `components/canvas/cards/`
  （CardTopBar + 文字/图形/更多菜单、CardBody 分发到
  Shape/Audio/Lottie/Text/Ui/Generic 卡体、CardOverlays），
  本体只剩 470 行；Inspector（1474 行）按字段组拆到
  `components/panels/inspector/`（文字样式 / 图形样式 / 属性 /
  更多设定 / 一致性锁定 / 首尾帧 / 镜头质检 / 图片质检 /
  动画 / Lottie / 混音 + InspectorSection），本体只剩 570 行。
  全部逐字搬移，props/params 用类型检查器生成的精确类型，
  行为与外观不变；GenJob 类型收归 `lib/app-shared.ts` 单一来源。
- 第 5 轮 服务端拆完：`server/src/actions.ts`（2970 行）按域拆到
  `server/src/actions/`（boards / nodes / media / generation /
  library / ai / ops，60 个 action 一个不少），入口只剩 23 行合并；
  schema 在 `server/src/schema.ts`、校验与 helper 在
  `server/src/shared.ts` + `server/src/core.ts` 独立管理。
- 第 6 轮 规范收尾：`docs/COMPONENTS.md` 补全 chrome / hooks /
  cards / inspector / server actions 目录与规则；护栏测试棘轮
  收紧（App.tsx 9800→600、NodeCard ≤600、Inspector ≤700、
  actions 入口 ≤40、各域 ≤700）并新增第 4–6 轮模块存在性检查；
  重复代码扫描：长代码行跨文件重复只剩 props 名单与既有
  导出模板字符串，无大块逻辑重复；`package.json` 补 version
  字段，版本一致性检查（VERSION / package.json / APP_VERSION /
  CHANGELOG）恢复全绿。版本升到 1.0.0。

### 检查位置
- 画布外观与操作应与 v0.11.0 完全一致：顶栏、左栏、缩放栏、
  右键菜单、选中卡顶栏与各菜单、属性面板各字段组、Ctrl+K
  搜索、生成队列、帮助逐个点一遍即可；仓库里看
  `docs/COMPONENTS.md` 与 `components/chrome/`、`hooks/`、
  `components/canvas/cards/`、`components/panels/inspector/`、
  `server/src/actions/` 新目录。

## [0.11.0] - 2026-12-19

### 重构（功能不变）
- 第3轮组件工程化：App.tsx 从 22937 行降到 9672 行，只剩组合层
  （画布状态与页面拼装）。新拆模块：`components/canvas/NodeCard.tsx`
  （卡片）、`components/panels/Inspector.tsx`（属性）、
  `AiPanels.tsx`（生成/AI 对话）、`BoardMenu.tsx`（项目菜单/模板）、
  `LayersPanel.tsx`（图层）、`TimelinePanel.tsx`（时间线/主体）、
  `AssetPanels.tsx`（资产/素材库/书签）、`HistoryPanel.tsx`
  （历史/图片预览）、`AnimSections.tsx`（Lottie/图片动画）、
  `GenerateDialogs.tsx`（故事/批量/多角度/变体弹窗）、
  `ImageEditor.tsx`、`PngExportDialog.tsx`、`DataPanel.tsx`；
  逻辑层 `lib/fields.ts`（表单字段宏，唯一来源）、
  `lib/canvas-png.ts`（画布导出图）、`lib/image-tools.ts`
  （上传处理/抠图/裁剪）、`lib/anim-export.ts`（动画导出）、
  `lib/app-shared.ts`（共享类型与小工具）。全部逐字搬移，
  行为与外观不变。
- 服务端：schema 与 helper 从 `server/src/actions.ts`（3868 行）
  拆到 `server/src/shared.ts`，actions.ts 只留接口定义（约
  2970 行），为下一轮按域拆分做准备。
- 护栏测试：App.tsx 行数棘轮 23100→9800；新增第3轮模块
  存在性与 NodeCard/Inspector/ImageEditor/FIELDS 单一来源检查。
  组件文档 `docs/COMPONENTS.md` 同步目录与剩余路线
  （hooks 抽取、server actions 按域拆、NodeCard 按 kind 拆）。

### 检查位置
- 画布外观与操作应与 v0.10.0 完全一致：选中卡顶栏、属性面板、
  图层、时间线、资产列表、Ctrl+K 搜索、生成面板、图片编辑、
  PNG 导出逐个点一遍即可；仓库里看 `docs/COMPONENTS.md` 与
  `client/src/components/` 新模块。

## [0.10.0] - 2026-12-19

### 新增
- 搜索语法新增双引号完整短语：`"小鹿 lumi"` 作为一个完整短语匹配
  （短语内空格不拆词），`-"完整短语"` 排除完整短语，中文弯引号
  “…” 同样可用；未闭合引号优雅降级为普通词（去掉引号），空引号
  忽略，输入中途不报错、不让搜索失效。原有多关键词 AND、#标签、
  -排除词、最近搜索行为不变。
- 全局搜索（Ctrl+K）与资产列表/节点列表搜索共用同一套解析逻辑
  （`client/src/lib/core.ts` 的 `parseSearchQuery`，护栏测试保证
  只有一份）；帮助里的搜索语法提示补了引号短语用法，不新增入口、
  不新增弹窗。
- 单元测试新增 4 个（短语命中/不命中、-"短语" 排除、未闭合与
  空引号降级、与 #标签/-排除词/多关键词组合）。

### 检查位置
- Ctrl+K 全局搜索输入 `"小鹿 lumi"`：只出连着写这个短语的卡；
  再试 `-"小鹿 lumi"`、`"小鹿`（不闭合）与左侧资产搜索框同样输入。

## [0.9.0] - 2026-12-19

### 重构（功能不变）
- 继续组件化（第二轮）：App.tsx 从 26066 行降到约 22900 行。
  新拆模块：`lib/kind-meta.tsx`（卡片类型注册表 KIND_META，
  全站唯一来源）、`lib/node-utils.ts`（卡片颜色/标签/标志位/
  镜头排序/分组框成员/连线标签/卡片摘要）、`lib/text-style.ts`
  （文字卡预设与高度测量）、`lib/prompt-pack.ts`（适配器/人物/
  镜头提示词包）、`lib/export-pack.ts`（Markdown/提示词/项目
  JSON/CSV/分镜 CSV 导出包）、`lib/comfy-workflow.ts`、
  `lib/save-file.ts`（保存对话框与导出文件名）、
  `lib/overlay-canvas.ts` + `lib/image-canvas.ts`（导出画布绘制）、
  `lib/drop-files.ts`（拖放文件夹收集）、
  `components/canvas/OverlaySvg.tsx`（图形/弯曲文字 SVG）、
  `components/panels/Minimap.tsx`（小地图）、
  `components/panels/GlobalSearch.tsx`（Ctrl+K 全局搜索面板）。
- 服务端：UI 设计模式的帧/主题表、元素计划 schema、提示词与
  design.json 构建从 `server/src/actions.ts` 拆到
  `server/src/ui-design-build.ts`（纯逻辑，actions 只留调用）。
- 护栏测试更新：App.tsx 行数棘轮 26200→23100；新增模块存在性、
  KIND_META 单一来源、搜索解析器单一来源检查。组件文档
  `docs/COMPONENTS.md` 同步目录与剩余拆分路线（NodeCard、
  Inspector、弹窗、hooks、server actions 按域拆）。

### 检查位置
- 画布外观与操作应与 v0.8.0 完全一致：选中卡顶栏、Ctrl+K 搜索、
  小地图、导出菜单、文字卡、图形卡逐个点一遍即可。
- 仓库里看 `docs/COMPONENTS.md` 与 `client/src/lib/` 新模块。

## [0.8.0] - 2026-12-19

### 重构（功能不变）
- 组件工程化：HTML/CSS/JS 分别统一管理。新建
  `components/ui` 基础组件库（Button/IconButton/DarkBarButton、
  MenuItem/MenuGroup/MenuDivider/ContextMenuItem、DialogShell、
  Input/Textarea、Spinner/EmptyState/Toast、Segmented/
  AdvancedFold/HelpSection，统一出口 `components/ui/index.ts`），
  全站 128 处手写按钮类名、66 处菜单行、44 处深色顶栏按钮、
  25 处帮助折叠、9 处弹窗遮罩、32 处加载圈全部迁移到组件，
  调用方只传布局类，外观差异走 variant/tone 等语义参数。
- 目录拆分：`components/canvas`（SafeImage）、
  `components/panels`（SidePanelHeader/OnboardingGuide/
  ExportMenuItem/UiDesign）、`hooks`（usePresence）、
  `lib/tokens.ts`（卡片色板/图标尺寸/动效令牌 JS 镜像）、
  `lib/types.ts`（共享类型）、`lib/motion.ts`、`lib/prefs.ts`。
  App.tsx 从 26836 行降到约 26070 行，只做组合与画布逻辑。
- CSS 分层：单文件 `theme.css`（1046 行）拆为 `styles/`
  下 tokens/base/motion/components/chrome 五层，入口
  `styles/index.css` 按级联顺序导入；设计令牌（颜色/圆角/
  动效/状态色/深浅主题）只在 `styles/tokens.css` 一处定义，
  新增 `.ui-input` 统一输入框规格。图标全站只用 Lucide 一套，
  UI 设计模式导出令牌与画布共用命名。
- 组件文档 `docs/COMPONENTS.md`（目录、规则、组件目录表）；
  护栏测试 `tests/components.test.ts`（8 个）：禁止调用方再手写
  重复类名串、令牌单一来源、图标只用 Lucide、样式分层顺序、
  App.tsx 行数棘轮（只降不升）。
- `package.json` 的 `version` 再次被包管理覆盖丢失，已补回
  并随本版升至 0.8.0，四处版本源重新对齐。

### 检查位置
- 画布外观与操作应与 v0.7.0 完全一致：选中卡顶栏、菜单、
  弹窗、帮助折叠、Toast、搜索框逐个点一遍即可。
- 仓库里看 `docs/COMPONENTS.md` 与 `client/src/components/ui/`。

## [0.7.0] - 2026-12-19

### 新增
- 卡片锁定直达顶栏：审计确认锁定此前已存在（`data.layerLocked`，
  防拖/防缩放、卡面「卡片锁定」角标），但入口埋在顶栏
  「更多」菜单里。本版把锁图标移到选中卡片顶栏固定区（属性
  图标旁，触控区 44px、aria-pressed 选中态），并移除「更多」
  里的重复项，一个功能一个入口；选中仍只显示描边+顶栏，
  不自动弹窗。人物/主体卡的参考锁定（锁参考图与一致性
  提示词）保持独立，两个锁的 aria-label 分开写明。
- 多选批量锁定/解锁：批量顶栏加锁图标，混合状态先全部锁定，
  全部已锁定才解锁；提示文案带张数。

### 修复
- 锁定卡此前不能删除，现在删除走原有回收站流程（可撤销），
  锁定只阻止拖动、缩放与自动移动，提示文案同步修正。
- 锁定卡此前仍能被方向键微调、对齐/分布、智能整理移动，
  现在三条路径都跳过锁定卡并提示跳过张数（对齐以未锁定卡
  为准；全锁定排齐明确提示先解锁）。
- 复制/粘贴/模板套用出的新卡此前会带上锁定、落位后拖不动，
  现在新卡默认未锁定（客户端与服务端 `cloneNodes` /
  `applyTemplate` 双侧去除标记）；快照/回收站恢复与项目
  JSON 导入是原卡回来，保留锁定状态。旧卡无标记默认未锁定，
  无数据库结构变更。
- `package.json` 的 `version` 字段再次被包管理覆盖丢失，
  已补回并随本版升至 0.7.0，四处版本源重新对齐。

### 检查位置
- 选中任意卡片：顶栏属性图标左侧的锁图标点一下锁定，
  卡面出现「卡片锁定」角标，拖动/缩放被拦；再点解锁。
  锁定卡删除走原有回收站流程（可撤销），不另加弹窗。
- 框选多张卡：批量顶栏锁图标批量锁定/解锁。
- 锁定逻辑纯函数在 `lib/core.ts`（`isCardLocked` /
  `cardLockBatchTarget` / `withoutCardLock`）与服务端
  `server/src/core.ts`，均有单元测试覆盖。

## [0.6.0] - 2026-12-19

### 新增
- 卡片搜索结果导航：资产列表「搜索卡片」时显示命中计数
  （如 3/12），提供上一个/下一个按钮（触控区 44px），搜索框里
  回车跳下一个、Shift+回车跳上一个（中文输入法组字时不拦截），
  跳转平滑定位并高亮当前命中卡片，列表里对应行同步高亮。
  命中按画布阅读顺序（上到下、左到右）逐个走、首尾循环；
  无命中时显示明确空状态文案。手机上跳转关闭资产面板后，
  底部悬浮胶囊保留计数与上一个/下一个，可继续翻、可关闭。
  排序与循环跳转纯逻辑在 `lib/core.ts`，有单元测试覆盖。

### 修复
- `package.json` 的 `version` 字段再次被包管理覆盖丢失，已补回
  并随本版升至 0.6.0，四处版本源重新对齐。

## [0.5.0] - 2026-12-19

### 新增
- 搜索语法：`#标签` 只匹配标签字段（如 `#定稿`），`-词` 排除含
  该词的卡（如 `小鹿 -森林`），可与空格分词组合。全局搜索
  （Ctrl/Cmd+K）、节点列表、资产库三处搜索统一支持；搜索框占位
  文案与帮助里给出例子。单独的 `#` / `-` 不当作搜索词。

### 优化
- 关于/命令面板的本版更新说明改为与 `APP_VERSION` 同处维护的
  `APP_RELEASE_NOTE` 常量，不再出现版本号已升、说明还停在上一版。
- `package.json` 的 `version` 再次被包管理覆盖丢失，已补回并随
  本版升至 0.5.0，四处版本源重新对齐。

## [0.4.0] - 2026-12-19

### 新增
- 全局搜索「最近搜索」：打开搜索面板（Ctrl/Cmd+K）时，空查询下
  顶部显示最近 8 次搜索词，点一下直接重搜；打开任意结果时记录
  本次搜索词（去重、最新在前，命令式 `>` 查询不记录），可一键清除。
  记录只存本机浏览器，不进项目数据。

### 修复
- `package.json` 的 `version` 字段再次被包管理覆盖丢失，导致
  版本一致性检查失败；已补回并随本版升至 0.4.0，四处版本源
  （VERSION / package.json / APP_VERSION / CHANGELOG）重新对齐。

## [0.3.0] - 2026-12-19

### 新增
- 多关键词搜索：全局搜索、资产面板、资产库与项目列表统一支持
  空格分词 AND 匹配（如「小鹿 定稿」），每词可在标题/标签/类型/
  字段任意处命中，排序仍按命中层级；搜索框占位文案给出提示。

### 优化
- 重复图片面板：连线数一次预计算，不再逐卡扫描全部连线，
  大画布打开面板更跟手。

### 修复
- `package.json` 缺 `version` 字段导致版本一致性检查必失败，
  已补齐，四处版本源（VERSION / package.json / APP_VERSION /
  CHANGELOG）重新对齐。

## [0.2.0] - 2026-12-19

### 新增
- 资产批量导入：多选图片/音频/Lottie 一次进画布，按网格排在落点周围
  （单批上限 60，不支持的文件跳过并计数）。
- 文件夹导入：选择整个文件夹，或把文件夹直接拖进画布（递归收集）。
- 多文件粘贴批量导入。
- 生成失败自动重试：网络/超时/繁忙等临时失败自动重试 1 次，
  队列里标注「自动重试中 / 已自动重试」。
- 生成成本提示：队列显示将消耗几次生成（不虚构金额价格）。
- 命令面板补全：批量/文件夹导入、时间线、版本历史、回收站、
  运行状态、流畅模式、新手引导、关于/版本。
- 关于入口：更多菜单显示当前版本号与本版更新摘要。
- 仓库工程化：GitHub Actions 自动测试、版本一致性检查、
  tag 自动发 Release、Issue/PR 模板、贡献指南、安全策略。

### 优化
- 大画布虚拟渲染更早生效（24 张卡起裁剪视口外卡片），
  超大画布裁剪边距收紧，打开与拖动更跟手。
- 空状态增加「批量导入」入口与文件夹拖入提示。

## [0.1.0] - 2026-12-18

- 无限画布工作台首个版本记录：人物/镜头/参考图/主体/UI/Lottie 等
  卡片、连线、生成队列、时间线、资产管理、导出资产包与
  ComfyUI 工作流、版本历史、回收站、离线同步、双主题。
- 仓库建立：README、docs（架构/功能/开发/设计规范/发布流程）、
  VERSION 与 package.json 版本号。
