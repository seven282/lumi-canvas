// Fake media APIs (AudioContext/MediaRecorder) for probe
// tests: shape-faithful stubs, no real encoding. Film/anim
// export tests assert flow + blob plumbing, not pixels.
type Rec = Record<string, unknown>;
const g = globalThis as unknown as Rec;

export const FakeAudioContext = class {
  state = "running";
  currentTime = 0;
  sampleRate = 44100;
  destination = {};
  createOscillator() { return { connect: () => {}, disconnect: () => {}, start: () => {}, stop: () => {}, frequency: { value: 0 }, type: "sine" }; }
  createGain() { return { connect: () => {}, disconnect: () => {}, gain: { value: 1, setValueAtTime: () => {}, linearRampToValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} } }; }
  createBufferSource() { return { connect: () => {}, disconnect: () => {}, start: () => {}, stop: () => {}, buffer: null, playbackRate: { value: 1 }, loop: false }; }
  createMediaStreamDestination() { return { stream: { getTracks: () => [], getAudioTracks: () => [{ stop: () => {} }] } }; }
  createMediaElementSource() { return { connect: () => {}, disconnect: () => {} }; }
  createAnalyser() { return { connect: () => {}, fftSize: 2048, frequencyBinCount: 1024, getByteFrequencyData: () => {}, getFloatTimeDomainData: () => {} }; }
  createBiquadFilter() { return { connect: () => {}, frequency: { value: 0 }, Q: { value: 1 }, type: "lowpass" }; }
  createDelay() { return { connect: () => {}, delayTime: { value: 0 } }; }
  createConvolver() { return { connect: () => {}, buffer: null }; }
  createBuffer(channels: number, length: number, sampleRate: number) {
    return { duration: length / sampleRate, numberOfChannels: channels, sampleRate, length, getChannelData: () => new Float32Array(length) };
  }
  decodeAudioData() { return Promise.resolve({ duration: 0.5, numberOfChannels: 1, sampleRate: 44100, length: 22050, getChannelData: () => new Float32Array(22050) }); }
  resume() { return Promise.resolve(); }
  suspend() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};

export const FakeMediaRecorder = class {
  static isTypeSupported() { return true; }
  mimeType = "video/webm";
  state = "inactive";
  ondataavailable: ((e: Rec) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: ((e: Rec) => void) | null = null;
  constructor(public stream: unknown, public options?: Rec) {
    if (options?.mimeType) this.mimeType = String(options.mimeType);
  }
  start() { this.state = "recording"; }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["film"], { type: this.mimeType }) });
    this.onstop?.();
  }
  pause() { this.state = "paused"; }
  resume() { this.state = "recording"; }
  requestData() {}
};

export const FakeWorker = class {
  onmessage: ((e: Rec) => void) | null = null;
  onerror: ((e: Rec) => void) | null = null;
  postMessage(msg: Rec) {
    queueMicrotask(() => {
      const w = Number(msg?.w ?? 8);
      const h = Number(msg?.h ?? 8);
      this.onmessage?.({
        data: {
          type: "result", width: w, height: h,
          rgba: new Uint8ClampedArray(w * h * 4).buffer,
          alpha: new Float32Array(w * h).buffer,
          bg: [255, 255, 255], alreadyTransparent: false,
          coverage: 0.5, suggestedTolerance: 30,
          toleranceUsed: 30,
        },
      });
    });
  }
  terminate() {}
  addEventListener() {}
  removeEventListener() {}
};

export const FakeFileReader = class {
  result: string | ArrayBuffer | null = null;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  readAsDataURL(blob: Blob) {
    void blob.arrayBuffer().then((buf) => {
      const bytes = new Uint8Array(buf);
      let bin = "";
      bytes.forEach((b) => { bin += String.fromCharCode(b); });
      this.result = `data:${blob.type || "application/octet-stream"};base64,${btoa(bin)}`;
      this.onload?.();
    });
  }
  readAsArrayBuffer(blob: Blob) {
    void blob.arrayBuffer().then((buf) => {
      this.result = buf;
      this.onload?.();
    });
  }
  readAsText(blob: Blob) {
    void blob.text().then((text) => {
      this.result = text;
      this.onload?.();
    });
  }
};

export const FakeMediaStream = class {
  constructor(public tracks: unknown[] = []) {}
  getTracks() { return this.tracks; }
  getVideoTracks() { return this.tracks; }
  getAudioTracks() { return []; }
  addTrack(t: unknown) { this.tracks.push(t); }
  removeTrack() {}
};

/** Default fetch body: a rich shape covering the fields
 *  action responses commonly carry, at top level and under
 *  `result`, so async handlers walk their success branches.
 *  Still a stub — server behaviour is proven by the real
 *  action-call integration tests, not by this. */
