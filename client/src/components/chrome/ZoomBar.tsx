// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type BoardStateSnapshot } from "../../lib/app-shared";
import { type Viewport } from "../../lib/types";
import { BookmarkMenu } from "../panels/BookmarkMenu";
import { MenuDivider, MenuItem } from "../ui";
import { Undo2, Redo2, Check, Maximize, Focus, Film, Layers, Map as MapIcon, Bookmark } from "lucide-react";
import { type RefObject, type Dispatch, type SetStateAction } from "react";

export function ZoomBar(props: {
  activeBoardId: number | null;
  animateViewport: (target: Viewport, baseMs?: number) => void;
  bookmarksPresence: { mounted: boolean; leaving: boolean; };
  closeMenus: (except?: string | undefined) => void;
  closePanels: () => void;
  fitAll: (animate?: boolean) => void;
  zoomToSelection: () => void;
  futureRef: RefObject<BoardStateSnapshot[]>;
  historyBusy: boolean;
  pastRef: RefObject<BoardStateSnapshot[]>;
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
    futureRef, historyBusy, pastRef, redo, setShowAssets, setShowBookmarks,
    setShowLayers, setShowTimeline, showBookmarks, showLayers, showMinimap, showNotice,
    showTimeline, toggleMinimap, undo, viewport, zoomStep, showZoomMenu, setShowZoomMenu,
  } = props;
  return (
    <>
        {/* Zoom controls: bottom-left capsule (Jimeng) */}
        {/* z-40: the bookmark menu hangs off this capsule and must
            paint above the minimap (z-30) sitting just over it. */}
        <div className="chrome-zoom glass-panel absolute bottom-safe-offset-3 left-3 z-40 flex items-center gap-0 rounded-full p-0.5 sm:bottom-4 sm:left-4">
          <button
            type="button"
            aria-label="撤销"
            title="撤销（Ctrl+Z）"
            disabled={pastRef.current.length === 0 || historyBusy}
            className="hidden h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35 sm:flex"
            onClick={undo}
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            aria-label="重做"
            title="重做（Ctrl+Shift+Z）"
            disabled={futureRef.current.length === 0 || historyBusy}
            className="hidden h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35 sm:flex"
            onClick={redo}
          >
            <Redo2 size={14} />
          </button>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-[var(--border)] sm:block" />
          {/* Zoom % only (v1.6.19, Figma-style): no +/- buttons —
              wheel / pinch / keyboard zoom, tap the percentage
              for fit / 100% / 50% / 200%. */}
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label={`缩放比例 ${Math.round(viewport.k * 100)}%，打开缩放菜单`}
              aria-haspopup="menu"
              aria-expanded={showZoomMenu}
              title="缩放菜单"
              className={`min-h-0 min-w-[40px] rounded-full px-1 py-1 text-[11px] tabular-nums hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showZoomMenu ? "bg-[var(--surface-2)] text-[var(--text)]" : "text-[var(--dim)]"}`}
              onClick={() => { closeMenus("zoom"); setShowZoomMenu((v) => !v); }}
            >
              {Math.round(viewport.k * 100)}%
            </button>
            {showZoomMenu && (
              <div
                data-popup
                role="menu"
                aria-label="缩放菜单"
                className="glass-panel menu-panel menu-in absolute bottom-full left-0 z-50 mb-2"
                style={{ width: 168, transformOrigin: "0 100%" }}
              >
                <MenuItem
                  role="menuitem"
                  onClick={() => { setShowZoomMenu(false); fitAll(); }}
                >
                  <Maximize size={14} className="shrink-0 text-[var(--dim)]" />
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
                    <span className="flex w-[14px] shrink-0 justify-center">
                      {Math.round(viewport.k * 100) === target * 100 && (
                        <Check size={14} className="text-[var(--accent)]" />
                      )}
                    </span>
                    <span className="flex-1 tabular-nums">{target * 100}%</span>
                  </MenuItem>
                ))}
              </div>
            )}
          </div>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            aria-label="适应全部卡片"
            title="适应全部"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => fitAll()}
          >
            <Maximize size={13} />
          </button>
          <button
            type="button"
            aria-label="缩放至选区"
            title="缩放至选区（Shift+2），无选区时适应全部"
            className="flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            onClick={() => zoomToSelection()}
          >
            <Focus size={13} />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
          <button
            type="button"
            aria-label={showTimeline ? "收起时间线面板" : "打开时间线"}
            aria-pressed={showTimeline}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showTimeline ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); setShowLayers(false); setShowAssets(false); setShowTimeline((v) => !v); }}
          >
            <Film size={13} />
            <span className="zoom-tip" aria-hidden="true">时间线</span>
          </button>
          <button
            type="button"
            aria-label={showLayers ? "关闭图层面板" : "打开图层面板"}
            aria-pressed={showLayers}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showLayers ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); setShowAssets(false); setShowTimeline(false); setShowLayers((v) => !v); }}
          >
            <Layers size={13} />
            <span className="zoom-tip" aria-hidden="true">图层</span>
          </button>
          <button
            type="button"
            aria-label={showMinimap ? "关闭小地图" : "打开小地图"}
            aria-pressed={showMinimap}
            className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showMinimap ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
            onClick={() => { closeMenus(); toggleMinimap(); }}
          >
            <MapIcon size={13} />
            <span className="zoom-tip" aria-hidden="true">小地图</span>
          </button>
          <span aria-hidden="true" className="mx-0.5 hidden h-4 w-px bg-[var(--border)] sm:block" />
          <div className="relative shrink-0">
            <button
              type="button"
              data-popup
              aria-label="书签视角"
              aria-expanded={showBookmarks}
              className={`zoom-tip-btn relative flex h-8 w-[30px] min-h-0 sm:h-7 sm:w-7 items-center justify-center rounded-full hover:bg-[var(--surface-2)] hover:text-[var(--text)] ${showBookmarks ? "bg-[var(--surface-2)] text-[var(--accent)]" : "text-[var(--dim)]"}`}
              onClick={() => { closeMenus("bookmarks"); closePanels(); setShowBookmarks((v) => !v); }}
            >
              <Bookmark size={13} />
              <span className="zoom-tip" aria-hidden="true">书签视角</span>
            </button>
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
}
