// Types for lint-graph.mjs (gate self-tests, #522).
export declare function checkImportCycles(ctx: {
  srcFiles: string[];
  readSrc: (f: string) => string;
  fail: (f: string, l: number, r: string, d: string) => void;
  ratchet: (r: string, n: number, cap: number, d: string) => void;
}): void;
