// Migration backup-table gate (review item 38): destructive
// migrations copy affected tables to *_bak_YYYYMMDD first
// (docs/MIGRATIONS.md) and the NEXT migration must drop the
// backups once the rebuild is verified. Nothing enforced the
// deadline: trash purge / snapshot prune never touch *_bak_*
// tables, so a forgotten backup doubles the DB and makes
// "permanent delete" untrue. Static scan only (no app.db):
// a *_bak_* table created in migration N must be dropped by
// some migration after N; while N is still the latest
// migration it is a warning, once a later migration exists
// without the DROP the gate fails.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const dir = join(root, "drizzle");
const files = readdirSync(dir)
  .filter((name) => /^\d+.*\.sql$/.test(name))
  .sort();

const created = new Map(); // bak table -> migration index
const dropped = new Set();
files.forEach((file, index) => {
  const sql = readFileSync(join(dir, file), "utf8")
    .replace(/--[^\n]*/g, "");
  for (const m of sql.matchAll(
    /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["'`]?(\w+_bak_\w+)["'`]?/gi,
  )) {
    if (!created.has(m[1])) created.set(m[1], index);
  }
  for (const m of sql.matchAll(
    /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?["'`]?(\w+_bak_\w+)["'`]?/gi,
  )) {
    dropped.add(m[1]);
  }
});

const problems = [];
const pending = [];
for (const [table, index] of created) {
  if (dropped.has(table)) continue;
  if (index < files.length - 1) {
    problems.push(
      `${table} 在 ${files[index]} 建的备份表，已有更新迁移（最新 ${files[files.length - 1]}）仍未 DROP：下一条迁移先副本验证 + foreign_key_check 后删除备份表`,
    );
  } else {
    pending.push(table);
  }
}

if (problems.length > 0) {
  console.error(`迁移备份表门禁未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(
  pending.length > 0
    ? `迁移备份表门禁通过：${pending.length} 张 *_bak_* 备份表待下一条迁移删除（${pending.join("、")}），逾期未删将红`
    : "迁移备份表门禁通过：无未删除的 *_bak_* 备份表",
);
