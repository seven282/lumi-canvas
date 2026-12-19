// Card templates panel + assets header (v1.4.0 split from
// BoardMenu.tsx): re-exported by BoardMenu.tsx.
import { api } from "../../api";
import { KIND_META } from "../../lib/kind-meta";
import { type CanvasNode } from "../../lib/types";
import { Button, DialogPanel, DialogShell, IconButton, Spinner } from "../ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Trash2, X } from "lucide-react";

/** Saved card templates （更多工具 → 卡片模板）: click one to drop
 *  it on the current canvas, trash to delete the template. */
export function CardTemplatesPanel(props: {
  activeBoardId: number | null;
  templateSpot: () => { x: number; y: number };
  onApplied: (node: CanvasNode) => void;
  onClose: () => void;
  invalidate: () => void;
  showNotice: (t: string) => void;
}) {
  const templatesQuery = useQuery({
    queryKey: ["card-templates"],
    queryFn: () => api.listTemplates({}),
    retry: 1,
  });
  const templates = templatesQuery.data?.templates ?? [];
  const applyTemplate = useMutation({
    mutationFn: (templateId: number) => {
      const spot = props.templateSpot();
      return api.applyTemplate({
        templateId,
        boardId: props.activeBoardId ?? 0,
        x: Math.round(spot.x),
        y: Math.round(spot.y),
      });
    },
    onSuccess: ({ node }) => {
      props.invalidate();
      props.onClose();
      props.onApplied(node);
      props.showNotice(`模板卡「${node.title || "未命名"}」已放到画布上`);
    },
    onError: () => props.showNotice("使用模板失败，请再试一次"),
  });
  const deleteTemplate = useMutation({
    mutationFn: (id: number) => api.deleteTemplate({ id }),
    onSuccess: () => {
      props.showNotice("模板已删除，已放上画布的卡不受影响");
      void templatesQuery.refetch();
    },
    onError: () => props.showNotice("删除模板失败"),
  });

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label="卡片模板" column maxHeight="88%">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-semibold tracking-tight">
            卡片模板
            {templates.length > 0 && (
              <span className="ml-2 text-xs font-normal text-[var(--dim)]">
                {templates.length} 个 · 点开放到当前画布
              </span>
            )}
          </h2>
          <IconButton
            type="button"
            aria-label="关闭卡片模板"
            onClick={props.onClose}
            variant="plain"
          >
            <X size={18} />
          </IconButton>
        </div>
        <div className="mt-2 min-h-0 flex-1 overflow-y-auto">
          {templatesQuery.isPending ? (
            <p className="flex items-center justify-center gap-2 py-8 text-sm text-[var(--dim)]">
              <Spinner size={16} /> 读取模板…
            </p>
          ) : templatesQuery.isError ? (
            <div className="py-8 text-center">
              <p className="text-sm text-[var(--dim)]">模板没读出来，模板还在。</p>
              <Button
                type="button"
                aria-label="重新读取卡片模板"
                onClick={() => void templatesQuery.refetch()}
                variant="ghost" className="mt-3"
              >
                重新读取
              </Button>
            </div>
          ) : templates.length === 0 ? (
            <p className="py-8 text-center text-sm leading-relaxed text-[var(--dim)]">
              还没有模板。
              <br />
              选中任意卡，在卡片顶栏「更多」里存为模板。
            </p>
          ) : (
            <ul>
              {templates.map((tpl) => (
                <li key={tpl.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`把模板 ${tpl.name} 放到当前画布`}
                    disabled={applyTemplate.isPending || props.activeBoardId == null}
                    onClick={() => applyTemplate.mutate(tpl.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm hover:bg-[var(--surface-2)] disabled:opacity-50"
                  >
                    {tpl.imageUrl && tpl.kind !== "audio" && tpl.kind !== "lottie" ? (
                      <img
                        src={tpl.imageUrl}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                        {KIND_META[tpl.kind].icon}
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {tpl.name}
                      </span>
                      <span className="block text-[11px] text-[var(--dim)]">
                        {KIND_META[tpl.kind].label}卡
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`删除模板 ${tpl.name}`}
                    onClick={() => deleteTemplate.mutate(tpl.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--dim)] hover:bg-[var(--surface-2)] hover:text-[var(--danger)]"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}

/** Shared header for the merged 资产 panel: title, 本项目/跨项目
 *  segmented tabs, close. Both tabs render at the same spot/size. */
export function AssetsHeader(props: {
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  countLabel: string;
  onClose?: () => void;
}) {
  const tabBtn = (active: boolean) =>
    `flex-1 rounded-full py-1 text-[13px] font-medium ${active ? "bg-[var(--surface)] text-[var(--text)] shadow-sm" : "text-[var(--dim)]"}`;
  return (
    <div className="border-b border-[var(--border)] px-3 pb-2.5 pt-safe-offset-3">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[15px] font-semibold tracking-tight">
          资产管理
          <span className="ml-2 text-xs font-normal text-[var(--dim)]">
            {props.countLabel}
          </span>
        </h2>
        {props.onClose && (
          <button
            type="button"
            aria-label="关闭资产面板"
            onClick={props.onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-[var(--surface-2)]"
          >
            <X size={16} />
          </button>
        )}
      </div>
      <div
        role="tablist"
        aria-label="资产范围"
        className="mt-1.5 flex gap-1 rounded-full bg-[var(--surface-2)] p-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === "list"}
          aria-label="画布资产"
          className={tabBtn(props.tab === "list")}
          onClick={() => props.onTabChange("list")}
        >
          画布资产
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === "library"}
          aria-label="全部资产"
          className={tabBtn(props.tab === "library")}
          onClick={() => props.onTabChange("library")}
        >
          全部资产
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={props.tab === "subjects"}
          aria-label="主体库"
          className={tabBtn(props.tab === "subjects")}
          onClick={() => props.onTabChange("subjects")}
        >
          主体库
        </button>
      </div>
    </div>
  );
}

/** Colour swatches for layer editors (background / text / fill /
 *  stroke), with a custom colour picker and an optional 无/默认. */
