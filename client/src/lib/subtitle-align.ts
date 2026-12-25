// Dialogue cue splitting for subtitle export.

/* ---- Subtitle alignment （智能字幕对齐） --- */

const CUE_MAX_CHARS = 16;

/** Split one dialogue line into readable cues: break on sentence punctuation first, then hard-wrap over-long runs,
 *  then merge stubs into their neighbour so no cue flashes by. */
export function splitDialogueCues(text: string): string[] {
  const clean = text.trim().replace(/\s+/g, " ");
  if (!clean) return [];
  const sentences =
    clean.match(/[^。！？!?；;…]+[。！？!?；;…]?/g)?.map((s) => s.trim()) ??
    [clean];
  const pieces: string[] = [];
  for (const sentence of sentences.filter(Boolean)) {
    if (sentence.length <= CUE_MAX_CHARS) {
      pieces.push(sentence);
      continue;
    }
    const clauses =
      sentence.match(/[^，、,]+[，、,]?/g)?.map((s) => s.trim()) ?? [sentence];
    let buffer = "";
    for (const clause of clauses.filter(Boolean)) {
      if (buffer && buffer.length + clause.length > CUE_MAX_CHARS) {
        pieces.push(buffer);
        buffer = clause;
      } else {
        buffer += clause;
      }
      while (buffer.length > CUE_MAX_CHARS * 1.5) {
        pieces.push(buffer.slice(0, CUE_MAX_CHARS));
        buffer = buffer.slice(CUE_MAX_CHARS);
      }
    }
    if (buffer) pieces.push(buffer);
  }
  const merged: string[] = [];
  for (const piece of pieces) {
    const last = merged[merged.length - 1];
    if (last && (piece.length <= 4 || last.length <= 4) &&
        last.length + piece.length <= CUE_MAX_CHARS + 4) {
      merged[merged.length - 1] = last + piece;
    } else {
      merged.push(piece);
    }
  }
  return merged;
}

