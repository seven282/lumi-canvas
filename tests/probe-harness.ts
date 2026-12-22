// Probe harness (v1.6.94 coverage batch): the platform test
// environment has no DOM (no jsdom/happy-dom in the reviewed
// dependency set), so component behaviour tests run through
// this minimal React dispatcher probe instead: it installs a
// hooks dispatcher, calls function components directly,
// expands the returned element tree (memo/forwardRef/context
// providers included), runs effects, and fires real host
// handlers (onClick/onChange/...) with fake events, then
// re-renders with persisted hook state. Assertions stay on
// observable output: rendered text, callback props invoked
// with real arguments, and state transitions after firing.
// Limits (disclosed in TEST-REPORT.md): no layout, no real
// DOM event bubbling, refs are plain objects, canvas 2d is
// an absorbing stub — pixel/layout behaviour is NOT proven
// here; still needs device checks.
import React from "react";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { FakeElement, installFakeDom, runTimers, type Rec } from "./probe-dom";
import { installFetchWrapper } from "./probe-media";

installFetchWrapper();

export { FakeElement, installFakeDom, canvasCtx, dispatchWindowEvent, runTimers, setProbeFetch, triggerMutations } from "./probe-dom";
export type { Rec } from "./probe-dom";
type Fn = (...args: never[]) => unknown;

export { autoProps, el, spy, type Spy } from "./probe-props";
/* ---------------- dispatcher probe ---------------- */

interface HostNode {
  type: string;
  props: Rec;
  path: string;
}
interface EffectSlot {
  deps?: unknown[];
  cleanup?: () => void;
  pending?: () => void | (() => void);
}

const internals = (
  React as unknown as Rec
).__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE as Rec;

export class Probe {
  hosts: HostNode[] = [];
  texts: string[] = [];
  renderErrors: { path: string; error: string }[] = [];
  handlerErrors: { path: string; prop: string; error: string }[] = [];
  fired = 0;
  private slots = new Map<string, unknown[]>();
  private effects = new Map<string, EffectSlot>();
  private cursor = { path: "", index: 0 };
  private dirty = false;
  private root: unknown;
  private queryClient: QueryClient;

