// Component engineering: UI-editor state, autosave,
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react"; import { api } from "../api";
import { makeElement, type UiDesign, type UiElement } from "../lib/ui-design"; import { parseDesign, serializeDesign } from "../lib/ui-design-io";
import { UI_BREAKPOINTS, breakpointOverflow } from "../lib/ui-variants";
import { capturePointer } from "../lib/compat";
import { critiqueDesign, type UiFinding } from "../lib/ui-critique";
import { applyFindingFix } from "../lib/ui-critique-fix";
import { darkPreviewDesign } from "../lib/ui-font";
import { gridPresetOf } from "../lib/ui-grid";
import type { ShowNotice } from "../lib/app-shared";
import { isComposingKey } from "../lib/keyboard-yield";
export interface UiDesignEditorProps {
  nodeId: number;
  title: string;
  designJson: string;
  readOnly: boolean;
  /** Other UI boards on the canvas: prototype jump targets. */
  flowTargets?: { nodeId: number; title: string; design: UiDesign }[];
  onSave: (design: UiDesign) => Promise<void>;
  onClose: () => void;
  showNotice: ShowNotice;
}
export function useUiDesignEditor(props: UiDesignEditorProps) {
  const [design, setDesign] = useState<UiDesign>(() => parseDesign(props.designJson));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<"components" | "layers">("components");
  const [rightTab, setRightTab] = useState<"props" | "tokens" | "ai" | "checklist" | "export">("props");
  const [mobileView, setMobileView] = useState<"canvas" | "left" | "right">("canvas");
  const [scale, setScale] = useState(0.7);
  const [breakpointKey, setBreakpointKey] = useState("frame");
  // Dark-mode preview （暗色模式预览）: render-only theme swap.
  const [previewDark, setPreviewDark] = useState(false);
  const [gridKey, setGridKey] = useState("off");
  const [showSafeArea, setShowSafeArea] = useState(false);
  const [showTouchCheck, setShowTouchCheck] = useState(false);
  const [reviewMode, setReviewMode] = useState(false); // 设计评审模式 v1.3.2
  const gridSpec = gridPresetOf(gridKey);
  const previewDesign = previewDark ? darkPreviewDesign(design) : design;
  const [saveState, setSaveState] = useState<"saved" | "pending" | "saving" | "error">("saved");
  const [aiText, setAiText] = useState("");
  const [aiError, setAiError] = useState("");
  const [aiBusy, setAiBusy] = useState<string | null>(null);
  const [aiFindings, setAiFindings] = useState<{ severity: string; title: string; detail: string }[]>([]);
  const [aiSummary, setAiSummary] = useState("");
  const [findings, setFindings] = useState<UiFinding[]>([]);
  const pastRef = useRef<UiDesign[]>([]);
  const futureRef = useRef<UiDesign[]>([]);
  const designRef = useRef(design);
  designRef.current = design;
  const savedRef = useRef(serializeDesign(design));
  const stageRef = useRef<HTMLDivElement>(null);
  const selected = design.elements.find((e) => e.id === selectedId) ?? null;
  const commit = useCallback((next: UiDesign) => {
    pastRef.current = [...pastRef.current.slice(-49), designRef.current];
    futureRef.current = [];
    setDesign(next);
  }, []);
  const patchElement = useCallback((id: string, patch: Partial<UiElement>, record = true) => {
    const next = {
      ...designRef.current,
      elements: designRef.current.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    };
    if (record) commit(next); else setDesign(next);
  }, [commit]);
  const onSaveRef = useRef(props.onSave); onSaveRef.current = props.onSave;
  // Autosave (debounced) back to the card.
  useEffect(() => {
    const json = serializeDesign(design);
    if (json === savedRef.current) return;
    setSaveState("pending");
    const t = window.setTimeout(() => {
      setSaveState("saving");
      // Capture what is sent: in-flight edits stay dirty.
      const sent = designRef.current;
      const sentJson = serializeDesign(sent);
      void onSaveRef.current(sent)
        .then(() => {
          savedRef.current = sentJson;
          setSaveState(serializeDesign(designRef.current) === sentJson ? "saved" : "pending");
        })
        .catch(() => setSaveState("error"));
    }, 800);
    return () => window.clearTimeout(t);
  }, [design]);
  // Flush on unmount: no silent drop in debounce window. The editor is gone by the time a failure lands, but
  // showNotice is app-level, so the user still hears the save did not stick; the failure also lands in the activity
  // log.
  const showNoticeRef = useRef(props.showNotice); showNoticeRef.current = props.showNotice;
  const nodeIdRef = useRef(props.nodeId); nodeIdRef.current = props.nodeId;
  useEffect(() => () => {
    if (serializeDesign(designRef.current) === savedRef.current) return;
    void onSaveRef.current(designRef.current).catch(() => {
      showNoticeRef.current("UI 设计保存失败，改动可能没存上，请重新打开检查");
      void api
        .logClientActivity({ boardId: null, action: "UI设计保存失败", detail: `卡 ${nodeIdRef.current} 关闭时刷盘失败` })
        .catch(() => undefined); // reporting channel itself; user already told above
    });
  }, []);
  const breakpoint = UI_BREAKPOINTS.find((b) => b.key === breakpointKey) ?? UI_BREAKPOINTS[0];
  const previewW = breakpoint?.width ?? design.frame.w;
  const overflowCount = breakpoint?.width != null ? breakpointOverflow(design.elements, breakpoint.width) : 0;
  const fit = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const d = designRef.current;
    const bp = UI_BREAKPOINTS.find((b) => b.key === breakpointKey);
    const w = bp?.width ?? d.frame.w;
    setScale(Math.max(0.08, Math.min((r.width - 48) / w, (r.height - 48) / d.frame.h, 1.6)));
  }, [breakpointKey]);
  useEffect(() => { fit(); }, [fit, design.frame.w, design.frame.h]);
  const undo = useCallback(() => {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push(designRef.current);
    setDesign(prev);
  }, []);
  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(designRef.current);
    setDesign(next);
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (isComposingKey(e)) return;
      if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault(); if (e.shiftKey) redo(); else undo(); return;
      }
      if (!selectedId || props.readOnly) return;
      const el = designRef.current.elements.find((x) => x.id === selectedId);
      if (!el || el.locked) return;
      const step = e.shiftKey ? 10 : 1;
      if ((e.key === "Delete" || e.key === "Backspace") && !e.repeat) {
        e.preventDefault();
        commit({ ...designRef.current, elements: designRef.current.elements.filter((x) => x.id !== selectedId) });
        setSelectedId(null);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d" && !e.repeat) {
        e.preventDefault();
        const copy = makeElement({ ...el, id: undefined, x: el.x + 16, y: el.y + 16, name: `${el.name} 副本` });
        commit({ ...designRef.current, elements: [...designRef.current.elements, copy] });
        setSelectedId(copy.id);
      } else if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        patchElement(selectedId, { x: el.x + dx, y: el.y + dy }, false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, undo, redo, commit, patchElement, props.readOnly]);
  const dragRef = useRef<{ id: string; mode: "move" | "resize"; startX: number; startY: number; orig: UiElement } | null>(null);
  const onElementPointerDown = (e: ReactPointerEvent<HTMLDivElement>, el: UiElement, mode: "move" | "resize") => {
    if (props.readOnly) return;
    e.stopPropagation();
    setSelectedId(el.id);
    if (el.locked) return;
    dragRef.current = { id: el.id, mode, startX: e.clientX, startY: e.clientY, orig: el };
    capturePointer(e.currentTarget as HTMLElement, e.pointerId);
  };
  const onElementPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startX) / scale;
    const dy = (e.clientY - d.startY) / scale;
    if (d.mode === "move")
      patchElement(d.id, { x: Math.round(d.orig.x + dx), y: Math.round(d.orig.y + dy) }, false);
    else patchElement(d.id, { w: Math.max(8, Math.round(d.orig.w + dx)),
      h: Math.max(4, Math.round(d.orig.h + dy)) }, false);
  };
  const onElementPointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    pastRef.current = [...pastRef.current.slice(-49), designRef.current];
  };
  // Cancel: restore element, no history push.
  const onElementPointerCancel = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    patchElement(d.id, { x: d.orig.x, y: d.orig.y, w: d.orig.w, h: d.orig.h }, false);
  };
  const runCritique = () => {
    const list = critiqueDesign(designRef.current);
    setFindings(list);
    if (list.length === 0) props.showNotice("检查通过：iOS 规范和去 AI 味都干净");
    else {
      const hig = list.filter((f) => f.category === "hig").length;
      const slop = list.length - hig;
      props.showNotice(`检查发现 ${list.length} 条（HIG ${hig} · AI 味 ${slop}），逐条可一键修复`);
    }
  };
  const applyFix = (f: UiFinding) => {
    const fixed = applyFindingFix(designRef.current, f);
    commit(fixed);
    const rest = critiqueDesign(fixed);
    setFindings(rest);
    if (rest.length === 0) props.showNotice("全部修完：iOS 规范和去 AI 味都干净");
  };
  const runAiRevise = async () => {
    if (aiBusy) return;
    if (!aiText.trim()) {
      setAiError("先写一句想怎么改，再让 AI 改稿");
      return;
    }
    setAiError("");
    setAiBusy("revise");
    try {
      // Flush pending edits first so AI revises the latest draft.
      await props.onSave(designRef.current);
      savedRef.current = serializeDesign(designRef.current);
      const res = await api.reviseUiDesign({ nodeId: props.nodeId, instruction: aiText.trim() });
      commit(parseDesign(res.designJson));
      setAiText("");
      props.showNotice(`AI 已改稿：${res.elementCount} 个元素，Ctrl+Z 可撤销`);
    } catch (err) {
      props.showNotice(err instanceof Error ? err.message : "AI 改稿失败，请再试一次");
    } finally { setAiBusy(null); }
  };
  const runAiCritique = async () => {
    if (aiBusy) return;
    setAiBusy("critique");
    try {
      await props.onSave(designRef.current);
      savedRef.current = serializeDesign(designRef.current);
      const res = await api.critiqueUiDesign({ nodeId: props.nodeId });
      setAiSummary(res.summary);
      setAiFindings(res.findings);
    } catch (err) {
      props.showNotice(err instanceof Error ? err.message : "AI 品评失败，请再试一次");
    } finally { setAiBusy(null); }
  };
  return {
    design, setDesign, designRef, selected, selectedId, setSelectedId,
    leftTab, setLeftTab, rightTab, setRightTab, mobileView, setMobileView, scale, setScale,
    breakpointKey, setBreakpointKey, breakpoint, previewW, overflowCount,
    previewDark, setPreviewDark, previewDesign,
    gridKey, setGridKey, gridSpec, showSafeArea, setShowSafeArea, showTouchCheck, setShowTouchCheck,
    reviewMode, setReviewMode, saveState, stageRef,
    aiText, setAiText, aiError, setAiError, aiBusy, aiFindings, aiSummary, findings,
    commit, patchElement, fit, undo, redo,
    onElementPointerDown, onElementPointerMove, onElementPointerUp, onElementPointerCancel,
    runCritique, applyFix, runAiRevise, runAiCritique,
  };
}
