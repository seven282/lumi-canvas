// Paged list fetching (fix 276): several list actions page on
// the server (limit/offset + total) but the client only ever
// asked for the first page, so items past the default page size
// were silently unreachable. fetchAllPages walks every page for
// lists that must be complete (projects, snapshots); panels
// that render rows use nextPageLimit to grow their page on
// demand (the LibraryPanel pattern) with an explicit
// shown/total count.

export interface Page<T> {
  items: T[];
  total: number;
}

/** Fetch every page (pageSize per request, server cap 500) and
 *  return the merged list. Stops on a short/empty page even if
 *  total disagrees, so a shrinking list cannot loop forever. */
export async function fetchAllPages<T>(
  fetchPage: (limit: number, offset: number) => Promise<Page<T>>,
  pageSize = 500,
): Promise<Page<T>> {
  const items: T[] = [];
  let total = 0;
  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchPage(pageSize, offset);
    total = page.total;
    items.push(...page.items);
    if (page.items.length < pageSize || items.length >= total) break;
  }
  return { items, total: Math.max(total, items.length) };
}

/** Next page-limit for a 加载更多 panel: grow by one page,
 *  never past the server's 500 cap or the known total. */
export function nextPageLimit(
  current: number,
  total: number,
  pageSize: number,
): number {
  return Math.min(500, Math.max(current, Math.min(total, current + pageSize)));
}
