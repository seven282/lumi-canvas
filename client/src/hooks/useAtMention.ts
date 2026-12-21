// @引用 state for the AI chat composer (v1.4.4): typing @ picks a
// board card (subjects by @名 first); mentioned cards ride along as
// reference chips, a subject carrying its main + auxiliary pictures.
import { hasCardImage } from "../lib/card-layers";
import {
applyMention,
filterMentions,
mentionNameOf,
mentionQueryAt,
MENTION_KINDS,
type MentionCandidate,
} from "../lib/at-mention";
import { parseRefIds } from "../lib/subject-asset";
import { type CanvasNode } from "../lib/types";
import { useState, type RefObject } from "react";

export function useAtMention(props: {
  nodes: CanvasNode[];
  input: string;
  setInput: (text: string) => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}) {
  const [mentionedIds, setMentionedIds] = useState<number[]>([]);
  const [mention, setMention] = useState<{ query: string; start: number } | null>(null);
  const nodesById = new Map(props.nodes.map((n) => [n.id, n]));
  const mentioned = mentionedIds.flatMap((id) => {
    const n = nodesById.get(id);
    return n ? [n] : [];
  });
  const candidates = mention
    ? filterMentions(
        props.nodes
          .filter((n) => MENTION_KINDS.includes(n.kind))
          .map((n) => ({
            id: n.id, kind: n.kind, title: n.title,
            alias: (n.data.alias ?? "").trim(), hasImage: hasCardImage(n),
          })),
        mention.query,
      )
    : [];
  const pick = (c: MentionCandidate) => {
    if (!mention) return;
    const caret = props.inputRef.current?.selectionStart ?? props.input.length;
    const next = applyMention(props.input, mention.start, caret, mentionNameOf(c));
    props.setInput(next.text);
    setMention(null);
    setMentionedIds((prev) => (prev.includes(c.id) ? prev : [...prev, c.id]));
    requestAnimationFrame(() => {
      props.inputRef.current?.focus({ preventScroll: true });
      props.inputRef.current?.setSelectionRange(next.caret, next.caret);
    });
  };
  const imageIds = mentioned.flatMap((n) => [
    ...(hasCardImage(n) ? [n.id] : []),
    ...(n.kind === "subject"
      ? parseRefIds(n.data.refIds).filter((id) => {
          const aux = nodesById.get(id);
          return aux != null && hasCardImage(aux);
        })
      : []),
  ]);
  const context =
    mentioned.find((n) => n.kind === "subject") ??
    mentioned.find((n) => !hasCardImage(n)) ??
    null;
  return {
    mentioned, candidates, nodesById, pick, imageIds, context,
    pickerOpen: mention != null,
    onInputChange: (text: string, caret: number) =>
      setMention(mentionQueryAt(text, caret)),
    closePicker: () => setMention(null),
    remove: (id: number) =>
      setMentionedIds((prev) => prev.filter((v) => v !== id)),
    clear: () => { setMentionedIds([]); setMention(null); },
  };
}
