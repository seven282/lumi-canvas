// v1.7.5 import guards, hook behaviour: unsupported /
// renamed / oversize files are refused before any card or
// upload, valid files still land, upload failure is honest.
import { describe, expect, test } from "bun:test";
import { mountHook95 } from "./probe95-drive";
import { useImageUpload } from "../client/src/hooks/useImageUpload";
import { useAudioUpload } from "../client/src/hooks/useAudioUpload";

type Fn = (...args: never[]) => unknown;
const PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 1, 2, 3, 4,
]);
const MP3 = new Uint8Array([
  0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6,
]);

function imageProps(notices: string[], uploads: unknown[], fail = false) {
  return {
    activeBoardId: 1,
    centerWorld: () => ({ x: 0, y: 0 }),
    fileInputRef: { current: null },
    findFreeSpot: () => ({ x: 0, y: 0 }),
    invalidateBoard: () => {},
    patchBoard: () => true,
    markFreshNode: () => {},
    revealSpot: () => {},
    setSelectedId: () => {},
    showNotice: (m: string) => { notices.push(m); },
    uploadImage: {
      mutateAsync: async (args: unknown) => {
        uploads.push(args);
        if (fail) throw new Error("upload down");
        return { imageUrl: "blob:x", thumbUrl: null, imageBlobKey: "k", thumbBlobKey: null, updatedAt: "" };
      },
    },
    uploadSpotRef: { current: null },
    uploadTargetRef: { current: 7 },
  };
}

describe("import guard hooks v1.7.5", () => {
  test("image: svg and renamed html refused pre-upload, png lands", async () => {
    const notices: string[] = [];
    const uploads: unknown[] = [];
    const h = await mountHook95(useImageUpload as Fn, imageProps(notices, uploads));
    try {
      const v = h.value() as { onFileChosen: (f: File) => Promise<boolean> };
      const svg = new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" });
      expect(await v.onFileChosen(svg)).toBe(false);
      const fake = new File(["<html>hi</html>"], "fake.png", { type: "image/png" });
      expect(await v.onFileChosen(fake)).toBe(false);
      expect(uploads.length).toBe(0);
      expect(notices.join(" ")).toContain("只支持 PNG");
      expect(notices.join(" ")).toContain("格式和扩展名对不上");
      const ok = new File([PNG], "ok.png", { type: "image/png" });
      expect(await v.onFileChosen(ok)).toBe(true);
      expect(uploads.length).toBe(1);
    } finally { h.dispose(); }
  }, 60000);

  test("image: upload failure returns false (batch counts honestly)", async () => {
    const notices: string[] = [];
    const uploads: unknown[] = [];
    const h = await mountHook95(
      useImageUpload as Fn, imageProps(notices, uploads, true));
    try {
      const v = h.value() as { onFileChosen: (f: File) => Promise<boolean> };
      const ok = new File([PNG], "ok.png", { type: "image/png" });
      expect(await v.onFileChosen(ok)).toBe(false);
      expect(uploads.length).toBe(1);
    } finally { h.dispose(); }
  }, 60000);

  test("audio: amr and renamed file refused pre-card, mp3 lands", async () => {
    const notices: string[] = [];
    const h = await mountHook95(useAudioUpload as Fn, {
      activeBoardId: 1,
      audioInputRef: { current: null },
      audioTargetRef: { current: 9 },
      centerWorld: () => ({ x: 0, y: 0 }),
      findFreeSpot: () => ({ x: 0, y: 0 }),
      invalidateBoard: () => {},
      patchBoard: () => true,
      markFreshNode: () => {},
      revealSpot: () => {},
      setSelectedId: () => {},
      showNotice: (m: string) => { notices.push(m); },
    });
    try {
      const v = h.value() as { onAudioChosen: (f: File) => Promise<boolean> };
      const amr = new File([MP3], "voice.amr", { type: "audio/amr" });
      expect(await v.onAudioChosen(amr)).toBe(false);
      const fake = new File(["not audio at all"], "fake.mp3", { type: "audio/mpeg" });
      expect(await v.onAudioChosen(fake)).toBe(false);
      expect(notices.join(" ")).toContain("请选择音频文件");
      expect(notices.join(" ")).toContain("不是有效的音频");
      const ok = new File([MP3], "ok.mp3", { type: "audio/mpeg" });
      expect(await v.onAudioChosen(ok)).toBe(true);
    } finally { h.dispose(); }
  }, 60000);
});
