// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { hasCardImage } from "../../../lib/core";
import { imageConsistencyChecks, qcSummary, frameLinkHint } from "../../../lib/video";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

export function ImageQcSection(props: {
  data: Record<string, string>;
  imageQcOpen: boolean;
  node: CanvasNode;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  setImageQcOpen: Dispatch<SetStateAction<boolean>>;
  title: string;
}) {
  const { data, imageQcOpen, node, setData, setImageQcOpen, title } = props;
  return (
    <>
        {node.kind === "image" && (() => {
          const checks = imageConsistencyChecks(data, hasCardImage(node));
          const sum = qcSummary(checks);
          const hint = frameLinkHint(data, title);
          return (
            <InspectorSection
              title="一致性与首尾帧衔接"
              hint={`${data.frameRole || data.category || "用途未定"} · ${sum.ok}/${checks.length} 齐`}
              open={imageQcOpen}
              onToggle={() => setImageQcOpen((o) => !o)}
            >
              <ul className="space-y-1.5">
                {checks.map((c) => (
                  <li key={c.key} className="flex items-start gap-2 text-[13px] leading-relaxed">
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                        c.status === "ok"
                          ? "bg-[var(--success-soft)] text-[var(--success)]"
                          : c.status === "warn"
                            ? "bg-[var(--warning-soft)] text-[var(--warning)]"
                            : "bg-[var(--danger-soft)] text-[var(--danger)]"
                      }`}
                    >
                      {c.status === "ok" ? "✓" : c.status === "warn" ? "!" : "✗"}
                    </span>
                    <span className="min-w-0">
                      <span className="font-medium">{c.label}</span>
                      <span className="text-[var(--dim)]"> · {c.hint}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-medium text-[var(--dim)]">衔接提示{data.frameLink ? "" : "（草稿，写入后可改）"}</p>
              <p className="mt-1 whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-2)] p-2.5 text-[13px] leading-relaxed text-[var(--dim)]">{hint}</p>
              {!data.frameLink && (
                <button
                  type="button"
                  aria-label="把衔接提示草稿写入这张卡"
                  onClick={() => setData((d) => ({ ...d, frameLink: hint }))}
                  className="mt-2 w-full rounded-full bg-[var(--surface-2)] px-3 py-2.5 text-sm font-medium"
                >
                  写入衔接提示
                </button>
              )}
            </InspectorSection>
          );
        })()}
    </>
  );
}
