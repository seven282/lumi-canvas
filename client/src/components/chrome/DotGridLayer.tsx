// Canvas dot grid (fix 300): independent oversized layer moved
import { DOT_LAYER_INSET, dotGridLayer } from "../../lib/dot-grid";

export function DotGridLayer(props: {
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
}
