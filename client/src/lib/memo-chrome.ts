// Chrome/panel memo comparator (review 7): ignore callback props
// (render-affecting state also arrives as data props); small plain
// objects compare by value. Stops pan/zoom re-rendering the tree.
type Props = Record<string, unknown>;

function isSmallPlainObject(v: unknown): v is Props {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v) as unknown;
  if (proto !== Object.prototype && proto !== null) return false;
  const values = Object.values(v as Props);
  return values.length <= 8 &&
    values.every((x) => x === null || ["string", "number", "boolean"].includes(typeof x));
}

// React Query mutation/query results are rebuilt every render;
// compare the fields rendering actually reads.
const QUERY_FIELDS = ["status", "fetchStatus", "isPending", "isError",
  "isSuccess", "isFetching", "data", "error", "variables"] as const;
function isQueryLike(v: unknown): v is Props {
  return typeof v === "object" && v !== null && !Array.isArray(v) &&
    (typeof (v as Props).mutate === "function" ||
     typeof (v as Props).refetch === "function");
}

function valueEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (isQueryLike(a) && isQueryLike(b)) {
    return QUERY_FIELDS.every((k) => a[k] === b[k]);
  }
  if (isSmallPlainObject(a) && isSmallPlainObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length &&
      keys.every((k) => a[k] === b[k]);
  }
  return false;
}

/** Props equality for memo(): data props must match, callbacks are
 *  ignored. `viewportBucket` additionally quantizes a `viewport`
 *  prop (k to the bucket step, x/y to the pixel bucket) so the
 *  canvas world does not re-map every visible card per pan frame;
 *  the primary card's top-bar flip then updates in bucket steps. */
export function makeChromePropsEqual(opts?: {
  viewportBucket?: { k: number; xy: number };
  /** Skip the viewport comparison entirely while this holds
   *  for both renders (review #365: TimelineDock only reads
   *  viewport for the minimap, which is hidden while the
   *  timeline is open — panning must not re-render it). */
  ignoreViewportIf?: (props: Props) => boolean;
}): (a: Props, b: Props) => boolean {
  return (a, b) => {
    const keys = Object.keys(a);
    if (keys.length !== Object.keys(b).length) return false;
    for (const key of keys) {
      const va = a[key];
      const vb = b[key];
      if (typeof va === "function" && typeof vb === "function") continue;
      if (key === "viewport" && opts?.ignoreViewportIf?.(a) &&
          opts.ignoreViewportIf(b)) continue;
      if (key === "viewport" && opts?.viewportBucket &&
          isSmallPlainObject(va) && isSmallPlainObject(vb)) {
        const { k, xy } = opts.viewportBucket;
        if (Math.round(Number(va.k) / k) !== Math.round(Number(vb.k) / k)) return false;
        if (Math.round(Number(va.x) / xy) !== Math.round(Number(vb.x) / xy)) return false;
        if (Math.round(Number(va.y) / xy) !== Math.round(Number(vb.y) / xy)) return false;
        continue;
      }
      if (!valueEqual(va, vb)) return false;
    }
    return true;
  };
}

export const chromePropsEqual = makeChromePropsEqual();
