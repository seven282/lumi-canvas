// Shared workflow-shape facts (v1.6.49, CI #216): the
// canonical workflows use the gate-deps composite (14 packs,
// including @types/react/@types/react-dom/csstype) and pin
// third-party actions to full SHAs, but the remote repo
// still runs the legacy workflows with the inline 11-pack
// install list because the GitHub App cannot push
// .github/workflows/* — the owner pastes the new files by
// hand (docs/WORKFLOWS.md). Until that paste lands, CI must
// still run green on the legacy shape without pretending
// it is canonical: check-workflows recognises the legacy
// shape by exact fingerprint (pack list + action tags),
// enforces the safety subset, prints a loud warning, and
// restores full strictness automatically once the canonical
// workflows are pasted. Locally the canonical files are the
// source of truth and are always checked strictly.
/** @param {string} text */
export const packSpecs = (text) =>
  [...text.matchAll(/npm pack (\S+) --silent/g)].map((m) => m[1]).sort();

// Canonical gate-deps composite pack set (pinned).
export const EXPECTED_PACKS = [
  "@tanstack/query-core@5.100.10", "@tanstack/react-query@5.100.10",
  "@types/bun@1.4.2", "@types/node@26.6.5",
  "@types/react-dom@19.2.3", "@types/react@19.2.14",
  "bun-types@1.4.2", "csstype@3.2.3",
  "drizzle-orm@0.45.2", "lucide-react@0.469.0", "react-dom@19.2.5",
  "react@19.2.5", "scheduler@0.27.0", "typescript@5.6.3",
];

// Legacy inline install list still live in the remote
// ci.yml/release.yml (v1.6.37 shape): runtime packages only,
// no @types/react/@types/react-dom/csstype, so typecheck
// runs against the in-repo shims (scripts/*-type-shim.d.ts).
export const LEGACY_PACKS = [
  "@tanstack/query-core@5.100.10", "@tanstack/react-query@5.100.10",
  "@types/bun@1.4.2", "@types/node@26.6.5",
  "bun-types@1.4.2",
  "drizzle-orm@0.45.2", "lucide-react@0.469.0", "react-dom@19.2.5",
  "react@19.2.5", "scheduler@0.27.0", "typescript@5.6.3",
];

// Exact legacy fingerprint: any drift (different packs,
// different action tags, partial composite adoption) is not
// legacy and must pass the canonical strict checks instead.
/** @param {string} text */
export function isLegacyWorkflow(text) {
  return (
    JSON.stringify(packSpecs(text)) === JSON.stringify(LEGACY_PACKS) &&
    text.includes("uses: actions/checkout@v4") &&
    text.includes("uses: oven-sh/setup-bun@v2") &&
    !text.includes("uses: ./.github/actions/gate-deps")
  );
}
