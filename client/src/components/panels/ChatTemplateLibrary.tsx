// Chat template library （对话面板模板库， v1.4.1): quick chips
// under the composer (favourites -> recents -> templates for the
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
import { useEffect, useState } from "react";

const chipCls =
  "flex min-h-0 shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1.5 text-xs font-medium text-[var(--text)] hover:bg-[var(--border)]";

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
        <button
          type="button"
          aria-label={`填入模板：${tpl.label}，${tpl.text}`}
          onClick={() => pick(tpl)}
          className="flex min-h-0 min-w-0 flex-1 items-baseline gap-2 rounded-xl px-2.5 py-2 text-left hover:bg-[var(--surface-2)]"
        >
          <span className="shrink-0 text-[13px] font-medium">{tpl.label}</span>
          <span className="min-w-0 truncate text-xs text-[var(--dim)]">
            {tpl.text}
          </span>
        </button>
        <button
          type="button"
          aria-label={`${fav ? "取消收藏" : "收藏"}模板：${tpl.label}`}
          aria-pressed={fav}
          onClick={() => toggleFavorite(tpl)}
          className={`flex h-8 min-h-0 w-8 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${
            fav ? "text-[var(--accent)]" : "text-[var(--dim)]"
          }`}
        >
          <Star size={15} fill={fav ? "currentColor" : "none"} />
        </button>
      </div>
    );
  };

  const section = (title: string, tpls: ChatTemplate[]) =>
    tpls.length > 0 ? (
      <div key={title}>
        <p className="px-2.5 pb-0.5 pt-2 text-[11px] font-medium text-[var(--dim)]">
          {title}
        </p>
        {tpls.map(row)}
      </div>
    ) : null;

  return (
    <div className="mt-2 px-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          aria-label={open ? "收起模板库" : "打开模板库"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className={`${chipCls} text-[var(--accent)]`}
        >
          <LayoutTemplate size={13} />
          {open ? "收起模板" : "模板"}
        </button>
        {quick.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            aria-label={`填入模板：${tpl.label}，${tpl.text}`}
            onClick={() => pick(tpl)}
            className={chipCls}
          >
            {favorites.includes(tpl.id) && (
              <Star size={11} fill="currentColor" className="text-[var(--accent)]" />
            )}
            {tpl.label}
          </button>
        ))}
      </div>
      {open && (
        <div
          aria-label="模板库"
          className="mt-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1.5"
        >
          <div
            className="flex flex-wrap gap-1 px-1 pt-1"
            role="tablist"
            aria-label="模板分组"
          >
            {CHAT_TEMPLATE_CONTEXTS.map((c) => (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={tab === c.key}
                aria-label={`模板分组：${c.label}`}
                onClick={() => setTab(c.key)}
                className={`min-h-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                  tab === c.key
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "bg-[var(--surface-2)] text-[var(--text)]"
                }`}
              >
                {c.label}
                {c.key === props.context && c.key !== "general"
                  ? " · 当前"
                  : ""}
              </button>
            ))}
          </div>
          <div className="max-h-64 overflow-y-auto pb-1">
            {section("收藏", favoriteTpls)}
            {section("最近使用", recentTpls)}
            {section(
              CHAT_TEMPLATE_CONTEXTS.find((c) => c.key === tab)?.label ?? "",
              templatesForContext(tab),
            )}
          </div>
          <p className="px-2.5 pb-1.5 pt-1 text-[11px] leading-relaxed text-[var(--dim)]">
            点模板填入输入框，可改再发；星标收藏和最近使用存在本机。
          </p>
        </div>
      )}
    </div>
  );
}
