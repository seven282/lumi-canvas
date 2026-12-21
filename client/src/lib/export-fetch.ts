// Export image fetching (review11 split from useExports):
// bounded concurrency, identical URLs downloaded once,
// progress throttled to every 5. Results stay index-aligned
// with the input so naming/failure counts are unchanged.
export type FetchedImage = { bytes: Blob; contentType: string } | null;

export async function fetchExportImages(
  urls: readonly (string | null | undefined)[],
  onProgress: (done: number, total: number) => void,
): Promise<FetchedImage[]> {
  const fetched: FetchedImage[] = new Array(urls.length).fill(null);
  const byUrl = new Map<string, Promise<FetchedImage>>();
  const fetchOne = (url: string): Promise<FetchedImage> => {
    let hit = byUrl.get(url);
    if (!hit) {
      hit = (async () => {
        try {
          const res = await fetch(url);
          if (!res.ok) return null;
          return {
            bytes: await res.blob(),
            contentType: res.headers.get("content-type") ?? "",
          };
        } catch {
          return null;
        }
      })();
      byUrl.set(url, hit);
    }
    return hit;
  };
  let done = 0;
  let next = 0;
  const worker = async () => {
    while (next < urls.length) {
      const i = next++;
      const url = urls[i];
      // Empty URL must not fetch("") — that downloads the page
      // itself and would pack HTML as an image.
      fetched[i] = url ? await fetchOne(url) : null;
      done++;
      if (done % 5 === 0 || done === urls.length) onProgress(done, urls.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, urls.length) }, worker));
  return fetched;
}
