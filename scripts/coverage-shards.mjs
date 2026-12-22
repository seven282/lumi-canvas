// Sharded coverage runs (v1.6.95): the full suite in one bun
// process OOM-kills on the 6GiB builder cell. Test files run
// in sequential shards; per-file DA hits union across shards
// (exact line coverage). bun lcov has no per-function hits,
// so FNH merges as max-per-file — a conservative lower bound
// on true function coverage, disclosed in the gate report.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SHARD_SIZE = 8;

/** @param {string} root */
export function runShardedCoverage(root) {
  const testFiles = readdirSync(join(root, "tests"))
    .filter((name) => /\.test\.tsx?$/.test(name))
    .sort()
    .map((name) => `tests/${name}`);
  const reported = new Map();
  for (let i = 0; i < testFiles.length; i += SHARD_SIZE) {
    const shard = testFiles.slice(i, i + SHARD_SIZE);
    const covDir = mkdtempSync(join(tmpdir(), "lumi-cov-"));
    try {
      const run = spawnSync(
        "bun",
        ["test", "--timeout=60000", "--coverage", "--coverage-reporter=lcov", `--coverage-dir=${covDir}`, ...shard],
        { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
      );
      process.stdout.write(`${run.stdout ?? ""}\n${run.stderr ?? ""}`);
      if (run.status !== 0) {
        console.error("测试未通过，覆盖率门槛不单独放行");
        process.exit(run.status ?? 1);
      }
      const lcov = readFileSync(join(covDir, "lcov.info"), "utf8");
      for (const rec of lcov.split("end_of_record")) {
        const sf = /^SF:(.+)$/m.exec(rec)?.[1]?.trim();
        if (!sf) continue;
        let row = reported.get(sf);
        if (!row) {
          row = { da: new Map(), fnf: 0, fnh: 0 };
          reported.set(sf, row);
        }
        for (const m of rec.matchAll(/^DA:(\d+),(\d+)/gm)) {
          const line = Number(m[1]);
          row.da.set(line, Math.max(row.da.get(line) ?? 0, Number(m[2])));
        }
        const num = (/** @type {string} */ k) =>
          Number(new RegExp(`^${k}:(\\d+)`, "m").exec(rec)?.[1] ?? 0);
        row.fnf = Math.max(row.fnf, num("FNF"));
        row.fnh = Math.max(row.fnh, num("FNH"));
      }
    } finally {
      rmSync(covDir, { recursive: true, force: true });
    }
  }
  for (const row of reported.values()) {
    row.lf = row.da.size;
    row.lh = [...row.da.values()].filter((hits) => hits > 0).length;
    delete row.da;
  }
  return { reported, testFileCount: testFiles.length };
}
