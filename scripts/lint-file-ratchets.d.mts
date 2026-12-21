// Types for lint-file-ratchets.mjs (gate self-tests, #521).
export declare const RATCHETS: [string, number][];
export declare const DIR_CAPS: [string, number][];
export declare function validateRatchets(
  root: string,
  fail: (f: string, l: number, r: string, d: string) => void,
): void;
