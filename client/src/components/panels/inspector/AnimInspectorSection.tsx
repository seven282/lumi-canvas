// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { ANIMATABLE_KINDS } from "../../../lib/anim-export";
import { animLabel, animSettingsOf } from "../../../lib/animation";
import { hasCardImage } from "../../../lib/card-layers";
import { ImageAnimSection } from "../AnimSections";
import { type InspectorProps } from "../Inspector";
import { type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";
import { type CanvasNode } from "../../../lib/types";

export function AnimInspectorSection(input: {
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
        {ANIMATABLE_KINDS.includes(node.kind) && hasCardImage(node) && (
          <InspectorSection
            id={`inspector-anim-${node.id}`}
            title="图片动画"
            hint={animLabel(animSettingsOf(data)) ?? "推拉摇移 / 弹跳 / 呼吸…"}
            open={animOpen}
            onToggle={() => setAnimOpen((o) => !o)}
          >
            <ImageAnimSection
              node={node}
              title={title}
              data={data}
              onPatch={(patch) => setData((d) => ({ ...d, ...patch }))}
              showNotice={props.showNotice}
            />
          </InspectorSection>
        )}
    </>
  );
}
