// AssetPanels re-exports it so callers are unchanged.
import { api } from "../../api";
import { ICON_SIZE } from "../../lib/tokens";
import type { Viewport } from "../../lib/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, Check, SquarePen, Trash2, X } from "lucide-react";
import { useState } from "react";
import { FIELDS } from "../../lib/fields";
import { Button, IconButton, RowButton } from "../ui/Button";
import { EmptyState, SkeletonRows } from "../ui/Feedback";
import { Input } from "../ui/Input";
import { MenuPanel } from "../ui/Menu";
import type { ShowNotice, VoidFn } from "../../lib/app-shared";

/** Saved viewport bookmarks hanging off the zoom cluster. */
export function BookmarkMenu(props: {
  leaving: boolean;
  boardId: number;
  viewport: Viewport;
  onJump: (v: Viewport) => void;
  onClose: VoidFn;
  showNotice: ShowNotice;
  /** Read-only: jump only, no save/rename/delete (v1.7.3 audit). */
  readOnly?: boolean;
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
    void queryClient.invalidateQueries({ queryKey: ["bookmarks", props.boardId], });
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
    <MenuPanel
      data-popup
      role="menu"
      aria-label="书签视角菜单"
      leaving={props.leaving} className="bottom-full left-0 mb-2 origin-bottom-left"
    >
      <div className="flex items-center gap-1 pb-1 pl-2.5 pr-1 pt-1.5">
        <p className="flex-1 text-sm font-semibold tracking-tight">
          书签视角
        </p>
        <IconButton
          aria-label="关闭书签菜单"
          onClick={props.onClose}
          size={32} className="shrink-0 justify-center"
        >
          <X size={ICON_SIZE.sm} />
        </IconButton>
      </div>
      {!props.readOnly && (
      <form className="flex gap-1.5 px-1" onSubmit={(e) => { e.preventDefault(); create.mutate(); }} >
        <Input variant="pill" aria-label="书签视角名称" value={name} {...FIELDS.createBookmark.name} onChange={(e) => setName(e.target.value)} placeholder={`视角 ${bookmarks.length + 1}（可改名）`} className="u-mf pl-3" />
        <Button variant="primary" className="shrink-0"
          type="submit"
          aria-label="保存当前视角"
          disabled={create.isPending}
        >
          保存当前
        </Button>
      </form>
      )}
      <div className="scroll-fade-y mt-2 max-h-56 overflow-y-auto">
        {bookmarksQuery.isPending ? (
          <SkeletonRows rows={2} label="读取书签中" />
        ) : bookmarksQuery.isError ? (
          <EmptyState compact title="书签没读出来" actionLabel="重新读取" actionAriaLabel="重新读取书签视角" onAction={() => void bookmarksQuery.refetch()} />
        ) : bookmarks.length === 0 ? (
          <EmptyState
            compact
            title="还没有书签"
            hint="保存视角，一键跳回。"
          />
        ) : (
          bookmarks.map((b) => (
            <div key={b.id} className="flex items-center gap-1">
              {editingId === b.id ? (
                <form
                  className="flex u-mf items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (draftName.trim()) rename.mutate({ id: b.id, name: draftName.trim() });
                  }}
                >
                  <Input variant="pill" aria-label={`书签「${b.name}」的新名称`} value={draftName} {...FIELDS.renameBookmark.name} autoFocus onChange={(e) => setDraftName(e.target.value)} className="u-mf pl-3" />
                  <IconButton type="submit" aria-label="保存书签新名称" disabled={rename.isPending || !draftName.trim()}
                    variant="accent" size={32} className="shrink-0 justify-center">
                    <Check size={ICON_SIZE.sm} />
                  </IconButton>
                </form>
              ) : (
              <>
              <RowButton
                aria-label={`跳到视角「${b.name}」`}
                onClick={() => props.onJump({ x: b.x, y: b.y, k: b.k })}
                className="min-w-0 flex-1 rounded-xl px-2.5 py-2 text-sm"
              >
                <Bookmark size={ICON_SIZE.sm} className="u-ic-ac" />
                <span className="u-mf truncate" title={b.name} data-tooltip-text={b.name} data-i18n-ignore>{b.name}</span>
                <span className="shrink-0 text-xs tabular-nums text-dim">
                  {Math.round(b.k * 100)}%
                </span>
              </RowButton>
              {!props.readOnly && (<>
              <IconButton
                aria-label={`给书签「${b.name}」改名`}
                onClick={() => { setEditingId(b.id); setDraftName(b.name); }}
                size={32} className="shrink-0 justify-center"
              >
                <SquarePen size={ICON_SIZE.sm} />
              </IconButton>
              <IconButton
                aria-label={`删除书签「${b.name}」`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(b.id)}
                variant="danger" size={32} className="shrink-0 justify-center text-danger"
              >
                <Trash2 size={ICON_SIZE.sm} />
              </IconButton>
              </>)}
              </>
              )}
            </div>
          ))
        )}
      </div>
    </MenuPanel>
  );
}
