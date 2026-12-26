import type { AssetsTab, NodeFn } from "../../lib/app-shared"; import { buildSearchIndex, searchIndexQuery } from "../../lib/search-index";
import { orderSearchHits, searchHitCountLabel } from "../../lib/search-hits";
import { KIND_META } from "../../lib/kind-meta";
import { groupShownByFrame, isFavorite, tagsOf } from "../../lib/node-utils";
import { CARD_COLORS, ICON_SIZE } from "../../lib/tokens";
import { COLOR_MARKS } from "../../lib/batch-edit";
import { assetUsageCounts, similarNodes, smartGroupsOf, sameNodeContent, smartTagCounts, smartTagsOf, sortAssets, type AssetSortMode } from "../../lib/smart-assets";
import { assetListMarkdown, collectionOf } from "../../lib/collections";
import { exportStamp, saveNoticeText, saveTextFile, MARKDOWN_MIME } from "../../lib/save-file";
import type { CanvasEdge, CanvasNode, Kind } from "../../lib/types";
import { Button, IconButton, ToggleChip } from "../ui/Button";
import { Chip } from "../ui/Form";
import { EmptyState } from "../ui/Feedback";
import { Input } from "../ui/Input";
import { AssetsHeader } from "./CardTemplatesPanel";
import { AssetRow } from "./AssetRow";
import { CleanupSuggestions, TagCloud } from "./AssetInsights";
import { cleanupSuggestions, tagCloud, type CleanupSuggestion } from "../../lib/asset-insights";
import { AssetHealth, type StatusFilter } from "./AssetHealth";
import { SmartAlbumGrid } from "./SmartAlbumGrid";
import { smartAlbums, type SmartAlbum } from "../../lib/smart-album";
import { cardStatusOf } from "../../lib/card-status";
import { ChevronDown, ChevronUp, Download, FolderHeart, Layers, Search, SlidersHorizontal, Sparkles, Star, X } from "lucide-react";
import { type Dispatch, type SetStateAction, useEffect, useMemo, useRef, useState } from "react";
/** Card-search nav state, owned by the canvas (outlives panel). */
export interface CardSearchNav {
  boardId: number | null;
  query: string;
  /** Hit card ids in canvas reading order. */
  hitIds: number[];
  currentId: number | null;
}
export function AssetList(props: {
  leaving: boolean;
  tab: AssetsTab;
  onTabChange: (tab: AssetsTab) => void;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  boardId: number | null;
  searchNav: CardSearchNav | null;
  onSearchNavChange: Dispatch<SetStateAction<CardSearchNav | null>>;
  onSearchNavStep: (delta: number) => void;
  onFocus: NodeFn;
  onClose: () => void;
  onPreview: NodeFn;
  onToggleFavorite: NodeFn;
  onToggleHidden: NodeFn;
  onCreateCharacter: () => void;
  readOnly?: boolean;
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
  const [albumView, setAlbumView] = useState(false);
  const [albumFilter, setAlbumFilter] = useState<SmartAlbum | null>(null);
  const [cleanupFilter, setCleanupFilter] = useState<CleanupSuggestion | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(null);
  const [sortMode, setSortMode] = useState<AssetSortMode>("default");
  // (id/title/kind/color/data ref/image) is what they read.
  const stableRef = useRef<CanvasNode[]>(props.nodes);
  const stableNodes = useMemo(() => {
    if (!sameNodeContent(stableRef.current, props.nodes))
      stableRef.current = props.nodes;
    return stableRef.current;
  }, [props.nodes]);
  const usageCounts = useMemo(() => assetUsageCounts(stableNodes, props.edges), [stableNodes, props.edges]);
  const [visibleLimit, setVisibleLimit] = useState(150);
  // #614: new board/filter restarts slicing (old-phone DOM cap).
  const filterKey = [props.boardId, query, kindFilter, tagFilter, favOnly,
    collectionFilter, colorFilter, cleanupFilter?.key, statusFilter,
    albumFilter?.key].join("|");
  const [limitKey, setLimitKey] = useState(filterKey);
  if (limitKey !== filterKey) { setLimitKey(filterKey); setVisibleLimit(150); }
  const order: Kind[] = ["frame", "ui", "text", "shape", "subject", "character", "audio", "lottie", "ipadapter", "instantid", "shot", "prompt", "image", "comment", "note"];
  // v1.7.23 one-pass derivations (was ~9 traversals).
  const derived = useMemo(() => {
    const tagsById = new Map<number, string[]>(), smartById = new Map<number, string[]>();
    const tagSet = new Set<string>(), kindsPresent = new Set<Kind>(), colorsPresent = new Set<string>();
    const collMap = new Map<string, number>();
    let favCount = 0;
    for (const n of stableNodes) {
      const tags = tagsOf(n);
      tagsById.set(n.id, tags); smartById.set(n.id, smartTagsOf(n));
      for (const t of tags) tagSet.add(t);
      if (isFavorite(n)) favCount++;
      kindsPresent.add(n.kind); colorsPresent.add(n.color);
      const c = collectionOf(n); if (c) collMap.set(c, (collMap.get(c) ?? 0) + 1);
    }
    return { tagsById, smartById, favCount, kindsPresent, colorsPresent,
      allTags: [...tagSet].sort((a, b) => a.localeCompare(b, "zh-CN")),
      collections: [...collMap.entries()].map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-CN")) };
  }, [stableNodes]);
  const { allTags, favCount, kindsPresent, colorsPresent, collections, tagsById, smartById } = derived;
  const smartTags = useMemo(() => smartTagCounts(stableNodes, allTags, 8, smartById), [stableNodes, allTags, smartById]);
  const similarFor = props.nodes.find((n) => n.id === similarForId) ?? null;
  const similar = useMemo(() => (similarFor ? similarNodes(similarFor, stableNodes) : []), [similarFor, stableNodes]);
  const tagEntries = useMemo(() => tagCloud(stableNodes, (n) => tagsById.get((n as CanvasNode).id) ?? []), [stableNodes, tagsById]);
  const cleanup = useMemo(() => cleanupSuggestions(stableNodes, props.edges, (n) => tagsById.get(n.id) ?? []), [stableNodes, props.edges, tagsById]);
  const albums = useMemo(() => (albumView ? smartAlbums(stableNodes, Date.now()) : []), [albumView, stableNodes]);
  const nodeById = useMemo(() => new Map(stableNodes.map((n) => [n.id, n])), [stableNodes]);
  const assetSearchIndex = useMemo(() => buildSearchIndex(stableNodes.map((n) => ({
    id: n.id, title: n.title || "", kind: n.kind, color: n.color,
    tags: [...(tagsById.get(n.id) ?? []), ...(smartById.get(n.id) ?? [])].join(" "),
    kindLabel: KIND_META[n.kind].label,
    fieldValues: Object.entries(n.data).filter(([k]) => k !== "uiDesign" && k !== "layers").map(([, v]) => v),
  }))), [stableNodes, tagsById, smartById]);
  const matchedIds = useMemo(() => query.trim() ? new Set(searchIndexQuery(assetSearchIndex, query, props.nodes.length).map((hit) => hit.id)) : null, [assetSearchIndex, query, props.nodes.length]);
  const filtered = useMemo(() => {
    const cleanupIds = cleanupFilter ? new Set(cleanupFilter.nodeIds) : null;
    const albumIds = albumFilter ? new Set(albumFilter.nodeIds) : null;
    return props.nodes.filter((n) => {
      if (kindFilter !== "all" && n.kind !== kindFilter) return false;
      if (tagFilter && !(tagsById.get(n.id) ?? tagsOf(n)).includes(tagFilter) && !(smartById.get(n.id) ?? smartTagsOf(n)).includes(tagFilter)) return false;
      if (favOnly && !isFavorite(n)) return false;
      if (collectionFilter && collectionOf(n) !== collectionFilter) return false;
      if (colorFilter && n.color !== colorFilter) return false;
      if ((cleanupIds && !cleanupIds.has(n.id)) || (albumIds && !albumIds.has(n.id))) return false;
      if (statusFilter && (cardStatusOf(n.data)?.key ?? "none") !== statusFilter) return false;
      return matchedIds == null || matchedIds.has(n.id);
    });
  }, [props.nodes, kindFilter, tagFilter, favOnly, collectionFilter, colorFilter, cleanupFilter, statusFilter, albumFilter, matchedIds, tagsById, smartById]);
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
      // Only a user-cleared search wipes the capsule, not remount.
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
    props.searchNav && props.searchNav.boardId === props.boardId ? props.searchNav.currentId : null;
  const currentHitIndex =
    currentHitId == null ? -1 : searchHitIds.indexOf(currentHitId);
  useEffect(() => {
    if (currentHitId == null) return;
    document
      .getElementById(`asset-row-${currentHitId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [currentHitId]);

  // Frame members list under their frame; rest group by kind.
  const shown = useMemo(() => sortAssets(filtered, sortMode, usageCounts).slice(0, visibleLimit), [filtered, sortMode, usageCounts, visibleLimit]);
  const frames = useMemo(() => shown.filter((n) => n.kind === "frame"), [shown]);
  const smartGroups = useMemo(() => (smartGroup ? smartGroupsOf(shown) : []), [smartGroup, shown]);
  // for groupedIds and again per frame while rendering.
  const shownIdsKey = shown.map((n) => n.id).join(",");
  const grouping = useMemo(() => {
    const shownIds = shownIdsKey ? shownIdsKey.split(",").map(Number) : [];
    const byId = new Map(props.nodes.map((n) => [n.id, n]));
    const shownNodes = shownIds .map((id) => byId.get(id)) .filter((n): n is CanvasNode => n != null);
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
      frameMemberCount={n.kind === "frame" ? (grouping.memberCounts.get(n.id) ?? 0) : 0}
      onFocus={props.onFocus}
      onPreview={props.onPreview}
      onToggleHidden={props.onToggleHidden}
      onToggleFavorite={props.onToggleFavorite}
      readOnly={props.readOnly}
    />
  );

  return (
    <aside
      aria-label="资产管理：画布资产"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"}`}
    >
      <AssetsHeader
        tab={props.tab}
        onTabChange={props.onTabChange}
        countLabel={`节点 ${props.nodes.length}`}
        onClose={props.onClose}
      />
      <div className="u-row15 px-3 pt-2.5">
        <div className="relative u-mf">
          <Search size={ICON_SIZE.sm} className="ui-icon-inset" />
          <Input
            aria-label="搜索卡片"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索节点（空格分词，#标签，-排除）…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              // Enter walks the hits (Shift+Enter backwards), like find-in-page. Never hijack Enter while an IME is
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
          data-tooltip-text="筛选"
          onClick={() => setShowFilters((v) => !v)}
          active={showFilters} className="relative shrink-0 justify-center"
        >
          <SlidersHorizontal size={ICON_SIZE.md} />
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
            <p role="status" className="u-mf text-xs leading-relaxed text-dim">
              没有命中「{query.trim()}」的卡片，换个关键词，或清掉筛选再试
            </p>
          ) : (
            <p
              role="status"
              aria-label={`第 ${currentHitIndex + 1} 个命中，共 ${searchHits.length} 个`}
              className="u-mf u-xs-dim"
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
            data-tooltip-text="上一个"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(-1)}
            size={44} className="shrink-0 justify-center"
          >
            <ChevronUp size={ICON_SIZE.md} />
          </IconButton>
          <IconButton
            aria-label="下一个命中卡片"
            data-tooltip-text="下一个命中（回车）"
            disabled={searchHits.length === 0}
            onClick={() => props.onSearchNavStep(1)}
            size={44} className="shrink-0 justify-center"
          >
            <ChevronDown size={ICON_SIZE.md} />
          </IconButton>
        </div>
      )}
      {showFilters && (
      <div className="u-wrap15 px-3 pt-2">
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
              active={kindFilter === kind} size="xs" className="px-2.5 py-1 u-xs-dim"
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
          <Star size={ICON_SIZE.badge} fill={favOnly ? "currentColor" : "none"} /> 收藏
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
            active={collectionFilter === name} size="xs" className="gap-1 px-2.5 py-1 u-xs-dim"
          >
            <FolderHeart size={ICON_SIZE.badge} /> {name} {count}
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
              MARKDOWN_MIME,
            ).then((result) => setExportMsg(saveNoticeText(result, `共 ${filtered.length} 张卡`)));
          }}
        >
          <Download size={ICON_SIZE.badge} /> 批量导出当前列表 {filtered.length} 张
        </Button>
        {exportMsg && (<span role="status" className="w-full u-xs-dim">{exportMsg}</span>)}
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
        <div aria-label={`与「${similarFor.title || "未命名"}」相似的卡`} className="mx-3 mt-2 u-card2 px-3 py-2">
          <div className="u-row15">
            <Sparkles size={ICON_SIZE.xs} className="u-ic-ac" />
            <p className="u-mf truncate text-xs font-semibold" title={`与「${similarFor.title || "未命名"}」相似`} data-tooltip-text={`与「${similarFor.title || "未命名"}」相似`}>
              与「{similarFor.title || "未命名"}」相似
            </p>
            <IconButton  aria-label="关闭相似推荐" onClick={() => setSimilarForId(null)}
              variant="row" size={ICON_SIZE.xl} className="ui-icon-center">
              <X size={ICON_SIZE.xs} />
            </IconButton>
          </div>
          {similar.length === 0 ? (
            <p className="pt-1 u-xs-dim">还没找到相似的卡，给卡片补标题或标签后推荐会更准。</p>
          ) : (
            <div className="u-wrap15 pt-1.5">
              {similar.map(({ node, reasons }) => (
                <Button variant="surface" size="sm" className="max-w-full truncate" key={node.id}
                  aria-label={`定位到相似卡「${node.title || "未命名"}」${reasons.length ? `（${reasons.join("，")}）` : ""}`}
                  title={node.title || "未命名"} data-tooltip-text={reasons.join("，")}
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
        <div className="mx-3 mt-2 u-row15 rounded-full bg-accent-soft py-1 pl-3 pr-1 text-xs font-medium">
          <span className="u-mf truncate" title={`相册 · ${albumFilter.label}（${albumFilter.count} 张图）`} data-tooltip-text={`相册 · ${albumFilter.label}（${albumFilter.count} 张图）`}>
            相册 · {albumFilter.label}（{albumFilter.count} 张图）
          </span>
          <IconButton
            aria-label="退出相册筛选，看全部资产"
            onClick={() => setAlbumFilter(null)}
            variant="row" size={ICON_SIZE.xl} className="ui-icon-center"
          >
            <X size={ICON_SIZE.xs} />
          </IconButton>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5 scroll-fade-y">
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
              icon={<Layers size={ICON_SIZE.xl} />}
              title="画布还是空的"
              hint="建第一张人物卡后，这里会按分组汇总画布资产，点任意一行就能飞过去。"
              actionLabel="新建人物卡"
              onAction={props.onCreateCharacter}
            />
          ) : (
            <EmptyState
              icon={<Search size={ICON_SIZE.xl} />}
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
      {!albumView && filtered.length > visibleLimit && visibleLimit < 600 && (
        <Button variant="ghost" size="sm" className="mx-3 mb-3 text-dim hover:text-text"
          aria-label="显示更多卡片"
          onClick={() => setVisibleLimit((v) => Math.min(600, v + 150))}
        >
          显示更多（已显示 {visibleLimit} / 共 {filtered.length} 张）
        </Button>
      )}
    </aside>
  );
}


