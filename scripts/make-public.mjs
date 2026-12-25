// Generate the public-edition tree (v1.7.18): copy this source
// tree to a target directory and flip PUBLIC_BUILD to true
// (client + server flavor). The public edition keeps BYOK
// config and sendToChat — each user fills in their own key,
// stored only in their own Space, masked and never echoed,
// and sends to their own chat — but drops the custom
// baseUrl: only preset vendors at fixed official addresses,
// enforced server-side in provider-presets.ts. No modules are
// stubbed or excluded; the original tree is never modified.
// Usage:
//   bun scripts/make-public.mjs <target-dir>
// Then create the public Space from that tree and share it; it
// opens on an empty canvas. See docs/PUBLIC.md.
import {
  cpSync, mkdirSync, readFileSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const target = process.argv[2];
if (!target) {
  console.error("用法：bun scripts/make-public.mjs <目标目录>");
  process.exit(1);
}
const SKIP = new Set([
  ".git", "node_modules", "dist", "dist-cvm", ".space-build",
  ".space-build-cvm", ".space-build-cloudflare", ".harness",
  "audits", "blobs", "app.db", "app.db-shm", "app.db-wal",
  "icon.webp",
]);
mkdirSync(target, { recursive: true });
cpSync(root, target, {
  recursive: true,
  filter: (src) => !SKIP.has(src.split("/").pop() ?? ""),
});

// Flip the flavor switches; everything else is identical.
for (const rel of ["client/src/lib/flavor.ts", "server/src/flavor.ts"]) {
  const file = join(target, rel);
  const text = readFileSync(file, "utf8");
  if (!text.includes("PUBLIC_BUILD = false"))
    throw new Error(`${rel}: 找不到 PUBLIC_BUILD = false，拒绝生成`);
  writeFileSync(file, text.replace("PUBLIC_BUILD = false",
    "PUBLIC_BUILD = true"));
}
console.log(
  `公开版已生成到 ${target}：PUBLIC_BUILD=true，BYOK 保留` +
  `（预设厂商官方固定地址、无自定义 baseUrl），原版树未改动。`,
);
