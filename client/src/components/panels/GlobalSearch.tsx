// in lib/core (parseSearchQuery) and is shared with the asset-list search.
import { useDebouncedValue } from "../../hooks/useDebouncedValue";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Clock, Keyboard, Layers, Search, Sparkles, Star } from "lucide-react";
import { emptyQuerySuggestions, querySuggestions } from "../../lib/search-suggest";
import { api } from "../../api";
import { buildSearchIndex, matchesAllTerms, searchIndexQuery } from "../../lib/search-index";
import { commandMatches, orderCommandsByRecent, parseRecentCommands, parseRecentSearches, pushRecentCommand, pushRecentSearch, splitRecentCommands } from "../../lib/search-hits";
import { hasCardImage } from "../../lib/card-layers";
import { KIND_META } from "../../lib/kind-meta";
import { isFavorite, isPinned, summaryLines, tagsOf } from "../../lib/node-utils";
import { CARD_COLORS, tintOf, ICON_SIZE } from "../../lib/tokens";
import type { Board, CanvasNode, Kind } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { Button, RowButton, TextButton } from "../ui/Button";
import { DialogHeader, DialogPanel } from "../ui/Dialog";
import { EmptyState, Spinner } from "../ui/Feedback";
import { Input } from "../ui/Input";

/* ---- Round 5 components: onboarding, global search, empty states,
   resilient images ---- */

interface SearchItem {
  key: string;
  title: string;
  subtitle: string;
  icon: ReactNode;
  imageUrl?: string | null;
  colorKey?: string;
  run: () => void;
  insertId?: number;
}

/** Global search (Ctrl/Cmd+K): cards, prompts, tags and projects in
 *  one palette; empty query shows recent + favourite/pinned cards. */
