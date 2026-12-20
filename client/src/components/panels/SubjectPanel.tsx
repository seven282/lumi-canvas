// Subject library （主体库， v1.4.4 split from TimelinePreview.tsx):
// saved subject bundles （主图+辅助图+音色） on top, then every
// subject/character across projects.
import { api } from "../../api";
import { KIND_META } from "../../lib/kind-meta";
import { subjectBundleSummary } from "../../lib/subject-asset";
import { SafeImage } from "../canvas/SafeImage";
import { Input } from "../ui";
import { AssetsHeader } from "./BoardMenu";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fingerprint, Package, Plus, Search, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";

function SubjectRow(props: {
  imageUrl: string | null; title: string; sub: string;
  summary?: string; accent?: boolean; children?: ReactNode;
}) {
  return (
    <div className={`mb-1.5 flex items-center gap-2.5 rounded-2xl p-2 ${props.accent ? "bg-[var(--accent-soft)]" : "bg-[var(--surface-2)]"}`}>
      {props.imageUrl ? (
        <SafeImage src={props.imageUrl} alt="" compact className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]"><Fingerprint size={22} /></span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{props.title}</span>
        <span className="block truncate text-xs text-[var(--dim)]">{props.sub}</span>
        {props.summary != null && (
          <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-[var(--dim)]">{props.summary}</span>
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
  const library = useQuery({ queryKey: ["library"], queryFn: () => api.listLibrary({}) });
  const bundles = useQuery({ queryKey: ["subjectAssets"], queryFn: () => api.listSubjectAssets({}) });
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
      className={`asset-column ${props.leaving ? "asset-column-out leaving" : "asset-column-in"} relative z-40 flex h-full w-full shrink-0 flex-col border-r border-[var(--border)] bg-[var(--surface)] sm:w-[340px]`}
    >
      <AssetsHeader tab={props.tab} onTabChange={props.onTabChange} countLabel={`${items.length} 个主体`} onClose={props.onClose} />
      <div className="flex items-center gap-1.5 px-3 pt-2.5">
        <div className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 text-[var(--dim)]" style={{ transform: "translateY(-50%)" }} />
          <Input
            aria-label="搜索主体"
            variant="pill" className="pl-9"
            value={query}
            placeholder="搜索主体…"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {!props.readOnly && (
          <button type="button" aria-label="新建主体卡" onClick={props.onCreateSubject} className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--on-accent)]">
            <Plus size={13} /> 主体
          </button>
        )}
      </div>
      <div className="scroll-fade-y min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {(bundles.data?.assets.length ?? 0) > 0 && (
          <>
            <p className="flex items-center gap-1.5 px-2 pb-1.5 pt-1 text-xs font-semibold text-[var(--dim)]">
              <Package size={13} /> 主体资产包
            </p>
            {bundles.data?.assets.map((a) => (
              <SubjectRow key={a.id} accent imageUrl={a.imageUrl} title={a.name || "未命名主体"}
                sub={subjectBundleSummary({ hasMain: !!a.imageUrl, auxCount: a.auxCount, voice: a.voice, alias: a.alias })}>
                {!props.readOnly && (
                  <span className="flex shrink-0 flex-col gap-1">
                    <button type="button" aria-label={`整包放入主体「${a.name || "未命名"}」`} onClick={() => props.onApplyAsset(a.id)} className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--on-accent)]">整包放入</button>
                    <button type="button" aria-label={`删除主体包「${a.name || "未命名"}」`} disabled={deleteBundle.isPending} onClick={() => deleteBundle.mutate(a.id)} className="flex items-center justify-center gap-1 rounded-full bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--dim)] disabled:opacity-50">
                      <Trash2 size={12} /> 删除
                    </button>
                  </span>
                )}
              </SubjectRow>
            ))}
            <p className="px-2 pb-1.5 pt-2 text-xs font-semibold text-[var(--dim)]">各项目主体卡</p>
          </>
        )}
        {library.isPending && <p className="px-2 py-6 text-center text-sm text-[var(--dim)]">加载主体库…</p>}
        {!library.isPending && items.length === 0 && (
          <p className="px-3 py-8 text-center text-sm leading-relaxed text-[var(--dim)]">
            还没有主体。建主体卡，挂参考图、写一致性提示词，镜头引用后生成时拼入；参考图转文字描述，不能锁脸。
          </p>
        )}
        {items.map((it) => (
          <SubjectRow key={it.id} imageUrl={it.imageUrl} title={it.title || "未命名主体"}
            sub={`${it.boardName} · ${KIND_META[it.kind].label}${it.kind === "subject" ? ` · ${subjectBundleSummary({ hasMain: !!it.imageUrl, auxCount: it.auxCount, voice: it.voice, alias: it.alias })}` : ""}`}
            summary={it.summary || "还没写外观/提示词"}>
            {!props.readOnly && (
              <span className="flex shrink-0 flex-col gap-1">
                <button type="button" aria-label={`把主体「${it.title || "未命名"}」放入当前画布`} onClick={() => props.onInsert(it.id)} className="rounded-full bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium">放入画布</button>
                {props.selectedShotTitle && (
                  <button type="button" aria-label={`把主体「${it.title || "未命名"}」引用到当前镜头`} onClick={() => props.onInsertAndLink(it.id)} className="rounded-full bg-[var(--accent)] px-2.5 py-1.5 text-xs font-semibold text-[var(--on-accent)]">引用到镜头</button>
                )}
              </span>
            )}
          </SubjectRow>
        ))}
      </div>
      {props.selectedShotTitle && (
        <p className="border-t border-[var(--border)] px-3.5 py-2.5 text-xs text-[var(--dim)]">
          当前镜头「{props.selectedShotTitle}」：点「引用到镜头」直接连上，生成自动带主体提示词。
        </p>
      )}
    </aside>
  );
}

