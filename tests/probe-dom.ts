// Fake browser globals; see probe-harness.ts header.
export type { Fn, Rec } from "./probe-element";
export { FakeElement, canvasCtx } from "./probe-element";

import { FakeElement, FakeEvent, type Fn, type Rec } from "./probe-element";
import { FakeAudioContext, FakeFileReader, FakeMediaRecorder, FakeMediaStream, FakeWorker, richFetchBody, setActiveFetch } from "./probe-media";

const g = globalThis as unknown as Rec;

let rejectionGuardInstalled = false;
let listeners: Map<string, Set<Fn>> | null = null;
let lastListeners: Map<string, Set<Fn>> | null = null;
const capturedTimers: { cb: Fn; interval: boolean }[] = [];
/** Dispatch a window/document event to listeners registered
 *  through the fake DOM (keyboard shortcuts, online, resize…). */
export function dispatchWindowEvent(type: string, init: Rec = {}) {
  const ev: Rec = {
    type, preventDefault: () => {}, stopPropagation: () => {},
    target: new FakeElement(), currentTarget: null,
    key: "a", code: "KeyA", metaKey: false, ctrlKey: false,
    altKey: false, shiftKey: false, clientX: 100, clientY: 80,
    ...init,
  };
  lastListeners?.get(type)?.forEach((fn) => {
    try {
      (fn as (e: Rec) => void)(ev);
    } catch { /* listener errors surface via assertions */ }
  });
}
/** Run captured setTimeout/setInterval callbacks once. */
export function runTimers() {
  const pending = capturedTimers.splice(0);
  for (const t of pending) {
    try {
      (t.cb as () => void)();
    } catch { /* timer errors surface via assertions */ }
    if (t.interval) capturedTimers.push(t);
  }
}
/** Fire-and-forget handler rejections swallowed by the guard. */
export let unhandledRejections = 0;

/** Install fake browser globals; returns restore. fetch
 *  serves fetchImpl or the rich stub body. */
const timers = new Set<ReturnType<typeof setInterval>>();
const mutationCallbacks: Fn[] = [];

/** Deliver mutation records to live MutationObservers. */
export function triggerMutations(mutations: Rec[]): void {
  for (const cb of mutationCallbacks) {
    try {
      (cb as (m: Rec[]) => void)(mutations);
    } catch { /* observer errors surface via assertions */ }
  }
}

function storage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

let fetchOverride:
  ((url: string, init?: Rec) => Promise<unknown>) | null = null;
/** Error-path variant: subsequent installs serve this fetch
 *  body producer (throwing = network failure). */
export function setProbeFetch(
  fn: ((url: string, init?: Rec) => Promise<unknown>) | null,
): void {
  fetchOverride = fn;
}