export function richFetchBody(): Rec {
  const node = {
    id: 99, boardId: 1, kind: "image", title: "探针卡", x: 0, y: 0,
    w: 272, h: 320, z: 1, color: "orange", data: {},
    imageBlobKey: "probe-key", thumbBlobKey: "probe-thumb",
    imageUrl: "blob:probe/img", thumbUrl: "blob:probe/thumb",
    createdAt: "2026-12-22T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z",
  };
  const fields: Rec = {
    ok: true, id: 99, boardId: 1, nodeId: 99, rev: 3,
    imageBlobKey: "probe-key", thumbBlobKey: "probe-thumb",
    imageUrl: "blob:probe/img", url: "blob:probe/img",
    promptEn: "a cute deer in a forest", promptZh: "森林里的小鹿",
    prompt: "a cute deer", text: "探针文本", content: "探针内容",
    styleTags: ["治愈", "3D"], tags: ["治愈"], title: "探针",
    name: "探针", summary: "探针摘要", description: "探针描述",
    node, nodes: [node], edges: [], boards: [{ id: 1, name: "小鹿lumi" }],
    items: [node], results: [node], generations: [],
    snapshots: [{
      id: 1, boardId: 1, name: "手动版本", kind: "manual",
      nodeCount: 3, edgeCount: 2, payloadBytes: 4096,
      createdAt: "2026-12-22T10:00:00.000Z",
    }],
    total: 1, count: 1, nodeCount: 1, edgeCount: 0, truncated: false,
    updatedAt: "2026-12-22T00:00:00.000Z",
    createdAt: "2026-12-22T00:00:00.000Z",
    dataBase64: "iVBORw0KGgo=", mimeType: "image/png",
    negative: "deformed, blurry", negativePrompt: "deformed",
    reply: "探针回复", answer: "探针回答", message: "完成",
    jobId: "probe-job", status: "done", progress: 100,
    generationId: 55, edge: null, referenceUsed: false,
    auxNodes: [], auxCount: 2, created: true,
    videoUrl: "blob:probe/video", audioUrl: "blob:probe/audio",
    blobKey: "probe-key", key: "probe", value: "探针",
    enabled: true, locale: "zh", suggestions: ["建议一"],
    layers: [], views: [], angles: [], shots: [node],
    models: [], bookmarks: [], trash: [],
    templates: [
      { id: 1, name: "角色模板", kind: "character", title: "小鹿角色",
        w: 264, h: 330, color: "violet", data: {}, imageUrl: node.imageUrl },
      { id: 2, name: "音频模板", kind: "audio", title: "旁白",
        w: 264, h: 160, color: "teal", data: {}, imageUrl: null },
    ],
    snapshot: {
      id: 1, boardId: 1, name: "手动版本", kind: "manual",
      nodeCount: 3, edgeCount: 2, payloadBytes: 4096,
      createdAt: "2026-12-22T10:00:00.000Z",
    },
    model: {
      id: 1, name: "探针模型", provider: "custom",
      baseUrl: "https://api.example.com/v1", model: "gpt-x",
      keyHint: "sk-…abcd", hasKey: true, version: 2,
      updatedAt: "2026-12-22T08:00:00.000Z",
    },
    latencyMs: 42, droppedEdges: 0, droppedNodes: 0,
    idMap: { "1": 101, "2": 102 },
    board: { id: 1, name: "小鹿lumi", rev: 7 },
    engine: "探针引擎", fellBack: false, fellBackReason: "",
    thumbUrl: "blob:probe/thumb", durationSec: 4,
    waveform: "0.1,0.5,0.9", peaks: [0.1, 0.5, 0.9],
    activity: [], subjects: [], assets: [], health: { ok: true },
  };
  return { ...fields, result: fields, data: fields };
}


/** The SDK action client captures globalThis.fetch when
 *  client/src/api.ts first loads — before any mount installs
 *  the fake DOM. So probe-harness installs this wrapper at
 *  import time (it is imported before component modules):
 *  while a fake DOM is active it serves the rich stub,
 *  otherwise it delegates to the real fetch untouched. */
let activeFetch: ((input: unknown, init?: Rec) => Promise<unknown>) | null =
  null;
export function setActiveFetch(
  fn: ((input: unknown, init?: Rec) => Promise<unknown>) | null,
): void {
  activeFetch = fn;
}
const realFetch = g.fetch as (input: unknown, init?: Rec) => Promise<unknown>;
export function installFetchWrapper(): void {
  if (g.fetch === fetchWrapper) return;
  g.fetch = fetchWrapper;
}
function fetchWrapper(input: unknown, init?: Rec): Promise<unknown> {
  return activeFetch ? activeFetch(input, init) : realFetch(input, init);
}
// Install at module load: the SDK action client captures
// globalThis.fetch when client/src/api.ts first evaluates,
// which can precede probe-harness's body under bun test.
installFetchWrapper();

