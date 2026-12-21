// #501 single source for card kinds: schema CHECK, action enum
// and client import validation all derive from this list.
export const NODE_KINDS = [
  "text", "character", "image", "prompt", "shot", "note",
  "ipadapter", "instantid", "frame", "comment", "shape",
  "audio", "subject", "ui", "lottie",
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];
