// Export image fetching:
import { PUBLIC_BUILD } from "./flavor";

/** Public-edition fetch allowlist (v1.7.17): the public build
 *  may only read its own blobs/assets (blob:, data:, same-origin
 *  relative paths). Any absolute external URL is refused, so a
 *  shared/imported board cannot make a visitor's browser call
 *  arbitrary hosts. The original edition is unchanged. */
export function publicFetchAllowed(url: string): boolean {
  if (!PUBLIC_BUILD) return true;
  const u = url.trim();
  return u.startsWith("blob:") || u.startsWith("data:") ||
    (u.startsWith("/") && !u.startsWith("//")) ||
    u.startsWith("./") || u.startsWith("../");
}
type FetchedImage = { bytes: Blob; contentType: string } | null;

/** Review #424: the one client fetch entry. An empty URL must never reach fetch("") — that downloads the page
 *  itself and callers then pack HTML as an image/video. */
export function fetchRequired(
  url: string | null | undefined,
  init?: RequestInit,
): Promise<Response> {
  if (!url || !url.trim()) {
    return Promise.reject(new Error("资源地址为空，已暂停读取。"));
  }
  if (!publicFetchAllowed(url)) {
    return Promise.reject(new Error("公开版只读取画布自己的资源，已暂停外部地址。"));
  }
  return fetch(url, init);
}

/** One export asset at a time (#494 streaming): caller packs and
 *  releases each blob before fetching the next; failures are null. */
export async function fetchExportBlob(
  url: string | null | undefined,
): Promise<FetchedImage> {
  if (!url) return null;
  try {
    const res = await fetchRequired(url);
    if (!res.ok) return null;
    return { bytes: await res.blob(), contentType: res.headers.get("content-type") ?? "" };
  } catch {
    return null;
  }
}

/** #534 progress notices throttled to 250ms / 5% steps (was one
 *  showNotice + render per asset). First and final always emit. */
export function makeThrottledProgress(
  showNotice: (msg: string) => void,
  label: string,
  total: number,
): (done: number) => void {
  let lastAt = 0;
  let lastPct = -1;
  return (done: number) => {
    const pct = total > 0 ? Math.floor((done / total) * 100) : 100;
    const now = Date.now();
    if (done < total && now - lastAt < 250 && pct - lastPct < 5) return;
    lastAt = now;
    lastPct = pct;
    showNotice(`正在打包${label} ${done}/${total}…`);
  };
}
