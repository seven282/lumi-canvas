// Top-bar 更多 menu, language row (review item 88): one row
import { Languages } from "lucide-react";
import { ICON_SIZE } from "../../lib/tokens";
import { setLocale, t } from "../../lib/i18n";
import { useLocale } from "../../hooks/useLocale";
import { MenuItem } from "../ui/Menu";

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
      <Languages size={ICON_SIZE.md} className="shrink-0 text-dim" />
      {t("languageRow")}
      <span className="menu-hint" data-i18n-ignore>
        {locale === "zh" ? t("languageZh") : t("languageEn")}
      </span>
    </MenuItem>
  );
}
