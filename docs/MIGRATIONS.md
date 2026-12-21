# 数据库迁移策略（forward-only）

定版于代码审查修复轮（清单 10）。适用范围：`drizzle/*.sql` +
`drizzle/meta/_journal.json` + `server/src/schema.ts` 三者必须同批提交。

## 基本原则

- **只进不退（forward-only）**：已执行的迁移永不修改、永不删除、
  永不重排。写错了就新增一条修正迁移，不回改历史文件——线上库的
  `_journal` 已记录执行过哪几条，改文件只会让新装与存量库分叉。
- **序号连续**：文件名前缀 `NNNN_` 严格递增（冒烟测试守卫），
  `_journal.json` 同步追加条目（`idx` 递增、`when` 大于上一条）。
- **优先加法**：新表、新列（带 `DEFAULT`）、新索引是安全迁移，
  可直接上线（如 `0010_snapshot_payload_hash`：加两列 + 一次
  `UPDATE` 回填长度，哈希列留空由服务端惰性回填）。
- `schema.ts` 与迁移必须描述同一结构；只改一边视为未完成。

## 破坏性迁移规范

以下操作属于破坏性迁移：`DROP TABLE/COLUMN`、删行去重/清理、
改列类型、表重建（SQLite 改约束的唯一方式）、删索引（仅性能
影响，但仍按本节留档）。

历史教训：`0002` 直接 `DROP` 脚手架表、`0009` 先 `DELETE`
去重与孤儿边再建唯一索引，均无备份、无回滚说明。数据当时可
丢弃，但流程不可复制。以后破坏性迁移必须：

1. **执行前备份**：受影响表先复制到 `*_bak_YYYYMMDD` 表
   （`CREATE TABLE nodes_bak_20261220 AS SELECT * FROM nodes;`），
   或整库导出一份文件留档；备份表**至少保留一个完整的
   已发布迁移周期**再删（建备份在迁移 N，删备份最早在
   N+2）：跨版本升级的用户迁移链连续执行，下一条就删
   等于未经验证即删、回滚窗口为零（0011 建、0012 删
   是本规则前的历史，已应用不可改，门禁按名豁免）。
   同批发布禁止同时含建备份与删备份。保留期与删除期限
   （两条更新迁移后仍未删即红）由
   `scripts/check-migrations.mjs` 双向守门。升级前提示
   用户整库导出一份文件留档（备份提醒已有此入口）。
2. **附回滚 SQL**：迁移文件头部注释写明如何用备份表恢复
   （恢复语句本身不执行，只留档），以及预计影响行数。
3. **先在副本验证**：用生产库副本（或集成测试的临时库）跑
   完整迁移链 + `bun test tests`，再上线；禁止首次在真实库
   上试跑删数据语句。
4. **删行先计数**：`DELETE` 前在注释里记录预期删除条件与
   量级（如「仅删同板同卡对的重复边，保留最小 id」），与
   `0009` 的写法一致，但必须补第 1、2 条。

## FK/CHECK 表重建（已执行：0011，v1.6.32）

原待办已于 2026-12-20 执行（迁移 `0011_fk_check_table_rebuild`，
用户明确要求执行，不再等下一次重建）。数据模型先行调整，
解决了此前登记的回收站冲突：

- `nodes.board_id` / `edges.board_id` →
  `REFERENCES boards(id) ON DELETE CASCADE`（删项目本就显式
  删卡删边，级联是兜底）。
- `edges` 复合 FK `(from_id, board_id)` / `(to_id, board_id)`
  → `nodes(id, board_id) ON DELETE CASCADE`（`nodes` 加
  `UNIQUE(id, board_id)`），同板端点由数据库强制；另加
  `CHECK (from_id <> to_id)`。
