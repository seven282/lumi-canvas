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
   或整库导出一份文件留档；备份表在确认无误的**下一条**迁移
   里再删除，不与破坏操作同批。
2. **附回滚 SQL**：迁移文件头部注释写明如何用备份表恢复
   （恢复语句本身不执行，只留档），以及预计影响行数。
3. **先在副本验证**：用生产库副本（或集成测试的临时库）跑
   完整迁移链 + `bun test tests`，再上线；禁止首次在真实库
   上试跑删数据语句。
4. **删行先计数**：`DELETE` 前在注释里记录预期删除条件与
   量级（如「仅删同板同卡对的重复边，保留最小 id」），与
   `0009` 的写法一致，但必须补第 1、2 条。

## 下一次表重建迁移待办（已登记，未执行）

当前 schema 无外键、无 CHECK，枚举只靠 TS 层约束；服务端已用
`assertBoardExists` 等写入校验兜底，但数据库层仍可落孤儿数据。
下一次因故重建表时，一并完成（不要为此单独冒险重建全库）：

- 给 `nodes/edges/snapshots/generations/view_bookmarks.board_id`
  加 `REFERENCES boards(id)`，`edges.from_id/to_id` 加
  `REFERENCES nodes(id)`，并确认运行时开启
  `PRAGMA foreign_keys = ON`（SQLite 默认关，不开等于没加）。
- 给 `kind` 等枚举列加 `CHECK` 约束，与 `schema.ts` 的 enum 对齐。
- 删除重复索引（写放大，无功能收益）：
  - `nodes_board_idx (board_id)` ⊂ `idx_nodes_board (board_id, z, id)`
  - `edges_board_idx (board_id)` ⊂ `idx_edges_board (board_id, id)`
  - `snapshots_board_idx` 与 `idx_snapshots_board` 完全重复
  - `generations_source_idx` 与 `idx_generations_source` 完全重复
  保留 `idx_*` 一套；删索引语句用 `DROP INDEX IF EXISTS`，
  并按上节留档（回滚即重建索引，无数据风险）。
- 重建流程按 SQLite 官方 12 步（关外键→建新表→拷数据→删旧表
  →改名→重建索引→`foreign_key_check`→开外键），全程一个事务，
  且先按破坏性迁移规范备份。

## 检查清单（提交迁移前）

- [ ] 文件序号与 `_journal.json` 连续、未改动任何旧迁移
- [ ] `schema.ts` 已同步
- [ ] 破坏性操作：备份表/导出 + 回滚 SQL 注释齐全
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
  WHERE NOT EXISTS (SELECT 1 FROM boards b WHERE b.id = v.board_id);
```

注意 `snapshots/generations/view_bookmarks` 在项目进回收站后
**故意**保留旧 `board_id` 以便恢复时重挂，`trash_items/
activity_log/ops_log.board_id` 也可指向已删项目——这些不是
孤儿，不要清理。确认审计结果后的人工清理（执行前按破坏性
迁移规范备份）：

```sql
-- DELETE FROM edges WHERE NOT EXISTS (SELECT 1 FROM nodes n
--   WHERE n.id = edges.from_id AND n.board_id = edges.board_id)
--   OR NOT EXISTS (SELECT 1 FROM nodes n
--   WHERE n.id = edges.to_id AND n.board_id = edges.board_id);
-- DELETE FROM nodes WHERE NOT EXISTS
--   (SELECT 1 FROM boards b WHERE b.id = nodes.board_id);
```

### FK/CHECK 表重建为何本轮不执行

1. 与回收站设计冲突：`snapshots/generations/view_bookmarks`
   的 `board_id`、`generations.source/result_node_id` 在删除后
   故意悬空待恢复重挂，直接加 `REFERENCES` 会让删项目失败；
   需先改数据模型（如可空 + `ON DELETE SET NULL` 并保存原
   board 标识），不是一条迁移能安全完成的。
2. 运行时是否开启 `PRAGMA foreign_keys = ON` 未确认，且迁移
   执行器是否包事务未知（事务内该 PRAGMA 为 no-op），表重建
   12 步无法保证按序生效。
3. 本轮已有并行迁移 `0010` 落地，再叠加全库重建风险过高。
   待数据模型调整 + 运行时 pragma 确认后，按上节待办执行；
   在此之前以 `assertBoardExists` + 上面的审计 SQL 兜底。
