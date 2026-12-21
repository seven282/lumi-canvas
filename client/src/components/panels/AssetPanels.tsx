import { buildSearchIndex, searchIndexQuery } from "../../lib/search-index";
import { orderSearchHits, searchHitCountLabel } from "../../lib/search-hits";
import { KIND_META } from "../../lib/kind-meta";
import { frameMembers, groupShownByFrame, isFavorite, tagsOf } from "../../lib/node-utils";
import { CARD_COLORS, ICON_SIZE } from "../../lib/tokens";
import { COLOR_MARKS } from "../../lib/batch-edit";
import { assetUsageCounts, similarNodes, smartGroupsOf, sameNodeContent, smartTagCounts, smartTagsOf, sortAssets, type AssetSortMode } from "../../lib/smart-assets";
import { assetListMarkdown, collectionCounts, collectionOf } from "../../lib/collections";
import { exportStamp, saveNoticeText, saveTextFile } from "../../lib/save-file";
import { type CanvasEdge, type CanvasNode, type Kind } from "../../lib/types";
import { Button, IconButton, ToggleChip } from "../ui/Button";
import { Chip } from "../ui/Form";
import { EmptyState } from "../ui/Feedback";
import { Input } from "../ui/Input";
import { AssetsHeader } from "./BoardMenu";
import { AssetRow } from "./AssetRow";
import { CleanupSuggestions, TagCloud } from "./AssetInsights";
import { cleanupSuggestions, tagCloud, type CleanupSuggestion } from "../../lib/asset-insights";
import { AssetHealth, type StatusFilter } from "./AssetHealth";
import { SmartAlbumGrid } from "./SmartAlbumGrid";
import { smartAlbums, type SmartAlbum } from "../../lib/smart-album";
import { cardStatusOf } from "../../lib/card-status";
import { ChevronDown, ChevronUp, Download, FolderHeart, Layers, Search, SlidersHorizontal, Sparkles, Star, X } from "lucide-react";
import { type Dispatch, type SetStateAction, useEffect, useMemo, useRef, useState } from "react";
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
  // Smart albums （智能相册）: picture cards by time; picking one
  // filters this same list to its pictures.
  const [albumView, setAlbumView] = useState(false);
  const [albumFilter, setAlbumFilter] = useState<SmartAlbum | null>(null);
  const [cleanupFilter, setCleanupFilter] = useState<CleanupSuggestion | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(null);
  const [sortMode, setSortMode] = useState<AssetSortMode>("default");
  // #392: geometry-only changes (drag frames) reuse the
  // previous node array for derivations — content identity
  // (id/title/kind/color/data ref/image) is what they read.
  const stableRef = useRef<CanvasNode[]>(props.nodes);
  const stableNodes = useMemo(() => {
    if (!sameNodeContent(stableRef.current, props.nodes))
      stableRef.current = props.nodes;
    return stableRef.current;
  }, [props.nodes]);
  // Fix 284: O(N) derivations memoised on nodes + filter inputs.
  const usageCounts = useMemo(() => assetUsageCounts(stableNodes, props.edges), [stableNodes, props.edges]);
  // Big boards: render in slices so opening the list stays instant.
  const [visibleLimit, setVisibleLimit] = useState(150);
  const order: Kind[] = ["frame", "ui", "text", "shape", "subject", "character", "audio", "lottie", "ipadapter", "instantid", "shot", "prompt", "image", "comment", "note"];
  const allTags = useMemo(() => [...new Set(stableNodes.flatMap((n) => tagsOf(n)))].sort((a, b) => a.localeCompare(b, "zh-CN")), [stableNodes]);
  const favCount = useMemo(() => stableNodes.filter((n) => isFavorite(n)).length, [stableNodes]);
  // Derived tags (not saved on cards): filter chips + search merge.
  const smartTags = useMemo(() => smartTagCounts(stableNodes, allTags), [stableNodes, allTags]);
  const similarFor = props.nodes.find((n) => n.id === similarForId) ?? null;
  const similar = useMemo(() => (similarFor ? similarNodes(similarFor, stableNodes) : []), [similarFor, stableNodes]);
  const kindsPresent = useMemo(() => new Set(stableNodes.map((n) => n.kind)), [stableNodes]);
  const colorsPresent = useMemo(() => new Set(stableNodes.map((n) => n.color)), [stableNodes]);
  const collections = useMemo(() => collectionCounts(stableNodes), [stableNodes]);
  const tagEntries = useMemo(() => tagCloud(stableNodes, (n) => tagsOf(n as CanvasNode)), [stableNodes]);
  const cleanup = useMemo(() => cleanupSuggestions(stableNodes, props.edges, (n) => tagsOf(n as CanvasNode)), [stableNodes, props.edges]);
  const albums = useMemo(() => (albumView ? smartAlbums(stableNodes, Date.now()) : []), [albumView, stableNodes]);
  const nodeById = useMemo(() => new Map(stableNodes.map((n) => [n.id, n])), [stableNodes]);
  const assetSearchIndex = useMemo(
    () =>
      buildSearchIndex(
        stableNodes.map((n) => ({
          id: n.id,
          title: n.title || "",
          tags: [...tagsOf(n), ...smartTagsOf(n)].join(" "),
          kind: n.kind,
          color: n.color,
          kindLabel: KIND_META[n.kind].label,
          fieldValues: Object.entries(n.data).filter(([k]) => k !== "uiDesign" && k !== "layers").map(([, v]) => v),
        })),
      ),
    [stableNodes],
  );
  const matchedIds = useMemo(() => query.trim() ? new Set(searchIndexQuery(assetSearchIndex, query, props.nodes.length).map((hit) => hit.id)) : null, [assetSearchIndex, query, props.nodes.length]);
  const filtered = useMemo(() => props.nodes.filter((n) => {
    if (kindFilter !== "all" && n.kind !== kindFilter) return false;
    if (tagFilter && !tagsOf(n).includes(tagFilter) && !smartTagsOf(n).includes(tagFilter)) return false;
    if (favOnly && !isFavorite(n)) return false;
    if (collectionFilter && collectionOf(n) !== collectionFilter) return false;
    if (colorFilter && n.color !== colorFilter) return false;
    if (cleanupFilter && !cleanupFilter.nodeIds.includes(n.id)) return false;
    if (statusFilter && (cardStatusOf(n.data)?.key ?? "none") !== statusFilter) return false;
    if (albumFilter && !albumFilter.nodeIds.includes(n.id)) return false;
    return matchedIds == null || matchedIds.has(n.id);
  }), [props.nodes, kindFilter, tagFilter, favOnly, collectionFilter, colorFilter, cleanupFilter, statusFilter, albumFilter, matchedIds]);
  // Search-result navigation: while searching, the visible hits
  // (search + active filters) form the walk list, in canvas reading
  // order. Report it up so prev/next works from the panel and from
  // the floating capsule after the panel closes; the current hit
  // survives list changes as long as it is still a hit.
  const searchHits = useMemo(() => (query.trim() ? orderSearchHits(filtered) : []), [query, filtered]);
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
  const shown = useMemo(() => sortAssets(filtered, sortMode, usageCounts).slice(0, visibleLimit), [filtered, sortMode, usageCounts, visibleLimit]);
  const frames = useMemo(() => shown.filter((n) => n.kind === "frame"), [shown]);
  const smartGroups = useMemo(() => (smartGroup ? smartGroupsOf(shown) : []), [smartGroup, shown]);
  // Review 156: one frameMembersById sweep (memoised on the node
  // list + shown ids) instead of rescanning every node per frame
  // for groupedIds and again per frame while rendering.
  const shownIdsKey = shown.map((n) => n.id).join(",");
  const grouping = useMemo(() => {
    const shownIds = shownIdsKey ? shownIdsKey.split(",").map(Number) : [];
    const byId = new Map(props.nodes.map((n) => [n.id, n]));
    const shownNodes = shownIds
      .map((id) => byId.get(id))
      .filter((n): n is CanvasNode => n != null);
    return groupShownByFrame(props.nodes, shownNodes);
  }, [props.nodes, shownIdsKey]);
  const membersOf = (frame: CanvasNode) =>
    grouping.membersByFrameId.get(frame.id) ?? [];
  const ungrouped = grouping.ungrouped;

  const renderRow = (n: CanvasNode, i: number, indent = false) => (
    <AssetRow
      key={n.id}
      node={n}
      index={i}
      indent={indent}
      query={query}
      isCurrentHit={n.id === currentHitId}
      isSimilar={n.id === similarForId}
      onToggleSimilar={(id) => setSimilarForId((cur) => (cur === id ? null : id))}
      sortMode={sortMode}
      usageCount={usageCounts.get(n.id) ?? 0}
      frameMemberCount={n.kind === "frame" ? frameMembers(n, props.nodes).length : 0}
      onFocus={props.onFocus}
      onPreview={props.onPreview}
      onToggleHidden={props.onToggleHidden}
      onToggleFavorite={props.onToggleFavorite}
    />
  );

  return (
    <aside
      aria-label="资产管理：画布资产"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-panel flex h-full w-full shrink-0 flex-col border-r border-border bg-surface sm:w-85`}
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
            size={ICON_SIZE.sm}
            className="ui-icon-inset"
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
        <IconButton
          aria-label="筛选：类型、收藏与标签"
          aria-expanded={showFilters}
          title="筛选"
          onClick={() => setShowFilters((v) => !v)}
          active={showFilters} className="relative shrink-0 justify-center"
        >
          <SlidersHorizontal size={16} />
          {(kindFilter !== "all" || tagFilter != null || favOnly || collectionFilter != null) && (
            <span aria-hidden="true" className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent" />
          )}
        </IconButton>
      </div>
      {query.trim() && (
        <div
          role="group"
          aria-label="搜索结果导航"
          className="flex items-center gap-1 px-3 pt-1.5"
        >
          {searchHits.length === 0 ? (
            <p role="status" className="min-w-0 flex-1 text-xs leading-relaxed text-dim">
              没有命中「{query.trim()}」的卡片，换个关键词，或清掉筛选再试
            </p>
          ) : (
            <p
              role="status"
              aria-label={`第 ${currentHitIndex + 1} 个命中，共 ${searchHits.length} 个`}
              className="min-w-0 flex-1 text-xs text-dim"
            >
              命中{" "}
              <span className="font-medium tabular-nums text-text">
                {searchHitCountLabel(currentHitIndex, searchHits.length)}
              </span>
              <span className="hidden sm:inline"> · 回车跳下一个，Shift+回车跳上一个</span>
            </p>
          )}
          <IconButton
            aria-label="上一个命中卡片"
            title="上一个"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(-1)}
            size={44} className="shrink-0 justify-center"
          >
            <ChevronUp size={18} />
          </IconButton>
          <IconButton
            aria-label="下一个命中卡片"
            title="下一个命中（回车）"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(1)}
            size={44} className="shrink-0 justify-center"
          >
            <ChevronDown size={18} />
          </IconButton>
        </div>
      )}
      {showFilters && (
      <div className="flex flex-wrap gap-1.5 px-3 pt-2">
        <ToggleChip
          aria-label="筛选全部类型"
          aria-pressed={kindFilter === "all"}
          onClick={() => setKindFilter("all")}
          active={kindFilter === "all"} size="xs" className="px-2.5 py-1 text-xs"
        >
          全部
        </ToggleChip>
        {order
          .filter((kind) => kindsPresent.has(kind))
          .map((kind) => (
            <ToggleChip
              key={kind}
              aria-label={`只看${KIND_META[kind].label}`}
              aria-pressed={kindFilter === kind}
              onClick={() =>
                setKindFilter((cur) => (cur === kind ? "all" : kind))
              }
              active={kindFilter === kind} size="xs" className="px-2.5 py-1 text-xs text-dim"
            >
              {KIND_META[kind].label}
            </ToggleChip>
          ))}
        <ToggleChip
          aria-label="只看收藏"
          aria-pressed={favOnly}
          onClick={() => setFavOnly((v) => !v)}
          active={favOnly} tone="warning" size="xs" className="gap-1 px-2.5 py-1 text-xs"
        >
          <Star size={11} fill={favOnly ? "currentColor" : "none"} /> 收藏
          {favCount > 0 ? ` ${favCount}` : ""}
        </ToggleChip>
        {COLOR_MARKS.filter((mark) => colorsPresent.has(mark.key)).map((mark) => (
          <ToggleChip
            key={`color-${mark.key}`}
            aria-label={`只看${mark.label}色标记的卡`}
            aria-pressed={colorFilter === mark.key}
            onClick={() => setColorFilter((cur) => (cur === mark.key ? null : mark.key))}
            active={colorFilter === mark.key} size="xs" className="gap-1 px-2.5 py-1 text-xs"
          >
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: CARD_COLORS[mark.key] }} />
            {mark.label}
          </ToggleChip>
        ))}
        {collections.map(({ name, count }) => (
          <ToggleChip
            key={`collection-${name}`}
            aria-label={`只看收藏夹「${name}」`}
            aria-pressed={collectionFilter === name}
            onClick={() =>
              setCollectionFilter((cur) => (cur === name ? null : name))
            }
            active={collectionFilter === name} size="xs" className="gap-1 px-2.5 py-1 text-xs text-dim"
          >
            <FolderHeart size={11} /> {name} {count}
          </ToggleChip>
        ))}
        <Button variant="ghost" size="sm" className="gap-1 text-accent"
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
        >
          <Download size={11} /> 批量导出当前列表 {filtered.length} 张
        </Button>
        {exportMsg && (
          <span role="status" className="w-full text-xs text-dim">{exportMsg}</span>
        )}
        <TagCloud
          entries={tagEntries}
          activeTag={tagFilter}
          onToggleTag={(tag) => setTagFilter((cur) => (cur === tag ? null : tag))}
        />
        <AssetHealth
          nodes={props.nodes}
          edges={props.edges}
          boardId={props.boardId}
          statusFilter={statusFilter}
          onStatusFilter={setStatusFilter}
          onFocus={props.onFocus}
        />
        <CleanupSuggestions
          suggestions={cleanup}
          activeKey={cleanupFilter?.key ?? null}
          onPick={setCleanupFilter}
        />
        <Chip
          label="智能相册"
          ariaLabel="按时间看图片相册（今天 / 本周 / 本月 / 更早）"
          pressed={albumView}
          onClick={() => setAlbumView((v) => !v)}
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
        <div aria-label={`与「${similarFor.title || "未命名"}」相似的卡`} className="mx-3 mt-2 rounded-card bg-surface-2 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <Sparkles size={ICON_SIZE.xs} className="shrink-0 text-accent" />
            <p className="min-w-0 flex-1 truncate text-xs font-semibold" title={`与「${similarFor.title || "未命名"}」相似`}>
              与「{similarFor.title || "未命名"}」相似
            </p>
            <IconButton  aria-label="关闭相似推荐" onClick={() => setSimilarForId(null)}
              variant="row" size={24} className="ui-icon-center">
              <X size={ICON_SIZE.xs} />
            </IconButton>
          </div>
          {similar.length === 0 ? (
            <p className="pt-1 text-xs text-dim">还没找到相似的卡，给卡片补标题或标签后推荐会更准。</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              {similar.map(({ node, reasons }) => (
                <Button variant="surface" size="sm" className="max-w-full truncate" key={node.id}
                  aria-label={`定位到相似卡「${node.title || "未命名"}」${reasons.length ? `（${reasons.join("，")}）` : ""}`}
                  title={reasons.join("，")}
                  onClick={() => props.onFocus(node)}
                  >
                  {node.title || "未命名"}
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
      {albumFilter && !albumView && (
        <div className="mx-3 mt-2 flex items-center gap-1.5 rounded-full bg-accent-soft py-1 pl-3 pr-1 text-xs font-medium">
          <span className="min-w-0 flex-1 truncate" title={`相册 · ${albumFilter.label}（${albumFilter.count} 张图）`}>
            相册 · {albumFilter.label}（{albumFilter.count} 张图）
          </span>
          <IconButton
            aria-label="退出相册筛选，看全部资产"
            onClick={() => setAlbumFilter(null)}
            variant="row" size={24} className="ui-icon-center"
          >
            <X size={ICON_SIZE.xs} />
          </IconButton>
        </div>
      )}
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-1.5 py-1.5">
        {albumView ? (
          <SmartAlbumGrid
            albums={albums}
            nodeById={nodeById}
            onPick={(album) => {
              setAlbumFilter(album);
              setAlbumView(false);
            }}
          />
        ) : (
          <>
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
                setAlbumFilter(null);
              }}
            />
          ))}
        {sortMode !== "default"
          ? shown.map((n, i) => renderRow(n, i))
          : smartGroup
          ? smartGroups.map((group) => (
              <div key={group.label} className="mb-1">
                <p className="px-2 pb-0.5 pt-1.5 text-xs font-medium text-dim">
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
                <p className="px-2 pb-0.5 pt-1.5 text-xs font-medium text-dim">
                  {KIND_META[kind].label} · {group.length}
                </p>
                {group.map((n, i) => renderRow(n, i))}
              </div>
            );
          })}
          </>)}
          </>
        )}
      </div>
      {!albumView && filtered.length > visibleLimit && (
        <Button variant="ghost" size="sm" className="mx-3 mb-3 text-dim hover:text-text"
          aria-label="显示更多卡片"
          onClick={() => setVisibleLimit((v) => v + 150)}
        >
          显示更多（已显示 {visibleLimit} / 共 {filtered.length} 张）
        </Button>
      )}
    </aside>
  );
}

export { BookmarkMenu } from "./BookmarkMenu";

// v1.3.4 split: the cross-project library lives in LibraryPanel.tsx.
export { LibraryPanel, type LibraryItem } from "./LibraryPanel";
