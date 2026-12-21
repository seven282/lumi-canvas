// Superseded by tests/copy-honesty-169.test.tsx (review11:
// behaviour assertions) + scripts/lint-copy.mjs (banned-phrase
// sweep). Kept as a stub so snapshot syncs overwrite the old
// source-string version instead of leaving it behind.
import { describe, expect, test } from "bun:test";

describe("copy honesty stub", () => {
  test("moved to behaviour test + lint gate", () => {
    expect(true).toBe(true);
  });
});
