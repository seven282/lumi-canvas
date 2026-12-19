// Version consistency: VERSION, package.json, APP_VERSION in
// client/src/lib/core.ts, the newest CHANGELOG heading and the
// README version badge must agree, so every release syncs the
// GitHub README too. Run in CI and before tagging a release.
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const version = read("VERSION").trim();
const pkg = JSON.parse(read("package.json"));
const core = read("client/src/lib/core.ts");
const changelog = read("CHANGELOG.md");

const appVersion = core.match(/APP_VERSION = "([^"]+)"/)?.[1];
const changelogVersion = changelog.match(/^## \[([^\]]+)\]/m)?.[1];
const readmeVersion = read("README.md").match(
  /badge\/version-(\d+\.\d+\.\d+)-/,
)?.[1];

const found = {
  VERSION: version,
  // package.json is rewritten by the Space runtime on build and
  // may carry no version locally; when present it must match.
  ...(pkg.version ? { "package.json": pkg.version } : {}),
  APP_VERSION: appVersion,
  "CHANGELOG 最新条目": changelogVersion,
  "README 版本徽章": readmeVersion,
};
const mismatched = Object.entries(found).filter(([, v]) => v !== version);
if (!/^\d+\.\d+\.\d+$/.test(version) || mismatched.length > 0) {
  console.error("版本不一致：", found);
  process.exit(1);
}
console.log(`版本一致：v${version}`);
