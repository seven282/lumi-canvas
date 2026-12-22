// Fake DOM element for probe tests: attributes, classes,
// tree ops, selector matching (tag/class/id/attr lists),
// geometry stub. No layout — see probe-harness.ts header.
export type Rec = Record<string, unknown>;
export type Fn = (...args: never[]) => unknown;

export class FakeElement {
  static ELEMENT_NODE = 1;
  static TEXT_NODE = 3;
  tagName: string;
  nodeType = 1;
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  dataset: Rec = {};
  value = "测试输入";
  checked = true;
  files: unknown[] = [];
  width = 320;
  height = 240;
  offsetWidth = 320;
  offsetHeight = 240;
  clientWidth = 320;
  clientHeight = 240;
  scrollWidth = 320;
  scrollHeight = 480;
  scrollTop = 0;
  scrollLeft = 0;
  textContent = "";
  innerHTML = "";
  get ownerDocument(): unknown {
    return (globalThis as Rec).document ?? null;
  }
  get childNodes(): FakeElement[] {
    return this.children;
  }
  get firstChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  className = "";
  id = "";
  title = "";
  disabled = false;
  readOnly = false;
  selectionStart = 0;
  selectionEnd = 0;
  decode(): Promise<void> { return Promise.resolve(); }
  naturalWidth = 640;
  naturalHeight = 480;
  videoWidth = 640;
  videoHeight = 480;
  duration = 12;
  currentTime = 0;
  paused = true;
  private _src = "";
  get src() { return this._src; }
  set src(v: string) {
    this._src = v;
    if (!v) return;
    queueMicrotask(() => {
      const self = this as unknown as Rec;
      for (const key of ["onload", "onloadeddata", "onloadedmetadata"]) {
        if (typeof self[key] === "function") (self[key] as () => void)();
      }
    });
  }
  href = "";
  download = "";
  style: Rec;
  classList: {
    add: (...c: string[]) => void;
    remove: (...c: string[]) => void;
    toggle: (c: string) => boolean;
    contains: (c: string) => boolean;
  };
  private attrs = new Map<string, string>();
  private listeners = new Map<string, Set<Fn>>();
  constructor(tag = "div") {
    this.tagName = tag.toUpperCase();
    const classes = new Set<string>();
    this.classList = {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c) => {
        if (classes.has(c)) classes.delete(c);
        else classes.add(c);
        return classes.has(c);
      },
      contains: (c) => classes.has(c),
    };
    const styleTarget: Rec = {
      setProperty: () => undefined,
      getPropertyValue: () => "",
      removeProperty: () => "",
    };
    this.style = new Proxy(styleTarget, {
      get: (t, k) => (k in t ? t[k as string] : ""),
      set: (t, k, v) => {
        t[k as string] = v;
        return true;
      },
    });
  }
  setAttribute(k: string, v: string) {
    this.attrs.set(k, v);
  }
  getAttribute(k: string) {
    return this.attrs.get(k) ?? null;
  }
  removeAttribute(k: string) {
    this.attrs.delete(k);
  }
  hasAttribute(k: string) {
    return this.attrs.has(k);
  }
  appendChild<T extends FakeElement>(child: T): T {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  append(...kids: FakeElement[]) {
    kids.forEach((k) => this.appendChild(k));
  }
  prepend(...kids: FakeElement[]) {
    kids.forEach((k) => {
      k.parentElement = this;
      this.children.unshift(k);
    });
  }
  insertBefore<T extends FakeElement>(child: T): T {
    return this.appendChild(child);
  }
  removeChild<T extends FakeElement>(child: T): T {
    this.children = this.children.filter((c) => c !== child);
    return child;
  }
  replaceChildren(...kids: FakeElement[]) {
    this.children = [];
    this.append(...kids);
  }
  remove() {
    this.parentElement?.removeChild(this);
  }
  cloneNode() {
    return new FakeElement(this.tagName.toLowerCase());
  }
  contains(other: unknown): boolean {
    if (other === this) return true;
    return this.children.some(
      (c) => c === other || (c instanceof FakeElement && c.contains(other)),
    );
  }
  matches(selector: string): boolean {
    return selector.split(",").some((raw) => {
      const sel = raw.trim();
      if (!sel) return false;
      if (sel.startsWith(".")) return this.classList.contains(sel.slice(1));
      if (sel.startsWith("#")) return this.id === sel.slice(1);
      if (sel.startsWith("[")) {
        const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(sel);
        if (!m) return false;
        const value = this.getAttribute(m[1] as string);
        return m[2] === undefined ? value != null : value === m[2];
      }
      if (sel.startsWith(":")) return sel === ":focus-visible";
      return this.tagName.toLowerCase() === sel.toLowerCase();
    });
  }
  closest(selector: string): FakeElement | null {
    let node: FakeElement | null = this;
    while (node) {
      if (node.matches(selector)) return node;
      node = node.parentElement;
    }
    return null;
  }
  querySelector(selector: string): FakeElement | null {
    for (const child of this.children) {
      if (!(child instanceof FakeElement)) continue;
      if (child.matches(selector)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
  querySelectorAll(selector: string): FakeElement[] {
    const out: FakeElement[] = [];
    for (const child of this.children) {
      if (!(child instanceof FakeElement)) continue;
      if (child.matches(selector)) out.push(child);
      out.push(...child.querySelectorAll(selector));
    }
    return out;
  }
  getElementsByTagName() {
    return [] as FakeElement[];
  }
  getBoundingClientRect() {
    return {
      x: 0, y: 0, top: 0, left: 0, right: 320, bottom: 240,
      width: 320, height: 240, toJSON: () => ({}),
    };
  }
  addEventListener(type: string, fn: Fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)?.add(fn);
  }
  removeEventListener(type: string, fn: Fn) {
    this.listeners.get(type)?.delete(fn);
  }
  dispatchEvent(ev: Rec) {
    this.listeners.get(String(ev.type))?.forEach((fn) => {
      try {
        (fn as (e: Rec) => void)(ev);
      } catch {
        /* listener errors are recorded by callers if needed */
      }
    });
    return true;
  }
  focus() {}
  blur() {}
  click() {
    this.dispatchEvent({ type: "click" });
  }
  select() {}
  setSelectionRange() {}
  scrollIntoView() {}
  scrollTo() {}
  scrollBy() {}
  setPointerCapture() {}
  releasePointerCapture() {}
  hasPointerCapture() {
    return false;
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  load() {}
  getContext() {
    return canvasCtx();
  }
  toDataURL() {
    return "data:image/png;base64,iVBORw0KGgo=";
  }
  toBlob(cb: (b: Blob | null) => void, type?: string) {
    if (type === "image/webp") {
      // Structurally valid still WebP (RIFF/WEBP + VP8L chunk)
      // so the animated-WebP muxer runs on real container bytes.
      const bytes = new Uint8Array(24);
      const tag = (off: number, text: string) => {
        for (let i = 0; i < 4; i++) bytes[off + i] = text.charCodeAt(i);
      };
      tag(0, "RIFF"); bytes[4] = 16; tag(8, "WEBP");
      tag(12, "VP8L"); bytes[16] = 4; bytes[20] = 0x2f;
      cb(new Blob([bytes], { type }));
      return;
    }
    cb(new Blob(["x"], { type: type ?? "image/png" }));
  }
  animate() {
    return { finished: Promise.resolve(), cancel: () => {}, finish: () => {} };
  }
  getAnimations() {
    return [];
  }
  requestFullscreen() {
    return Promise.resolve();
  }
  captureStream() {
    const track = { stop: () => {}, kind: "video" };
    return { getTracks: () => [track], getVideoTracks: () => [track],
      getAudioTracks: () => [], addTrack: () => {}, removeTrack: () => {} };
  }
}

/** Absorbing canvas-2d stub; pixel output is not asserted. */

export function canvasCtx(): Rec {
  const grad = { addColorStop: () => {} };
  const target: Rec = {
    canvas: new FakeElement("canvas"),
    measureText: (t: string) => ({ width: String(t).length * 8 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      width: w, height: h,
      data: new Uint8ClampedArray(Math.max(4, w * h * 4)).fill(200),
    }),
    createImageData: (w: number, h: number) => ({
      width: w, height: h, data: new Uint8ClampedArray(w * h * 4),
    }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => null,
    getLineDash: () => [],
    isPointInPath: () => false,
  };
  return new Proxy(target, {
    get: (t, k) => {
      if (k in t) return t[k as string];
      if (typeof k === "symbol") return undefined;
      return () => undefined;
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  });
}

export class FakeEvent {
  type: string;
  detail: unknown;
  constructor(type: string, init?: Rec) {
    this.type = type;
    this.detail = init?.detail;
  }
  preventDefault() {}
  stopPropagation() {}
}