- `snapshots/generations/view_bookmarks.board_id` 改可空
  `REFERENCES boards(id) ON DELETE SET NULL`，新增
  `detached_board_id`（无 FK）保存已删项目 id：删项目时
  action 在同一 batch 显式 detach（`board_id=NULL` +
  `detached_board_id=旧 id`），回收站恢复按
  `detached_board_id` 重挂并清标记，彻底删除按它清理。
  存量悬空行在迁移里同样转 detached，不丢数据。
- 历史引用不加 FK（设计如此）：`trash_items/activity_log/
  ops_log.board_id`、`generations.source/result_node_id`
  （卡可删、恢复后换新 id，FK SET NULL 还会在撤销/重做
  删卡重插时抹掉生成历史归属——实测延迟 FK 也不豁免）。
- 枚举 CHECK 与 `schema.ts` 对齐：`nodes/card_templates.kind`、
  `snapshots.kind`、`generations.orientation`、
  `trash_items.kind`、`ops_log.kind`。存量非法值迁移时归一
  到安全默认，原值在备份表。
- 重复索引随旧表删除不重建：`nodes_board_idx`、
  `edges_board_idx`、`snapshots_board_idx`、
  `generations_source_idx`；保留 `idx_*` 一套，另加
  `idx_*_detached` 三个。
- 按破坏性迁移规范：8 张重建表先复制到
  `*_bak_20261220`，**下一条迁移确认无误后删除备份表**
  （0012 已删）；回滚 SQL 与预计删除条件写在迁移文件头。
  期限由 `scripts/check-migrations.mjs` 守门（已并入
  `check.mjs`）：备份表建后只要出现更新的迁移而未
  DROP，门禁直接红，不靠人记。
  仅删孤儿行（无主卡、跨板/悬空/自环边），`sqlite_sequence`
  高水位跨重建保留，id 不复用。
- 重建顺序对 `PRAGMA foreign_keys` 开/关都安全（旧表无 FK、
  新表只引用 `boards` 与已重建的 `nodes`、拷贝前清孤儿），
  不依赖迁移执行器是否包事务。CHECK 恒强制；FK 强制取决于
  运行时连接 pragma——已实测运行时开启
  （`getHealth.foreignKeys=true`，2026-12-20 沙箱副本验证，
  迁移后 `foreign_key_check` 为空、存量数据无孤儿被删）。
  action 代码仍显式维护同一不变量（detach/显式删边删卡），
  pragma 若关行为也不变。集成测试已开启 FK 强制跑全部
  action 路径（`tests/integration.test.ts`），专项覆盖见
  `tests/fk-rebuild-1632.test.ts`。


## 后续破坏性迁移补充规范（审查 #548，0019 教训）

0019 把非法 JSON 静默改 `{}`、原值只在 `*_bak_20261221`，
0021 删 bak 后不可恢复。此为已落地历史，不回改；此后
破坏性迁移（0022 起，`scripts/check-migrations.mjs` 守门）
必须：

1. **先报告再动手**：文件头注释写明预计受影响行数与
   主键清单（或可复现的只读审计 SQL + 量级），执行后
   在迁移报告/ops 里留实际行数；无报告不许删/改数据。
2. **非法 JSON 隔离不清零**：`json_valid` 为假的行原样
   复制到 `<表>_quarantine_YYYYMMDD` 隔离表（含主键与
   原始值），主表才可归一；禁止直接 `CASE WHEN
   json_valid(...) THEN ... ELSE '{}' END` 静默清零。
3. **bak 最短保留窗口**：备份表至少保留一个完整已发布
   迁移周期（建于 N、删最早 N+2，门禁已守），且删 bak
   的迁移文件头必须声明保留窗口已验证（副本验证 +
   `foreign_key_check` + 受影响行数核对完成）；含
   api_key 等敏感列的 bak 须排除该列或加密后再备份，
   不得整表复制明文密钥（#515）。
4. **验证清单**：副本跑完整迁移链 → 行数/主键核对 →
   `foreign_key_check` 为空 → 集成测试全绿 → 才删 bak。

