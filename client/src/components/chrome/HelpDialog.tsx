// Help dialog (v1.6.20 layout): content is data in
// lib/help-content.ts — grouped by feature, one item per
// function (title + one short explanation + optional keys).
// A search box filters items across groups; only the first
// group starts expanded, the rest fold. Searching forces every
// matching group open so hits are never hidden behind a fold.
import { Button, EmptyState, HelpSection, IconButton, Input, useDialogKeyboard } from "../ui";
import { X, MousePointerClick, Search } from "lucide-react";
import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { HELP_GROUPS, countHelpItems, filterHelpGroups } from "../../lib/help-content";

export function HelpDialog(props: {
  helpPresence: { mounted: boolean; leaving: boolean; };
  setGuideStep: Dispatch<SetStateAction<number>>;
  setShowGuide: Dispatch<SetStateAction<boolean>>;
  setShowHelp: Dispatch<SetStateAction<boolean>>;
  setShowSearch: Dispatch<SetStateAction<boolean>>;
}) {
  const { helpPresence, setGuideStep, setShowGuide, setShowHelp, setShowSearch } = props;
  const dialogRef = useDialogKeyboard(() => setShowHelp(false), {
    enabled: helpPresence.mounted && !helpPresence.leaving,
  });
  const [query, setQuery] = useState("");
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(
    () => new Set([HELP_GROUPS[0]?.id ?? ""]),
  );
  // Every open starts clean: no stale query, first group expanded.
  useEffect(() => {
    if (helpPresence.mounted && !helpPresence.leaving) {
      setQuery("");
      setOpenGroups(new Set([HELP_GROUPS[0]?.id ?? ""]));
    }
  }, [helpPresence.mounted, helpPresence.leaving]);

  const searching = query.trim().length > 0;
  const groups = useMemo(() => filterHelpGroups(query), [query]);
  const hitCount = countHelpItems(groups);
  // While searching, every matching group opens so hits are
  // never hidden behind a fold (the user can still fold one;
  // the next keystroke reopens matches). Clearing the query
  // restores the default: first group only.
  useEffect(() => {
    if (searching) setOpenGroups(new Set(groups.map((g) => g.id)));
  }, [searching, groups]);
  const resetToFirstGroup = () =>
    setOpenGroups(new Set([HELP_GROUPS[0]?.id ?? ""]));

  return (
    <>
        {/* Help */}
        {helpPresence.mounted && (
          <div
            ref={dialogRef}
            className={`${helpPresence.leaving ? "backdrop-out leaving" : "backdrop-in"} absolute inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-sm sm:items-center sm:p-6`}
            style={{ background: "rgba(0,0,0,0.5)" }}
            onClick={() => setShowHelp(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="使用帮助"
              className={`glass-panel ${helpPresence.leaving ? "dialog-out" : "dialog-in"} max-h-[86%] w-full max-w-lg overflow-y-auto r-t-xl px-6 pb-safe-offset-6 pt-6 sm:r-xl`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-semibold tracking-tight">怎么用这块画布</h2>
                <IconButton
                  type="button"
                  variant="plain"
                  aria-label="关闭帮助"
                  onClick={() => setShowHelp(false)}
                >
                  <X size={18} />
                </IconButton>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button
                  type="button"
                  aria-label="重新看三步新手引导"
                  onClick={() => {
                    setShowHelp(false);
                    setGuideStep(0);
                    setShowGuide(true);
                  }}
                  variant="primary"
                >
                  <MousePointerClick size={15} /> 三步新手引导
                </Button>
                <Button
                  type="button"
                  aria-label="打开全局搜索"
                  onClick={() => {
                    setShowHelp(false);
                    setShowSearch(true);
                  }}
                  variant="ghost"
                >
                  <Search size={15} /> 全局搜索
                  <span className="kbd">Ctrl K</span>
                </Button>
              </div>
              <div className="relative mt-4">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 text-[var(--dim)]"
                  style={{ transform: "translateY(-50%)" }}
                />
                <Input
                  aria-label="搜索帮助"
                  variant="pill"
                  className="w-full pl-9"
                  value={query}
                  placeholder="搜索帮助，如：抠图、时间线、快捷键…"
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (!e.target.value.trim()) resetToFirstGroup();
                  }}
                />
              </div>
              {searching && (
                <p className="mt-2 text-xs text-[var(--dim)]" role="status">
                  {hitCount > 0 ? `找到 ${hitCount} 条` : "没有匹配的帮助条目"}
                </p>
              )}
              {groups.length === 0 ? (
                <EmptyState
                  compact
                  title="没找到相关帮助"
                  hint="换个关键词试试，如「生成」「导出」「图层」。"
                  actionLabel="清空搜索"
                  onAction={() => {
                    setQuery("");
                    resetToFirstGroup();
                  }}
                />
              ) : (
                <div className="mt-1 divide-y divide-[var(--border)]">
                  {groups.map((group) => (
                    <HelpSection
                      key={group.id}
                      title={group.title}
                      hint={`${group.items.length} 条`}
                      open={openGroups.has(group.id)}
                      onToggle={(open) => {
                        setOpenGroups((prev) => {
                          const next = new Set(prev);
                          if (open) next.add(group.id);
                          else next.delete(group.id);
                          return next;
                        });
                      }}
                    >
                      <ul className="space-y-3 pb-4">
                        {group.items.map((item) => (
                          <li key={item.title}>
                            <h3 className="text-sm font-medium leading-6">{item.title}</h3>
                            <p className="text-sm leading-6 text-[var(--dim)]">{item.body}</p>
                            {item.keys && (
                              <p className="mt-1 flex flex-wrap gap-1">
                                {item.keys.split(" · ").map((key) => (
                                  <span key={key} className="kbd">{key}</span>
                                ))}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </HelpSection>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
    </>
  );
}
