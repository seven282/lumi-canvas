// Style-reference description (v1.4.4): vision-describes a style
// picture's look only and merges it at the chosen weight.
import { z, type Ctx } from "@hatch/space-sdk";
import { withStyleDescription } from "./core";
import { referenceDescCache } from "./shared-generation";

/** Vision-describe a style-reference picture's look only (palette,
 *  rendering, texture, mood — never its subject) and merge it at
 *  the chosen weight (v1.4.4 sref-style). Failure is non-fatal. */
export async function stylePromptSuffix(
  ctx: Ctx,
  styleReference:
    | { dataBase64: string; mimeType: "image/jpeg" | "image/png"; title: string }
    | undefined,
  weight: number,
  prompt: string,
): Promise<{ prompt: string; styleUsed: boolean; styleDesc: string }> {
  if (!styleReference) return { prompt, styleUsed: false, styleDesc: "" };
  const cacheKey = `style:${styleReference.dataBase64.length}:${styleReference.dataBase64.slice(0, 64)}:${styleReference.dataBase64.slice(-64)}`;
  const cached = referenceDescCache.get(cacheKey);
  if (cached) {
    return { prompt: withStyleDescription(prompt, cached, weight), styleUsed: true, styleDesc: cached };
  }
  try {
    const desc = await ctx.inference.complete(
      [
        "Describe ONLY the visual style of this picture as one dense English image-generation prompt fragment.",
        "Cover exactly: art style and rendering technique, colour palette, lighting, texture and line quality, mood.",
        "Never mention the subject, characters, objects, composition or any text. Under 70 words, comma-separated phrases.",
      ].join("\n"),
      {
        schema: z.string().min(10).max(900),
        images: [{ dataBase64: styleReference.dataBase64, mimeType: styleReference.mimeType, filename: "style.jpg", caption: styleReference.title || "style reference" }],
        timeout_secs: 60,
      },
    );
    const cleanDesc = desc.replace(/\s+/g, " ").trim().slice(0, 600);
    if (referenceDescCache.size > 40) referenceDescCache.clear();
    referenceDescCache.set(cacheKey, cleanDesc);
    return { prompt: withStyleDescription(prompt, cleanDesc, weight), styleUsed: true, styleDesc: cleanDesc };
  } catch {
    return { prompt, styleUsed: false, styleDesc: "" };
  }
}
