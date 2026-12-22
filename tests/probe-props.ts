// Auto-props proxy for probe tests: explicit overrides win,
// unknown callback-like names become recording spies, arrays
// default empty, scalars get name-based defaults. See
// probe-harness.ts header for the fidelity disclosure.
import { CALLBACK_NAMES } from "./probe-callbacks";
import type { Rec } from "./probe-dom";
import { FakeElement } from "./probe-dom";

export interface Spy {
  (...args: unknown[]): Promise<unknown>;
  calls: unknown[][];
  mutate: Spy;
  mutateAsync: Spy;
  isPending: boolean;
}
export function spy(result?: unknown): Spy {
  const fn = ((...args: unknown[]) => {
    fn.calls.push(args);
    return Promise.resolve(result);
  }) as Spy;
  fn.calls = [];
  // Mutation-shaped callbacks (updateNode.mutate) work too.
  fn.mutate = fn;
  fn.mutateAsync = fn;
  fn.isPending = false;
  return fn;
}

const CALLBACK_RE =
  /^(batch|reorder|mark|notify|toast|announce|track|sync|persist|schedule|enqueue|ensure|guard|on|set|toggle|animate|zOf|score|format|open|close|add|remove|delete|update|create|handle|run|export|import|save|load|fetch|select|focus|jump|step|move|patch|apply|insert|duplicate|copy|paste|undo|redo|fit|zoom|tidy|detect|merge|restore|upload|pick|generate|flip|align|group|ungroup|stack|number|clear|dismiss|finish|start|stop|reveal|center|log|register|flush|invalidate|replay|retry|lock|unlock|show|hide|commit|record|write|read|send|submit|cancel|confirm|change|click|press|drag|drop|hover|leave|enter|blur|scroll|resize|key|play|pause|seek|trim|split|rename|clone|detach|attach|link|unlink|pin|fav|hide|archive|share|download|print|refresh|reset|init|mount|unmount|dispose|check|validate|parse|format|convert|render|draw|paint|measure|compute|build|make|get|find|search|filter|sort|scroll)/;

/** Props proxy: explicit overrides win; unknown callback-like
 *  props become recording spies; anything else is undefined
 *  (components' own defaults then apply). Spies are cached
 *  per name and exposed for assertions. */
const ARRAY_PROP_RE =
  /(Candidates|List|Items|Nodes|Edges|Boards|Templates|Bookmarks|Generations|Entries|Assets|Subjects|Characters|Prompts|Shots|Frames|Layers|Groups|Tags|Options|Presets|Models|Skills|Tools|Commands|Snapshots|Collections|Albums|Variants|Elements|Screens|Pages|Tabs|Modes|Styles|Colors|Fonts|Icons|Images|Files|Refs|Ids|Keys|Values|Fields|Rows|Columns|Sections|Categories|Kinds|Types|Roles|Voices|Tracks|Clips|Markers|Guides|Results|Matches|Findings|Issues|Warnings|Errors|Steps|Actions|Events|Links|Comments|Versions|History|Queue|Stack|Order|Selection|Selected|Favorites|Pins|Recent|Library|Trash|Activity|Ops|Stats|Counts|Totals|Uploads|Mentioned|Suggestions|Vars|Log|Chips|Candidates|Presets|Refs|Missing|Bookmarks|Snapshots|Templates|Generations|Entries|Assets|Subjects|Characters|Prompts|Shots|Frames|Layers|Groups|Tags|Options|Models|Skills|Tools|Commands|Collections|Albums|Variants|Elements|Screens|Pages|Tabs|Modes|Styles|Colors|Fonts|Icons|Images|Files|Ids|Keys|Values|Fields|Rows|Columns|Sections|Categories|Kinds|Types|Roles|Voices|Tracks|Clips|Markers|Guides)$/;
const STRING_PROP_RE =
  /^(name|title|label|text|query|search|filter|keyword|prompt|instruction|description|note|comment|value|mode|tab|kind|type|status|category|color|theme|locale|language|format|orientation|provider|model|baseUrl|url|href|src|alt|placeholder|hint|detail|message|error|warning|scope|view|sort|order|direction|align|variant|size|role|speaker|scene|dialogue|negative|action|camera|lighting|sound|transition|shotSize|seq|due|collection|alias|fileName|caption|transcript|categoryFilter|activeTab|activeView|panel|section)$/;
