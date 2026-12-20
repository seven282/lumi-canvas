// Top-bar 更多 menu, language entries (v1.6.26): the one
// switch for the bilingual UI (lib/i18n.ts, docs/I18N.md).
// The menu stays open on switch so the whole surface — this
// menu included — visibly changes language at once; language
// names stay in their own language, as in Figma.
import { Check, Languages } from "lucide-react";
import { setLocale, t } from "../../lib/i18n";
import { useLocale } from "../../hooks/useLocale";
import { MenuGroup, MenuItem } from "../ui";

export function TopBarLanguageMenu() {
  const locale = useLocale();
  return (
    <>
      <MenuGroup>{t("language")}</MenuGroup>
      {(["zh", "en"] as const).map((option) => (
        <MenuItem
          key={option}
          type="button"
          role="menuitemradio"
          aria-label={option === "zh" ? t("switchToZh") : t("switchToEn")}
          aria-checked={locale === option}
          onClick={() => setLocale(option)}
        >
          <Languages size={17} className="shrink-0 text-[var(--dim)]" />
          <span data-i18n-ignore>
            {option === "zh" ? t("languageZh") : t("languageEn")}
          </span>
          {locale === option && <Check size={15} className="menu-hint" />}
        </MenuItem>
      ))}
    </>
  );
}
