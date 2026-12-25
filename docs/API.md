# API 文档（自动生成）

> 本文件由 `bun scripts/gen-api-docs.mjs` 从
> `server/src/actions/*.ts` 的 defineAction 描述生成，不要手改。
> 每个 action 的请求/响应 schema 以源码为准（Zod 校验在服务端
> 边界执行）；客户端经 `client/src/api.ts` 类型化调用。

共 87 个 action，按域拆分：

## 项目与版本（`server/src/actions/boards.ts`）

| Action | 说明 |
| --- | --- |
| `getWorkspace` | 列出所有项目画布；还没有项目时自动建一个空项目。 |
| `createBoard` | 新建一个项目画布。 |
| `renameBoard` | 给项目画布改名。 |
| `deleteBoard` | 删除一个项目画布；整项目先进回收站，可恢复，彻底删除才清图片。 |
| `getBoard` | 读取一个画布的全部卡片与连线。 |
| `replaceBoardState` | 把画布恢复成一份完整状态（撤销/重做用，保留卡片 id 与图片）。 |
| `importBoard` | 导入导出的项目 JSON，新建一个项目画布并恢复卡片与连线（图片不随 JSON 导入，需按资产包重新上传）。 |

## 视口切片（`server/src/actions/boards-viewport.ts`）

| Action | 说明 |
| --- | --- |
| `getBoardViewport` | 按世界坐标范围分页读取画布一角的卡片与连线（平移增量同步用；整板读取仍走 getBoard）。 |

## 版本快照（`server/src/actions/boards-snapshots.ts`）

| Action | 说明 |
| --- | --- |
| `listSnapshots` | 列出一个项目的版本快照（自动/手动），新到旧。 |
| `getSnapshotPreview` | 读取某个版本快照的预览（卡片清单、缩略图、内容哈希），用于恢复前与当前画布或另一版本对比，不改变画布。 |
| `createSnapshot` | 给当前画布存一个版本快照；自动快照会去重并按间隔节流。 |
| `restoreSnapshot` | 把画布恢复到某个版本快照；恢复前会自动备份当前状态。 |
| `deleteSnapshot` | 删除一个版本快照。 |

## 卡片（`server/src/actions/nodes.ts`）

| Action | 说明 |
| --- | --- |
| `createNode` | 在画布上新建一张卡片（文字/图形/音频/主体/UI 设计/人物/参考图/提示词/镜头/便签/IP-Adapter/InstantID）。 |
| `updateNode` | 更新卡片的位置、大小、标题、颜色或字段内容。 |
| `duplicateNode` | 复制一张卡片（图片引用同一份，不重复占空间）。 |
| `deleteNode` | 删除一张卡片和它身上的连线；卡片先进回收站，可恢复。 |
| `batchUpdateNodes` | 批量更新多张卡片的位置/大小/层级/字段/颜色标记（框选拖动、对齐、图层排序、颜色标记、尺寸批量调整）。 |
| `deleteNodes` | 批量删除多张卡片和它们身上的连线；先进回收站，可恢复。 |

## 卡片连线（`server/src/actions/nodes-edges.ts`）

| Action | 说明 |
| --- | --- |
| `createEdge` | 在两张卡片之间连一条线（例如人物 → 镜头）。 |
| `deleteEdge` | 删除一条连线。 |
| `updateEdgeLabel` | 修改一条连线的标签文字（说明引用关系）。 |

## 节点分离与连线改指向（`server/src/actions/nodes-flow.ts`）

| Action | 说明 |
| --- | --- |
| `retargetEdge` | Retarget a link to another card (tap the link, pick a new target; direction stays type-checked). |
| `separatePromptNodes` | Node-separation migration for one board: extract embedded prompts into prompt cards, auto-link prompt/subject to shots and clips to the final; idempotent, returns node/edge counts before and after. |
| `separateAllPromptNodes` | Node-separation migration for every board at once (stock projects); idempotent, returns summed node/edge counts before and after. |

