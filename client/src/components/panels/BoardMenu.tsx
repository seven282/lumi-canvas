// Component engineering round 3 (v0.11.0): extracted verbatim
// from App.tsx — see docs/COMPONENTS.md. Behaviour unchanged.
import { api } from "../../api";
import { type Board } from "../../lib/types";
import { MenuDivider, MenuGroup, MenuItem, Spinner } from "../ui";
import { useMutation } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Bot, Check, ChevronDown, LayoutGrid, PenLine, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { FIELDS } from "../../lib/fields";
import {
nextBoardAfterArchive,
partitionBoards,
toggleArchivedBoard,
} from "../../lib/board-archive";
import { readArchivedBoards, writeArchivedBoards } from "../../lib/prefs";
import { PROJECT_TEMPLATES, type ProjectTemplateKey } from "../../lib/project-templates";

/** Project popup, Jimeng-style: just the project list + 新建画布.
 *  Rename is inline (pencil beside the name, or double-click it);
 *  creating expands in place (blank / one-sentence AI / project
 *  templates). Card templates live in 更多工具 → 卡片模板 and
 *  trash / activity / backup in the top-right 更多 menu — one
 *  function, one entry. */
export function BoardMenu(props: {
  leaving: boolean;
  boards: Board[];
  activeId: number | null;
  onSwitch: (id: number) => void;
  onClose: () => void;
  invalidate: () => void;
  showNotice: (t: string) => void;
  onOpenStory: () => void;
}) {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  // Project archive （项目归档， v1.3.0): folded-away finished
  // projects, per device; the open board never hides.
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
      props.invalidate();
      props.onSwitch(id);
      props.showNotice("新画布建好了");
    },
    onError: () => props.showNotice("新建画布失败"),
  });
  const renameBoard = useMutation({
    mutationFn: (args: { id: number; name: string }) => api.renameBoard(args),
    onSuccess: () => {
      setEditingId(null);
      props.invalidate();
      props.showNotice("已改名");
    },
    onError: () => props.showNotice("改名失败"),
  });
  const deleteBoard = useMutation({
    mutationFn: (id: number) => api.deleteBoard({ id }),
    onSuccess: (_d, id) => {
      setConfirmDeleteId(null);
      props.invalidate();
      const next = props.boards.find((b) => b.id !== id);
      if (next) props.onSwitch(next.id);
      else props.onClose();
      props.showNotice("项目已移入回收站，可在右上角「更多 → 回收站」恢复");
    },
    onError: () => props.showNotice("删除项目失败"),
  });
  const createFromTemplate = useMutation({
    mutationFn: (args: {
      template: ProjectTemplateKey;
      name: string;
    }) => api.createBoardFromTemplate(args),
    onSuccess: ({ id, nodeCount }, args) => {
      props.invalidate();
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
  };
  const submitRename = (b: Board) => {
    const name = draft.trim();
    if (!name || name === b.name) {
      setEditingId(null);
      return;
    }
    renameBoard.mutate({ id: b.id, name });
  };

  const inputCls =
    "min-w-0 flex-1 rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none transition-colors placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]";
  const iconBtn =
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)]";

  return (
    <div
      data-popup
      aria-label="项目菜单"
      className={`glass-panel menu-panel menu-panel-wide scroll-fade-y absolute left-0 top-full z-50 mt-2 max-h-[calc(100vh-96px)] overflow-y-auto ${props.leaving ? "menu-out leaving" : "menu-in"}`}
      style={{ transformOrigin: "0 0" }}
    >
      <MenuGroup>项目</MenuGroup>
      <ul className="scroll-fade-y max-h-64 overflow-y-auto">
        {activeBoards.map((b, i) => {
          const isActive = b.id === props.activeId;
          return (
            <li
              key={b.id}
              className="stagger-in"
              style={{ animationDelay: `${Math.min(i * 30, 180)}ms` }}
            >
              {editingId === b.id ? (
                <form
                  className="flex items-center gap-1 px-1 py-0.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitRename(b);
                  }}
                >
                  <input
                    autoFocus
                    aria-label={`给项目 ${b.name} 改名`}
                    className={inputCls}
                    {...FIELDS.renameBoard.name}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.stopPropagation();
                        setEditingId(null);
                      }
                    }}
                  />
                  <button
                    type="submit"
                    aria-label="保存新名字"
                    disabled={!draft.trim() || renameBoard.isPending}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--on-accent)] disabled:opacity-50"
                  >
                    <Check size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label="取消改名"
                    onClick={() => setEditingId(null)}
                    className={iconBtn}
                  >
                    <X size={15} />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={
                      isActive ? `当前项目 ${b.name}` : `切换到项目 ${b.name}`
                    }
                    aria-current={isActive || undefined}
                    title={isActive ? "双击改名" : undefined}
                    onClick={() => {
                      if (!isActive) props.onSwitch(b.id);
                    }}
                    onDoubleClick={() => startRename(b)}
                    className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)] ${
                      isActive ? "bg-[var(--surface-2)] font-medium" : ""
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--dim)]"
                      style={
                        isActive
                          ? {
                              background: "var(--border)",
                              color: "var(--accent)",
                            }
                          : undefined
                      }
                    >
                      <LayoutGrid size={15} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                    {isActive && (
                      <Check
                        size={16}
                        className="shrink-0 text-[var(--accent)]"
                      />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={`重命名项目 ${b.name}`}
                    title="改名"
                    onClick={() => startRename(b)}
                    className={`${iconBtn} hover:text-[var(--text)]`}
                  >
                    <PenLine size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label={
                      archivedIds.includes(b.id)
                        ? `取消归档项目 ${b.name}`
                        : `归档项目 ${b.name}`
                    }
                    title={
                      archivedIds.includes(b.id)
                        ? "取消归档"
                        : "归档（收起，不删除）"
                    }
                    onClick={() => toggleArchive(b)}
                    className={`${iconBtn} hover:text-[var(--text)]`}
                  >
                    {archivedIds.includes(b.id) ? (
                      <ArchiveRestore size={14} />
                    ) : (
                      <Archive size={14} />
                    )}
                  </button>
                  {props.boards.length > 1 &&
                    (confirmDeleteId === b.id ? (
                      <button
                        type="button"
                        aria-label={`确认删除项目 ${b.name}`}
                        onClick={() => deleteBoard.mutate(b.id)}
                        className="shrink-0 rounded-lg bg-[var(--danger)] px-2 py-1.5 text-xs font-medium text-white"
                      >
                        确认删
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`删除项目 ${b.name}`}
                        title="删除项目（进回收站）"
                        onClick={() => setConfirmDeleteId(b.id)}
                        className={`${iconBtn} hover:text-[var(--danger)]`}
                      >
                        <Trash2 size={15} />
                      </button>
                    ))}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {archivedBoards.length > 0 && (
        <>
          <button
            type="button"
            aria-expanded={showArchived}
            aria-label={`${showArchived ? "收起" : "展开"}已归档项目，共 ${archivedBoards.length} 个`}
            onClick={() => setShowArchived((v) => !v)}
            className="flex w-full items-center gap-1.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-[var(--dim)] hover:bg-[var(--surface-2)]"
          >
            <Archive size={14} className="shrink-0" />
            已归档 · {archivedBoards.length}
            <ChevronDown
              size={14}
              className={`chevron-rotate ml-auto shrink-0 ${showArchived ? "rotate-180" : ""}`}
            />
          </button>
          {showArchived && (
            <ul className="scroll-fade-y max-h-48 overflow-y-auto">
              {archivedBoards.map((b) => (
                <li key={b.id} className="flex items-center gap-0.5 opacity-75">
                  <button
                    type="button"
                    aria-label={`打开已归档项目 ${b.name}`}
                    onClick={() => props.onSwitch(b.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)]"
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-2)] text-[var(--dim)]"
                    >
                      <LayoutGrid size={15} />
                    </span>
                    <span className="min-w-0 flex-1 truncate">{b.name}</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`取消归档项目 ${b.name}`}
                    title="取消归档"
                    onClick={() => toggleArchive(b)}
                    className={`${iconBtn} hover:text-[var(--text)]`}
                  >
                    <ArchiveRestore size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <MenuDivider />
      <MenuItem
        type="button"
        aria-label="新建画布"
        aria-expanded={creating}
        onClick={() => setCreating((v) => !v)}

      >
        <span className="flex-1 font-medium">新建画布</span>
        <Plus
          size={17}
          className={`shrink-0 text-[var(--dim)] transition-transform duration-200 ${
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
          <input
            autoFocus
            aria-label="新画布名称"
            className={`${inputCls} w-full`}
            {...FIELDS.createBoard.name}
            value={newName}
            placeholder="名称，不填为未命名项目"
            onChange={(e) => setNewName(e.target.value)}
          />
          <button
            type="submit"
            disabled={create.isPending}
            className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--on-accent)] disabled:opacity-50"
          >
            {create.isPending ? (
              <Spinner size={15} />
            ) : (
              <Plus size={15} />
            )}
            空白画布
          </button>
          <button
            type="button"
            aria-label="一句话 AI 建项目"
            onClick={props.onOpenStory}
            className="mt-2 flex w-full items-center gap-2 rounded-2xl bg-[var(--accent-soft)] px-3 py-2.5 text-left"
          >
            <Bot size={17} className="shrink-0 text-[var(--accent)]" />
            <span className="text-sm font-semibold text-[var(--accent)]">
              一句话 AI 建项目
            </span>
          </button>
          <p className="px-1 pb-1 pt-3 text-xs font-medium text-[var(--dim)]">
            从模板新建
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {PROJECT_TEMPLATES.map(({ key: template, label, desc, cardCount }) => (
              <button
                key={template}
                type="button"
                aria-label={`用${label}模板新建项目：${desc}，${cardCount} 张预置卡`}
                disabled={createFromTemplate.isPending}
                onClick={() =>
                  createFromTemplate.mutate({
                    template,
                    name: newName.trim() || label,
                  })
                }
                className="rounded-2xl bg-[var(--surface-2)] px-2 py-2.5 text-left hover:bg-[var(--border)] disabled:opacity-50"
              >
                <span className="block text-[13px] font-medium leading-snug">
                  {label}
                </span>
                <span className="mt-0.5 block text-[11px] leading-snug text-[var(--dim)]">
                  {desc} · {cardCount} 卡
                </span>
              </button>
            ))}
          </div>
        </form>
      )}
    </div>
  );
}

export { AssetsHeader, CardTemplatesPanel } from "./CardTemplatesPanel";
