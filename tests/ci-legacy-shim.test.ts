// CI #216 regression (v1.6.49): the remote legacy workflows
// install no @types/react/@types/react-dom/csstype, so the
// full client+server typecheck runs against the in-repo
// shims (proven by the typecheck gate itself under the
// legacy install list), and the workflow guard recognises
// the legacy shape by exact fingerprint instead of failing
// (or silently passing) until the canonical workflows are
// pasted. These tests pin the fingerprint behaviour.
import { describe, expect, test } from "bun:test";
import {
  EXPECTED_PACKS,
  isLegacyWorkflow,
  LEGACY_PACKS,
  packSpecs,
} from "../scripts/workflow-shape.mjs";

const legacySample = [
  "steps:",
  "  - uses: actions/checkout@v4",
  "  - uses: oven-sh/setup-bun@v2",
  ...LEGACY_PACKS.map((spec) => `  npm pack ${spec} --silent`),
].join("\n");

describe("legacy workflow fingerprint", () => {
  test("exact legacy shape is recognised", () => {
    expect(isLegacyWorkflow(legacySample)).toBe(true);
  });

  test("canonical composite shape is not legacy", () => {
    const canonical = [
      "  - uses: actions/checkout@11d5960a326750d5838078e36cf38b85af677262",
      "  - uses: ./.github/actions/gate-deps",
    ].join("\n");
    expect(isLegacyWorkflow(canonical)).toBe(false);
  });

  test("any pack drift breaks the fingerprint", () => {
    const drifted = legacySample.replace(
      "npm pack react@19.2.5 --silent",
      "npm pack react@19.2.6 --silent",
    );
    expect(isLegacyWorkflow(drifted)).toBe(false);
    const extra = legacySample + "\n  npm pack @types/react@19.2.14 --silent";
    expect(isLegacyWorkflow(extra)).toBe(false);
    const missing = legacySample.replace(
      "  npm pack scheduler@0.27.0 --silent\n",
      "",
    );
    expect(isLegacyWorkflow(missing)).toBe(false);
  });

  test("action tag drift breaks the fingerprint", () => {
    expect(
      isLegacyWorkflow(
        legacySample.replace("actions/checkout@v4", "actions/checkout@v5"),
      ),
    ).toBe(false);
    expect(
      isLegacyWorkflow(
        legacySample + "\n  - uses: ./.github/actions/gate-deps",
      ),
    ).toBe(false);
  });

  test("legacy packs are the canonical set minus the type packages", () => {
    const missing = EXPECTED_PACKS.filter(
      (spec) => !LEGACY_PACKS.includes(spec),
    );
    expect(missing).toEqual([
      "@types/react-dom@19.2.3",
      "@types/react@19.2.14",
      "csstype@3.2.3",
    ]);
    expect(packSpecs(legacySample)).toEqual(LEGACY_PACKS);
    expect(LEGACY_PACKS.length).toBe(11);
    expect(EXPECTED_PACKS.length).toBe(14);
  });
});