## 检查清单（提交迁移前）

- [ ] 文件序号与 `_journal.json` 连续、未改动任何旧迁移
- [ ] `schema.ts` 已同步
- [ ] 破坏性操作：备份表/导出 + 回滚 SQL + 受影响行数/主键清单齐全；非法 JSON 进 quarantine 表不清零；删 bak 已声明保留窗口验证
- [ ] 集成测试（真 DB 跑完整迁移链）通过

## 孤儿数据审计与清理（清单 6，未自动执行）

服务端写路径已统一 `assertBoardExists`（createNode / createEdge /
cloneNodes / insertNodeOnEdge / applyTemplate / insertFromLibrary /
applySubjectAsset / createBookmark / createSnapshot /
replaceBoardState / placeGeneration / sendToChat / deleteNodes
带 boardId 时校验同板）。存量孤儿用下面只读 SQL 审计（不删数据）：

```sql
SELECT 'nodes' AS tbl, COUNT(*) AS orphans FROM nodes n
  WHERE NOT EXISTS (SELECT 1 FROM boards b WHERE b.id = n.board_id)
UNION ALL SELECT 'edges', COUNT(*) FROM edges e
  WHERE NOT EXISTS (SELECT 1 FROM boards b WHERE b.id = e.board_id)
     OR NOT EXISTS (SELECT 1 FROM nodes n WHERE n.id = e.from_id AND n.board_id = e.board_id)
     OR NOT EXISTS (SELECT 1 FROM nodes n WHERE n.id = e.to_id AND n.board_id = e.board_id)
UNION ALL SELECT 'view_bookmarks', COUNT(*) FROM view_bookmarks v
  WHERE v.board_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM boards b WHERE b.id = v.board_id);
```

注意 `snapshots/generations/view_bookmarks` 在项目进回收站后
`board_id` 为 NULL、`detached_board_id` 保存旧项目 id 以便恢复
时重挂（v1.6.32 起）；`trash_items/activity_log/ops_log.board_id`
也可指向已删项目——这些不是孤儿，不要清理。确认审计结果后的人工清理（执行前按破坏性
迁移规范备份）：

```sql
-- DELETE FROM edges WHERE NOT EXISTS (SELECT 1 FROM nodes n
--   WHERE n.id = edges.from_id AND n.board_id = edges.board_id)
--   OR NOT EXISTS (SELECT 1 FROM nodes n
--   WHERE n.id = edges.to_id AND n.board_id = edges.board_id);
-- DELETE FROM nodes WHERE NOT EXISTS
--   (SELECT 1 FROM boards b WHERE b.id = nodes.board_id);
```

- 0016（ai_models 名称唯一）：重名模型静默改名去重，无备份表、不可逆；改名后可在模型设置里改回（审查 #389 记录）。
- 0018（ai_models 去重安全网，审查 #436）：0016 的 `name (id)` 改名可能与既有同名二次撞名；0018 用双 id 后缀 + NOT EXISTS 守卫再去重一遍并 `CREATE UNIQUE INDEX IF NOT EXISTS`，存量库无重名时为 no-op。
- 0017（search_text 触发器）：新增列+触发器维护搜索投影，删触发器/列即回滚。
- 0019（审查14 #465/#467/#469/#470）：activity_log 加 actor_role/actor_kind；edges 加 (board_id,from_id)/(board_id,to_id) 索引；删 idx_nodes_search_text（B-tree 帮不了 LIKE %词%，列与触发器保留，FTS5 trigram 另行评估）；nodes/card_templates/snapshots/trash_items/ai_models 表重建加几何/JSON/计数/provider CHECK（存量先钳制归一、原样进 *_bak_20261221，0021 起删备份）；boards.rev>=0 用触发器强制（重建 boards 会级联子表 FK，故不重建）。回滚 SQL 见迁移文件头。
