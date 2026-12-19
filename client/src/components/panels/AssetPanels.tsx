// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ApiResponse, api } from "../../api";
import { buildSearchIndex, hasCardImage, matchesAllTerms, orderSearchHits, searchHitCountLabel, searchIndexQuery } from "../../lib/core";
import { KIND_META } from "../../lib/kind-meta";
import { colorOf, frameMembers, isFavorite, isHidden, summaryLines, tagsOf } from "../../lib/node-utils";
import { CARD_COLORS, tintOf } from "../../lib/tokens";
import { COLOR_MARKS } from "../../lib/batch-edit";
import { assetUsageCounts, similarNodes, smartGroupsOf, smartTagCounts, smartTagsOf, sortAssets, type AssetSortMode } from "../../lib/smart-assets";
import { assetListMarkdown, collectionCounts, collectionOf } from "../../lib/collections";
import { exportStamp, saveNoticeText, saveTextFile } from "../../lib/save-file";
import { type CanvasEdge, type CanvasNode, type Kind, type Viewport } from "../../lib/types";
import { SafeImage } from "../canvas/SafeImage";
import { Chip, EmptyState, Input, Spinner } from "../ui";
import { AssetsHeader } from "./BoardMenu";
import { CleanupSuggestions, TagCloud } from "./AssetInsights";
import { cleanupSuggestions, tagCloud, type CleanupSuggestion } from "../../lib/asset-insights";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, ChevronDown, ChevronUp, Download, Eye, EyeOff, FolderHeart, Layers, Library, Maximize, Search, SlidersHorizontal, Sparkles, SquarePen, Star, Trash2, X } from "lucide-react";
import { type Dispatch, type SetStateAction, useEffect, useMemo, useRef, useState } from "react";
import { FIELDS } from "../../lib/fields";

/** Card-search navigation state, owned by the canvas so it
 *  outlives the asset panel (see the floating capsule). */
export interface CardSearchNav {
  boardId: number | null;
  query: string;
  /** Hit card ids in canvas reading order. */
  hitIds: number[];
  currentId: number | null;
}

