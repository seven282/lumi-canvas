// Reference-image toggle （参考图开关， v1.2.9 split from AiPanels):
// shows the linked subject/character定稿图 that generation will
// carry, or explains how to add one.
import type { CanvasNode } from "../../lib/types";
import { RowButton } from "../ui";

export function GenerateReference(props: {
  referenceNode: CanvasNode | null | undefined;
  useReference: boolean;
  onToggle: () => void;
}) {
  const { referenceNode, useReference } = props;
  if (!referenceNode?.imageUrl) {
    return (
      <p className="mt-2 rounded-2xl bg-[var(--surface-2)] px-3 py-2 text-xs leading-relaxed text-[var(--dim)]">
        还没有参考图：给主体卡放定稿图并连上，生成时参考图转文字描述再出图（不直接传图），帮助保持同一主体，不能锁脸。
      </p>
    );
  }
  return (
    <RowButton
      aria-label={useReference ? "参考图转文字描述已开，点击关闭" : "参考图转文字描述已关，点击开启"}
      aria-pressed={useReference}
      onClick={props.onToggle}
      variant={useReference ? "accentSoft" : "surface"} size="sm" className="mt-2 w-full"
    >
      <img src={referenceNode.thumbUrl ?? referenceNode.imageUrl} alt="" className="h-8 w-8 shrink-0 rounded-lg object-cover" loading="lazy" decoding="async" />
      <span className="min-w-0 flex-1 truncate">
        参考图转文字描述 · {referenceNode.title || "主体定稿图"}
      </span>
      <span className="shrink-0 text-xs">{useReference ? "已开" : "已关"}</span>
    </RowButton>
  );
}
