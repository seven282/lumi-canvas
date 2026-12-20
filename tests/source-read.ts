// Shared source reader for guardrail tests (review 163): one
// source reader for every guardrail test instead of a copy
// copy per test, keeping the lint ratchet honest.
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const root = join(import.meta.dir, "..");
export const read = (rel: string) => readFileSync(join(root, rel), "utf8");