  constructor(root: unknown, seed?: (qc: QueryClient) => void) {
    this.root = root;
    this.queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    });
    seed?.(this.queryClient);
  }

  private slot<T>(init: () => T): { value: T; set: (v: T) => void } {
    const key = this.cursor.path;
    const idx = this.cursor.index++;
    if (!this.slots.has(key)) this.slots.set(key, []);
    const arr = this.slots.get(key) as unknown[];
    if (arr.length <= idx) arr[idx] = init();
    // Live value: setters captured by async handlers must
    // compare against the CURRENT slot, not the render-time
    // snapshot (busy="reverse" then setBusy(null) was being
    // swallowed as Object.is(null, initial null)).
    return {
      get value() {
        return arr[idx] as T;
      },
      set: (v: T) => {
        arr[idx] = v;
        this.dirty = true;
      },
    };
  }

  private dispatcher(): Rec {
    const self = this;
    const depsChanged = (a?: unknown[], b?: unknown[]) =>
      !a || !b || a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]));
    const effect = (fn: () => void | (() => void), deps?: unknown[]) => {
      const key = `${self.cursor.path}#${self.cursor.index++}`;
      const prev = self.effects.get(key);
      if (!prev || depsChanged(prev.deps, deps)) {
        self.effects.set(key, { deps, cleanup: prev?.cleanup, pending: fn });
      }
    };
    return {
      useState: (init: unknown) => {
        const s = self.slot(() =>
          typeof init === "function" ? (init as () => unknown)() : init,
        );
        const set = (v: unknown) => {
          const next =
            typeof v === "function"
              ? (v as (p: unknown) => unknown)(s.value)
              : v;
          if (!Object.is(next, s.value)) s.set(next);
        };
        return [s.value, set];
      },
      useReducer: (reducer: Fn, init: unknown, initFn?: Fn) => {
        const s = self.slot(() =>
          initFn ? (initFn as (a: unknown) => unknown)(init) : init,
        );
        const dispatch = (action: unknown) => {
          const next = (reducer as (st: unknown, a: unknown) => unknown)(
            s.value, action,
          );
          if (!Object.is(next, s.value)) s.set(next);
        };
        return [s.value, dispatch];
      },
      useRef: (init: unknown) => self.slot(() => ({ current: init })).value,
      useMemo: (fn: () => unknown, deps?: unknown[]) => {
        const s = self.slot(() => ({ deps, value: fn() }));
        if (depsChanged(s.value.deps, deps)) {
          s.set({ deps, value: fn() });
          self.dirty = false;
        }
        return s.value.value;
      },
      useCallback: (fn: unknown, deps?: unknown[]) => {
        const s = self.slot(() => ({ deps, value: fn }));
        if (depsChanged(s.value.deps, deps)) {
          s.set({ deps, value: fn });
          self.dirty = false;
        }
        return s.value.value;
      },
      useEffect: effect,
      useLayoutEffect: effect,
      useInsertionEffect: effect,
      useImperativeHandle: () => {},
      useDebugValue: () => {},
      useContext: (ctx: Rec) => ctx._currentValue,
      useId: () => self.slot(() => `:probe${self.cursor.path.length}:`).value,
      useTransition: () => [
        false,
        (fn: () => void) => {
          fn();
        },
      ],
      useDeferredValue: (v: unknown) => v,
      useSyncExternalStore: (
        sub: unknown,
        getSnapshot: () => unknown,
        getServer?: () => unknown,
      ) => {
        // Real subscription (react-query observers only run
        // mutations/queries once subscribed); notify marks
        // dirty so the next render reads the fresh snapshot.
        const s = self.slot(() => ({ sub: null as unknown }));
        if (s.value.sub !== sub && typeof sub === "function") {
          s.set({ sub });
          self.dirty = false;
          try {
            (sub as (notify: () => void) => unknown)(() => {
              self.dirty = true;
            });
          } catch { /* subscription errors surface on render */ }
        }
        try {
          return getSnapshot();
        } catch {
          return getServer ? getServer() : undefined;
        }
      },
      useActionState: (_fn: unknown, init: unknown) => [
        init,
        () => {},
        false,
      ],
      useOptimistic: (v: unknown) => [v, () => {}],
      use: (v: unknown) => v,
      useCacheRefresh: () => () => {},
    };
  }

  /** Render (or re-render) the tree; runs pending effects and
   *  re-renders while effects/state mark the tree dirty. */
  render(): this {
    for (let pass = 0; pass < 8; pass++) {
      this.hosts = [];
      this.texts = [];
      this.dirty = false;
      const wrapped = React.createElement(
        QueryClientProvider as never,
        { client: this.queryClient } as never,
        this.root as never,
      );
      this.expand(wrapped, "root");
      this.runEffects();
      if (!this.dirty) break;
    }
    return this;
  }

  private runEffects() {
    for (const slot of this.effects.values()) {
      if (!slot.pending) continue;
      const fn = slot.pending;
      slot.pending = undefined;
      try {
        slot.cleanup?.();
        const cleanup = fn();
        slot.cleanup = typeof cleanup === "function" ? cleanup : undefined;
      } catch (e) {
        this.renderErrors.push({
          path: "effect",
          error: e instanceof Error ? `${e.message} @ ${(e.stack ?? "").split("\n")[1]?.trim() ?? ""}` : String(e),
        });
      }
    }
  }

  private expand(node: unknown, path: string) {
    if (node == null || typeof node === "boolean") return;
    if (typeof node === "string" || typeof node === "number") {
      this.texts.push(String(node));
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((child, i) => {
        const key =
          child && typeof child === "object" && "key" in child
            ? String((child as Rec).key)
            : String(i);
        this.expand(child, `${path}/${key}`);
      });
      return;
    }
    if (typeof node !== "object") return;
    const el = node as Rec;
    if (String(el.$$typeof).includes("react.portal")) {
      this.expand(el.children, `${path}/portal`);
      return;
    }
    const type = el.type;
    const props = (el.props ?? {}) as Rec;
    if (typeof type === "string") {
      this.hosts.push({ type, props, path });
      if (typeof props.ref === "function") {
        try {
          (props.ref as (el: FakeElement) => void)(new FakeElement(type));
        } catch { /* ref callback errors do not stop the walk */ }
      } else if (props.ref && typeof props.ref === "object") {
        (props.ref as Rec).current = new FakeElement(type);
      }
      this.expand(props.children, `${path}/c`);
      return;
    }
    if (type === React.Fragment || type === React.Suspense) {
      this.expand(props.children, `${path}/f`);
      return;
    }
    if (type && typeof type === "object") {
      const t = type as Rec;
      const kind = String(t.$$typeof);
      if (kind.includes("react.context") || kind.includes("react.provider")) {
        const prev = t._currentValue;
        t._currentValue = props.value;
        try {
          this.expand(props.children, `${path}/p`);
        } finally {
          t._currentValue = prev;
        }
        return;
      }
      if (kind.includes("react.consumer")) {
        const ctx = t._context as Rec;
        const render = props.children as (v: unknown) => unknown;
        if (typeof render === "function") {
          this.expand(render(ctx?._currentValue), `${path}/p`);
        }
        return;
      }
      if (kind.includes("react.memo")) {
        this.callComponent(t.type as Fn, props, path);
        return;
      }
      if (kind.includes("react.forward_ref")) {
        this.callComponent(
          ((p: Rec) =>
            (t.render as (p: Rec, r: unknown) => unknown)(p, props.ref ?? null)) as Fn,
          props,
          path,
        );
        return;
      }
      if (kind.includes("react.lazy")) {
        const lazy = t as Rec;
        const init = lazy._init as ((p: Rec) => Fn) | undefined;
        if (init) {
          try {
            const resolved = init(lazy._payload as Rec);
            this.expand({ type: resolved, props, key: null }, `${path}/lazy`);
          } catch (e) {
            // Suspense: lazy chunk still loading; the next
            // render pass (after flush) retries and succeeds.
            if (!e || typeof (e as Rec).then !== "function") throw e;
          }
        }
        return;
      }
      this.expand(props.children, `${path}/o`);
      return;
    }
    if (typeof type === "function") {
      this.callComponent(type as Fn, props, path);
    }
  }

  private fnIds = new WeakMap<object, number>();
  private fnSeq = 0;
  private callComponent(fn: Fn, props: Rec, path: string) {
    const prevDispatcher = internals.H;
    const prevCursor = this.cursor;
    internals.H = this.dispatcher();
    // Slot identity = position + component type, like React:
    // a different component landing on the same path after a
    // conditional swap must not inherit the old one's state.
    if (!this.fnIds.has(fn)) this.fnIds.set(fn, ++this.fnSeq);
    this.cursor = { path: `${path}#${this.fnIds.get(fn)}`, index: 0 };
    let out: unknown;
    try {
      out = (fn as (p: Rec) => unknown)(props);
    } catch (e) {
      if (e && typeof (e as Rec).then === "function") {
        internals.H = prevDispatcher;
        this.cursor = prevCursor;
        return;
      }
      this.renderErrors.push({
        path,
        error: e instanceof Error ? `${e.message} @ ${(e.stack ?? "").split("\n")[1]?.trim() ?? ""}` : String(e),
      });
      internals.H = prevDispatcher;
      this.cursor = prevCursor;
      return;
    }
    internals.H = prevDispatcher;
    this.cursor = prevCursor;
    this.expand(out, `${path}/o`);
  }

  text(): string {
    return this.texts.join(" ");
  }
  hostsOf(type: string): HostNode[] {
    return this.hosts.filter((h) => h.type === type);
  }
  findHost(pred: (h: HostNode) => boolean): HostNode | undefined {
    return this.hosts.find(pred);
  }

  /** Fire one host handler by predicate; re-render after. */
  async fire(
    pred: (h: HostNode) => boolean,
    prop = "onClick",
    event?: Rec,
  ): Promise<boolean> {
    const host = this.hosts.find(
      (h) => pred(h) && typeof h.props[prop] === "function",
    );
    if (!host) return false;
    await this.invoke(host, prop, event);
    this.render();
    await flush();
    this.render();
    return true;
  }

  private async invoke(host: HostNode, prop: string, event?: Rec) {
    const fn = host.props[prop] as (e: Rec) => unknown;
    this.fired++;
    try {
      const result = fn(event ?? fakeEvent(host));
      if (result && typeof (result as Rec).then === "function") {
        await (result as Promise<unknown>).catch((e: unknown) => {
          this.handlerErrors.push({
            path: host.path, prop,
            error: e instanceof Error ? `${e.message} @ ${(e.stack ?? "").split("\n")[1]?.trim() ?? ""}` : String(e),
          });
        });
      }
    } catch (e) {
      this.handlerErrors.push({
        path: host.path, prop,
        error: e instanceof Error ? `${e.message} @ ${(e.stack ?? "").split("\n")[1]?.trim() ?? ""}` : String(e),
      });
    }
  }

  /** Fire every host handler (click/change/input/key/pointer/
   *  submit/focus/blur...) round by round; each round's state
   *  changes reveal new surfaces (tabs, menus, dialogs) whose
   *  handlers fire in the next round. Handler closures are
   *  fresh each render, so rounds are capped and identical
   *  (path, prop) pairs fire at most once per round. */
  async fireAll(rounds = 4, renderEach = false): Promise<this> {
    const PROPS = [
      "onClick", "onChange", "onInput", "onKeyDown", "onKeyUp",
      "onPointerDown", "onPointerMove", "onPointerUp", "onMouseDown",
      "onMouseMove", "onMouseUp", "onMouseEnter", "onMouseLeave",
      "onFocus", "onBlur", "onSubmit", "onDoubleClick",
      "onContextMenu", "onWheel", "onTouchStart", "onTouchMove",
      "onTouchEnd", "onDragStart", "onDragOver", "onDrop",
      "onDragEnd", "onScroll", "onLoad", "onError", "onPlay",
      "onPause", "onEnded", "onTimeUpdate", "onLoadedMetadata",
      "onPaste", "onCopy", "onCut", "onBeforeInput",
      "onAnimationEnd", "onTransitionEnd", "onDragEnter",
      "onDragLeave", "onPointerEnter", "onPointerLeave",
      "onPointerCancel", "onTouchCancel", "onCompositionEnd",
    ];
    let prevSignature = "";
    for (let round = 0; round < rounds; round++) {
      const signature = this.hosts
        .map((h) => `${h.path}:${h.type}`)
        .join("|");
      if (round > 0 && signature === prevSignature) break;
      prevSignature = signature;
      const seen = new Set<string>();
      const queue: { host: HostNode; prop: string }[] = [];
      for (const host of this.hosts) {
        for (const prop of PROPS) {
          if (typeof host.props[prop] !== "function") continue;
          const key = `${host.path}|${prop}`;
          if (seen.has(key)) continue;
          seen.add(key);
          queue.push({ host, prop });
        }
      }
      if (queue.length === 0) break;
      let fired = 0;
      for (const { host, prop } of queue) {
        fired += 1;
        await this.invoke(host, prop);
        // Periodic macrotask: canvas/file callbacks land.
        if (fired % 25 === 0) {
          await new Promise((r) => setTimeout(r, 0));
        }
        // Value/key variants: selects and segmented controls
        // branch on the chosen value, inputs on @-mentions and
        // commands, key handlers on the specific key.
        if (prop === "onChange" || prop === "onInput") {
          for (const value of ["@小鹿", "3", ""]) {
            const ev = fakeEvent(host);
            (ev.target as FakeElement).value = value;
            await this.invoke(host, prop, ev);
          }
        } else if (prop === "onKeyDown") {
          for (const key of ["Escape", "ArrowDown", "Tab"]) {
            const ev = fakeEvent(host);
            ev.key = key;
            ev.code = key;
            await this.invoke(host, prop, ev);
          }
        }
        // Let void-fired async handlers (void runX()) progress
        // past their first awaits before the next handler, so
        // busy/result state is realistic.
        await flush(1);
        // renderEach: intermediate state (selection, tab) must
        // render before the next handler overwrites it.
        if (renderEach) this.render();
      }
      await flush(4);
      runTimers();
      await flush(4);
      this.render();
      await flush(3);
      this.render();
    }
    return this;
  }

  dispose() {
    for (const slot of this.effects.values()) {
      try {
        slot.cleanup?.();
      } catch { /* cleanup errors are not assertions */ }
    }
    this.queryClient.clear();
  }
}

