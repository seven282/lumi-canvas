// Migration backup-table gate (review item 38; retention
// window added in the rollback-window round): destructive
// migrations copy affected tables to *_bak_YYYYMMDD first
//   next-migration drops are rejected. Historical pair
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const dir = join(root, "drizzle");
const files = readdirSync(dir)
  .filter((name) => /^\d+.*\.sql$/.test(name))
  .sort();
const created = new Map(); // bak table -> migration index
const dropped = new Map(); // bak table -> first drop index
const GRANDFATHERED = new Set(["0011_fk_check_table_rebuild.sql"]);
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
    if (!dropped.has(m[1])) dropped.set(m[1], index);
  }
});

const problems = [];
const pending = [];
for (const [table, index] of created) {
  const dropIndex = dropped.get(table);
  if (dropIndex !== undefined) {
    if (dropIndex < index + 2 && !GRANDFATHERED.has(files[index] ?? "")) {
      problems.push(
        `${table} 在 ${files[index]} 建、${files[dropIndex]} 就 DROP：备份表至少保留一个完整迁移周期（跨版本升级链里未经验证即删=回滚窗口为零），删备份放到再下一条迁移`,
      );
    }
    continue;
  }
  if (index < files.length - 2) {
    problems.push(
      `${table} 在 ${files[index]} 建的备份表，已有两条更新迁移（最新 ${files[files.length - 1]}）仍未 DROP：副本验证 + foreign_key_check 后删除备份表`,
    );
  } else {
    pending.push(table);
  }
}
files.forEach((file, index) => {
  if (index <= files.indexOf("0012_board_rev_and_drop_bak_tables.sql")) return;
  const sql = readFileSync(join(dir, file), "utf8");
  const body = sql.replace(/--[^\n]*/g, ""); // #389: data rewrites count too
  const destructive = /DROP\s+(TABLE|COLUMN)|ALTER\s+TABLE\s+\w+\s+DROP/i.test(body) ||
    (!/^001[67]_/.test(file) && /\bUPDATE\s+\w+\s+SET\b|\bDELETE\s+FROM\b|CREATE\s+TRIGGER/i.test(body));
  if (destructive && !/回滚|rollback/i.test(sql)) {
    problems.push(
      `${file} 是破坏性迁移但文件头无回滚 SQL 注释（docs/MIGRATIONS.md 破坏性迁移规范第 2 条）`,
    );
  }
});

// #548 (post-0021): destructive migrations declare affected
// rows/PKs; invalid JSON goes to quarantine, never silently
// '{}'; dropping a bak table declares its retention window
// was verified. Historical files predate the rule.
files.forEach((file, index) => {
  if (index <= files.indexOf("0021_drop_bak_tables.sql")) return;
  const sql = readFileSync(join(dir, file), "utf8");
  const body = sql.replace(/--[^\n]*/g, "");
  if (/DROP\s+(TABLE|COLUMN)|DELETE\s+FROM|UPDATE\s+\w+\s+SET/i.test(body) &&
      !/影响行数|主键|affected/i.test(sql))
    problems.push(`${file} 破坏性迁移未声明预计影响行数/主键清单（docs/MIGRATIONS.md #548）`);
  if (/json_valid/i.test(body) && /'\{\}'/.test(body) && !/quarantine/i.test(body))
    problems.push(`${file} 非法 JSON 直接清零为 {}：先隔离到 quarantine 表（#548）`);
  if (/DROP\s+TABLE[^;]*_bak_/i.test(body) && !/保留窗口|retention/i.test(sql))
    problems.push(`${file} 删 bak 表未声明保留窗口已验证（#548）`);
});
if (problems.length > 0) {
  console.error(`迁移备份表门禁未通过（${problems.length} 处）：`);
  for (const p of problems) console.error("  " + p);
  process.exit(1);
}
console.log(
  pending.length > 0
    ? `迁移备份表门禁通过：${pending.length} 张 *_bak_* 备份表在保留期内（${pending.join("、")}），保留满一个迁移周期后须删`
    : "迁移备份表门禁通过：无未删除的 *_bak_* 备份表，保留期/回滚注释规则合规",
);