const NUMBER_DEFAULTS: Record<string, number> = {
  width: 1280, height: 800, count: 0, total: 0, limit: 60,
  offset: 0, index: 0, zoom: 1, scale: 1, k: 1, x: 0, y: 0,
  w: 280, h: 320, duration: 4, volume: 80, opacity: 1,
  boardId: 1, activeBoardId: 1, selectedId: 3, nodeId: 3,
  rev: 7, page: 0, size: 16, gap: 8, radius: 8, fontSize: 14,
  progress: 0, pct: 0, percent: 0, ratio: 1, speed: 1,
  startAt: 0, endAt: 4, currentTime: 0, playhead: 0,
};
const BOOLEAN_PROP_RE = /^(show|is|has|can|allow|enable|visible|open$|active$|selected$|disabled$|loading$|busy$|readOnly$|locked$|hidden$|pinned$|favorite$|checked$|expanded$|collapsed$|presenting$|playing$|muted$|loop$|autoplay$)/;

export function autoProps<T extends Rec>(
  overrides: T,
): { props: T; spies: Map<string, Spy> } {
  const spies = new Map<string, Spy>();
  const arrays = new Map<string, unknown[]>();
  const props = new Proxy({ ...overrides }, {
    get: (t, k) => {
      if (typeof k !== "string") return undefined;
      if (k in t) return t[k];
      if (
        ARRAY_PROP_RE.test(k) &&
        !/^(batch|reorder|mark|notify|announce|track|sync|persist|schedule|enqueue|ensure|guard|on|set|duplicate|number|delete|copy|paste|group|ungroup|stack|align|flip|select|toggle|add|remove|create|update|export|import|generate|run|open|close|show|hide|clear|reset|refresh|load|save|fetch|insert|apply|patch|move|step|jump|focus|pick|send|submit|cancel|confirm|change|click|press|drag|drop|hover|scroll|resize|play|pause|seek|trim|split|rename|clone|detach|attach|link|unlink|pin|archive|share|download|print|init|mount|dispose|check|validate|parse|format|convert|render|draw|paint|measure|compute|build|make|get|find|search|filter|sort|handle|lock|unlock|commit|record|write|read|fit|zoom|tidy|detect|merge|restore|upload|finish|start|stop|reveal|center|log|register|flush|invalidate|replay|retry)/.test(k)
      ) {
        if (!arrays.has(k)) arrays.set(k, []);
        return arrays.get(k);
      }
      if (CALLBACK_RE.test(k)) {
        if (!spies.has(k)) spies.set(k, spy());
        return spies.get(k);
      }
      if (k.endsWith("Presence")) return { mounted: true, leaving: false };
      if (k.endsWith("Ref")) return { current: new FakeElement() };
      if (k === "layerVis") return () => ({});
      if (k in NUMBER_DEFAULTS) return NUMBER_DEFAULTS[k];
      if (STRING_PROP_RE.test(k)) return "";
      if (BOOLEAN_PROP_RE.test(k)) return false;
      return undefined;
    },
    has: (t, k) =>
      k in t || (typeof k === "string" && CALLBACK_RE.test(k)),
    ownKeys: (t) => [...Object.keys(t), ...CALLBACK_NAMES.filter((n) => !(n in t))],
    getOwnPropertyDescriptor: (t, k) => {
      if (k in t) return Object.getOwnPropertyDescriptor(t, k);
      if (typeof k === "string" && CALLBACK_NAMES.includes(k)) {
        return { enumerable: true, configurable: true, writable: true };
      }
      return undefined;
    },
  }) as T;
  return { props, spies };
}

/** Element object without createElement's props copy, so an
 *  autoProps proxy survives as the root component's props. */
export function el(component: unknown, props: Rec): Rec {
  return {
    $$typeof: Symbol.for("react.transitional.element"),
    type: component,
    props,
    key: null,
  };
}

