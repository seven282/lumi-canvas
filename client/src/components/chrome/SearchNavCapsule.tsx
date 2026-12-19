// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { searchHitCountLabel } from "../../lib/core";
import { type CardSearchNav } from "../panels/AssetPanels";
import { Search, ChevronUp, ChevronDown, X } from "lucide-react";
import { type Dispatch, type SetStateAction } from "react";

export function SearchNavCapsule(props: {
  activeBoardId: number | null;
  assetsPresence: { mounted: boolean; leaving: boolean; };
  cardSearchNav: CardSearchNav | null;
  setCardSearchNav: Dispatch<SetStateAction<CardSearchNav | null>>;
  stepCardSearch: (delta: number) => void;
}) {
  const { activeBoardId, assetsPresence, cardSearchNav, setCardSearchNav, stepCardSearch } = props;
  return (
    <>
        {/* Card-search navigation capsule: after a jump closes the
            asset panel (phones) or the user closes it (desktop),
            prev/next + hit count stay reachable over the canvas. */}
        {cardSearchNav &&
          !assetsPresence.mounted &&
          cardSearchNav.boardId === activeBoardId &&
          cardSearchNav.hitIds.length > 0 && (
            <div
              role="group"
              aria-label="搜索结果导航"
              className="dark-bar banner-in absolute bottom-safe-offset-16 left-1/2 z-40 flex max-w-[calc(100vw-24px)] -translate-x-1/2 items-center gap-0.5 rounded-full p-1 sm:bottom-[72px]"
            >
              <span className="flex min-w-0 items-center gap-1.5 pl-2.5 text-[13px]">
                <Search size={14} className="shrink-0 opacity-70" />
                <span className="max-w-[110px] truncate">{cardSearchNav.query}</span>
                <span
                  role="status"
                  aria-label={`第 ${Math.max(0, cardSearchNav.hitIds.indexOf(cardSearchNav.currentId ?? -1) + 1)} 个命中，共 ${cardSearchNav.hitIds.length} 个`}
                  className="shrink-0 tabular-nums opacity-80"
                >
                  {searchHitCountLabel(
                    cardSearchNav.currentId == null
                      ? -1
                      : cardSearchNav.hitIds.indexOf(cardSearchNav.currentId),
                    cardSearchNav.hitIds.length,
                  )}
                </span>
              </span>
              <button
                type="button"
                aria-label="上一个命中卡片"
                title="上一个命中（Shift+回车）"
                onClick={() => stepCardSearch(-1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <ChevronUp size={18} />
              </button>
              <button
                type="button"
                aria-label="下一个命中卡片"
                title="下一个命中（回车）"
                onClick={() => stepCardSearch(1)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <ChevronDown size={18} />
              </button>
              <button
                type="button"
                aria-label="结束搜索导航"
                title="结束搜索导航"
                onClick={() => setCardSearchNav(null)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
          )}
    </>
  );
}
