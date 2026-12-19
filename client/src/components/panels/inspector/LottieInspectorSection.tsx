// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { lottieSummaryOf } from "../../../lib/lottie";
import { LottieSection } from "../AnimSections";
import { type InspectorProps } from "../Inspector";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

export function LottieInspectorSection(input: {
  animOpen: boolean;
  data: Record<string, string>;
  node: CanvasNode;
  props: InspectorProps;
  setAnimOpen: Dispatch<SetStateAction<boolean>>;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  title: string;
}) {
  const { animOpen, data, node, props, setAnimOpen, setData, title } = input;
  return (
    <>
        {node.kind === "lottie" && (
          <InspectorSection
            title="Lottie 动画"
            hint={lottieSummaryOf(data)}
            open={animOpen}
            onToggle={() => setAnimOpen((o) => !o)}
          >
            <LottieSection
              node={node}
              title={title}
              data={data}
              onPatch={(patch) => setData((d) => ({ ...d, ...patch }))}
              onPickLottie={props.onPickLottie}
              showNotice={props.showNotice}
            />
          </InspectorSection>
        )}
    </>
  );
}