export function fakeEvent(host?: HostNode): Rec {
  const target = new FakeElement(host?.type ?? "div");
  target.value = "测试输入";
  target.checked = true;
  target.selectionStart = 4;
  target.selectionEnd = 4;
  target.files = [new File(["x"], "probe.png", { type: "image/png" })];
  const ev: Rec = {
    type: "click",
    target,
    currentTarget: target,
    preventDefault: () => {},
    stopPropagation: () => {},
    stopImmediatePropagation: () => {},
    persist: () => {},
    nativeEvent: {},
    clientX: 120, clientY: 90, pageX: 120, pageY: 90,
    screenX: 120, screenY: 90, movementX: 4, movementY: 3,
    offsetX: 10, offsetY: 10,
    button: 0, buttons: 1, pointerId: 1, pointerType: "mouse",
    key: "Enter", code: "Enter", keyCode: 13, which: 13,
    metaKey: false, ctrlKey: false, altKey: false, shiftKey: false,
    deltaX: 0, deltaY: 120, deltaMode: 0,
    touches: [{ clientX: 120, clientY: 90, identifier: 0 }],
    changedTouches: [{ clientX: 120, clientY: 90, identifier: 0 }],
    dataTransfer: {
      files: [], items: [], types: ["text/plain"],
      getData: () => "拖拽文本", setData: () => {},
      dropEffect: "copy", effectAllowed: "all",
    },
    clipboardData: {
      files: [], items: [], types: ["text/plain"],
      getData: () => "粘贴文本", setData: () => {},
    },
    relatedTarget: null,
    detail: 1,
    timeStamp: Date.now(),
  };
  ev.nativeEvent = ev;
  return ev;
}

export async function flush(times = 3) {
  // Microtask yields suffice for stubbed fetch/api chains;
  // one macrotask at the end lets real timers land. This
  // keeps thousands of handler drives fast.
  for (let i = 0; i < times * 4; i++) await Promise.resolve();
  if (times >= 3) await new Promise((r) => setTimeout(r, 0));
}

/** Mount a component element under the probe + fake DOM.
 *  Caller restores via the returned dispose. */
export function mount(
  element: unknown,
  seed?: (qc: QueryClient) => void,
): { probe: Probe; dispose: () => void } {
  const restore = installFakeDom();
  // Earlier tests may dispatch offline; mutations must run.
  onlineManager.setOnline(true);
  const probe = new Probe(element, seed).render();
  return {
    probe,
    dispose: () => {
      probe.dispose();
      restore();
    },
  };
}
