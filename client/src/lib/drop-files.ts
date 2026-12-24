// Dropped-file collection (folder drops walk directory entries).

/** Files from a drop, walking dropped folders recursively when the browser exposes directory entries
 *  (webkitGetAsEntry). Falls back to the flat files list; depth/size bounded so a huge tree cannot hang the tab.
 *  Hidden files are skipped. */
export async function collectDroppedFiles(dt: DataTransfer): Promise<File[]> {
  const items = Array.from(dt.items ?? []).filter((it) => it.kind === "file");
  const entries = items
    .map((it) => (typeof it.webkitGetAsEntry === "function" ? it.webkitGetAsEntry() : null))
    .filter((e): e is FileSystemEntry => e != null);
  if (entries.length === 0 || !entries.some((e) => e.isDirectory)) {
    return Array.from(dt.files ?? []);
  }
  const out: File[] = [];
  const walk = async (entry: FileSystemEntry, depth: number): Promise<void> => {
    if (out.length >= 400 || depth > 6) return;
    if (entry.isFile) {
      const file = await new Promise<File | null>((resolve) =>
        (entry as FileSystemFileEntry).file(resolve, () => resolve(null)),
      );
      if (file && !file.name.startsWith(".")) out.push(file);
      return;
    }
    if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      for (;;) {
        if (out.length >= 400) break;
        const batch = await new Promise<FileSystemEntry[]>((resolve) =>
          reader.readEntries(resolve, () => resolve([])),
        );
        if (batch.length === 0 || out.length >= 400) break;
        for (const child of batch) {
          if (out.length >= 400) break;
          await walk(child, depth + 1);
        }
      }
    }
  };
  for (const entry of entries) {
    if (out.length >= 400) break;
    await walk(entry, 0);
  }
  return out;
}
