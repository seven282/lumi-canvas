// Card templates panel + assets header: re-exported by BoardMenu.tsx.
import { api } from "../../api";
import { ICON_SIZE } from "../../lib/tokens";
import { KIND_META } from "../../lib/kind-meta";

import { type PatchBoard, patchOrRefetch } from "../../lib/board-patch";
import { Button, IconButton, RowButton, ToggleChip } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { EmptyState, SkeletonRows } from "../ui/Feedback";
import { nextPageLimit } from "../../lib/paging";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { LayoutGrid, Trash2, X } from "lucide-react";
import type { ShowNotice, NodeFn, VoidFn } from "../../lib/app-shared";

/** Saved card templates （更多工具 → 卡片模板）: click one to drop it on the current canvas, trash to delete the template. */
export function CardTemplatesPanel(props: {
  activeBoardId: number | null;
  templateSpot: () => { x: number; y: number };
  onApplied: NodeFn;
  onClose: VoidFn;
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
  showNotice: ShowNotice;
  /** Read-only: browse only, no apply/delete (v1.7.3 audit). */
  readOnly?: boolean;
}) {
  // first page off as the whole library.
  const [pageLimit, setPageLimit] = useState(100);
  const templatesQuery = useQuery({
    queryKey: ["card-templates", pageLimit],
    queryFn: () => api.listTemplates({ limit: pageLimit }),
    retry: 1,
  });
  const templates = templatesQuery.data?.templates ?? [];
  const templatesTotal = templatesQuery.data?.total ?? templates.length;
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
      patchOrRefetch(props.patchBoard, props.invalidate, { nodes: [node] });
      props.onClose();
      props.onApplied(node);
      props.showNotice(`模板卡「${node.title || "未命名"}」已放到画布上`);
    },
    onError: () => props.showNotice("使用模板失败，请再试一次"),
  });
  const deleteTemplate = useMutation({
    mutationFn: (id: number) => api.deleteTemplate({ id }),
    onSuccess: () => {
      props.showNotice("模板已删除");
      void templatesQuery.refetch();
    },
    onError: () => props.showNotice("删除模板失败"),
  });

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel column maxHeight="88%">
        <DialogHeader
          title="卡片模板"
          subtitle={
            templates.length > 0
              ? `已显示 ${templates.length} / 共 ${templatesTotal} 个 · 点开放到当前画布`
              : undefined
          }
          onClose={props.onClose}
          closeLabel="关闭卡片模板"
        />
        <div className="scroll-fade-y mt-2 min-h-0 flex-1 overflow-y-auto">
          {templatesQuery.isPending ? (
<SkeletonRows rows={3} label="读取模板中" />
          ) : templatesQuery.isError ? (
            <EmptyState compact title="模板没读出来" hint="模板还在。" actionLabel="重新读取" actionAriaLabel="重新读取卡片模板" onAction={() => void templatesQuery.refetch()} />
          ) : templates.length === 0 ? (
            <EmptyState
              icon={<LayoutGrid size={ICON_SIZE.lg} />}
              title="还没有模板"
              hint="选中卡，在顶栏「更多」存为模板。"
            />
          ) : (
            <ul>
              {templates.map((tpl) => (
                <li key={tpl.id} className="flex items-center gap-1">
                  <RowButton
                    aria-label={`把模板 ${tpl.name} 放到当前画布`}
                    disabled={applyTemplate.isPending || props.activeBoardId == null || props.readOnly}
                    onClick={() => applyTemplate.mutate(tpl.id)}
                    className="flex-1 min-w-0 rounded-xl px-2.5 py-2 text-sm"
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
                      <span className="flex h-10 w-10 shrink-0 u-cc rounded-lg bg-accent-soft text-accent">
                        {KIND_META[tpl.kind].icon}
                      </span>
                    )}
                    <span className="u-mf">
                      <span className="block truncate font-medium" title={tpl.name} data-tooltip-text={tpl.name} data-i18n-ignore>
                        {tpl.name}
                      </span>
                      <span className="block u-xs-dim">
                        {KIND_META[tpl.kind].label}卡
                      </span>
                    </span>
                  </RowButton>
                  {!props.readOnly && (
                  <IconButton
                    aria-label={`删除模板 ${tpl.name}`}
                    onClick={() => deleteTemplate.mutate(tpl.id)}
                    variant="danger" shape="square" className="shrink-0 justify-center text-danger"
                  >
                    <Trash2 size={ICON_SIZE.sm} />
                  </IconButton>
                  )}
                </li>
              ))}
            </ul>
          )}
          {templatesTotal > templates.length && (
            <Button variant="ghost" size="sm" className="mt-2 w-full text-dim"
              aria-label="加载更多模板"
              disabled={templatesQuery.isFetching}
              onClick={() => setPageLimit((v) => nextPageLimit(v, templatesTotal, 100))}
            >
              加载更多（已显示 {templates.length} / 共 {templatesTotal} 个）
            </Button>
          )}
        </div>
      </DialogPanel>
    </DialogShell>
  );
}

/** Shared header for the merged 资产 panel: title, 本项目/跨项目
 *  segmented tabs, close. Both tabs render at the same spot/size. */
export function AssetsHeader(props: {
  tab: "list" | "library" | "subjects" | "history";
  onTabChange: (tab: "list" | "library" | "subjects" | "history") => void;
  countLabel: string;
  onClose?: VoidFn;
}) {
  return (
    <div className="border-b border-border px-3 pb-2.5 pt-safe-offset-3">
      <div className="u-row2">
        <h2 className="flex-1 text-body font-semibold tracking-tight">
          资产管理
          <span className="ui-hint-inline">
            {props.countLabel}
          </span>
        </h2>
        {props.onClose && (
          <IconButton
            aria-label="关闭资产面板"
            onClick={props.onClose}
            variant="plain" size={32} className="justify-center"
          >
            <X size={ICON_SIZE.md} />
          </IconButton>
        )}
      </div>
      <div
        role="group"
        aria-label="资产范围"
        className="mt-1.5 flex gap-1 rounded-full bg-surface-2 p-0.5"
      >
        <ToggleChip
          aria-pressed={props.tab === "list"}
          aria-label="画布资产"
          active={props.tab === "list"} tone="surface" inactive="transparent" size="sm" className="flex-1"
          onClick={() => props.onTabChange("list")}
        >
          画布资产
        </ToggleChip>
        <ToggleChip
          aria-pressed={props.tab === "library"}
          aria-label="全部资产"
          active={props.tab === "library"} tone="surface" inactive="transparent" size="sm" className="flex-1"
          onClick={() => props.onTabChange("library")}
        >
          全部资产
        </ToggleChip>
        <ToggleChip
          aria-pressed={props.tab === "subjects"}
          aria-label="主体库"
          active={props.tab === "subjects"} tone="surface" inactive="transparent" size="sm" className="flex-1"
          onClick={() => props.onTabChange("subjects")}
        >
          主体库
        </ToggleChip>
        <ToggleChip
          aria-pressed={props.tab === "history"}
          aria-label="生成历史"
          active={props.tab === "history"} tone="surface" inactive="transparent" size="sm" className="flex-1"
          onClick={() => props.onTabChange("history")}
        >
          历史
        </ToggleChip>
      </div>
    </div>
  );
}

/** Colour swatches for layer editors (background / text / fill /
 *  stroke), with a custom colour picker and an optional 无/默认. */
