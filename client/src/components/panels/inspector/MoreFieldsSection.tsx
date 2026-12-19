// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type FieldDef } from "../../../lib/types";
import { type ReactElement, type Dispatch, type SetStateAction } from "react";
import { InspectorSection } from "./InspectorSection";

export function MoreFieldsSection(props: {
  moreFieldsOpen: boolean;
  renderField: (f: FieldDef) => ReactElement;
  secondaryFields: FieldDef[];
  secondaryFilled: number;
  setMoreFieldsOpen: Dispatch<SetStateAction<boolean>>;
}) {
  const { moreFieldsOpen, renderField, secondaryFields, secondaryFilled, setMoreFieldsOpen } = props;
  return (
    <>
        {secondaryFields.length > 0 && (
          <InspectorSection
            title="更多设定"
            hint={
              secondaryFilled > 0
                ? `已填 ${secondaryFilled}/${secondaryFields.length} 项`
                : secondaryFields.map((f) => f.label.split("（")[0]).join(" / ")
            }
            open={moreFieldsOpen}
            onToggle={() => setMoreFieldsOpen((o) => !o)}
          >
            <div className="-mt-3">{secondaryFields.map(renderField)}</div>
          </InspectorSection>
        )}
    </>
  );
}
