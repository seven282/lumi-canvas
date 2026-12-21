// Component engineering (v1.3.4): cross-project asset library
// split verbatim from panels/AssetPanels.tsx — see
// docs/COMPONENTS.md. Behaviour unchanged; AssetPanels
// re-exports it.
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { type ApiResponse, api } from "../../api";
import { matchesAllTerms } from "../../lib/search-index";
import { KIND_META } from "../../lib/kind-meta";
import { SafeImage } from "../canvas/SafeImage";
import { Button, IconButton, ToggleChip } from "../ui/Button";
import { EmptyState, FavoriteStar, SkeletonRows } from "../ui/Feedback";
import { Input } from "../ui/Input";
import { AssetsHeader } from "./BoardMenu";
import { useQuery } from "@tanstack/react-query";
import { Library, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";

export type LibraryItem = ApiResponse<typeof api, "listLibrary">["items"][number];

/** Cross-project asset library: search, filter by category, drag in. */
export const LibraryPanel = memo(function LibraryPanel(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  activeBoardId: number | null;
  readOnly: boolean;
  onInsert: (id: number) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [showFilters, setShowFilters] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(60);
  // Server-side search/category/paging (item 66): plain terms go
  // to the server (title/data LIKE), #tag/-exclude syntax stays
  // a client refinement over the returned page. Page size grows
  // with 显示更多 instead of pulling 600 rows up front.
  const [pageLimit, setPageLimit] = useState(120);
  // Review11: debounce server search (was one listLibrary per
  // keystroke) and keep the previous page while fetching.
  const [debouncedQuery, setDebouncedQuery] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), 250);
    return () => window.clearTimeout(t);
  }, [query]);
  const serverQ = debouncedQuery
    .split(/\s+/)
    .filter((t) => t && !t.startsWith("-"))
    .map((t) => t.replace(/^#/, ""))
    .join(" ")
    .slice(0, 60);
  const library = useQuery({
    queryKey: ["library", serverQ, category, pageLimit],
    queryFn: () =>
      api.listLibrary({
        q: serverQ,
        category: category === "全部" ? "" : category,
        limit: pageLimit,
      }),
    retry: 1,
    placeholderData: (prev) => prev,
  });
  const items: LibraryItem[] = library.data?.items ?? [];
  const total = library.data?.total ?? items.length;
  const categories = [
    "全部", "人物", "参考图", "提示词", "镜头", "主体",
    "音频", "Lottie 动画", "UI 设计", "适配器",
  ];
  const visible = items.filter((item) => {
    if (category !== "全部" && item.category !== category) return false;
    if (!query.trim()) return true;
    return matchesAllTerms(
      [item.title, item.boardName, item.category, item.tags, item.summary].join(" "),
      query,
      item.tags,
      item.kind,
      item.color,
    );
  });
  return (
    <aside
      aria-label="资产管理：全部资产"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-panel flex h-full w-full shrink-0 flex-col border-r border-border bg-surface sm:w-85`}
    >
      <AssetsHeader
        tab={props.tab}
        onTabChange={props.onTabChange}
        countLabel={`全部项目 · ${total} 件`}
        onClose={props.onClose}
      />
      <div className="border-b border-border px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim"
            />
            <Input
              aria-label="搜索资产"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜名称、标签、项目（#标签，-排除）…"
              variant="pill" className="pl-9"
            />
          </div>
          <IconButton
            aria-label="筛选：分类"
            aria-expanded={showFilters}
            title="筛选"
            onClick={() => setShowFilters((v) => !v)}
            active={showFilters} className="relative shrink-0 justify-center"
          >
            <SlidersHorizontal size={17} />
            {category !== "全部" && (
              <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
            )}
          </IconButton>
        </div>
        {showFilters && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <ToggleChip
              key={c}
              aria-label={`只看${c}资产`}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              active={category === c} size="xs" className="px-2.5 py-1 text-xs"
            >
              {c}
            </ToggleChip>
          ))}
        </div>
        )}
      </div>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        {library.isPending ? (
          <SkeletonRows rows={4} label="正在汇总各项目资产" />
        ) : library.isError ? (
          <EmptyState compact title="资产库没打开" hint="可能是网络问题。" actionLabel="重新加载" actionAriaLabel="重新加载资产库" onAction={() => void library.refetch()} />
        ) : visible.length === 0 ? (
          items.length === 0 ? (
            <EmptyState
              icon={<Library size={24} />}
              title="资产库还是空的"
              hint="在任意项目建人物卡、上传参考图，这里就会自动汇总，之后跨项目一键复用。"
              actionLabel="关闭，去建卡"
              onAction={props.onClose}
            />
          ) : (
            <EmptyState
              icon={<Search size={24} />}
              title="没有符合的资产"
              hint="换个关键词，或者清掉分类筛选再看。"
              actionLabel="清除搜索和分类"
              onAction={() => {
                setQuery("");
                setCategory("全部");
              }}
            />
          )
        ) : (
          <>
          <div className="grid grid-cols-3 gap-1.5">
            {visible.slice(0, visibleLimit).map((item) => (
              <div
                key={item.id}
                draggable={!props.readOnly}
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    "application/x-canvas-library",
                    String(item.id),
                  );
                  e.dataTransfer.effectAllowed = "copy";
                }}
                className="overflow-hidden rounded-xl bg-surface-2"
                title="拖到画布上放入"
              >
                {item.imageUrl ? (
                  <SafeImage
                    src={item.imageUrl}
                    alt=""
                    className="h-16 w-full bg-surface object-cover"
                  />
                ) : (
                  <div className="flex h-16 items-center justify-center bg-surface text-dim">
                    {KIND_META[item.kind].icon}
                  </div>
                )}
                <div className="p-1.5">
                  <p className="flex items-center gap-1 truncate text-xs font-medium">
                    {item.favorite && (
                      <FavoriteStar size={13} className="shrink-0" />
                    )}
                    <span className="truncate" title={item.title || "未命名"} data-i18n-ignore={item.title ? true : undefined}>{item.title || "未命名"}</span>
                  </p>
                  <p className="mt-0.5 truncate text-xs text-dim" title={`${item.category} · ${item.boardName}${item.boardId === props.activeBoardId ? "（本项目）" : ""}`}>
                    {item.category} · {item.boardName}
                    {item.boardId === props.activeBoardId ? "（本项目）" : ""}
                  </p>
                  <Button variant="primary" size="sm" className="mt-1.5 w-full"
                    aria-label={`把「${item.title || "未命名"}」放入当前画布`}
                    disabled={props.readOnly}
                    onClick={() => props.onInsert(item.id)}
                  >
                    放入画布
                  </Button>
                </div>
              </div>
            ))}
          </div>
          {(visible.length > visibleLimit || items.length < total) && (
            <Button variant="ghost" size="sm" className="mt-3 w-full text-dim hover:text-text"
              aria-label="显示更多资产"
              onClick={() => {
                setVisibleLimit((v) => v + 60);
                if (items.length < total) setPageLimit((v) => v + 120);
              }}
            >
              显示更多（已显示 {Math.min(visibleLimit, visible.length)} / 共 {total} 件）
            </Button>
          )}
          </>
        )}
      </div>
    </aside>
  );
}, chromePropsEqual);
