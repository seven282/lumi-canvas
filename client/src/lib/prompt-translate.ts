// Prompt translation helpers （提示词翻译， v1.3.2): language
// detection + target table for the generate panel. Translation
// itself runs server-side (translatePrompt action, inference);
// this module decides the sensible default direction and whether
// the text is worth translating at all.

export const TRANSLATE_TARGETS = [
  { key: "en", label: "英文", hint: "多数生成模型更吃英文" },
  { key: "zh", label: "中文", hint: "把英文提示词看懂改顺" },
  { key: "ja", label: "日文", hint: "动漫向工具常用" },
  { key: "ko", label: "韩文", hint: "韩系画风工具常用" },
] as const;

export type TranslateTarget = (typeof TRANSLATE_TARGETS)[number]["key"];

export function isTranslateTarget(value: string): value is TranslateTarget {
  return TRANSLATE_TARGETS.some((t) => t.key === value);
}

/** Rough script detection: CJK / kana / hangul share of letters. */
export function detectPromptLanguage(
  text: string,
): "zh" | "ja" | "ko" | "en" | "empty" {
  const trimmed = text.trim();
  if (!trimmed) return "empty";
  const kana = (trimmed.match(/[぀-ヿ]/g) ?? []).length;
  const hangul = (trimmed.match(/[가-힣]/g) ?? []).length;
  const han = (trimmed.match(/[一-鿿]/g) ?? []).length;
  if (kana > 0 && kana >= hangul) return "ja";
  if (hangul > 0 && hangul >= han) return "ko";
  if (han > 0) return "zh";
  return "en";
}

/** Default direction: Chinese prompts go to English (generation),
 *  everything else comes back to Chinese (understanding). */
export function defaultTranslateTarget(text: string): TranslateTarget {
  return detectPromptLanguage(text) === "zh" ? "en" : "zh";
}

/** Worth a translate call: non-empty and not already only symbols. */
export function canTranslate(text: string): boolean {
  return /[A-Za-z一-鿿぀-ヿ가-힣]/.test(text.trim());
}

export function translateTargetLabel(key: string): string {
  return TRANSLATE_TARGETS.find((t) => t.key === key)?.label ?? "英文";
}
