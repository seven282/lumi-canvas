// Chat template library （对话面板模板库， v1.4.1): quick chips
// above the composer input (v1.4.9, one scrolling row) (favourites -> recents -> templates for the
// referenced card's kind) plus an expandable library with group
// tabs and star-to-favourite. Picking a template only fills the
// composer input — the user edits, then sends through the existing
// reference-chip path, so results still come back as a new card
// linked to the original. The old hard-coded image quick chips
// （换表情/加字幕/换背景/抠干净） live in the catalogue now: one
// function, one entry.
import {
CHAT_TEMPLATE_CONTEXTS,
quickTemplates,
resolveTemplates,
templatesForContext,
type ChatTemplate,
type ChatTemplateContext,
} from "../../lib/chat-templates";
import {
readChatTemplateFavorites,
readChatTemplateRecents,
recordChatTemplateUse,
toggleChatTemplateFavoriteStored,
} from "../../lib/prefs";
import { LayoutTemplate, Star } from "lucide-react";
import { ScrollRow, IconButton, RowButton, ToggleChip } from "../ui";
import { useEffect, useState } from "react";

export function ChatTemplateLibrary(props: {
  context: ChatTemplateContext;
  onPick: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ChatTemplateContext>(props.context);
  const [favorites, setFavorites] = useState<string[]>(
    readChatTemplateFavorites,
  );
  const [recents, setRecents] = useState<string[]>(readChatTemplateRecents);

  // The library follows the referenced card: selecting a shot card
  // opens the 镜头 group, a UI card the UI group, and so on.
  useEffect(() => {
    setTab(props.context);
  }, [props.context]);

  const pick = (tpl: ChatTemplate) => {
    setRecents(recordChatTemplateUse(tpl.id));
    setOpen(false);
    props.onPick(tpl.text);
  };
  const toggleFavorite = (tpl: ChatTemplate) =>
    setFavorites(toggleChatTemplateFavoriteStored(tpl.id));

  const quick = quickTemplates(props.context, favorites, recents);
  const favoriteTpls = resolveTemplates(favorites);
  const recentTpls = resolveTemplates(
    recents.filter((id) => !favorites.includes(id)),
  );

  const row = (tpl: ChatTemplate) => {
    const fav = favorites.includes(tpl.id);
    return (
      <div key={tpl.id} className="flex items-center gap-1">
        <RowButton
          aria-label={`填入模板：${tpl.label}，${tpl.text}`}
          onClick={() => pick(tpl)}
          className="flex-1 min-w-0 items-baseline min-h-0 rounded-xl px-2.5 py-2"
        >
          <span className="shrink-0 text-label font-medium">{tpl.label}</span>
          <span className="min-w-0 truncate text-xs text-[var(--dim)]" title={tpl.text} data-i18n-ignore>
            {tpl.text}
          </span>
        </RowButton>
        <IconButton
          aria-label={`${fav ? "取消收藏" : "收藏"}模板：${tpl.label}`}
          aria-pressed={fav}
          onClick={() => toggleFavorite(tpl)}
          size={32} active={fav} className="shrink-0 justify-center min-h-0"
        >
          <Star size={15} fill={fav ? "currentColor" : "none"} />
        </IconButton>
      </div>
    );
  };

  const section = (title: string, tpls: ChatTemplate[]) =>
    tpls.length > 0 ? (
      <div key={title}>
        <p className="px-2.5 pb-0.5 pt-2 text-caption font-medium text-[var(--dim)]">
          {title}
        </p>
        {tpls.map(row)}
      </div>
    ) : null;

  return (
    <div className="mt-2 px-1">
      <ScrollRow label="模板快捷标签">
        <ToggleChip
          aria-label={open ? "收起模板库" : "打开模板库"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          size="sm" className="shrink-0 min-h-0"
        >
          <LayoutTemplate size={13} />
          {open ? "收起模板" : "模板"}
        </ToggleChip>
        {quick.map((tpl) => (
          <ToggleChip
            key={tpl.id}
            aria-label={`填入模板：${tpl.label}，${tpl.text}`}
            onClick={() => pick(tpl)}
            size="sm" className="shrink-0 min-h-0"
          >
            {favorites.includes(tpl.id) && (
              <Star size={11} fill="currentColor" className="text-[var(--accent)]" />
            )}
            {tpl.label}
          </ToggleChip>
        ))}
      </ScrollRow>
      {open && (
        <div
          aria-label="模板库"
          className="mt-2 rounded-card border border-[var(--border)] bg-[var(--surface)] p-1.5"
        >
          <ScrollRow
            label="模板分组"
            regionLabel="模板分组"
            role="tablist"
            contentClassName="gap-1 px-1 pt-1"
          >
            {CHAT_TEMPLATE_CONTEXTS.map((c) => (
              <ToggleChip
                key={c.key}
                role="tab"
                aria-selected={tab === c.key}
                aria-label={`模板分组：${c.label}`}
                onClick={() => setTab(c.key)}
                active={tab === c.key} size="xs" className="shrink-0 min-h-0 h-7 px-2.5 text-xs"
              >
                {c.label}
                {c.key === props.context && c.key !== "general"
                  ? " · 当前"
                  : ""}
              </ToggleChip>
            ))}
          </ScrollRow>
          <div className="scroll-fade-y max-h-64 overflow-y-auto pb-1">
            {section("收藏", favoriteTpls)}
            {section("最近使用", recentTpls)}
            {section(
              CHAT_TEMPLATE_CONTEXTS.find((c) => c.key === tab)?.label ?? "",
              templatesForContext(tab),
            )}
          </div>
        </div>
      )}
    </div>
  );
}
