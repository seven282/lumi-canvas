// External-link safety policy (v1.3.5): the single place that
// decides whether a user-content link may open. Card text, notes
// and prompts are user/imported content, so a link inside them is
// untrusted input — only https/http/mailto/tel open directly,
// relative links and in-page anchors pass through, and every
// other scheme (javascript:/data:/vbscript:/file:/unknown app
// schemes) is blocked. Pure logic, no DOM: components render the
// verdict, tests/link-safety.test.ts pins the policy down.

export type LinkKind = "external" | "relative" | "blocked" | "empty";

export interface LinkVerdict {
kind: LinkKind;
/** Normalised href to open, or null when blocked/empty. */
href: string | null;
/** Lower-cased scheme when one was present, else null. */
scheme: string | null;
}

const ALLOWED_SCHEMES = new Set(["https", "http", "mailto", "tel"]);
const SCHEME_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):([\s\S]*)$/;

/** Browsers strip tab/LF/CR anywhere in a URL and ignore leading
* C0 controls + spaces, so "java\tscript:" really is a
* javascript: URL to them. Normalise the same way before
* judging, or the check and the browser disagree. */
function normalise(raw: string): string {
return raw
.replace(/[\t\n\r]/g, "")
.replace(/^[\u0000-\u0020]+/, "")
.replace(/[\u0000-\u0020]+$/, "");
}

export function classifyLink(raw: string | null | undefined): LinkVerdict {
const cleaned = normalise(raw?? "");
if (!cleaned) return { kind: "empty", href: null, scheme: null};

// Protocol-relative (//host, \\host, \/host): inherits the page
// scheme in a browser; pin it to https so it can never downgrade
// or smuggle a backslash host past the check.
if (/^[/\\]{2}/.test(cleaned)) {
const rest = cleaned.replace(/^[/\\]+/, "");
if (!rest) return { kind: "blocked", href: null, scheme: null};
return { kind: "external", href: `https://${rest}`, scheme: "https"};
}

const match = SCHEME_RE.exec(cleaned);
if (match) {
const scheme = (match[1]?? "").toLowerCase();
const rest = match[2]?? "";
if (!ALLOWED_SCHEMES.has(scheme)) {
return { kind: "blocked", href: null, scheme};
}
// "https:" / "mailto:" with nothing after it opens nothing.
if (!rest.replace(/^[/\\]+/, "")) {
return { kind: "blocked", href: null, scheme};
}
return { kind: "external", href: `${scheme}:${rest}`, scheme};
}

// Obfuscation that is not a scheme to a browser but becomes one
// once whitespace/controls are removed ("java script:",
// "\u0001javascript:") — block rather than render it as a
// harmless-looking relative link.
const squeezed = cleaned.replace(/[\u0000-\u0020]/g, "");
const squeezedMatch = SCHEME_RE.exec(squeezed);
if (squeezedMatch) {
const scheme = (squeezedMatch[1]?? "").toLowerCase();
if (!ALLOWED_SCHEMES.has(scheme)) {
return { kind: "blocked", href: null, scheme};
}
}

// No scheme: relative path, query or in-page anchor.
return { kind: "relative", href: cleaned, scheme: null};
}

/** True when the link may open without asking (external allowlist
* or relative/anchor). Blocked and empty links never open. */
export function isOpenableLink(raw: string | null | undefined): boolean {
const { kind} = classifyLink(raw);
return kind === "external" || kind === "relative";
}

export type LinkSegment =
| { type: "text"; text: string}
| { type: "link"; text: string; href: string | null; kind: LinkKind};

// Bare URLs worth linkifying in card text, plus the dangerous
// schemes (rendered as blocked links so a click explains itself
// instead of doing nothing) and Markdown [label](url). The
// prefix group keeps "xhttps://…" from matching mid-word.
const LINK_RE =
  /(^|[\s(（【《"'“‘])(\[([^\]\n]{1,120})\]\(([^)\s]{1,2048})\)|(?:https?:\/\/|www\.|mailto:|tel:|java[\t ]?script:|vb[\t ]?script:|data:|file:|[a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^\s<>"'，。、；：！？【】《》]+)/gi;

const TRAILING_PUNCT = /[.,;:!?]+$/;

function trimToken(token: string): string {
let out = token.replace(TRAILING_PUNCT, "");
// Drop closing brackets the sentence added, keep balanced ones
// that belong to the URL itself (…/wiki/A_(b)).
for (const [open, close] of [["(", ")"], ["[", "]"], ["{", "}"]] as const) {
while (
out.endsWith(close) &&
out.split(close).length > out.split(open).length
) {
out = out.slice(0, -1).replace(TRAILING_PUNCT, "");
}
}
return out;
}

/** Split card text into plain-text and link segments. Every link
* segment already carries its classifyLink verdict, so the
* renderer never re-judges a scheme on its own. */
export function splitLinkSegments(text: string): LinkSegment[] {
const segments: LinkSegment[] = [];
let cursor = 0;
LINK_RE.lastIndex = 0;
let match: RegExpExecArray | null;
while ((match = LINK_RE.exec(text))!== null) {
const prefix = match[1]?? "";
const tokenStart = match.index + prefix.length;
const rawToken = match[2]?? "";
const label = match[3];
const markdownUrl = match[4];
const token = label!== undefined? rawToken: trimToken(rawToken);
if (!token) continue;
if (tokenStart > cursor) {
segments.push({ type: "text", text: text.slice(cursor, tokenStart)});
}
if (label!== undefined && markdownUrl!== undefined) {
const verdict = classifyLink(markdownUrl);
segments.push({
type: "link",
text: label,
href: verdict.href,
kind: verdict.kind,
});
} else if (/^www\./i.test(token)) {
const verdict = classifyLink(`https://${token}`);
segments.push({
type: "link",
text: token,
href: verdict.href,
kind: verdict.kind,
});
} else {
const verdict = classifyLink(token);
segments.push({
type: "link",
text: token,
href: verdict.href,
kind: verdict.kind,
});
}
cursor = tokenStart + token.length;
// Trailing punctuation trimmed off the token stays plain text:
// rewind the scan so it is emitted with the next text segment.
LINK_RE.lastIndex = cursor;
}
if (cursor < text.length) {
segments.push({ type: "text", text: text.slice(cursor)});
}
return segments.length > 0? segments: [{ type: "text", text}];
}
