// Subject library （主体库， v1.4.4 split from TimelinePreview.tsx):
// saved subject bundles （主图+辅助图+音色） on top, then every
// subject/character across projects.
import { api, fetchAllLibrary } from "../../api";
import { KIND_META } from "../../lib/kind-meta";
import { subjectBundleSummary } from "../../lib/subject-asset";
import { SafeImage } from "../canvas/SafeImage";
import { Button, EmptyState, Input, SkeletonRows } from "../ui";
import { AssetsHeader } from "./BoardMenu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fingerprint, Package, Plus, Search, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { nextPageLimit } from "../../lib/paging";
function SubjectRow(props: {
  imageUrl: string | null; title: string; sub: string;
  summary?: string; accent?: boolean; children?: ReactNode;
}) {
  return (
    <div className={`mb-1.5 flex items-center gap-2.5 rounded-card p-2 ${props.accent ? "bg-accent-soft" : "bg-surface-2"}`}>
      {props.imageUrl ? (
        <SafeImage src={props.imageUrl} alt="" compact className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent"><Fingerprint size={22} /></span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold" title={props.title} data-i18n-ignore={props.title !== "未命名主体" ? true : undefined}>{props.title}</span>
        <span className="block truncate text-xs text-dim" title={props.sub}>{props.sub}</span>
        {props.summary != null && (
          <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-dim">{props.summary}</span>
        )}
      </span>
      {props.children}
    </div>
  );
}
/** Subject library （主体库）: every subject/character across projects,
 *  insert into this canvas or reference straight onto the selected shot. */
export function SubjectPanel(props: {
  leaving: boolean;
  tab: "list" | "library" | "subjects";
  onTabChange: (tab: "list" | "library" | "subjects") => void;
  readOnly: boolean;
  selectedShotTitle: string | null;
  onInsert: (id: number) => void;
  onInsertAndLink: (id: number) => void;
  onApplyAsset: (id: number) => void;
  onCreateSubject: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const queryClient = useQueryClient();
  const library = useQuery({ queryKey: ["library"], queryFn: fetchAllLibrary });
  // Fix 276: bundles page on demand with 已显示/总数.
  const [bundleLimit, setBundleLimit] = useState(100);
  const bundles = useQuery({ queryKey: ["subjectAssets", bundleLimit], queryFn: () => api.listSubjectAssets({ limit: bundleLimit }) });
  const bundlesTotal = bundles.data?.total ?? bundles.data?.assets.length ?? 0;
  const deleteBundle = useMutation({
    mutationFn: (id: number) => api.deleteTemplate({ id }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["subjectAssets"] }),
  });
  const items = (library.data?.items ?? []).filter(
    (it) =>
      (it.kind === "subject" || it.kind === "character") &&
      (!query.trim() || it.title.toLowerCase().includes(query.trim().toLowerCase()) || it.summary.toLowerCase().includes(query.trim().toLowerCase())),
  );
  return (
    <aside
      aria-label="主体库"
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-panel flex h-full w-full shrink-0 flex-col border-r border-border bg-surface sm:w-85`}
    >
      <AssetsHeader tab={props.tab} onTabChange={props.onTabChange} countLabel={library.data?.truncated ? `${items.length} 个主体（共 ${library.data.total} 件资产，只载入前 ${library.data.items.length}）` : `${items.length} 个主体`} onClose={props.onClose} />
      <div className="flex items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim" />
          <Input
            aria-label="搜索主体"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索主体…"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!props.readOnly && (
          <Button variant="primary" size="sm" className="shrink-0 gap-1"  aria-label="新建主体卡" onClick={props.onCreateSubject} >
            <Plus size={13} /> 主体
          </Button>
        )}
      </div>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {bundles.isError && (
          <EmptyState compact title="主体资产包没读出来" hint="主体包还在，可能是网络问题。" actionLabel="重新读取" actionAriaLabel="重新读取主体资产包" onAction={() => void bundles.refetch()} />
        )}
        {(bundles.data?.assets.length ?? 0) > 0 && (
          <>
            <p className="flex items-center gap-1.5 px-2 pb-1.5 pt-1 text-xs font-semibold text-dim">
              <Package size={13} /> 主体资产包 <span className="font-normal">已显示 {bundles.data?.assets.length ?? 0} / 共 {bundlesTotal}</span>
            </p>
            {bundles.data?.assets.map((a) => (
              <SubjectRow key={a.id} accent imageUrl={a.imageUrl} title={a.name || "未命名主体"}
                sub={subjectBundleSummary({ hasMain: !!a.imageUrl, auxCount: a.auxCount, voice: a.voice, alias: a.alias })}>
                {!props.readOnly && (
                  <span className="flex shrink-0 flex-col gap-1">
                    <Button variant="primary" size="sm"  aria-label={`整包放入主体「${a.name || "未命名"}」`} onClick={() => props.onApplyAsset(a.id)} >整包放入</Button>
                    <Button variant="surface" size="sm" className="gap-1 text-dim"  aria-label={`删除主体包「${a.name || "未命名"}」`} disabled={deleteBundle.isPending} onClick={() => deleteBundle.mutate(a.id)} >
                      <Trash2 size={13} /> 删除
                    </Button>
                  </span>
                )}
              </SubjectRow>
            ))}
            {bundlesTotal > (bundles.data?.assets.length ?? 0) && (
              <Button variant="ghost" size="sm" className="mb-1 w-full text-dim" aria-label="加载更多主体资产包"
                disabled={bundles.isFetching} onClick={() => setBundleLimit((v) => nextPageLimit(v, bundlesTotal, 100))}>
                加载更多主体包（已显示 {bundles.data?.assets.length ?? 0} / 共 {bundlesTotal}）
              </Button>
            )}
            <p className="px-2 pb-1.5 pt-2 text-xs font-semibold text-dim">各项目主体卡</p>
          </>
        )}
        {library.isPending && <SkeletonRows rows={3} label="加载主体库" />}
        {library.isError && (
          <EmptyState compact title="主体库没读出来" hint="主体还在，可能是网络问题。" actionLabel="重新读取" actionAriaLabel="重新读取主体库" onAction={() => void library.refetch()} />
        )}
        {!library.isPending && !library.isError && items.length === 0 && (
          <EmptyState compact title="还没有主体" hint="先建主体卡。参考图转文字描述，不能锁脸。" />
        )}
        {items.map((it) => (
          <SubjectRow key={it.id} imageUrl={it.imageUrl} title={it.title || "未命名主体"}
            sub={`${it.boardName} · ${KIND_META[it.kind].label}${it.kind === "subject" ? ` · ${subjectBundleSummary({ hasMain: !!it.imageUrl, auxCount: it.auxCount, voice: it.voice, alias: it.alias })}` : ""}`}
            summary={it.summary || "还没写外观/提示词"}>
            {!props.readOnly && (
              <span className="flex shrink-0 flex-col gap-1">
                <Button variant="surface" size="sm"  aria-label={`把主体「${it.title || "未命名"}」放入当前画布`} onClick={() => props.onInsert(it.id)} >放入画布</Button>
                {props.selectedShotTitle && (
                  <Button variant="primary" size="sm"  aria-label={`把主体「${it.title || "未命名"}」引用到当前镜头`} onClick={() => props.onInsertAndLink(it.id)} >引用到镜头</Button>
                )}
              </span>
            )}
          </SubjectRow>
        ))}
      </div>
      {props.selectedShotTitle && (
        <p className="border-t border-border px-3.5 py-2.5 text-xs text-dim">
          当前镜头「{props.selectedShotTitle}」：点「引用到镜头」直接连上，生成自动带主体提示词。
        </p>
      )}
    </aside>
  );
}
