// Shared migration runner for handler integration tests: one
// copy of the read-the-shipped-drizzle-chain logic instead of
// a per-file duplicate (keeps the source-assertion ratchet
// honest and the harness identical across suites).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

export function applyMigrations(sqlite: {
  exec: (sql: string) => void;
}): void {
  for (const file of readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    const sql = readFileSync(join(root, "drizzle", file), "utf8");
    for (const stmt of sql.split("--> statement-breakpoint")) {
      if (stmt.trim()) sqlite.exec(stmt);
    }
  }
}
