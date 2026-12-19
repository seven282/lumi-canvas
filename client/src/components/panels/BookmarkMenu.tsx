// Bookmark menu （书签视角， v1.2.9 split from AssetPanels): saved
// viewport bookmarks hanging off the zoom cluster — save, rename,
// jump, delete. AssetPanels re-exports it so callers are unchanged.
import { api } from "../../api";
import { type Viewport } from "../../lib/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, SquarePen, Trash2, X } from "lucide-react";
import { useState } from "react";
import { FIELDS } from "../../lib/fields";
import { EmptyState, SkeletonRows } from "../ui";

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
          <SkeletonRows rows={2} label="正在读取书签视角" />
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
          <EmptyState
            compact
            icon={<Bookmark size={18} />}
            title="还没有书签"
            hint="把画布移到常用位置，在上面保存当前视角，下次一键跳回。"
          />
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