## 卡片复制与连线插入（`server/src/actions/nodes-clone.ts`）

| Action | 说明 |
| --- | --- |
| `cloneNodes` | 把一组卡片（含组内连线和图片引用）复制到画布上，带偏移落位（复制粘贴/批量复制）。 |
| `insertNodeOnEdge` | 在一条连线中间插入新卡片：建卡、删旧线、连两条新线一次完成，不会留下断线。 |

## 图片与媒体（`server/src/actions/media.ts`）

| Action | 说明 |
| --- | --- |
| `uploadImage` | 把用户上传的图片存为卡片的参考图。 |
| `importNodeVideo` | Restore a backed-up real video onto a shot card (ZIP import, magic-byte checked). |
| `setNodeThumbnail` | 给 AI 生成图补一张客户端生成的缩略图（原图仍是生成图）。 |
| `uploadAudio` | 把用户上传的音频存到音频卡上（配音/音效/配乐），带时长与波形峰值。 |
| `uploadLottie` | 把用户上传的 Lottie JSON 动画存到 Lottie 卡上，校验格式并记录帧率/时长/图层数。 |
| `clearImage` | 移除卡片上的参考图（不删其他卡片共用的图片）。 |

## AI 生成（`server/src/actions/generation.ts`）

| Action | 说明 |
| --- | --- |
| `generateImage` | 按提示词 AI 生成一张人物参考图，存到卡片上。 |
| `generateFromCard` | 从人物/镜头/参考图/提示词卡直接 AI 生成一张新图，结果自动落回画布成新卡并记入生成历史。 |
| `listGenerations` | 列出一张卡的 AI 生成历史（新到旧），可对比挑选（分页，含总数）。 |
| `listBoardGenerations` | List board-wide generation history (cross-card, newest first) for locate/restore. |
| `generationStats` | 生成成本统计：按生成次数汇总今天/近7天/近30天、方向、近14天趋势与项目排行（不估算金额）。 |

## 生成结果落卡（`server/src/actions/generation-place.ts`）

| Action | 说明 |
| --- | --- |
| `placeGeneration` | Place a generation-history image back on the canvas as a card. |
| `applyGeneration` | 把生成历史里的一张图设为某张卡的参考图。 |
| `deleteGeneration` | 删除一条生成历史记录（画布上的卡片不受影响）。 |
| `generateVariant` | 同一张卡多版本生成：只生成一张候选图记入生成历史，不落卡，供九宫格挑选后再放回画布或设为参考图。 |

## 素材库与模板（`server/src/actions/library.ts`）

| Action | 说明 |
| --- | --- |
| `listTemplates` | 列出保存的卡片模板，可跨项目复用（分页，含总数）。 |
| `saveTemplate` | 把一张卡存为模板，之后在任何项目里一键复用（含图片引用）。 |
| `applyTemplate` | 把卡片模板放到当前画布上成一张新卡。 |
| `deleteTemplate` | 删除一个卡片模板（已放上画布的卡不受影响）。 |
| `createBoardFromTemplate` | 用项目模板新建项目：短剧项目 / IP 表情包 / 人物 IP / UI 应用 / 产品视觉 / 音乐 MV，预置卡片结构与连线。 |
| `listLibrary` | 跨项目资产库：列出所有项目里的人物/参考图/提示词/镜头等资产，可按分类和关键词找，拖入或放入当前画布复用（可按 kind 过滤，分页含总数）。 |
| `insertFromLibrary` | 把资产库里的一张卡复制到当前画布（图片引用同一份），原项目里的卡不受影响。 |

## AI 助手（`server/src/actions/ai.ts`）

