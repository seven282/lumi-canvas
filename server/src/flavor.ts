// Build flavor (v1.7.18, public edition): server twin of
// client/src/lib/flavor.ts. scripts/make-public.mjs flips both
// to true in the generated public tree. The public edition
// keeps BYOK config and sendToChat — each user fills in their
// own key (stored only in their own Space, masked, never
// echoed) and sends to their own chat — but drops the custom
// baseUrl: only preset vendors at fixed official addresses,
// enforced in provider-presets.ts on save/test/call. The
// original edition keeps custom baseUrl.
export const PUBLIC_BUILD = false;

/** Actions blocked in the public edition. Empty since
 *  v1.7.18: BYOK/sendToChat are restored with the preset
 *  official-address whitelist instead of being refused.
 *  Kept so viewer-guard and the gate have one list to check. */
export const PUBLIC_BLOCKED_ACTIONS = new Set<string>([]);
