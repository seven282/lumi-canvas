// Build flavor (v1.7.17, public edition): server twin of
// client/src/lib/flavor.ts. scripts/make-public.mjs flips both
// to true in the generated public tree and excludes the
// secret-handling modules there; the guard in viewer-guard.ts
// refuses BYOK/sendToChat actions whenever this is true, so a
// public deployment cannot accept or spend a visitor's key
// even if a stale client calls the action directly.
export const PUBLIC_BUILD = false;

/** Actions that exist only in the original edition: BYOK model
 *  config (key entry, custom baseUrl, key spend) and
 *  sendToChat (spawns the owner's agent). The public edition
 *  copies prompt text instead and has no key surface at all. */
export const PUBLIC_BLOCKED_ACTIONS = new Set([
  "listAiModels", "saveAiModel", "deleteAiModel",
  "clearAiModelKeys", "testAiModel", "sendToChat",
]);
