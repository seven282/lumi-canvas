// Card lock flag helpers (split from lib/core.ts, review
// #350 v1.6.54).

/* ---- Card lock （卡片锁定，防误拖定稿资产） -------------------------
 * The lock flag lives in the card's existing JSON data
 * (data.layerLocked === "1"); old cards without the field are
 * unlocked. Distinct from data.locked, which locks a character /
 * subject card's reference image + consistency prompt. */

export function isCardLocked(data: Record<string, string>): boolean {
  return data.layerLocked === "1";
}

/** Target state for a batch lock toggle: any unlocked card in the
 *  set (mixed or all-unlocked) locks everything first; only an
 *  all-locked set unlocks. Null for an empty set (no-op). */
export function cardLockBatchTarget(
  datas: readonly Record<string, string>[],
): boolean | null {
  if (datas.length === 0) return null;
  return datas.some((d) => !isCardLocked(d));
}

/** Copy of card data without the lock flag: a duplicated / pasted /
 *  template-applied card starts unlocked so it can be placed
 *  freely; the original keeps its lock. Other fields untouched. */
export function withoutCardLock(
  data: Record<string, string>,
): Record<string, string> {
  if (!("layerLocked" in data)) return data;
  const next = { ...data };
  delete next.layerLocked;
  return next;
}
