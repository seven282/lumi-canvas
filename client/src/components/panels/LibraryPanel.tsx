// Component engineering (v1.3.4): cross-project asset library
// split verbatim from panels/AssetPanels.tsx — see
// docs/COMPONENTS.md. Behaviour unchanged; AssetPanels
// re-exports it.
import { type ApiResponse, api } from "../../api";
import { matchesAllTerms } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { SafeImage } from "../canvas/SafeImage";
import { EmptyState, Input, Spinner } from "../ui";
import { AssetsHeader } from "./BoardMenu";
import { useQuery } from "@tanstack/react-query";
import { Library, Search, SlidersHorizontal, Star } from "lucide-react";
import { useMemo, useState } from "react";

export type LibraryItem = ApiResponse<typeof api, "listLibrary">["items"][number];

/** Cross-project asset library: search, filter by category, drag in. */
export function LibraryPanel(props: {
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
  const library = useQuery({
    queryKey: ["library"],
    queryFn: () => api.listLibrary({}),
    retry: 1,
  });
  const items: LibraryItem[] = library.data?.items ?? [];
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return ["全部", ...[...counts.keys()].sort()];
  }, [items]);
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
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader
        tab={props.tab}
        onTabChange={props.onTabChange}
        countLabel={`全部项目 · ${items.length} 件`}
        onClose={props.onClose}
      />
      <div className="border-b border-[var(--border)] px-3 py-2.5">
        <div className="flex items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]"
            />
            <Input
              aria-label="搜索资产"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜名称、标签、项目（#标签，-排除）…"
              variant="pill" className="pl-9"
            />
          </div>
          <button
            type="button"
            aria-label="筛选：分类"
            aria-expanded={showFilters}
            title="筛选"
            onClick={() => setShowFilters((v) => !v)}
            className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showFilters ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
          >
            <SlidersHorizontal size={16} />
            {category !== "全部" && (
              <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
            )}
          </button>
        </div>
        {showFilters && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`只看${c}资产`}
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                category === c
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "bg-[var(--surface-2)] text-[var(--dim)] hover:text-[var(--text)]"
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        )}
      </div>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
        {library.isPending ? (
          <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
            <Spinner size={16} /> 正在汇总各项目资产…
          </p>
        ) : library.isError ? (
          <div className="py-8 text-center">
            <p className="text-sm text-[var(--dim)]">资产库没打开，可能是网络问题。</p>
            <button
              type="button"
              aria-label="重新加载资产库"
              onClick={() => void library.refetch()}
              className="mt-3 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]"
            >
              重新加载
            </button>
          </div>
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
                className="overflow-hidden rounded-xl bg-[var(--surface-2)]"
                title="拖到画布上放入"
              >
                {item.imageUrl ? (
                  <SafeImage
                    src={item.imageUrl}
                    alt=""
                    className="h-16 w-full bg-[var(--surface)] object-cover"
                  />
                ) : (
                  <div className="flex h-16 items-center justify-center bg-[var(--surface)] text-[var(--dim)]">
                    {KIND_META[item.kind].icon}
                  </div>
                )}
                <div className="p-1.5">
                  <p className="flex items-center gap-1 truncate text-xs font-medium">
                    {item.favorite && (
                      <Star size={12} fill="#f59e0b" color="#f59e0b" className="shrink-0" />
                    )}
                    <span className="truncate">{item.title || "未命名"}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-[var(--dim)]">
                    {item.category} · {item.boardName}
                    {item.boardId === props.activeBoardId ? "（本项目）" : ""}
                  </p>
                  <button
                    type="button"
                    aria-label={`把「${item.title || "未命名"}」放入当前画布`}
                    disabled={props.readOnly}
                    onClick={() => props.onInsert(item.id)}
                    className="mt-1.5 w-full rounded-full bg-[var(--accent)] px-1 py-1 text-[11px] font-medium text-[var(--on-accent)] disabled:opacity-50"
                  >
                    放入画布
                  </button>
                </div>
              </div>
            ))}
          </div>
          {visible.length > visibleLimit && (
            <button
              type="button"
              aria-label="显示更多资产"
              onClick={() => setVisibleLimit((v) => v + 60)}
              className="mt-3 w-full rounded-full bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--dim)] hover:text-[var(--text)]"
            >
              显示更多（已显示 {visibleLimit} / 共 {visible.length} 件）
            </button>
          )}
          </>
        )}
      </div>
    </aside>
  );
}