| Action | 说明 |
| --- | --- |
| `aiAssist` | AI 助手进画布：选中卡片改提示词、想台词、拆镜头或直接提问，结果返回草稿供用户写回卡片。 |
| `createProjectFromStory` | 一句话建项目：输入剧情梗概，AI 自动生成人物卡和分镜镜头卡并排好、连好线，新建一个项目。 |
| `expandPrompt` | 把人物卡的中文设定扩写成可直接用于视频/图像生成的英文提示词与负面提示词，返回草稿供用户修改。 |
| `translatePrompt` | 提示词翻译：把生成提示词在中/英/日/韩之间互译，保留构图、光线、风格等生成术语的准确对应，返回译文草稿供用户替换或复制。 |
| `reversePrompt` | 提示词反推：看一张卡片的图片，反推出可复现同款画面的英文提示词、中文说明、负面提示词和风格标签，返回草稿供用户复制、存为提示词卡或写回本卡。 |
| `aiRenameCards` | AI 批量重命名：按每张卡已写的内容给所选卡片起简短好认的名字，返回预览清单供用户确认后应用，不直接改名。 |

## UI 设计 AI（`server/src/actions/ai-ui.ts`）

| Action | 说明 |
| --- | --- |
| `generateUiDesign` | AI 一句话生成 UI 界面设计稿（默认 iOS 规范 + 去 AI 味：大标题/语义色/安全区/标签栏/字阶，禁紫蓝渐变、emoji 图标、三等分功能卡和虚荣指标，参考 Apple 健康/微信/支付宝/Linear 的真实布局；手机/平板/桌面尺寸、主题令牌），返回 design JSON 供客户端落成 UI 设计卡。 |
| `reviseUiDesign` | AI 改稿：按一句话要求修改选中 UI 设计卡的界面（保留未提及部分），返回新 design JSON 供客户端写回卡片。 |
| `critiqueUiDesign` | AI 品评 UI 设计卡：按 iOS HIG（层级/安全区/字阶/对比度/点击区）+ 去 AI 味（紫蓝配色/emoji 图标/三等分卡/虚荣指标/徽章堆砌）给出 3-6 条可执行建议（不直接改稿）。 |
| `sendToChat` | 画布「与 AI 对话」输入框发送：选中的图片作为引用和用户的话一起发到主对话，Muse 在对话里收到卡片名和原图位置直接改图，改好的新图放回画布新卡；没引用图片时就是一句普通对话。 |

## 书签视角（`server/src/actions/bookmarks.ts`）

| Action | 说明 |
| --- | --- |
| `listBookmarks` | 列出这个项目保存的书签视角（常用区域一键跳回）。 |
| `createBookmark` | 把当前画布视角存为书签，之后一键跳回这块区域。 |
| `renameBookmark` | 给已保存的书签视角改名（画布书签命名，v1.2.4）。 |
| `deleteBookmark` | 删除一个书签视角。 |

## 主体资产包（`server/src/actions/subject-assets.ts`）

| Action | 说明 |
| --- | --- |
| `saveSubjectAsset` | 把主体卡整包存入主体资产库：主图 + 最多 3 张辅助参考图 + 音色 + @名，跨项目一键放入。 |
| `listSubjectAssets` | 列出主体资产库里的整包主体（主图 + 辅助图数 + 音色 + @名），可跨项目放入画布（分页，含总数）。 |
| `applySubjectAsset` | 把主体资产包放入当前画布：主体卡 + 辅助参考图卡一起落位并连线挂好。 |

## 运行状态与健康检查（`server/src/actions/ops.ts`）

| Action | 说明 |
| --- | --- |
| `listActivity` | 列出操作记录（谁改了什么），可只看当前项目或全部，新到旧。 |
| `logClientActivity` | 把客户端发生的操作（导出、自动备份、批量生成等）记入操作记录。 |
| `getSyncStatus` | 查询项目同步状态：服务端更新时间、卡片数，供客户端显示已同步/冲突提示。 |
| `reportOps` | 客户端上报一条错误/慢操作记录到运行状态日志（不含卡片内容）。 |
| `listOps` | 列出运行状态：限流、保存冲突、错误与慢操作记录（新到旧，可按 kind 过滤分页，计数为全表 SQL 统计）。 |
| `getHealth` | 健康检查：数据库可达、项目/卡片计数、外键强制状态、服务端时间。 |

