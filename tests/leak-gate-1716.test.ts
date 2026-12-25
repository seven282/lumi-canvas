// v1.7.16 asset-leak gate: repo ships code only — no user
// database/blobs/env, no media outside the allowlist, no
// secret-shaped strings.
import { describe, expect, test } from "bun:test";
import { scanLeaks } from "../scripts/check-leak.mjs";

const f = (path: string, text: string | null = "") => ({ path, text });

describe("资产防泄漏门禁 scanLeaks", () => {
  test("干净仓库通过", () => {
    expect(scanLeaks([
      f("client/src/App.tsx", "export const x = 1;"),
      f("README.md", "badges only"),
      f(".env.example", "KEY="),
      f("docs/API.md", "87 actions"),
    ])).toEqual([]);
  });
  test("数据库/blobs/.env 被拦", () => {
    const problems = scanLeaks([
      f("app.db"), f("app.db-wal"), f("backup.sqlite3"),
      f("blobs/nodes/1/x.webp"), f(".env"), f(".env.local"),
    ]);
    expect(problems.length).toBe(7); // blobs 内媒体双重命中
  });
  test("白名单外媒体被拦", () => {
    const problems = scanLeaks([
      f("docs/screenshot.png"), f("assets/deer.webp"),
      f("promo.mp4"), f("voice.wav"),
    ]);
    expect(problems.length).toBe(4);
    expect(problems[0]).toContain("白名单");
  });
  test("密钥样式被拦，普通文案不误报", () => {
    const problems = scanLeaks([
      f("a.ts", "const k = 'sk-" + "a".repeat(24) + "';"),
      f("b.ts", "ghp_" + "b".repeat(30)),
      f("c.ts", "-----BEGIN RSA " + "PRIVATE KEY-----"),
      f("d.ts", "risk-aware design, task-force, disk-cache"),
    ]);
    expect(problems.length).toBe(3);
  });
});
