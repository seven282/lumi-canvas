// v1.6.69: behaviour coverage for small hooks whose function
// coverage slipped under the recorded floor after the source
// slimming round merged multi-line constructs.
import { describe, expect, test } from "bun:test";
import { renderToString } from "react-dom/server";
import { usePresence } from "../client/src/hooks/usePresence";
import { useCanvasZoom } from "../client/src/hooks/useCanvasZoom";
import { useDebouncedValue } from "../client/src/hooks/useDebouncedValue";
import type { Viewport } from "../client/src/lib/types";

function PresenceProbe(props: { open: boolean }) {
  const { mounted, leaving } = usePresence(props.open);
  return <span>{`${mounted}/${leaving}`}</span>;
}

function DebounceProbe(props: { value: string }) {
  return <span>{useDebouncedValue(props.value)}</span>;
}

describe("usePresence / useDebouncedValue 初始渲染", () => {
  test("open 时 mounted 且不在 leaving", () => {
    expect(renderToString(<PresenceProbe open />)).toContain("true/false");
  });
  test("closed 时不 mounted", () => {
    expect(renderToString(<PresenceProbe open={false} />)).toContain(
      "false/false",
    );
  });
  test("防抖初始值即当前值", () => {
    expect(renderToString(<DebounceProbe value="小鹿" />)).toContain("小鹿");
  });
});

describe("useCanvasZoom zoomStep", () => {
  function setup(el: { clientWidth: number; clientHeight: number } | null) {
    const calls: { target: Viewport; ms?: number }[] = [];
    let zoomStep: ((factor: number) => void) | null = null;
    function Probe() {
      const zoom = useCanvasZoom({
        animateViewport: (target, ms) => calls.push({ target, ms }),
        cancelViewportAnim: () => {},
        canvasRef: { current: el as HTMLDivElement | null },
        setViewport: () => {},
        viewportRef: { current: { x: 40, y: 30, k: 1 } },
      });
      zoomStep = zoom.zoomStep;
      return null;
    }
    renderToString(<Probe />);
    return { calls, step: (f: number) => zoomStep?.(f) };
  }

  test("无画布元素时 no-op", () => {
    const { calls, step } = setup(null);
    step(1.2);
    expect(calls).toEqual([]);
  });

  test("以画布中心为锚缩放并钳制倍率", () => {
    const { calls, step } = setup({ clientWidth: 800, clientHeight: 600 });
    step(2);
    expect(calls.length).toBe(1);
    expect(calls[0]?.target.k).toBe(2);
    // centre (400,300) stays fixed: x = 400 - (400-40)*2
    expect(calls[0]?.target.x).toBe(-320);
    expect(calls[0]?.target.y).toBe(-240);
    step(100);
    expect(calls[1]?.target.k).toBe(2.5);
  });
});
