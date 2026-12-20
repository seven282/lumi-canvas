// Top-bar 更多 menu, language row (review item 88): one row
// instead of a group header + two radio rows — language is an
// install-time preference. Tapping toggles zh/en; the menu
// stays open on switch (deliberate, item 92) so the whole
// surface — this menu included — visibly changes at once.
// Language names stay in their own language, as in Figma.
import { Languages } from "lucide-react";
import { setLocale, t } from "../../lib/i18n";
import { useLocale } from "../../hooks/useLocale";
import { MenuItem } from "../ui";

export function TopBarLanguageMenu() {
  const locale = useLocale();
  const next = locale === "zh" ? "en" : "zh";
  return (
    <MenuItem
      type="button"
      role="menuitem"
      aria-label={next === "zh" ? t("switchToZh") : t("switchToEn")}
      onClick={() => setLocale(next)}
    >
      <Languages size={17} className="shrink-0 text-[var(--dim)]" />
      {t("languageRow")}
      <span className="menu-hint" data-i18n-ignore>
        {locale === "zh" ? t("languageZh") : t("languageEn")}
      </span>
    </MenuItem>
  );
}
