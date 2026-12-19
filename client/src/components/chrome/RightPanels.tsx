// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type UseQueryResult } from "@tanstack/react-query";
import { AlertTriangle, MessageSquarePlus } from "lucide-react";
import { type Dispatch, type ReactElement, type SetStateAction } from "react";
import { type CanvasNode, type CanvasEdge } from "../../lib/types";

export function RightPanels(props: {
  addCommentFor: (target: CanvasNode) => Promise<void>;
  aiPresence: { mounted: boolean; leaving: boolean; };
  boardQuery: UseQueryResult<{ nodes: CanvasNode[]; edges: CanvasEdge[]; }, Error>;
  generatePresence: { mounted: boolean; leaving: boolean; };
  inspectorPresence: { mounted: boolean; leaving: boolean; };
  readOnlyManual: boolean;
  renderAiChat: () => ReactElement;
  renderGeneratePanel: () => ReactElement | null;
  renderInspector: () => ReactElement | null;
  selected: CanvasNode | null;
  setSyncDismissedAt: Dispatch<SetStateAction<string>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  syncConflict: boolean;
  syncQuery: UseQueryResult<{ boardId: number; updatedAt: string; nodeCount: number; serverTime: string; }, Error>;
}) {
  const {
    addCommentFor, aiPresence, boardQuery, generatePresence, inspectorPresence, readOnlyManual,
    renderAiChat, renderGeneratePanel, renderInspector, selected, setSyncDismissedAt, showNotice,
    syncConflict, syncQuery,
  } = props;
  return (
    <>
        {/* On-demand right panels: 属性 / 生成 / AI — each appears
            only when its function is picked, never on selection. */}
        {inspectorPresence.mounted && renderInspector()}
        {generatePresence.mounted && renderGeneratePanel()}
        {aiPresence.mounted && renderAiChat()}

        {syncConflict && syncQuery.data && (
          <div role="alert" className="glass-panel banner-in absolute left-0 right-0 top-[68px] z-40 mx-auto flex w-fit max-w-[calc(100vw-24px)] items-center gap-2 rounded-full py-1.5 pl-3.5 pr-1.5 text-[13px] font-medium">
            <AlertTriangle size={15} className="shrink-0 text-[var(--warning)]" />
            <span className="min-w-0 truncate">画布已在别处更新（{syncQuery.data.nodeCount} 张卡），刷新看最新版</span>
            <button type="button" aria-label="刷新画布到最新版" onClick={() => { setSyncDismissedAt(syncQuery.data?.updatedAt ?? ""); void boardQuery.refetch(); void syncQuery.refetch(); showNotice("已刷新到最新版"); }} className="shrink-0 rounded-full bg-[var(--accent)] px-3 py-1.5 text-[13px] font-semibold text-[var(--on-accent)]">刷新</button>
            <button type="button" aria-label="暂不刷新，继续看当前版" onClick={() => setSyncDismissedAt(syncQuery.data?.updatedAt ?? "")} className="shrink-0 rounded-full bg-[var(--surface-2)] px-3 py-1.5 text-[13px] font-medium">先不刷</button>
          </div>
        )}

        {readOnlyManual && selected && (
          <button
            type="button"
            aria-label={`给选中卡「${selected.title || "未命名"}」加批注评论`}
            onClick={() => void addCommentFor(selected)}
            className="glass-panel absolute bottom-safe-offset-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full px-4 py-2 text-[13px] font-medium"
            style={{ marginLeft: "-72px" }}
          >
            <MessageSquarePlus size={15} className="text-[var(--accent)]" /> 给这张卡加批注
          </button>
        )}
    </>
  );
}
