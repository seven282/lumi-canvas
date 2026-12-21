// LinkifiedText (v1.3.5): the one renderer for links inside
// user-content text (card body, note/prompt previews). Segments
// and verdicts come from lib/link-safety — allowed links open in
// a new tab with noopener, blocked schemes render as a button
// that explains the interception via toast instead of navigating.
// Pointer events stop here so clicking a link never drags or
// re-selects the card underneath.
import { isOpenableLink, splitLinkSegments } from "../../lib/link-safety";
import { Pressable } from "./Button";

export const BLOCKED_LINK_NOTICE =
  "已拦截不安全链接：只允许打开 http/https、邮箱和电话链接";

export function LinkifiedText({
  text,
  onBlocked,
}: {
  text: string;
  onBlocked?: ((message: string) => void) | undefined;
}) {
  const segments = splitLinkSegments(text);
  return (
    <>
      {segments.map((segment, i) => {
        if (segment.type === "text") return <span key={i}>{segment.text}</span>;
        if (!isOpenableLink(segment.href) || !segment.href) {
          return (
            <Pressable
              key={i}
              aria-label={`已拦截不安全链接：${segment.text}`}
              title={BLOCKED_LINK_NOTICE}
              className="inline cursor-pointer border-0 bg-transparent p-0 text-left align-baseline text-danger underline decoration-dotted underline-offset-2 [font:inherit]"
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onBlocked?.(BLOCKED_LINK_NOTICE);
              }}
            >
              {segment.text}
            </Pressable>
          );
        }
        const external = segment.kind === "external";
        return (
          <a
            key={i}
            href={segment.href}
            {...(external
              ? { target: "_blank", rel: "noopener noreferrer" }
              : {})}
            className="cursor-pointer break-all text-accent underline underline-offset-2"
            onPointerDown={(e) => e.stopPropagation()}
            onDoubleClick={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            {segment.text}
          </a>
        );
      })}
    </>
  );
}
