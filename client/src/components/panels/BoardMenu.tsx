import { api } from "../../api"; import { staggerDelay } from "../../lib/motion";
import { ICON_SIZE } from "../../lib/tokens";
import type { Board } from "../../lib/types";
import { Button, IconButton, RowButton, TileButton } from "../ui/Button";
import { MenuDivider, MenuGroup, MenuItem, MenuPanel } from "../ui/Menu";
import { Input } from "../ui/Input";
import { useMutation } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Bot, Check, ChevronDown, LayoutGrid, PenLine, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { FIELDS } from "../../lib/fields";
import { nextBoardAfterArchive, partitionBoards, toggleArchivedBoard } from "../../lib/board-archive";
import { readArchivedBoards, writeArchivedBoards } from "../../lib/prefs";
import { PROJECT_TEMPLATES, type ProjectTemplateKey } from "../../lib/project-templates";
import type { ShowNotice, VoidFn, IdFn } from "../../lib/app-shared";
import { isComposingKey } from "../../lib/keyboard-yield";

/** Project popup, Jimeng-style: just the project list + 新建画布. Rename is inline (pencil beside the name, or
 *  double-click it); creating expands in place (blank / one-sentence AI / project templates). Card templates live
 *  in 更多工具 → 卡片模板 and trash / activity / backup in the top-right 更多 menu — one function, one entry. */
