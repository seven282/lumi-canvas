import type { MenuKey } from "../../hooks/useCanvasUiState";
import { ICON_SIZE } from "../../lib/tokens";
import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import { type Viewport } from "../../lib/types";
import { BookmarkMenu } from "../panels/BookmarkMenu";
import { MenuDivider, MenuItem, MenuPanel } from "../ui/Menu";
import { IconButton, ToggleChip } from "../ui/Button";
import { Undo2, Redo2, Check, Maximize, Focus, Film, Layers, Map as MapIcon, Bookmark } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";

export const ZoomBar = memo(function ZoomBar(props: {
  activeBoardId: number | null;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  bookmarksPresence: { mounted: boolean; leaving: boolean; };
  closeMenus: (except?: MenuKey | undefined) => void;
  closePanels: () => void;
  fitAll: (animate?: boolean) => void;
  zoomToSelection: () => void;
  canRedo: boolean;
  canUndo: boolean;
  historyBusy: boolean;
  redo: () => void;
  setShowAssets: Dispatch<SetStateAction<boolean>>;
  setShowBookmarks: Dispatch<SetStateAction<boolean>>;
  setShowLayers: Dispatch<SetStateAction<boolean>>;
  setShowTimeline: Dispatch<SetStateAction<boolean>>;
  showBookmarks: boolean;
  showLayers: boolean;
  showMinimap: boolean;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  showTimeline: boolean;
  toggleMinimap: () => void;
  undo: () => void;
  viewport: Viewport;
  zoomStep: (factor: number) => void;
  showZoomMenu: boolean;
  setShowZoomMenu: Dispatch<SetStateAction<boolean>>;
}) {
  const {
    activeBoardId, animateViewport, bookmarksPresence, closeMenus, closePanels, fitAll, zoomToSelection,
    canRedo, canUndo, historyBusy, redo, setShowAssets, setShowBookmarks,
    setShowLayers, setShowTimeline, showBookmarks, showLayers, showMinimap, showNotice,
    showTimeline, toggleMinimap, undo, viewport, zoomStep, showZoomMenu, setShowZoomMenu,
  } = props;
  return (
    <>
        {/* Zoom controls: bottom-left capsule (Jimeng) */}
        {/* z-panel: the bookmark menu hangs off this capsule and must
            paint above the minimap (z-rail) sitting just over it. */}
        <div className="chrome-zoom chrome-bottom-left glass-panel absolute z-panel flex items-center gap-0 rounded-full p-0.5">
          <IconButton
            aria-label="撤销"
            title="撤销（Ctrl+Z）"
            disabled={!canUndo || historyBusy}
            variant="toolbar" size={32} className="hidden sm:flex justify-center min-h-0"
            onClick={undo}
          >
            <Undo2 size={ICON_SIZE.sm} />
          </IconButton>
          <IconButton
            aria-label="重做"
            title="重做（Ctrl+Shift+Z）"
            disabled={!canRedo || historyBusy}
            variant="toolbar" size={32} className="hidden sm:flex justify-center min-h-0"
            onClick={redo}
          >
            <Redo2 size={ICON_SIZE.sm} />
          </IconButton>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-border sm:block" />
          {/* Zoom % only (v1.6.19, Figma-style): no +/- buttons —
              wheel / pinch / keyboard zoom, tap the percentage
              for fit / 100% / 50% / 200%. */}
          <div className="relative shrink-0">
            <ToggleChip
              data-popup
              aria-label={`缩放比例 ${Math.round(viewport.k * 100)}%，打开缩放菜单`}
              aria-haspopup="menu"
              aria-expanded={showZoomMenu}
              title="缩放菜单"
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
                <MenuItem
                  role="menuitem"
                  onClick={() => { setShowZoomMenu(false); fitAll(); }}
                >
                  <Maximize size={ICON_SIZE.sm} className="shrink-0 text-dim" />
                  <span className="flex-1">适应全部</span>
                </MenuItem>
                <MenuDivider />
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
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
          <IconButton
            aria-label="适应全部卡片"
            title="适应全部"
            variant="toolbar" size={32} className="justify-center min-h-0"
            onClick={() => fitAll()}
          >
            <Maximize size={ICON_SIZE.xs} />
          </IconButton>
          <IconButton
            aria-label="缩放至选区"
            title="缩放至选区"
            variant="toolbar" size={32} className="justify-center min-h-0"
            onClick={() => zoomToSelection()}
          >
            <Focus size={ICON_SIZE.xs} />
          </IconButton>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
          <IconButton
            aria-label={showTimeline ? "收起时间线面板" : "打开时间线"}
            aria-pressed={showTimeline}
            variant="toolbar" size={32} active={showTimeline} className="relative zoom-tip-btn justify-center min-h-0"
            onClick={() => { closeMenus(); setShowLayers(false); setShowAssets(false); setShowTimeline((v) => !v); }}
          >
            <Film size={ICON_SIZE.xs} />
            <span className="zoom-tip" aria-hidden="true">时间线</span>
          </IconButton>
          <IconButton
            aria-label={showLayers ? "关闭图层面板" : "打开图层面板"}
            aria-pressed={showLayers}
            variant="toolbar" size={32} active={showLayers} className="relative zoom-tip-btn justify-center min-h-0"
            onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers((v) => !v); }}
          >
            <Layers size={ICON_SIZE.xs} />
            <span className="zoom-tip" aria-hidden="true">图层</span>
          </IconButton>
          <IconButton
            aria-label={showMinimap ? "关闭小地图" : "打开小地图"}
            aria-pressed={showMinimap}
            variant="toolbar" size={32} active={showMinimap} className="relative zoom-tip-btn justify-center min-h-0"
            onClick={() => { closeMenus(); toggleMinimap(); }}
          >
            <MapIcon size={ICON_SIZE.xs} />
            <span className="zoom-tip" aria-hidden="true">小地图</span>
          </IconButton>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-border sm:block" />
          <div className="relative shrink-0">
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
