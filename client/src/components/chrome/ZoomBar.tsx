import type { MenuKey } from "../../hooks/useCanvasUiState";
import { Divider } from "../ui/Feedback";
import { ICON_SIZE } from "../../lib/tokens";
import { memo, useState } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import type { Viewport } from "../../lib/types";
import { BookmarkMenu } from "../panels/BookmarkMenu";
import { MenuItem, MenuPanel } from "../ui/Menu";
import { IconButton, ToggleChip } from "../ui/Button";
import { Undo2, Redo2, Check, Maximize, Focus, Film, Layers, Map as MapIcon, Bookmark, Ellipsis, Sparkles } from "lucide-react";

import type { ShowNotice, SetBoolState, VoidFn } from "../../lib/app-shared";

export const ZoomBar = memo(function ZoomBar(props: {
  activeBoardId: number | null;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  bookmarksPresence: { mounted: boolean; leaving: boolean; };
  closeMenus: (except?: MenuKey | undefined) => void;
  closePanels: VoidFn;
  fitAll: (animate?: boolean) => void;
  zoomToSelection: VoidFn;
  canRedo: boolean;
  canUndo: boolean;
  historyBusy: boolean;
  redo: VoidFn;
  setShowAssets: SetBoolState;
  setShowBookmarks: SetBoolState;
  setShowLayers: SetBoolState;
  setShowTimeline: SetBoolState;
  showBookmarks: boolean;
  showLayers: boolean;
  showMinimap: boolean;
  showNotice: ShowNotice;
  showTimeline: boolean;
  toggleMinimap: VoidFn;
  undo: VoidFn;
  viewport: Viewport;
  zoomStep: (factor: number) => void;
  showZoomMenu: boolean;
  setShowZoomMenu: SetBoolState;
  /** AI assistant open: bar stays visible above the sheet's
   *  reserved strip (v1.6.82 coexistence, never hidden). */
  aiOpen?: boolean;
  onOpenAi?: () => void;
}) {
  const {
    activeBoardId, animateViewport, bookmarksPresence, closeMenus, closePanels, fitAll, zoomToSelection,
    canRedo, canUndo, historyBusy, redo, setShowAssets, setShowBookmarks,
    setShowLayers, setShowTimeline, showBookmarks, showLayers, showMinimap, showNotice,
    showTimeline, toggleMinimap, undo, viewport, zoomStep, showZoomMenu, setShowZoomMenu,
    aiOpen, onOpenAi,
  } = props;
  const [showMore, setShowMore] = useState(false);
  return (
    <>
        {/* Zoom controls: bottom-left capsule (Jimeng) */}
        {/* z-panel: the bookmark menu hangs off this capsule and must
            paint above the minimap (z-rail) sitting just over it. */}
        <div className={`chrome-zoom chrome-bottom-left glass-panel absolute flex items-center gap-0 rounded-full p-0.5 ${aiOpen ? "z-dialog" : "z-panel"}`}>
          <IconButton
            aria-label="撤销"
            data-tooltip-text="撤销（Ctrl+Z）"
            disabled={!canUndo || historyBusy}
            variant="toolbar" size={32} className="flex justify-center min-h-0"
            onClick={undo}
          >
            <Undo2 size={ICON_SIZE.sm} />
          </IconButton>
          <IconButton
            aria-label="重做"
            data-tooltip-text="重做（Ctrl+Shift+Z）"
            disabled={!canRedo || historyBusy}
            variant="toolbar" size={32} className="flex justify-center min-h-0"
            onClick={redo}
          >
            <Redo2 size={ICON_SIZE.sm} />
          </IconButton>
          <Divider vertical />
          {/* Zoom % only (v1.6.19, Figma-style): no +/- buttons —
              wheel / pinch / keyboard zoom, tap the percentage
              for 100% / 50% / 200% (fit-all is the adjacent icon). */}
          <div className="relative shrink-0">
            <ToggleChip
              data-popup
              aria-label={`缩放比例 ${Math.round(viewport.k * 100)}%，打开缩放菜单`}
              aria-haspopup="menu"
              aria-expanded={showZoomMenu}
              data-tooltip-text="缩放菜单"
              active={showZoomMenu} inactive="transparent" size="xs" className="min-w-10 tabular-nums"
              onClick={() => { closeMenus("zoom"); setShowZoomMenu((v) => !v); }}
            >
              {Math.round(viewport.k * 100)}%
            </ToggleChip>
            {showZoomMenu && (
              <MenuPanel
                data-popup
                role="menu"
                aria-label="缩放菜单"
                className="bottom-full left-0 mb-2 w-42 origin-bottom-left"
              >
                <MenuItem role="menuitem" aria-label="适应全部"
                  onClick={() => { setShowZoomMenu(false); fitAll(); }}>
                  <span className="flex w-3.5 shrink-0 justify-center" />
                  <span className="flex-1">适应全部</span>
                </MenuItem>
                {[1, 0.5, 2].map((target) => (
                  <MenuItem
                    key={target}
                    role="menuitem"
                    aria-label={`缩放到 ${target * 100}%`}
                    onClick={() => { setShowZoomMenu(false); zoomStep(target / viewport.k); }}
                  >
                    <span className="flex w-3.5 shrink-0 justify-center">
                      {Math.round(viewport.k * 100) === target * 100 && (
                        <Check size={ICON_SIZE.sm} className="text-accent" />
                      )}
                    </span>
                    <span className="flex-1 tabular-nums">{target * 100}%</span>
                  </MenuItem>
                ))}
              </MenuPanel>
            )}
          </div>
          <Divider vertical />
          <IconButton
            aria-label="适应全部卡片"
            data-tooltip-text="适应全部"
            variant="toolbar" size={32} className="justify-center min-h-0"
            onClick={() => fitAll()}
          >
            <Maximize size={ICON_SIZE.xs} />
          </IconButton>
          <IconButton
            aria-label="缩放至选区"
            data-tooltip-text="缩放至选区"
            variant="toolbar" size={32} className="hidden justify-center min-h-0 sm:flex"
            onClick={() => zoomToSelection()}
          >
            <Focus size={ICON_SIZE.xs} />
          </IconButton>
          <Divider vertical />
          <IconButton
            aria-label={showTimeline ? "收起时间线面板" : "打开时间线"}
            aria-pressed={showTimeline}
            variant="toolbar" size={32} active={showTimeline} className="relative zoom-tip-btn hidden justify-center min-h-0 sm:flex"
            onClick={() => { closeMenus(); setShowLayers(false); setShowAssets(false); setShowTimeline((v) => !v); }}
          >
            <Film size={ICON_SIZE.xs} />
            <span className="zoom-tip" aria-hidden="true">时间线</span>
          </IconButton>
          <IconButton
            aria-label={showLayers ? "关闭图层面板" : "打开图层面板"}
            aria-pressed={showLayers}
            variant="toolbar" size={32} active={showLayers} className="relative zoom-tip-btn hidden justify-center min-h-0 sm:flex"
            onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers((v) => !v); }}
          >
            <Layers size={ICON_SIZE.xs} />
            <span className="zoom-tip" aria-hidden="true">图层</span>
          </IconButton>
          <IconButton
            aria-label={showMinimap ? "关闭小地图" : "打开小地图"}
            aria-pressed={showMinimap}
            variant="toolbar" size={32} active={showMinimap} className="relative zoom-tip-btn hidden justify-center min-h-0 sm:flex"
            onClick={() => { closeMenus(); toggleMinimap(); }}
          >
            <MapIcon size={ICON_SIZE.xs} />
            <span className="zoom-tip" aria-hidden="true">小地图</span>
          </IconButton>
          <Divider vertical className="hidden sm:block" />
          <div className="relative hidden shrink-0 sm:block">
            <IconButton
              data-popup
              aria-label="书签视角"
              aria-haspopup="menu"
              aria-expanded={showBookmarks}
              variant="toolbar" size={32} active={showBookmarks} className="relative zoom-tip-btn justify-center min-h-0"
              onClick={() => { closeMenus("bookmarks"); closePanels(); setShowBookmarks((v) => !v); }}
            >
              <Bookmark size={ICON_SIZE.xs} />
              <span className="zoom-tip" aria-hidden="true">书签视角</span>
            </IconButton>
          </div>
          {/* Mobile bar: undo/redo/%/fit/AI/more only (44px via
              coarse-pointer chrome-zoom rules); grid/layers/map/
              bookmarks live in the more menu. */}
          <Divider vertical className="sm:hidden" />
          <IconButton aria-label="AI助手" data-tooltip-text="AI助手"
            variant="toolbar" size={32}
            className="flex justify-center min-h-0 sm:hidden"
            onClick={() => onOpenAi?.()}>
            <Sparkles size={ICON_SIZE.sm} className="text-info" />
          </IconButton>
          <div className="relative shrink-0 sm:hidden">
            <IconButton data-popup aria-label="底栏更多"
              aria-haspopup="menu" aria-expanded={showMore}
              variant="toolbar" size={32}
              className="flex justify-center min-h-0"
              onClick={() => { closeMenus(); setShowMore((v) => !v); }}>
              <Ellipsis size={ICON_SIZE.sm} />
            </IconButton>
            {showMore && (
              <MenuPanel data-popup role="menu" aria-label="底栏更多菜单"
                className="bottom-full right-0 mb-2 w-44 origin-bottom-right">
                {([
                  ["时间线", () => { setShowLayers(false); setShowAssets(false); setShowTimeline((v) => !v); }],
                  ["图层", () => { setShowAssets(false); setShowTimeline(false); setShowLayers((v) => !v); }],
                  ["小地图", () => toggleMinimap()],
                  ["缩放至选区", () => zoomToSelection()],
                  ["书签视角", () => { closePanels(); setShowBookmarks(true); }],
                ] as const).map(([label, fn]) => (
                  <MenuItem key={label} role="menuitem"
                    aria-label={label}
                    onClick={() => { setShowMore(false); fn(); }}>
                    <span className="flex-1">{label}</span>
                  </MenuItem>
                ))}
              </MenuPanel>
            )}
          </div>
          {bookmarksPresence.mounted && activeBoardId != null && (
            <BookmarkMenu
              leaving={bookmarksPresence.leaving}
              boardId={activeBoardId}
              viewport={viewport}
              onJump={(v) => {
                animateViewport(v);
                setShowBookmarks(false);
              }}
              onClose={() => setShowBookmarks(false)}
              showNotice={showNotice}
            />
          )}
        </div>
    </>
  );
}, chromePropsEqual);