## 回收站（`server/src/actions/ops-trash.ts`）

| Action | 说明 |
| --- | --- |
| `listTrash` | 列出回收站里的已删除卡片与项目，新到旧，可恢复或彻底删除。 |
| `restoreTrash` | 从回收站恢复卡片或整个项目：图片与连线一起回来，卡片回到原项目（原项目不在了就新建一个）。 |
| `purgeTrash` | 彻底删除回收站里的一项，图片一并清理，无法再恢复。 |
| `emptyTrash` | 清空回收站（单次最多 200 项，remaining>0 时再调用续跑），全部彻底删除，无法再恢复。 |

## 自有 AI 模型（BYOK）（`server/src/actions/ai-models.ts`）

| Action | 说明 |
| --- | --- |
| `listAiModels` | 列出已配置的自有 AI 模型（BYOK）：名称、厂商、接口地址、模型名与掩码 Key 提示，不返回 Key 本身。 |
| `saveAiModel` | 保存一个自有 AI 模型配置（填自己的 Key，只存自己空间的服务端、遮蔽显示不回显，作者看不到；公开版只支持预设厂商官方固定地址，原版可自定义 OpenAI 兼容地址）；编辑时 Key 留空表示不改，带 version 做并发冲突校验。 |
| `deleteAiModel` | 删除一个自有 AI 模型配置，连同服务端保存的 Key 一起删掉。 |
| `clearAiModelKeys` | 一键清空全部自有 AI 模型的 Key（配置保留，Key 抹掉）；Key 明文存服务端数据库，怀疑泄露时用它全部作废。 |
| `testAiModel` | 测试自有 AI 模型连接：用填好的地址/模型名/Key（或已保存配置）发一条最小请求，返回是否连通与耗时。 |

## 批量导入卡片（`server/src/actions/import-cards.ts`）

| Action | 说明 |
| --- | --- |
| `importCards` | 把一批卡片（可带图片/音频）导入画布：新卡整行加到现有内容上方不遮挡；带 matchTitle 的更新已有卡（位置不动），同一 importKey 重跑不重复建卡；可借图、挂首尾帧、连线到主体/镜头。 |

## 图生视频（BYOK）（`server/src/actions/video-gen.ts`）

| Action | 说明 |
| --- | --- |
| `startShotVideo` | 用所有者自己的视频模型（BYOK：可灵/Seedance/Vidu/通义万相/海螺/Veo/自定义）为单个镜头启动图生视频：请求带首帧图、主体参考图（定妆图）、提示词、负面词与时长，返回任务 ID 供轮询。 |
| `pollShotVideo` | 轮询单个镜头的图生视频任务；成功时把成片下载进画布存储并记到镜头卡上（卡面播放优先用它），失败只影响这一镜，可单独重出。 |

## 成片回填（`server/src/actions/video-final.ts`）

| Action | 说明 |
| --- | --- |
| `attachFinalFilm` | 把已生成验收的成片（MP4）回填画布：成片卡挂完整视频可在卡面播放；只有真正挂上逐镜片段（或已有片段）的镜头才标注已生成验收，无片段镜头不标；manifest 逐镜读回 genVideoKey/genVideoUrl/时长供核验。同一 importKey 重跑不重复建卡。 |
| `getShotVideoUrl` | 取镜头卡已生成的视频地址（图生视频成片），没有则返回空；卡面播放用它优先于图片动画。 |

## 双语词表（`server/src/actions/i18n.ts`）

| Action | 说明 |
| --- | --- |
| `getGlossary` | Fetch the English UI glossary, loaded once when switching to English. |