export function AssetList(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  boardId: number | null;
  searchNav: CardSearchNav | null;
  onSearchNavChange: Dispatch<SetStateAction<CardSearchNav | null>>;
  onSearchNavStep: (delta: number) => void;
  onFocus: (n: CanvasNode) => void;
  onClose: () => void;
  onPreview: (n: CanvasNode) => void;
  onToggleFavorite: (n: CanvasNode) => void;
  onToggleHidden: (n: CanvasNode) => void;
  onCreateCharacter: () => void;
}) {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<Kind | "all">("all");
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [collectionFilter, setCollectionFilter] = useState<string | null>(null);
  const [colorFilter, setColorFilter] = useState<string | null>(null);
  const [exportMsg, setExportMsg] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [similarForId, setSimilarForId] = useState<number | null>(null);
  const [smartGroup, setSmartGroup] = useState(false);
  const [cleanupFilter, setCleanupFilter] = useState<CleanupSuggestion | null>(null);
  const [sortMode, setSortMode] = useState<AssetSortMode>("default");
  const usageCounts = assetUsageCounts(props.nodes, props.edges);
  // Big boards: render in slices so opening the list stays instant.
  const [visibleLimit, setVisibleLimit] = useState(150);
  const order: Kind[] = [
    "frame",
    "ui",
    "text",
    "shape",
    "subject",
    "character",
    "audio",
    "lottie",
    "ipadapter",
    "instantid",
    "shot",
    "prompt",
    "image",
    "comment",
    "note",
  ];
  const allTags = [
    ...new Set(props.nodes.flatMap((n) => tagsOf(n))),
  ].sort((a, b) => a.localeCompare(b, "zh-CN"));
  const favCount = props.nodes.filter((n) => isFavorite(n)).length;
  // Derived tags (not saved on cards): filter chips + search merge.
  const smartTags = smartTagCounts(props.nodes, allTags);
  const similarFor = props.nodes.find((n) => n.id === similarForId) ?? null;
  const similar = similarFor ? similarNodes(similarFor, props.nodes) : [];
  const assetSearchIndex = useMemo(
    () =>
      buildSearchIndex(
        props.nodes.map((n) => ({
          id: n.id,
          title: n.title || "",
          tags: [...tagsOf(n), ...smartTagsOf(n)].join(" "),
          kind: n.kind,
          color: n.color,
          kindLabel: KIND_META[n.kind].label,
          fieldValues: Object.entries(n.data).filter(([k]) => k !== "uiDesign" && k !== "layers").map(([, v]) => v),
        })),
      ),
    [props.nodes],
  );
  const matchedIds = query.trim()
    ? new Set(
        searchIndexQuery(assetSearchIndex, query, props.nodes.length).map(
          (hit) => hit.id,
        ),
      )
    : null;
  const filtered = props.nodes.filter((n) => {
    if (kindFilter !== "all" && n.kind !== kindFilter) return false;
    if (tagFilter && !tagsOf(n).includes(tagFilter) && !smartTagsOf(n).includes(tagFilter)) return false;
    if (favOnly && !isFavorite(n)) return false;
    if (collectionFilter && collectionOf(n) !== collectionFilter) return false;
    if (colorFilter && n.color !== colorFilter) return false;
    if (cleanupFilter && !cleanupFilter.nodeIds.includes(n.id)) return false;
    return matchedIds == null || matchedIds.has(n.id);
  });

  // Search-result navigation: while searching, the visible hits
  // (search + active filters) form the walk list, in canvas reading
  // order. Report it up so prev/next works from the panel and from
  // the floating capsule after the panel closes; the current hit
  // survives list changes as long as it is still a hit.
  const searchHits = query.trim() ? orderSearchHits(filtered) : [];
  const searchHitIds = searchHits.map((n) => n.id);
  const searchHitKey = searchHitIds.join(",");
  const prevQueryRef = useRef("");
  const { onSearchNavChange, boardId } = props;
  useEffect(() => {
    const q = query.trim();
    const wasSearching = prevQueryRef.current !== "";
    prevQueryRef.current = q;
    if (!q) {
      // Only clear when the user cleared a search in this panel;
      // a fresh mount (panel reopened) must not wipe the capsule.
      if (wasSearching) onSearchNavChange(null);
      return;
    }
    const ids = searchHitKey ? searchHitKey.split(",").map(Number) : [];
    onSearchNavChange((prev) => ({
      boardId,
      query: q,
      hitIds: ids,
      currentId:
        prev && prev.boardId === boardId && prev.currentId != null && ids.includes(prev.currentId)
          ? prev.currentId
          : null,
    }));
  }, [query, searchHitKey, boardId, onSearchNavChange]);
  const currentHitId =
    props.searchNav && props.searchNav.boardId === props.boardId
      ? props.searchNav.currentId
      : null;
  const currentHitIndex =
    currentHitId == null ? -1 : searchHitIds.indexOf(currentHitId);
  // Keep the current hit's row in view while stepping.
  useEffect(() => {
    if (currentHitId == null) return;
    document
      .getElementById(`asset-row-${currentHitId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [currentHitId]);

  // Jimeng grouping: cards inside a frame list under that frame's
  // title (indented, thumbnail + name); the rest group by kind.
  const shown = sortAssets(filtered, sortMode, usageCounts).slice(0, visibleLimit);
  const frames = shown.filter((n) => n.kind === "frame");
  const membersOf = (frame: CanvasNode) =>
    shown.filter(
      (n) => n.kind !== "frame" && frameMembers(frame, props.nodes).some((m) => m.id === n.id),
    );
  const groupedIds = new Set(frames.flatMap((f) => membersOf(f).map((m) => m.id)));
  const ungrouped = shown.filter((n) => n.kind !== "frame" && !groupedIds.has(n.id));

  const renderRow = (n: CanvasNode, i: number, indent = false) => (
    <div
      key={n.id}
      id={`asset-row-${n.id}`}
      className={`${query ? "" : "stagger-in"} flex w-full items-center gap-0.5 rounded-xl pr-1 hover:bg-[var(--surface-2)] ${n.id === currentHitId ? "bg-[var(--accent-soft)]" : ""} ${indent ? "ml-5 w-[calc(100%-20px)]" : ""}`}
      style={query ? undefined : { animationDelay: `${Math.min(i * 25, 200)}ms` }}
    >
      <button
        type="button"
        aria-label={`定位到${n.title || "未命名"}`}
        onClick={() => props.onFocus(n)}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1.5 text-left"
      >
        {hasCardImage(n) ? (
          <SafeImage
            src={n.thumbUrl ?? n.imageUrl ?? ""}
            alt=""
            compact
            className="h-9 w-9 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
            style={{ background: tintOf(n.color, 0.16), color: colorOf(n) }}
          >
            {KIND_META[n.kind].icon}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate text-[13px] font-medium">
            <span className={`truncate ${isHidden(n) ? "text-[var(--dim)] line-through" : ""}`}>
              {n.title || "未命名"}
            </span>
            {isFavorite(n) && (
              <Star size={12} fill="#f59e0b" color="#f59e0b" className="shrink-0" />
            )}
          </span>
          <span className="block truncate text-xs text-[var(--dim)]">
            {n.kind === "frame"
              ? `${frameMembers(n, props.nodes).length} 张卡`
              : (summaryLines(n)[0] ?? "还没填内容")}
            {isHidden(n) ? " · 已隐藏" : ""}
            {tagsOf(n).length > 0 ? ` · ${tagsOf(n).join(" ")}` : ""}
            {sortMode === "usage" ? ` · 使用 ${usageCounts.get(n.id) ?? 0} 次` : ""}
            {sortMode === "recent" && n.updatedAt ? ` · ${new Date(n.updatedAt).toLocaleDateString("zh-CN")}` : ""}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={`看与${n.title || "未命名"}相似的卡`}
        aria-pressed={similarForId === n.id}
        title="相似推荐"
        onClick={() => setSimilarForId((cur) => (cur === n.id ? null : n.id))}
        className={`flex h-9 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--surface)] ${similarForId === n.id ? "text-[var(--accent)]" : "text-[var(--dim)]"}`}
      >
        <Sparkles size={15} />
      </button>
      {hasCardImage(n) && (
        <button
          type="button"
          aria-label={`预览${n.title || "未命名"}的图片`}
          onClick={() => props.onPreview(n)}
          className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
        >
          <Maximize size={15} />
        </button>
      )}
      <button
        type="button"
        aria-label={`${isHidden(n) ? "显示" : "隐藏"}${n.title || "未命名"}`}
        aria-pressed={isHidden(n)}
        title={isHidden(n) ? "显示这张卡" : "隐藏这张卡"}
        onClick={() => props.onToggleHidden(n)}
        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
      >
        {isHidden(n) ? <EyeOff size={15} /> : <Eye size={15} />}
      </button>
      <button
        type="button"
        aria-label={`${isFavorite(n) ? "取消收藏" : "收藏"}${n.title || "未命名"}`}
        aria-pressed={isFavorite(n)}
        onClick={() => props.onToggleFavorite(n)}
        className="flex h-9 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface)]"
      >
        <Star
          size={15}
          fill={isFavorite(n) ? "#f59e0b" : "none"}
          color={isFavorite(n) ? "#f59e0b" : "currentColor"}
        />
      </button>
    </div>
  );

  return (
    <aside
      aria-label="资产管理：画布资产"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader
        tab={props.tab}
        onTabChange={props.onTabChange}
        countLabel={`节点 ${props.nodes.length}`}
        onClose={props.onClose}
      />
      <div className="flex items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 text-[var(--dim)]"
            style={{ transform: "translateY(-50%)" }}
          />
          <Input
            aria-label="搜索卡片"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索节点（空格分词，#标签，-排除）…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter walks the hits (Shift+Enter backwards), like
              // find-in-page. Never hijack Enter while an IME is
              // composing — that Enter confirms the candidate.
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              if (!query.trim() || searchHits.length === 0) return;
              e.preventDefault();
              props.onSearchNavStep(e.shiftKey ? -1 : 1);
            }}
          />
        </div>
        <button
          type="button"
          aria-label="筛选：类型、收藏与标签"
          aria-expanded={showFilters}
          title="筛选"
          onClick={() => setShowFilters((v) => !v)}
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[var(--surface-2)] ${showFilters ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
        >
          <SlidersHorizontal size={16} />
          {(kindFilter !== "all" || tagFilter != null || favOnly || collectionFilter != null) && (
            <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          )}
        </button>
      </div>
      {query.trim() && (
        <div
          role="group"
          aria-label="搜索结果导航"
          className="flex items-center gap-1 px-3 pt-1.5"
        >
          {searchHits.length === 0 ? (
            <p role="status" className="min-w-0 flex-1 text-xs leading-relaxed text-[var(--dim)]">
              没有命中「{query.trim()}」的卡片，换个关键词，或清掉筛选再试
            </p>
          ) : (
            <p
              role="status"
              aria-label={`第 ${currentHitIndex + 1} 个命中，共 ${searchHits.length} 个`}
              className="min-w-0 flex-1 text-xs text-[var(--dim)]"
            >
              命中{" "}
              <span className="font-medium tabular-nums text-[var(--text)]">
                {searchHitCountLabel(currentHitIndex, searchHits.length)}
              </span>
              <span className="hidden sm:inline"> · 回车跳下一个，Shift+回车跳上一个</span>
            </p>
          )}
          <button
            type="button"
            aria-label="上一个命中卡片"
            title="上一个命中（Shift+回车）"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(-1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35"
          >
            <ChevronUp size={18} />
          </button>
          <button
            type="button"
            aria-label="下一个命中卡片"
            title="下一个命中（回车）"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(1)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35"
          >
            <ChevronDown size={18} />
          </button>
        </div>
      )}
      {showFilters && (
      <div className="flex flex-wrap gap-1.5 px-3 pt-2">
        <button
          type="button"
          aria-label="筛选全部类型"
          aria-pressed={kindFilter === "all"}
          onClick={() => setKindFilter("all")}
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${kindFilter === "all" ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
        >
          全部
        </button>
        {order
          .filter((kind) => props.nodes.some((n) => n.kind === kind))
          .map((kind) => (
            <button
              key={kind}
              type="button"
              aria-label={`只看${KIND_META[kind].label}`}
              aria-pressed={kindFilter === kind}
              onClick={() =>
                setKindFilter((cur) => (cur === kind ? "all" : kind))
              }
              className={`rounded-full px-2.5 py-1 text-xs font-medium ${kindFilter === kind ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
            >
              {KIND_META[kind].label}
            </button>
          ))}
        <button
          type="button"
          aria-label="只看收藏"
          aria-pressed={favOnly}
          onClick={() => setFavOnly((v) => !v)}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${favOnly ? "bg-[var(--warning-soft)] text-[var(--warning)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
        >
          <Star size={11} fill={favOnly ? "currentColor" : "none"} /> 收藏
          {favCount > 0 ? ` ${favCount}` : ""}
        </button>
        {COLOR_MARKS.filter((mark) => props.nodes.some((n) => n.color === mark.key)).map((mark) => (
          <button
            key={`color-${mark.key}`}
            type="button"
            aria-label={`只看${mark.label}色标记的卡`}
            aria-pressed={colorFilter === mark.key}
            onClick={() => setColorFilter((cur) => (cur === mark.key ? null : mark.key))}
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${colorFilter === mark.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
          >
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: CARD_COLORS[mark.key] }} />
            {mark.label}
          </button>
        ))}
        {collectionCounts(props.nodes).map(({ name, count }) => (
          <button
            key={`collection-${name}`}
            type="button"
            aria-label={`只看收藏夹「${name}」`}
            aria-pressed={collectionFilter === name}
            onClick={() =>
              setCollectionFilter((cur) => (cur === name ? null : name))
            }
            className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${collectionFilter === name ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
          >
            <FolderHeart size={11} /> {name} {count}
          </button>
        ))}
        <button
          type="button"
          aria-label={`批量导出当前列表 ${filtered.length} 张卡为 Markdown`}
          disabled={filtered.length === 0}
          onClick={() => {
            const heading = collectionFilter
              ? `收藏夹「${collectionFilter}」`
              : favOnly
                ? "我的收藏"
                : "资产列表";
            void saveTextFile(
              assetListMarkdown(filtered, heading, (kind) => KIND_META[kind as Kind]?.label ?? kind),
              `${heading}-${exportStamp()}.md`,
              "text/markdown;charset=utf-8",
            ).then((result) => setExportMsg(saveNoticeText(result, `共 ${filtered.length} 张卡`)));
          }}
          className="flex items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] disabled:opacity-40"
        >
          <Download size={11} /> 批量导出当前列表 {filtered.length} 张
        </button>
        {exportMsg && (
          <span role="status" className="w-full text-xs text-[var(--dim)]">{exportMsg}</span>
        )}
        <TagCloud
          entries={tagCloud(props.nodes, (n) => tagsOf(n as CanvasNode))}
          activeTag={tagFilter}
          onToggleTag={(tag) => setTagFilter((cur) => (cur === tag ? null : tag))}
        />
        <CleanupSuggestions
          suggestions={cleanupSuggestions(props.nodes, props.edges, (n) => tagsOf(n as CanvasNode))}
          activeKey={cleanupFilter?.key ?? null}
          onPick={setCleanupFilter}
        />
        <Chip
          label="智能分组"
          ariaLabel="按智能标签分组显示资产（收藏在前）"
          pressed={smartGroup}
          onClick={() => setSmartGroup((v) => !v)}
        />
        <Chip
          label="常用优先"
          ariaLabel="按使用次数排序资产（连线与引用越多越靠前）"
          pressed={sortMode === "usage"}
          onClick={() => setSortMode((cur) => (cur === "usage" ? "default" : "usage"))}
        />
        <Chip
          label="最近使用"
          ariaLabel="按最近编辑时间排序资产"
          pressed={sortMode === "recent"}
          onClick={() => setSortMode((cur) => (cur === "recent" ? "default" : "recent"))}
        />
        {smartTags.map(({ tag, count }) => (
          <Chip
            key={`smart-${tag}`}
            label={`智能 · ${tag} ${count}`}
            ariaLabel={`只看智能标签 ${tag}（自动识别，不改卡片）`}
            pressed={tagFilter === tag}
            onClick={() => setTagFilter((cur) => (cur === tag ? null : tag))}
          />
        ))}
      </div>
      )}
      {similarFor && (
        <div aria-label={`与「${similarFor.title || "未命名"}」相似的卡`} className="mx-3 mt-2 rounded-2xl bg-[var(--surface-2)] px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Sparkles size={13} className="shrink-0 text-[var(--accent)]" />
            <p className="min-w-0 flex-1 truncate text-xs font-semibold">
              与「{similarFor.title || "未命名"}」相似
            </p>
            <button type="button" aria-label="关闭相似推荐" onClick={() => setSimilarForId(null)}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface)]">
              <X size={13} />
            </button>
          </div>
          {similar.length === 0 ? (
            <p className="pt-1 text-xs text-[var(--dim)]">还没找到相似的卡，给卡片补标题或标签后推荐会更准。</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              {similar.map(({ node, reasons }) => (
                <button key={node.id} type="button"
                  aria-label={`定位到相似卡「${node.title || "未命名"}」${reasons.length ? `（${reasons.join("，")}）` : ""}`}
                  title={reasons.join("，")}
                  onClick={() => props.onFocus(node)}
                  className="max-w-full truncate rounded-full bg-[var(--surface)] px-2.5 py-1 text-xs font-medium">
                  {node.title || "未命名"}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
        {filtered.length === 0 &&
          (props.nodes.length === 0 ? (
            <EmptyState
              icon={<Layers size={24} />}
              title="画布还是空的"
              hint="建第一张人物卡后，这里会按分组汇总画布资产，点任意一行就能飞过去。"
              actionLabel="新建人物卡"
              onAction={props.onCreateCharacter}
            />
          ) : (
            <EmptyState
              icon={<Search size={24} />}
              title="没有符合的卡"
              hint="换个关键词，或者清掉类型 / 标签 / 收藏筛选再看。"
              actionLabel="清除全部筛选"
              onAction={() => {
                setQuery("");
                setKindFilter("all");
                setTagFilter(null);
                setFavOnly(false);
                setCollectionFilter(null);
                setColorFilter(null);
                setCleanupFilter(null);
              }}
            />
          ))}
        {sortMode !== "default"
          ? shown.map((n, i) => renderRow(n, i))
          : smartGroup
          ? smartGroupsOf(shown).map((group) => (
              <div key={group.label} className="mb-1">
                <p className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-[var(--dim)]">
                  {group.label} · {group.nodes.length}
                </p>
                {group.nodes.map((n, i) => renderRow(n, i))}
              </div>
            ))
          : (<>
        {frames.map((frame) => (
          <div key={frame.id} className="mb-1">
            {renderRow(frame, 0)}
            {membersOf(frame).map((n, i) => renderRow(n, i, true))}
          </div>
        ))}
        {order
          .filter((kind) => kind !== "frame")
          .map((kind) => {
            const group = ungrouped.filter((n) => n.kind === kind);
            if (group.length === 0) return null;
            return (
              <div key={kind} className="mb-1">
                <p className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-[var(--dim)]">
                  {KIND_META[kind].label} · {group.length}
                </p>
                {group.map((n, i) => renderRow(n, i))}
              </div>
            );
          })}
          </>)}
      </div>
      {filtered.length > visibleLimit && (
        <button
          type="button"
          aria-label="显示更多卡片"
          onClick={() => setVisibleLimit((v) => v + 150)}
          className="mx-3 mb-3 rounded-full bg-[var(--surface-2)] px-3 py-2 text-xs font-medium text-[var(--dim)] hover:text-[var(--text)]"
        >
          显示更多（已显示 {visibleLimit} / 共 {filtered.length} 张）
        </button>
      )}
    </aside>
  );
}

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
      <div className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2.5">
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

/** Saved viewport bookmarks hanging off the zoom cluster. */
export function BookmarkMenu(props: {
  leaving: boolean;
  boardId: number;
  viewport: Viewport;
  onJump: (v: Viewport) => void;
  onClose: () => void;
  showNotice: (t: string) => void;
}) {
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const bookmarksQuery = useQuery({
    queryKey: ["bookmarks", props.boardId],
    queryFn: () => api.listBookmarks({ boardId: props.boardId }),
    retry: 1,
  });
  const bookmarks = bookmarksQuery.data?.bookmarks ?? [];
  const invalidate = () =>
    void queryClient.invalidateQueries({
      queryKey: ["bookmarks", props.boardId],
    });
  const create = useMutation({
    mutationFn: () =>
      api.createBookmark({
        boardId: props.boardId,
        name: name.trim(),
        x: props.viewport.x,
        y: props.viewport.y,
        k: props.viewport.k,
      }),
    onSuccess: ({ name: saved }) => {
      setName("");
      invalidate();
      props.showNotice(`视角「${saved}」已保存，点书签一键跳回`);
    },
    onError: () => props.showNotice("保存视角失败，请再试一次"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteBookmark({ id }),
    onSuccess: invalidate,
    onError: () => props.showNotice("删除书签失败，请再试一次"),
  });
  // Bookmark naming （画布书签命名）: rename in place, Enter/✓ saves.
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draftName, setDraftName] = useState("");
  const rename = useMutation({
    mutationFn: (input: { id: number; name: string }) =>
      api.renameBookmark(input),
    onSuccess: ({ name: saved }) => {
      setEditingId(null);
      invalidate();
      props.showNotice(`书签已改名为「${saved}」`);
    },
    onError: () => props.showNotice("改名失败，请再试一次"),
  });
  return (
    <div
      data-popup
      role="menu"
      aria-label="书签视角菜单"
      className={`glass-panel menu-panel absolute bottom-full left-0 z-50 mb-2 ${props.leaving ? "menu-out leaving" : "menu-in"}`}
      style={{ transformOrigin: "0 100%" }}
    >
      <div className="flex items-center gap-1 pb-1 pl-2.5 pr-1 pt-1.5">
        <p className="flex-1 text-sm font-semibold tracking-tight">
          书签视角
        </p>
        <button
          type="button"
          aria-label="关闭书签菜单"
          onClick={props.onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <X size={15} />
        </button>
      </div>
      <form
        className="flex gap-1.5 px-1"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <input
          aria-label="书签视角名称"
          value={name}
          {...FIELDS.createBookmark.name}
          onChange={(e) => setName(e.target.value)}
          placeholder={`视角 ${bookmarks.length + 1}（可改名）`}
          className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
        />
        <button
          type="submit"
          aria-label="保存当前视角"
          disabled={create.isPending}
          className="shrink-0 rounded-full bg-[var(--accent)] px-3.5 py-2 text-sm font-medium text-[var(--on-accent)] disabled:opacity-50"
        >
          保存当前
        </button>
      </form>
      <div className="mt-2 max-h-56 overflow-y-auto">
        {bookmarksQuery.isPending ? (
          <p className="px-2.5 py-3 text-sm text-[var(--dim)]">加载中…</p>
        ) : bookmarksQuery.isError ? (
          <div className="px-2.5 py-3">
            <p className="text-sm text-[var(--dim)]">书签没读出来。</p>
            <button
              type="button"
              aria-label="重新读取书签视角"
              onClick={() => void bookmarksQuery.refetch()}
              className="mt-2 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-xs font-medium"
            >
              重新读取
            </button>
          </div>
        ) : bookmarks.length === 0 ? (
          <p className="px-2.5 py-3 text-sm leading-relaxed text-[var(--dim)]">
            还没有书签。
          </p>
        ) : (
          bookmarks.map((b) => (
            <div key={b.id} className="flex items-center gap-1">
              {editingId === b.id ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draftName.trim()) rename.mutate({ id: b.id, name: draftName.trim() });
                  }}
                >
                  <input
                    aria-label={`书签「${b.name}」的新名称`}
                    value={draftName}
                    {...FIELDS.renameBookmark.name}
                    autoFocus
                    onChange={(e) => setDraftName(e.target.value)}
                    className="min-w-0 flex-1 rounded-full border border-transparent bg-[var(--surface-2)] px-3 py-1.5 text-sm outline-none focus:border-[var(--accent)]"
                  />
                  <button type="submit" aria-label="保存书签新名称" disabled={rename.isPending || !draftName.trim()}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-50">
                    <Check size={14} />
                  </button>
                </form>
              ) : (
              <>
              <button
                type="button"
                aria-label={`跳到视角「${b.name}」`}
                onClick={() => props.onJump({ x: b.x, y: b.y, k: b.k })}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
              >
                <Bookmark size={14} className="shrink-0 text-[var(--accent)]" />
                <span className="min-w-0 flex-1 truncate">{b.name}</span>
                <span className="shrink-0 text-[11px] tabular-nums text-[var(--dim)]">
                  {Math.round(b.k * 100)}%
                </span>
              </button>
              <button
                type="button"
                aria-label={`给书签「${b.name}」改名`}
                onClick={() => { setEditingId(b.id); setDraftName(b.name); }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)]"
              >
                <SquarePen size={14} />
              </button>
              <button
                type="button"
                aria-label={`删除书签「${b.name}」`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(b.id)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)] disabled:opacity-50"
              >
                <Trash2 size={14} />
              </button>
              </>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
