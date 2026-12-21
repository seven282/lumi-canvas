// Upload media sniffing + Lottie sanitising (split from
// server core, review #349 v1.6.54): magic bytes decide, the
// declared MIME never does. Pure, security-tested.

/** Strict base64 decode: invalid input returns null instead of
 *  throwing a raw atob DOMException at the user. */
export function decodeBase64Strict(input: string): Uint8Array | null {
  const compact = input.replace(/\s+/g, "");
  if (compact.length === 0 || compact.length % 4 !== 0) return null;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(compact)) return null;
  try {
    return Uint8Array.from(atob(compact), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

function startsWith(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  return sig.every((b, i) => bytes[offset + i] === b);
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/** Magic-byte image sniffing: the declared MIME type is never
 *  trusted on its own (a renamed HTML/SVG must not be stored and
 *  later served as an "image"). Returns the real MIME or null. */
export function sniffImageMime(bytes: Uint8Array): string | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (asciiAt(bytes, 0, "GIF87a") || asciiAt(bytes, 0, "GIF89a"))
    return "image/gif";
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP"))
    return "image/webp";
  return null;
}

export const IMAGE_MIMES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
// Shared upload error copy (v1.6.56): one definition for
// uploadImage and importCards instead of repeated literals.
export const IMAGE_MIME_ERROR = "只支持 PNG、JPEG、WebP 或 GIF 图片。";
export const IMAGE_SIZE_ERROR = "图片太大了，请选 12MB 以内的图片。";
export const IMAGE_DATA_ERROR = "图片数据损坏，或格式和扩展名对不上。";

/** Magic-byte audio sniffing for the formats the client accepts.
 *  Returns a canonical MIME (stored as the blob content type, so
 *  a client-supplied string never reaches the response headers). */
export function sniffAudioMime(bytes: Uint8Array): string | null {
  if (asciiAt(bytes, 0, "ID3")) return "audio/mpeg";
  // MP3 frame sync / ADTS AAC share the 0xFFEx sync; layer bits split them.
  if (bytes.length >= 2 && bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0) {
    const layer = ((bytes[1] ?? 0) >> 1) & 0x03;
    return layer === 0 ? "audio/aac" : "audio/mpeg";
  }
  if (asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WAVE")) return "audio/wav";
  if (asciiAt(bytes, 0, "OggS")) return "audio/ogg";
  if (asciiAt(bytes, 0, "fLaC")) return "audio/flac";
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) return "audio/webm";
  // ISO-BMFF (m4a / mp4 audio): ftyp box with an audio-ish brand.
  if (asciiAt(bytes, 4, "ftyp")) {
    const brand = String.fromCharCode(
      bytes[8] ?? 0, bytes[9] ?? 0, bytes[10] ?? 0, bytes[11] ?? 0,
    );
    if (/^(M4A |M4B |M4P |isom|iso2|mp41|mp42|avc1|dash|3gp)/.test(brand))
      return "audio/mp4";
  }
  return null;
}

/** Declared audio MIME -> canonical family it must sniff as. */
const AUDIO_DECLARED: Record<string, string> = {
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/ogg": "audio/ogg",
  "audio/flac": "audio/flac",
  "audio/x-flac": "audio/flac",
  "audio/mp4": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/aac": "audio/aac",
  "audio/x-aac": "audio/aac",
  "audio/webm": "audio/webm",
  "audio/3gpp": "audio/mp4",
};

export function audioFamilyOf(declaredMime: string): string | null {
  return AUDIO_DECLARED[declaredMime.trim().toLowerCase()] ?? null;
}

/** Strip Lottie expressions + external asset refs (review 133):
 *  lottie-web EVALUATES the string `x` expression field in the
 *  page context, so an uploaded animation was stored XSS for
 *  whoever opened the board; external asset URLs also phone
 *  home. Expressions are deleted (the keyframed `k` values stay,
 *  so the animation still plays), external assets lose their
 *  u/p reference (embedded data: assets keep working), and the
 *  counts are reported so upload can tell the user. Keyframe
 *  tangent `x` ARRAYS are untouched. Mirrored — keep in sync. */
export function sanitizeLottie(value: unknown): {
  data: unknown; expressions: number; externalAssets: number;
} {
  let expressions = 0, externalAssets = 0, nodes = 0;
  // Fix 264: past depth/node budget, drop subtree (never raw).
  const walk = (v: unknown, depth: number): unknown => {
    if (v == null || typeof v !== "object") return v;
    if (depth > 64 || ++nodes > 200_000) return null;
    if (Array.isArray(v)) return v.map((item) => walk(item, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "x" && typeof val === "string") { expressions++; continue; }
      out[k] = walk(val, depth + 1);
    }
    return out;
  };
  const data = walk(value, 0) as Record<string, unknown> | null;
  if (data && Array.isArray(data.assets)) {
    for (const asset of data.assets as Record<string, unknown>[]) {
      if (!asset || typeof asset !== "object") continue;
      const p = typeof asset.p === "string" ? asset.p : "";
      const u = typeof asset.u === "string" ? asset.u : "";
      const embedded = p.startsWith("data:");
      if ((u || p) && !embedded) {
        // External file/URL reference: never fetch it at play time.
        externalAssets++;
        asset.u = "";
        asset.p = "";
        asset.e = 0;
      }
    }
  }
  return { data, expressions, externalAssets };
}