export function installFakeDom(
  fetchImpl?: (url: string, init?: Rec) => Promise<unknown>,
): () => void {
  fetchImpl = fetchImpl ?? fetchOverride ?? undefined;
  const saved = new Map<string, unknown>();
  // Record fire-and-forget rejections instead of crashing.
  if (!rejectionGuardInstalled) {
    rejectionGuardInstalled = true;
    process.on("unhandledRejection", () => {
      unhandledRejections++;
    });
  }
  const set = (k: string, v: unknown) => {
    if (!saved.has(k)) saved.set(k, g[k]);
    g[k] = v;
  };
  // Shared across installs: modules that install once
  // (tooltip/i18n) keep listeners bound to the first fake
  // document; sharing the map keeps them dispatchable.
  listeners ??= new Map<string, Set<Fn>>();
  const listenerMap = listeners;
  lastListeners = listenerMap;
  const on = (type: string, fn: Fn) => {
    if (!listenerMap.has(type)) listenerMap.set(type, new Set());
    listenerMap.get(type)?.add(fn);
  };
  const off = (type: string, fn: Fn) => listenerMap.get(type)?.delete(fn);
  const body = new FakeElement("body");
  const documentEl = new FakeElement("html");
  const local = storage();
  const session = storage();
  const documentFake: Rec = {
    body,
    head: new FakeElement("head"),
    documentElement: documentEl,
    activeElement: body,
    visibilityState: "visible",
    hidden: false,
    cookie: "",
    title: "lumi canvas",
    createElement: (tag: string) => new FakeElement(tag),
    createElementNS: (_ns: string, tag: string) => new FakeElement(tag),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    createDocumentFragment: () => new FakeElement("fragment"),
    createRange: () => ({
      selectNodeContents: () => {}, setStart: () => {}, setEnd: () => {},
      getBoundingClientRect: () => body.getBoundingClientRect(),
      cloneContents: () => new FakeElement("fragment"),
    }),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    getElementsByClassName: () => [],
    addEventListener: on,
    removeEventListener: off,
    dispatchEvent: (ev: Rec) => {
      listenerMap.get(String(ev.type))?.forEach((fn) => {
        try {
          (fn as (e: Rec) => void)(ev);
        } catch { /* see FakeElement.dispatchEvent */ }
      });
      return true;
    },
    execCommand: () => true,
    fonts: { ready: Promise.resolve(), check: () => true, load: () => Promise.resolve([]) },
    fullscreenElement: null,
    exitFullscreen: () => Promise.resolve(),
    hasFocus: () => true,
    contains: () => true,
  };
  const windowFake: Rec = {
    innerWidth: 1280,
    innerHeight: 800,
    outerWidth: 1280,
    outerHeight: 800,
    devicePixelRatio: 2,
    document: documentFake,
    localStorage: local,
    sessionStorage: session,
    navigator: {
      userAgent: "probe", language: "zh-CN", languages: ["zh-CN"],
      platform: "Win32", hardwareConcurrency: 8, maxTouchPoints: 0,
      clipboard: {
        writeText: () => Promise.resolve(),
        readText: () => Promise.resolve("剪贴板文本"),
        write: () => Promise.resolve(),
        read: () => Promise.resolve([]),
      },
      mediaDevices: {
        getUserMedia: () => Promise.reject(new Error("no device")),
        enumerateDevices: () => Promise.resolve([]),
      },
      share: () => Promise.resolve(),
      canShare: () => false,
      vibrate: () => true,
      onLine: true,
    },
    location: {
      href: "https://probe.local/", origin: "https://probe.local",
      pathname: "/", search: "", hash: "", reload: () => {},
      assign: () => {}, replace: () => {},
    },
    history: { pushState: () => {}, replaceState: () => {}, back: () => {}, forward: () => {}, length: 1 },
    screen: { width: 1280, height: 800, availWidth: 1280, availHeight: 800 },
    visualViewport: { width: 1280, height: 800, scale: 1, addEventListener: on, removeEventListener: off },
    addEventListener: on,
    removeEventListener: off,
    dispatchEvent: documentFake.dispatchEvent,
    matchMedia: (q: string) => ({
      matches: false, media: q,
      addEventListener: () => {}, removeEventListener: () => {},
      addListener: () => {}, removeListener: () => {},
      dispatchEvent: () => true,
    }),
    getComputedStyle: () => new Proxy({}, {
      get: (_t, k) => (k === "getPropertyValue" ? () => "" : ""),
    }),
    requestAnimationFrame: (cb: (t: number) => void) => {
      const id = setTimeout(() => cb(Date.now()), 0);
      timers.add(id);
      return id;
    },
    cancelAnimationFrame: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    scrollTo: () => {},
    scrollBy: () => {},
    setTimeout: (cb: Fn, ms?: number) => {
      const id = setTimeout(cb as () => void, ms);
      timers.add(id);
      return id;
    },
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    setInterval: (cb: Fn, ms?: number) => {
      const id = setInterval(cb as () => void, ms);
      timers.add(id);
      return id;
    },
    clearInterval: (id: ReturnType<typeof setInterval>) => clearInterval(id),
    Event: FakeEvent,
    CustomEvent: FakeEvent,
    KeyboardEvent: FakeEvent,
    PointerEvent: FakeEvent,
    MouseEvent: FakeEvent,
    HTMLElement: FakeElement,
    Element: FakeElement,
    Node: FakeElement,
    getSelection: () => ({ toString: () => "", removeAllRanges: () => {}, rangeCount: 0 }),
    open: () => null,
    alert: () => {},
    confirm: () => true,
    prompt: () => "输入",
    postMessage: () => {},
    speechSynthesis: { speak: () => {}, cancel: () => {}, getVoices: () => [] },
    caches: { open: () => Promise.resolve({ match: () => Promise.resolve(undefined), put: () => Promise.resolve() }) },
    indexedDB: { open: () => ({}) },
    Worker: FakeWorker,
    FileReader: FakeFileReader,
    AudioContext: FakeAudioContext,
    MediaRecorder: FakeMediaRecorder,
    MediaStream: FakeMediaStream,
  };
  windowFake.window = windowFake;
  windowFake.self = windowFake;
  windowFake.parent = windowFake;
  windowFake.top = windowFake;
  documentFake.defaultView = windowFake;
  for (const name of [
    "HTMLElement", "HTMLIFrameElement", "HTMLInputElement",
    "HTMLTextAreaElement", "HTMLSelectElement", "Element",
    "Node", "SVGElement", "Text", "Comment", "DocumentFragment",
  ]) windowFake[name] = FakeElement;
  set("window", windowFake);
  set("document", documentFake);
  set("navigator", windowFake.navigator);
  set("localStorage", local);
  set("sessionStorage", session);
  set("location", windowFake.location);
  set("history", windowFake.history);
  set("matchMedia", windowFake.matchMedia);
  set("getComputedStyle", windowFake.getComputedStyle);
  set("requestAnimationFrame", windowFake.requestAnimationFrame);
  set("cancelAnimationFrame", windowFake.cancelAnimationFrame);
  set("HTMLElement", FakeElement);
  set("HTMLCanvasElement", FakeElement);
  set("HTMLImageElement", FakeElement);
  set("HTMLInputElement", FakeElement);
  set("HTMLTextAreaElement", FakeElement);
  set("HTMLVideoElement", FakeElement);
  for (const name of [
    "HTMLIFrameElement", "HTMLAnchorElement", "HTMLButtonElement",
    "HTMLSelectElement", "HTMLOptionElement", "HTMLDivElement",
    "HTMLSpanElement", "HTMLFormElement", "HTMLLabelElement",
    "SVGSVGElement", "SVGElement", "Text", "Comment",
    "DocumentFragment", "HTMLAudioElement", "HTMLSourceElement",
  ]) set(name, FakeElement);
  set("Element", FakeElement);
  set("Node", FakeElement);
  set("Event", FakeEvent);
  set("CustomEvent", FakeEvent);
  set("KeyboardEvent", FakeEvent);
  set("MouseEvent", FakeEvent);
  set("PointerEvent", FakeEvent);
  set("ResizeObserver", class {
    constructor(private cb: Fn) {}
    observe(el: FakeElement) {
      try {
        (this.cb as (e: unknown[]) => void)([
          { target: el, contentRect: el.getBoundingClientRect() },
        ]);
      } catch { /* observer callback errors surface via render */ }
    }
    unobserve() {}
    disconnect() {}
  });
  set("IntersectionObserver", class {
    constructor(private cb: Fn) {}
    observe(el: FakeElement) {
      try {
        (this.cb as (e: unknown[]) => void)([
          { target: el, isIntersecting: true, intersectionRatio: 1 },
        ]);
      } catch { /* as above */ }
    }
    unobserve() {}
    disconnect() {}
  });
  set("MutationObserver", class {
    constructor(cb: Fn) {
      mutationCallbacks.push(cb);
    }
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
  });
  set("Image", class extends FakeElement {
    constructor() {
      super("img");
      queueMicrotask(() => {
        const onload = (this as unknown as Rec).onload;
        if (typeof onload === "function") (onload as () => void)();
      });
    }
  });
  set("Audio", class extends FakeElement {
    constructor() {
      super("audio");
    }
  });
  set("Worker", windowFake.Worker);
  set("AudioContext", windowFake.AudioContext);
  set("webkitAudioContext", windowFake.AudioContext);
  set("MediaRecorder", windowFake.MediaRecorder);
  set("MediaStream", windowFake.MediaStream);
  set("FileReader", windowFake.FileReader);
  set("createImageBitmap", () =>
    Promise.resolve({ width: 640, height: 480, close: () => {} }),
  );
  set("OffscreenCanvas", class extends FakeElement {
    constructor(w = 320, h = 240) {
      super("canvas");
      this.width = w;
      this.height = h;
    }
    convertToBlob() {
      return Promise.resolve(new Blob(["x"], { type: "image/png" }));
    }
  });
  const url = URL as unknown as Rec;
  const savedCreate = url.createObjectURL;
  const savedRevoke = url.revokeObjectURL;
  url.createObjectURL = () => "blob:probe/1";
  url.revokeObjectURL = () => {};
  const realSetTimeout = setTimeout;
  const realSetInterval = setInterval;
  set("setTimeout", (cb: Fn, ms?: number, ...rest: unknown[]) => {
    capturedTimers.push({ cb, interval: false });
    return realSetTimeout(cb as () => void, ms, ...rest);
  });
  set("setInterval", (cb: Fn, ms?: number, ...rest: unknown[]) => {
    capturedTimers.push({ cb, interval: true });
    return realSetInterval(cb as () => void, ms, ...rest);
  });
  setActiveFetch(async (input: unknown, init?: Rec) => {
    const href = typeof input === "string" ? input : String((input as Rec)?.url ?? "");
    const body = fetchImpl ? await fetchImpl(href, init) : richFetchBody();
    const text = typeof body === "string" ? body : JSON.stringify(body ?? {});
    return {
      ok: true, status: 200, statusText: "OK",
      headers: new Headers({ "content-type": "application/json" }),
      json: async () => JSON.parse(text) as unknown,
      text: async () => text,
      blob: async () => new Blob([text]),
      arrayBuffer: async () => new TextEncoder().encode(text).buffer,
      clone() { return this; },
    };
  });
  return () => {
    setActiveFetch(null);
    for (const [k, v] of saved) {
      if (v === undefined) delete g[k];
      else g[k] = v;
    }
    url.createObjectURL = savedCreate;
    url.revokeObjectURL = savedRevoke;
    for (const id of timers) clearTimeout(id);
    timers.clear();
    // react-dom's scheduler may fire after restore (main-entry
    // root); leave a minimal window so it cannot crash the
    // next test file. Replaced on the next install.
    g.window = {
      event: undefined,
      addEventListener: () => {}, removeEventListener: () => {},
      matchMedia: () => ({ matches: false, addEventListener: () => {},
        removeEventListener: () => {} }),
      requestAnimationFrame: (cb: Fn) => setTimeout(cb, 0),
      cancelAnimationFrame: (id: number) => clearTimeout(id),
      setTimeout: (cb: Fn, ms?: number) => setTimeout(cb, ms),
      clearTimeout: (id: number) => clearTimeout(id),
      setInterval: (cb: Fn, ms?: number) => setInterval(cb, ms),
      clearInterval: (id: number) => clearInterval(id),
      innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
      location: { href: "https://example.com/", pathname: "/" },
      navigator: { userAgent: "probe", language: "zh-CN" },
      localStorage: storage, sessionStorage: storage,
      getComputedStyle: () => ({ getPropertyValue: () => "" }),
      HTMLIFrameElement: class {}, HTMLElement: class {},
      Element: class {}, Node: class {},
      document: { activeElement: null },
    };
    for (const name of [
      "HTMLElement", "HTMLIFrameElement", "HTMLInputElement",
      "HTMLTextAreaElement", "HTMLSelectElement", "HTMLCanvasElement",
      "HTMLImageElement", "HTMLVideoElement", "HTMLAudioElement",
      "Element", "Node", "Document", "SVGElement", "Text",
      "MutationObserver", "ResizeObserver", "IntersectionObserver",
    ]) {
      if (g[name] === undefined) g[name] = class {};
    }
    capturedTimers.length = 0;
  };
}

