// Zero-dependency format gate (v1.1.0): the mechanical parts of
// formatting that must never drift — LF line endings, no trailing
// whitespace, no tab indentation, final newline, double-quoted
// import specifiers (measured zero single-quote imports when
// this landed; .prettierrc singleQuote:false enforced for the
// one place a regex can check without false positives).
// Remaining style (semicolons/width/trailing commas) is
// documented in .prettierrc.json + .editorconfig for editors;
// this gate is what CI/pre-commit runs because CI cannot
// install Prettier (file: dependencies). The blind spot is
// stated in docs/ENGINEERING.md, not hidden.
// `bun scripts/format-check.mjs --fix` repairs trailing whitespace
// and missing final newlines in place.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const fix = process.argv.includes("--fix");

/** @param {string} dir @returns {string[]} */ function walk(dir) {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) {
      if (["node_modules", "dist", "dist-cvm"].includes(e.name)) return [];
      return walk(rel);
    }
    return [rel];
  });
}

const files = [
  ...walk("client/src"),
  ...walk("server/src"),
  ...walk("tests"),
  ...walk("scripts"),
  ...walk("docs"),
].filter((f) => /\.(ts|tsx|css|mjs|md|json)$/.test(f));

const problems = [];
let fixed = 0;
for (const file of files) {
  const path = join(root, file);
  const original = readFileSync(path, "utf8");
  let text = original;
  if (/\r\n/.test(text)) problems.push(`${file}: CRLF 换行，应为 LF`);
  const lines = text.split("\n");
  lines.forEach((line, i) => {
    if (/[ \t]+$/.test(line)) problems.push(`${file}:${i + 1}: 行尾空白`);
    if (/^\t/.test(line)) problems.push(`${file}:${i + 1}: Tab 缩进，应为 2 空格`);
  });
  if (text.length > 0 && !text.endsWith("\n")) {
    problems.push(`${file}: 缺文件末尾换行`);
  }
  if (/\.(ts|tsx|mjs)$/.test(file)) {
    lines.forEach((line, i) => {
      if (/\bfrom\s+'/.test(line) || /^\s*import\s+'/.test(line)) {
        problems.push(`${file}:${i + 1}: import 用单引号，应为双引号（.prettierrc singleQuote:false）`);
      }
      if (/;;\s*$/.test(line) && !/for\s*\(/.test(line)) {
        problems.push(`${file}:${i + 1}: 行尾双分号`);
      }
    });
  }
  if (fix) {
    text = text
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.replace(/[ \t]+$/, ""))
      .join("\n");
    if (text.length > 0 && !text.endsWith("\n")) text += "\n";
    if (text !== original) {
      writeFileSync(path, text);
      fixed += 1;
    }
  }
}

if (fix) {
  console.log(`format --fix：修复 ${fixed} 个文件`);
  process.exit(0);
}
if (problems.length > 0) {
  console.error(`format 未通过（${problems.length} 处），跑 bun scripts/format-check.mjs --fix 修复：`);
  for (const p of problems.slice(0, 40)) console.error("  " + p);
  process.exit(1);
}
console.log(`format 通过：${files.length} 个文件`);
