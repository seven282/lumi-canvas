// Asset-leak gate (v1.7.16): the public repo ships code only.
// User assets (boards, cards, images, videos) live in the
// Space database/blobs and must never enter the repository.
// This gate fails on database/blob/env files, media files
// outside the allowlist, and secret-shaped strings, in the
// file set that would be committed (git tracked + untracked
// unignored; locally, the tree minus runtime directories).
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** Media files allowed in the repo, by exact path. Empty on
 *  purpose: README ships badges only, no screenshots of user
 *  work. Adding one is a deliberate, reviewed act. */
export const MEDIA_ALLOWLIST = new Set(/** @type {string[]} */ ([]));

const MEDIA_EXT = new Set([
  "png", "jpg", "jpeg", "webp", "gif", "avif", "bmp", "ico",
  "mp4", "mov", "webm", "mp3", "wav", "ogg", "flac",
  "psd", "ai", "sketch", "fig",
]);

/** @type {[RegExp, string][]} */
const SECRET_PATTERNS = [
  [/\bsk-[A-Za-z0-9_-]{16,}/, "OpenAI-style secret key"],
  [/\bghp_[A-Za-z0-9]{20,}/, "GitHub personal access token"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/, "GitHub fine-grained token"],
  [/\bAKIA[0-9A-Z]{16}\b/, "AWS access key id"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "private key block"],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, "Slack token"],
  [/\bAIza[A-Za-z0-9_-]{30,}/, "Google API key"],
];

/** Pure scan over candidate repo files.
 *  @param {{ path: string, text: string | null }[]} files
 *  @returns {string[]} */
export function scanLeaks(files) {
  const problems = [];
  for (const { path, text } of files) {
    const base = path.split("/").pop() ?? path;
    if (/^app\.db($|-)/.test(base) || base.endsWith(".sqlite") ||
        base.endsWith(".sqlite3")) {
      problems.push(`${path}: 数据库文件不得进仓库（用户资产在 Space 数据库里）`);
    }
    if (path === "blobs" || path.startsWith("blobs/") ||
        path.includes("/blobs/")) {
      problems.push(`${path}: blobs/ 资产目录不得进仓库`);
    }
    if (/^\.env($|\.)/.test(base) && base !== ".env.example") {
      problems.push(`${path}: .env 密钥文件不得进仓库`);
    }
    const ext = base.includes(".")
      ? (base.split(".").pop() ?? "").toLowerCase() : "";
    if (MEDIA_EXT.has(ext) && !MEDIA_ALLOWLIST.has(path)) {
      problems.push(
        `${path}: 媒体文件不在白名单（用户资产不随仓库分发；确需配图先登记 MEDIA_ALLOWLIST）`,
      );
    }
    if (text) {
      for (const [pattern, label] of SECRET_PATTERNS) {
        if (pattern.test(text)) {
          problems.push(`${path}: 疑似密钥（${label}），不得进仓库`);
        }
      }
    }
  }
  return problems;
}

const RUNTIME_DIRS = new Set([
  ".git", "node_modules", "dist", "dist-cvm", ".space-build",
  ".space-build-cvm", ".space-build-cloudflare", ".harness",
  "audits", "blobs", ".bun-cache",
]);
const RUNTIME_FILES = new Set([
  "app.db", "app.db-shm", "app.db-wal", ".env", "icon.webp",
]);

/** @param {string} root @returns {string[]} */
function candidateFiles(root) {
  if (existsSync(join(root, ".git"))) {
    const out = execFileSync(
      "git",
      ["-C", root, "ls-files", "--cached", "--others",
        "--exclude-standard", "-z"],
      { encoding: "utf8" },
    );
    return out.split("\0").filter(Boolean);
  }
  /** @type {string[]} */ const files = [];
  /** @param {string} dir @param {string} prefix */
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!RUNTIME_DIRS.has(entry.name)) {
          walk(join(dir, entry.name), `${prefix}${entry.name}/`);
        }
      } else if (!RUNTIME_FILES.has(entry.name) &&
          !entry.name.includes("tsbuildinfo")) {
        files.push(`${prefix}${entry.name}`);
      }
    }
  };
  walk(root, "");
  return files;
}

function main() {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const paths = candidateFiles(root);
  const files = paths.map((path) => {
    let text = null;
    try {
      const full = join(root, path);
      if (statSync(full).size <= 2_000_000) {
        text = readFileSync(full, "utf8");
      }
    } catch { /* unreadable: path rules still apply */ }
    return { path, text };
  });
  const problems = scanLeaks(files);
  if (problems.length > 0) {
    console.error("资产防泄漏门禁未通过：");
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(
    `资产防泄漏门禁通过：${paths.length} 个仓库文件无数据库/blobs/.env/白名单外媒体/密钥样式`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