export function BoardMenu(props: {
  leaving: boolean;
  boards: Board[];
  activeId: number | null;
  onSwitch: IdFn;
  onClose: VoidFn;
  // Project create/rename/delete only stale the list (151).
  invalidateWorkspace: VoidFn;
  showNotice: ShowNotice;
  onOpenStory: VoidFn;
  /** Read-only: switch/archive only, no create/rename/delete/story (v1.7.3 audit). */
  readOnly?: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [renameError, setRenameError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  // Project archive （项目归档): folded-away finished projects, per device; the open board never hides.
  const [archivedIds, setArchivedIds] = useState<number[]>(readArchivedBoards);
  const [showArchived, setShowArchived] = useState(false);
  const { active: activeBoards, archived: archivedBoards } = partitionBoards(
    props.boards,
    archivedIds,
    props.activeId,
  );
  const toggleArchive = (b: Board) => {
    const archiving = !archivedIds.includes(b.id);
    const next = toggleArchivedBoard(archivedIds, b.id);
    setArchivedIds(next);
    writeArchivedBoards(next);
    if (archiving && b.id === props.activeId) {
      const landing = nextBoardAfterArchive(props.boards, archivedIds, b.id);
      if (landing !== null) props.onSwitch(landing);
    }
    props.showNotice(
      archiving
        ? `「${b.name}」已归档，收在项目菜单底部的「已归档」里，随时可恢复`
        : `「${b.name}」已取消归档，回到项目列表`,
    );
  };

  const create = useMutation({
    mutationFn: (name: string) => api.createBoard({ name }),
    onSuccess: ({ id }) => {
      setNewName("");
      props.invalidateWorkspace();
      props.onSwitch(id);
      props.showNotice("新画布建好了");
    },
    onError: () => props.showNotice("新建画布失败"),
  });
  const renameBoard = useMutation({
    mutationFn: (args: { id: number; name: string }) => api.renameBoard(args),
    onSuccess: () => {
      setEditingId(null);
      props.invalidateWorkspace();
      props.showNotice("已改名");
    },
    onError: () => props.showNotice("改名失败"),
  });
  const deleteBoard = useMutation({
    mutationFn: (id: number) => api.deleteBoard({ id }),
    onSuccess: (_d, id) => {
      setConfirmDeleteId(null);
      props.invalidateWorkspace();
      const next = props.boards.find((b) => b.id !== id);
      if (next) props.onSwitch(next.id);
      else props.onClose();
      props.showNotice("已移入回收站，可恢复");
    },
    onError: () => props.showNotice("删除项目失败"),
  });
  const createFromTemplate = useMutation({
    mutationFn: (args: {
      template: ProjectTemplateKey;
      name: string;
    }) => api.createBoardFromTemplate(args),
    onSuccess: ({ id, nodeCount }, args) => {
      props.invalidateWorkspace();
      props.onSwitch(id);
      props.showNotice(
        `已用模板新建「${args.name}」（${nodeCount} 张预置卡），改名填内容即可`,
      );
    },
    onError: () => props.showNotice("用模板新建失败，请再试一次"),
  });

  const startRename = (b: Board) => {
    setConfirmDeleteId(null);
    setEditingId(b.id);
    setDraft(b.name);
    setRenameError("");
  };
  const submitRename = (b: Board) => {
    const name = draft.trim();
    if (!name) {
      setRenameError("项目名不能为空");
      return;
    }
    if (name === b.name) {
      setEditingId(null);
      return;
    }
    renameBoard.mutate({ id: b.id, name });
  };
  return (
    <MenuPanel
      data-popup
      aria-label="项目菜单"
      wide scroll leaving={props.leaving} className="left-0 top-full mt-2 max-h-menu origin-top-left overflow-y-auto scroll-fade-y"
    >
      <MenuGroup>项目</MenuGroup>
      <ul className="scroll-fade-y max-h-64 overflow-y-auto">
        {activeBoards.map((b, i) => {
          const isActive = b.id === props.activeId;
          return (
            <li key={b.id} className="stagger-in" style={{ animationDelay: staggerDelay(Math.min(i * 0.5, 3)) }} >
              {editingId === b.id ? (
                <form
                  className="flex flex-wrap items-center gap-1 px-1 py-0.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitRename(b);
                  }}
                >
                  <Input variant="compact" autoFocus aria-label={`给项目 ${b.name} 改名`} {...FIELDS.renameBoard.name} value={draft} error={renameError || undefined} errorClassName="w-full" onChange={(e) => { setDraft(e.target.value); setRenameError(""); }} onFocus={(e) => e.target.select()} onKeyDown={(e) => {
                      if (e.key === "Escape" && !isComposingKey(e.nativeEvent)) {
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }} />
                  <IconButton
                    type="submit"
                    aria-label="保存新名字"
                    disabled={!draft.trim() || renameBoard.isPending}
                    variant="accent" shape="square" className="shrink-0 justify-center"
                  >
                    <Check size={ICON_SIZE.md} />
                  </IconButton>
                  <IconButton
                    aria-label="取消改名"
                    onClick={() => setEditingId(null)}
                    variant="ghost" size={36} shape="square"
                  >
                    <X size={ICON_SIZE.sm} />
                  </IconButton>
                </form>
              ) : (
                <div className="flex items-center gap-0.5">
                  <RowButton
                    aria-label={
                      isActive ? `当前项目 ${b.name}` : `切换到项目 ${b.name}`
                    }
                    aria-current={isActive || undefined}
                    data-tooltip-text={isActive ? `${b.name}（双击改名）` : b.name}
                    onClick={() => {
                      if (!isActive) props.onSwitch(b.id);
                    }}
                    onDoubleClick={() => { if (!props.readOnly) startRename(b); }}
                    variant={isActive ? "selected" : "plain"} className="min-w-0 flex-1 rounded-xl px-2.5 py-2 text-sm"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-dim"
                      style={
                        isActive
                          ? {
                              background: "var(--border)",
                              color: "var(--accent)",
                            }
                          : undefined
                      }
                    >
                      <LayoutGrid size={ICON_SIZE.sm} />
                    </span>
                    <span className="u-mf truncate" title={b.name} data-tooltip-text={b.name} data-i18n-ignore>{b.name}</span>
                    {isActive && (<Check size={ICON_SIZE.md} className="u-ic-ac" />)}
                  </RowButton>
                  {!props.readOnly && (
                  <IconButton
                    aria-label={`重命名项目 ${b.name}`}
                    data-tooltip-text="改名"
                    onClick={() => startRename(b)}
                    variant="ghost" size={36} shape="square"
                  >
                    <PenLine size={ICON_SIZE.sm} />
                  </IconButton>
                  )}
                  <IconButton
                    aria-label={
                      archivedIds.includes(b.id)
                        ? `取消归档项目 ${b.name}`
                        : `归档项目 ${b.name}`
                    }
                    data-tooltip-text={
                      archivedIds.includes(b.id)
                        ? "取消归档"
                        : "归档（收起，不删除）"
                    }
                    onClick={() => toggleArchive(b)}
                    variant="ghost" size={36} shape="square"
                  >
                    {archivedIds.includes(b.id) ? (
                      <ArchiveRestore size={ICON_SIZE.sm} />
                    ) : (
                      <Archive size={ICON_SIZE.sm} />
                    )}
                  </IconButton>
                  {!props.readOnly && props.boards.length > 1 &&
                    (confirmDeleteId === b.id ? (
                      <Button
                        aria-label={`确认删除项目 ${b.name}`}
                        onClick={() => deleteBoard.mutate(b.id)}
                        variant="danger" size="sm" className="shrink-0 px-2 py-1.5 text-xs rounded-lg"
                      >
                        确认删
                      </Button>
                    ) : (
                      <IconButton
                        aria-label={`删除项目 ${b.name}`}
                        data-tooltip-text="删除项目（进回收站）"
                        onClick={() => setConfirmDeleteId(b.id)}
                        variant="dangerHover" size={36} shape="square"
                      >
                        <Trash2 size={ICON_SIZE.sm} />
                      </IconButton>
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {archivedBoards.length > 0 && (
        <>
          <RowButton
            aria-expanded={showArchived}
            aria-label={`${showArchived ? "收起" : "展开"}已归档项目，共 ${archivedBoards.length} 个`}
            onClick={() => setShowArchived((v) => !v)}
            size="sm" className="w-full rounded-xl gap-1.5 px-2.5 py-2 text-label text-dim"
          >
            <Archive size={ICON_SIZE.sm} className="shrink-0" />
            已归档 · {archivedBoards.length}
            <ChevronDown
              size={ICON_SIZE.sm}
              className={`chevron-rotate ml-auto shrink-0 ${showArchived ? "rotate-180" : ""}`}
            />
          </RowButton>
          {showArchived && (
            <ul className="scroll-fade-y max-h-48 overflow-y-auto">
              {archivedBoards.map((b) => (
                <li key={b.id} className="flex items-center gap-0.5 opacity-75">
                  <RowButton
                    aria-label={`打开已归档项目 ${b.name}`}
                    onClick={() => props.onSwitch(b.id)}
                    className="min-w-0 flex-1 rounded-xl px-2.5 py-2 text-sm"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-dim"
                    >
                      <LayoutGrid size={ICON_SIZE.sm} />
                    </span>
                    <span className="u-mf truncate" title={b.name} data-tooltip-text={b.name} data-i18n-ignore>{b.name}</span>
                  </RowButton>
                  <IconButton
                    aria-label={`取消归档项目 ${b.name}`}
                    data-tooltip-text="取消归档"
                    onClick={() => toggleArchive(b)}
                    variant="ghost" size={36} shape="square"
                  >
                    <ArchiveRestore size={ICON_SIZE.sm} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {!props.readOnly && (<>
      <MenuDivider />
      <MenuItem
        type="button"
        aria-label="新建画布"
        aria-expanded={creating}
        onClick={() => setCreating((v) => !v)}

      >
        <span className="flex-1 font-medium">新建画布</span>
        <Plus
          size={ICON_SIZE.md}
          className={`u-ic-dim trans-transform dur-standard ${
            creating ? "rotate-45" : ""
          }`}
        />
      </MenuItem>
      {creating && (
        <form
          className="px-1 pb-1 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            if (!create.isPending)
              create.mutate(newName.trim() || "未命名项目");
          }}
        >
          <Input variant="compact" autoFocus aria-label="新画布名称" {...FIELDS.createBoard.name} value={newName} placeholder="名称，不填为未命名项目" onChange={(e) => setNewName(e.target.value)} />
          <Button variant="primary" className="mt-2 w-full"
            type="submit"
            disabled={create.isPending} loading={create.isPending}
          >
            <Plus size={ICON_SIZE.sm} />
            空白画布
          </Button>
          <RowButton
            aria-label="一句话 AI 建项目"
            onClick={props.onOpenStory}
            variant="accentSoft" size="lg" className="w-full mt-2 rounded-card py-2.5"
          >
            <Bot size={ICON_SIZE.md} className="u-ic-ac" />
            <span className="text-sm font-semibold text-accent">
              一句话 AI 建项目
            </span>
          </RowButton>
          <p className="px-1 pb-1 pt-3 text-xs font-medium text-dim">
            从模板新建
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {PROJECT_TEMPLATES.map(({ key: template, label, desc, cardCount }) => (
              <TileButton
                key={template}
                aria-label={`用${label}模板新建项目：${desc}，${cardCount} 张预置卡`}
                disabled={createFromTemplate.isPending}
                onClick={() =>
                  createFromTemplate.mutate({ template, name: newName.trim() || label, })
                }
                variant="surface" className="rounded-card px-2 py-2.5 hover:bg-border"
              >
                <span className="block text-label font-medium leading-snug">
                  {label}
                </span>
                <span className="mt-0.5 block text-xs leading-snug text-dim">
                  {desc} · {cardCount} 卡
                </span>
              </TileButton>
            ))}
          </div>
        </form>
      )}
      </>)}
    </MenuPanel>
  );
}

