import { memo } from "react";
import { DOT_LAYER_INSET, dotGridLayer } from "../../lib/dot-grid";

export const DotGridLayer = memo(function DotGridLayer(props: {
  viewport: { x: number; y: number; k: number };
  spacing: number;
  dot: string | null;
  panning: boolean;
}) {
  const dots = dotGridLayer(props.viewport, props.spacing);
  return (
    <div
      aria-hidden="true"
      className="canvas-dots pointer-events-none absolute"
      style={{
        inset: -DOT_LAYER_INSET,
        backgroundColor: "transparent",
        backgroundSize: `${dots.size}px ${dots.size}px`,
        transform: dots.transform,
        willChange: props.panning ? "transform" : undefined,
        ...(props.dot
          ? { backgroundImage: `radial-gradient(circle, ${props.dot} 1px, transparent 1px)` }
          : {}),
      }}
    />
  );
}, (a, b) => a.spacing === b.spacing && a.dot === b.dot && a.panning === b.panning
  && a.viewport.x === b.viewport.x && a.viewport.y === b.viewport.y && a.viewport.k === b.viewport.k);