export function GlobalSearch(props: {
  nodes: CanvasNode[];
  boards: Board[];
  activeBoardId: number | null;
  recent: { boardId: number; nodeId: number; title: string; kind: Kind; ts: number }[];
  readOnly: boolean;
  onClose: () => void;
  onJump: (boardId: number, nodeId: number, box?: Pick<CanvasNode, "x" | "y" | "w" | "h">) => void;
  onSwitchBoard: (boardId: number) => void;
  onInsert: (libraryId: number) => void;
  commands: { label: string; keywords: string; run: () => void }[];
}) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      return parseRecentSearches(window.localStorage.getItem("canvas-recent-searches"));
    } catch {
      return [];
    }
  });
  const persistRecentSearches = useCallback((next: string[]) => {
    setRecentSearches(next);
    try {
      window.localStorage.setItem("canvas-recent-searches", JSON.stringify(next));
    } catch { /* best-effort */ }
  }, []);
  const [recentCommands, setRecentCommands] = useState<string[]>(() => {
    try {
      return parseRecentCommands(window.localStorage.getItem("canvas-recent-commands"));
    } catch {
      return [];
    }
  });
  const persistRecentCommands = useCallback((next: string[]) => {
    setRecentCommands(next);
    try {
      window.localStorage.setItem("canvas-recent-commands", JSON.stringify(next));
    } catch { /* best-effort */ }
  }, []);
  const inputRef = useRef<HTMLInputElement | null>(null);
  useEffect(() => { inputRef.current?.focus({ preventScroll: true }); }, []);
  // whole library (up to 5000 rows) into the browser.
  const debouncedQ = useDebouncedValue(query.trim());
  const library = useQuery({
    queryKey: ["library-search", debouncedQ],
    queryFn: () => api.listLibrary({ q: debouncedQ.slice(0, 60), limit: 120 }),
    enabled: debouncedQ.length > 0 && !debouncedQ.startsWith(">"),
    retry: 1,
    staleTime: 60_000,
  });
  const boardName = useCallback(
    (id: number) => props.boards.find((b) => b.id === id)?.name ?? "项目",
    [props.boards],
  );
  const q = query.trim().toLowerCase();
  const searchIndex = useMemo(
    () =>
      buildSearchIndex(
        props.nodes.map((n) => ({
          id: n.id,
          title: n.title || "",
          tags: tagsOf(n).join(" "),
          kind: n.kind,
          color: n.color,
          kindLabel: KIND_META[n.kind].label,
          fieldValues: Object.entries(n.data).filter(([k]) => k !== "uiDesign" && k !== "layers").map(([, v]) => v),
        })),
      ),
    [props.nodes],
  );

  const sections = useMemo(() => {
    const out: { label: string; items: SearchItem[]; action?: { label: string; run: () => void } }[] = [];
    const toCommandItem = (c: (typeof props.commands)[number]): SearchItem => ({
      key: `cmd-${c.label}`,
      title: c.label,
      subtitle: "命令",
      icon: <Keyboard size={ICON_SIZE.sm} />,
      run: () => {
        persistRecentCommands(pushRecentCommand(recentCommands, c.label));
        props.onClose();
        c.run();
      },
    });
    // Empty query: recent commands get their own group and leave the
    // fixed list (one entry per command). With a query, matched
    // commands keep the same matching, recent ones first.
    const split = q ? null : splitRecentCommands(recentCommands, props.commands, 6);
    const recentCommandItems: SearchItem[] = (split?.recent ?? []).map(toCommandItem);
    const commandItems: SearchItem[] = (
      split
        ? split.rest
        : orderCommandsByRecent(
            props.commands.filter((c) => commandMatches(query, c.label, c.keywords)),
            recentCommands,
          ).slice(0, 8)
    ).map(toCommandItem);
    const suggestCards = props.nodes.map((n) => ({
      title: n.title || "",
      kind: n.kind,
      kindLabel: KIND_META[n.kind].label,
      tags: tagsOf(n),
    }));
    const suggestionItems = (list: ReturnType<typeof emptyQuerySuggestions>): SearchItem[] =>
      list.map((sug) => ({
        key: `sug-${sug.query}`,
        title: sug.label,
        subtitle: `智能建议 · ${sug.hint}`,
        icon: <Sparkles size={ICON_SIZE.sm} />,
        run: () => setQuery(sug.query),
      }));
    const nodeItem = (n: CanvasNode, subtitle: string): SearchItem => ({
      key: `node-${n.id}`,
      title: n.title || KIND_META[n.kind].label,
      subtitle,
      icon: KIND_META[n.kind].icon,
      imageUrl: hasCardImage(n) ? (n.thumbUrl ?? n.imageUrl) : null,
      colorKey: n.color,
      run: () =>
        props.activeBoardId != null &&
        props.onJump(props.activeBoardId, n.id),
    });
    if (!q) {
      if (recentSearches.length > 0) {
        out.push({
          label: "最近搜索",
          action: { label: "清除", run: () => persistRecentSearches([]) },
          items: recentSearches.map((term) => ({
            key: `search-${term}`,
            title: term,
            subtitle: "再次搜索",
            icon: <Search size={ICON_SIZE.sm} />,
            run: () => setQuery(term),
          })),
        });
      }
      const smart = suggestionItems(emptyQuerySuggestions(suggestCards));
      if (smart.length > 0) out.push({ label: "智能建议（本项目常用）", items: smart });
      const recentItems: SearchItem[] = props.recent
        .filter((r) => props.boards.some((b) => b.id === r.boardId))
        .slice(0, 6)
        .map((r) => ({
          key: `recent-${r.boardId}-${r.nodeId}`,
          title: r.title,
          subtitle: `${KIND_META[r.kind].label} · ${boardName(r.boardId)}`,
          icon: <Clock size={ICON_SIZE.sm} />,
          run: () => props.onJump(r.boardId, r.nodeId),
        }));
      if (recentItems.length > 0)
        out.push({ label: "最近使用", items: recentItems });
      const frequent = props.nodes .filter((n) => isFavorite(n) || isPinned(n)) .slice(0, 6)
        .map((n) =>
          nodeItem(
            n,
            `${KIND_META[n.kind].label}${isPinned(n) ? " · 已置顶" : ""}${isFavorite(n) ? " · 已收藏" : ""}`,
          ),
        );
      if (frequent.length > 0) out.push({ label: "常用卡片", items: frequent });
      if (recentCommandItems.length > 0)
        out.push({
          label: "最近命令",
          action: { label: "清除", run: () => persistRecentCommands([]) },
          items: recentCommandItems,
        });
      if (commandItems.length > 0) out.push({ label: "命令（输入 > 只看命令）", items: commandItems });
      out.push({
        label: "项目",
        items: props.boards.map((b) => ({
          key: `board-${b.id}`,
          title: b.name,
          subtitle:
            b.id === props.activeBoardId ? "当前项目" : "切换到这个项目",
          icon: <Layers size={ICON_SIZE.sm} />,
          run: () => props.onSwitchBoard(b.id),
        })),
      });
      return out;
    }
    if (query.trim().startsWith(">")) {
      if (commandItems.length > 0) out.push({ label: "命令", items: commandItems });
      return out;
    }
    if (commandItems.length > 0) out.push({ label: "命令", items: commandItems });
    // Prebuilt index (normalised once per board change) instead of
    // re-joining every field of every card on each keystroke.
    const byId = new Map(props.nodes.map((n) => [n.id, n]));
    const scored = searchIndexQuery(searchIndex, q, 12)
      .map((hit) => {
        const n = byId.get(hit.id);
        if (!n) return null;
        return { n, score: hit.score, snippet: hit.snippet || (summaryLines(n)[0] ?? ""), };
      })
      .filter((x): x is NonNullable<typeof x> => x != null);
    if (scored.length > 0) {
      out.push({
        label: "本项目卡片",
        items: scored.map(({ n, snippet }) =>
          nodeItem(
            n,
            `${KIND_META[n.kind].label}${snippet ? ` · ${snippet}` : ""}`,
          ),
        ),
      });
    }
    if (scored.length < 3) {
      const smart = suggestionItems(querySuggestions(suggestCards, query));
      if (smart.length > 0) out.push({ label: "智能建议", items: smart });
    }
    const others = (library.data?.items ?? [])
      .filter((item) => item.boardId !== props.activeBoardId || !byId.has(item.id))
      .filter((item) =>
        matchesAllTerms(
          [item.title, item.boardName, item.category, item.tags, item.summary].join(" "),
          q,
          item.tags,
          item.kind,
          item.color,
        ),
      )
      .slice(0, 8)
      .map(
        (item): SearchItem => ({
          key: `lib-${item.id}`,
          title: item.title || KIND_META[item.kind].label,
          subtitle: `${KIND_META[item.kind].label} · ${item.boardName}${item.summary ? ` · ${item.summary.slice(0, 40)}` : ""}`,
          icon: KIND_META[item.kind].icon,
          imageUrl: item.imageUrl,
          run: () => props.onJump(item.boardId, item.id, item),
          insertId: item.boardId === props.activeBoardId ? undefined : item.id,
        }),
      );
    if (others.length > 0)
      out.push({ label: "资产（点开跳转原卡）", items: others });
    const boardHits = props.boards
      .filter((b) => matchesAllTerms(b.name, q, ""))
      .map(
        (b): SearchItem => ({
          key: `board-${b.id}`,
          title: b.name,
          subtitle: b.id === props.activeBoardId ? "当前项目" : "切换到这个项目",
          icon: <Layers size={ICON_SIZE.sm} />,
          run: () => props.onSwitchBoard(b.id),
        }),
      );
    if (boardHits.length > 0) out.push({ label: "项目", items: boardHits });
    return out;
  }, [q, query, props.nodes, props.boards, props.recent, props.activeBoardId, props.commands, props.onClose, props.onJump, props.onSwitchBoard, props.onInsert, library.data, searchIndex, recentSearches, persistRecentSearches, recentCommands, persistRecentCommands, boardName]);

  const flat = sections.flatMap((sec) => sec.items);
  const runItem = (item: SearchItem | undefined) => {
    if (!item) return;
    if (q) persistRecentSearches(pushRecentSearch(recentSearches, query));
    item.run();
  };
  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    document
      .getElementById(`global-search-row-${active}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  let rowIndex = -1;
  return (
    <div
      className="backdrop-in absolute inset-0 z-dialog flex items-start justify-center bg-overlay-soft px-3 pt-18 dialog-backdrop backdrop-blur-sm sm:pt-[9vh]"
      onClick={props.onClose}
    >
      <DialogPanel label="全局搜索" size="xl" column flush maxHeight="76%">
        <DialogHeader flush onClose={props.onClose} closeLabel="关闭全局搜索">
          <div className="flex min-w-0 flex-1 items-center gap-2">
          <Search size={ICON_SIZE.md} className="shrink-0 text-accent" />
          <Input variant="bare" ref={inputRef} aria-label="全局搜索与命令面板：卡片、标签、项目、命令" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
              // IME composition: Enter/arrows belong to the candidate window, not to search navigation.
              if (e.nativeEvent.isComposing) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, flat.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                runItem(flat[active]);
              }
            }} placeholder="搜卡片（空格分词，#标签，-排除），或 > 执行命令…" className="min-w-0 flex-1 bg-transparent text-body shadow-none outline-none placeholder:text-dim" />
          </div>
        </DialogHeader>
        <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto p-2" role="listbox" aria-label="搜索结果">
          {library.data && library.data.total > library.data.items.length && (
            <p className="px-2.5 pb-1 pt-2 text-xs text-dim">
              跨项目命中 {library.data.total} 件，只显示前 {library.data.items.length} 件，缩小关键词更准。
            </p>
          )}
          {library.isError && (
            <EmptyState compact title="其他项目资产没读出来" hint="本项目结果还能搜，可能是网络问题。" actionLabel="重新读取" actionAriaLabel="重新读取其他项目资产" onAction={() => void library.refetch()} />
          )}
          {flat.length === 0 ? (
            <EmptyState
              icon={<Search size={ICON_SIZE.xl} />}
              title={`没有找到「${query.trim()}」`}
              hint={
                library.isPending
                  ? "正在汇总其他项目的资产，稍等一下再看。"
                  : library.isError
                    ? "其他项目资产还没读出来，先重新读取，或清掉重搜本项目。"
                    : "试试卡片名、标签，或提示词里的一个词；也可以清掉重搜。"
              }
              actionLabel="清除搜索"
              onAction={() => setQuery("")}
            />
          ) : (
            sections.map((sec) => (
              <div key={sec.label} className="mb-1">
                <div className="flex items-center justify-between px-2.5 pb-1 pt-2">
                  <p className="ui-label">
                    {sec.label}
                  </p>
                  {sec.action && (
                    <TextButton
                      aria-label={`${sec.action.label}${sec.label}`}
                      onClick={sec.action.run}
                      tone="dim" size="xs" className="min-h-0 hover:text-accent"
                    >
                      {sec.action.label}
                    </TextButton>
                  )}
                </div>
                {sec.items.map((item) => {
                  rowIndex += 1;
                  const idx = rowIndex;
                  return (
                    <div
                      key={item.key}
                      id={`global-search-row-${idx}`}
                      role="option"
                      aria-selected={idx === active}
                      className="search-row flex items-center gap-1 rounded-card pr-1.5"
                      onMouseEnter={() => setActive(idx)}
                    >
                      <RowButton
                        aria-label={`打开${item.title}`}
                        onClick={() => runItem(item)}
                        variant="bare" className="flex-1 min-w-0 rounded-card px-2.5 py-2"
                      >
                        {item.imageUrl ? (
                          <SafeImage
                            src={item.imageUrl}
                            alt=""
                            compact
                            className="h-9 w-9 shrink-0 r-sm object-cover"
                          />
                        ) : (
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center r-sm"
                            style={{
                              background: item.colorKey ? tintOf(item.colorKey, 0.15) : "var(--surface-2)",
                              color: item.colorKey
                                ? (CARD_COLORS[item.colorKey] ?? "var(--dim)")
                                : "var(--dim)",
                            }}
                          >
                            {item.icon}
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium" title={item.title} data-tooltip-text={item.title} data-i18n-ignore>
                            {item.title}
                          </span>
                          <span className="ui-trunc-dim" title={item.subtitle}>
                            {item.subtitle}
                          </span>
                        </span>
                      </RowButton>
                      {item.insertId != null && !props.readOnly && (
                        <Button variant="ghost" size="sm" className="min-h-0 shrink-0 text-accent hover:bg-accent-soft"
                          aria-label={`把「${item.title}」放入当前画布`}
                          onClick={() => {
                            const id = item.insertId;
                            if (id != null) props.onInsert(id);
                          }}
                        >
                          放入画布
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))
          )}
          {q && library.isPending && flat.length > 0 && (
            <p className="flex items-center gap-2 px-3 py-2 text-xs text-dim">
              <Spinner size={ICON_SIZE.xs} />
              正在汇总其他项目资产…
            </p>
          )}
        </div>
        <div className="hidden items-center gap-3 border-t border-border px-4 py-2 text-xs text-dim sm:flex">
          <span className="flex items-center gap-1">
            <Keyboard size={ICON_SIZE.xs} /> <span className="kbd">↑</span>
            <span className="kbd">↓</span> 选择
          </span>
          <span>
            <span className="kbd">回车</span> 打开
          </span>
          <span>
            <span className="kbd">Esc</span> 关闭
          </span>
          <span className="ml-auto flex items-center gap-1">
            <Star size={ICON_SIZE.xs} /> 收藏和置顶的卡会出现在常用里
          </span>
        </div>
      </DialogPanel>
    </div>
  );
}
