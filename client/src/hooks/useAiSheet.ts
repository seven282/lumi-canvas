import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  clampSheet, dragSheet, SHEET_DEFAULT, sheetShouldClose, snapSheet,
} from "../lib/ai-sheet";
import { safeGet, writeJson } from "../lib/prefs";
import { keyboardInsetPx } from "../lib/visual-viewport";

/** AI assistant bottom-sheet state (phones): height as a
 *  fraction of the host container, remembered across opens;
 *  handle drag snaps collapsed/half/full, drag below collapsed
 *  closes back to the canvas. */
export function useAiSheet(onClose: () => void) {
  const [sheetFrac, setSheetFrac] = useState(() =>
    clampSheet(Number(safeGet("canvas-ai-sheet-h-v2")) || SHEET_DEFAULT));
  const sheetRef = useRef<HTMLElement | null>(null);
  // Phone minimap sits above the sheet via this var.
  useEffect(() => {
    const r = document.documentElement;
    r.style.setProperty("--ai-sheet-h", `${sheetFrac * 100}%`);
    return () => { r.style.removeProperty("--ai-sheet-h"); };
  }, [sheetFrac]);
  const applySheet = (f: number) => {
    const v = snapSheet(f);
    setSheetFrac(v);
    writeJson("canvas-ai-sheet-h-v2", v);
  };
  const onHandleDown = (e: PointerEvent) => {
    e.preventDefault();
    // Drag fraction maps to the visible height: with the soft
    // keyboard open the sheet sits on --kb-inset, so the covered
    // strip must not count (no visualViewport -> inset 0).
    const parentH =
      sheetRef.current?.parentElement?.clientHeight || window.innerHeight;
    const containerH = Math.max(1, parentH -
      keyboardInsetPx(window.innerHeight, window.visualViewport));
    const y0 = e.clientY;
    const f0 = sheetFrac;
    const move = (ev: globalThis.PointerEvent) =>
      setSheetFrac(dragSheet(f0, ev.clientY - y0, containerH));
    const up = (ev: globalThis.PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      const f = dragSheet(f0, ev.clientY - y0, containerH);
      if (sheetShouldClose(f)) onClose();
      else applySheet(f);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const onHandleKey = (key: string) => {
    if (key === "ArrowUp") applySheet(sheetFrac + 0.2);
    if (key === "ArrowDown") {
      if (sheetFrac <= 0.4) onClose();
      else applySheet(sheetFrac - 0.2);
    }
  };
  return { sheetFrac, sheetRef, onHandleDown, onHandleKey };
}
