// Attribute translation with user-title protection (v1.6.34
// split from i18n-dom.ts for the file-size gate; item 68).
import { translateText } from "./i18n";

/** Attribute values that embed a user title: translate only
 *  the system frame ("参考图卡片：" prefix, "参考图" suffix,
 *  「…」 quotes), never the title itself. Exported for tests. */
export function translateAttr(value: string): string {
  // 「标题」 is how aria-labels embed user titles (播放「小鹿」,
  // 图层「封面」，已锁定): keep the quoted span verbatim — only
  // the quote marks become English ones — and translate the
  // frame around it. An unmatched 「 protects to end of string.
  if (value.includes("「")) {
    return value
      .split(/(「[^」]*」|「[\s\S]*$)/)
      .map((part) =>
        part.startsWith("「")
          ? `“${part.slice(1).replace(/」$/, "")}”`
          : translateAttrFrame(part, true),
      )
      .join("")
      // Chinese frames butt against 「」 with no space; English
      // needs one on each side of the quoted title.
      .replace(/([A-Za-z0-9])“/g, "$1 “")
      .replace(/”([A-Za-z])/g, "” $1");
  }
  return translateAttrFrame(value);
}

function translateAttrFrame(value: string, quotedFrame = false): string {
  if (!value) return value;
  const card = value.match(/^(.{1,8}卡片)：([\s\S]*)$/);
  if (card) return `${translateText(card[1] ?? "", "en")}: ${card[2] ?? ""}`;
  // Unquoted `标题参考图` alt text: title is user content, keep
  // it. Inside a 「」 frame the segment is pure system copy
  // (摘下参考图「x」), so it translates whole instead.
  if (!quotedFrame && value.endsWith("参考图") && value.length > 3) {
    return `${value.slice(0, -3)} reference image`;
  }
  return translateText(value, "en");
}

