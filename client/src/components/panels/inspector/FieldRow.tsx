// Inspector field row （字段组独立， v1.2.4 split from
// Inspector.tsx): one labelled editor per FieldDef — select /
// textarea / input — with the prompt copy button. The inspector
// owns the data; this row only renders and reports changes.
import { Copy } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { copyText } from "../../../lib/app-shared";
import type { FieldDef } from "../../../lib/types";

import { Select } from "../../ui";
export function FieldRow(props: {
  field: FieldDef;
  data: Record<string, string>;
  setData: Dispatch<SetStateAction<Record<string, string>>>;
  locked: boolean;
  inputCls: string;
  showNotice: (t: string) => void;
}) {
  const { field: f, data, setData, locked, inputCls } = props;
  const disabled = locked && (f.key === "prompt" || f.key === "negative");
  return (
    <div className="mt-3" title={f.hint}>
      <div className="flex items-center gap-2">
        <label
          className="flex-1 text-xs font-medium text-[var(--dim)]"
          htmlFor={`field-${f.key}`}
        >
          {f.label}
        </label>
        {f.key === "prompt" && (data.prompt ?? "").trim() && (
          <button
            type="button"
            aria-label={`复制${f.label}`}
            onClick={() =>
              void copyText(data.prompt ?? "").then((ok) =>
                props.showNotice(ok ? "提示词已复制" : "复制失败，请手动选中"),
              )
            }
            className="flex shrink-0 items-center gap-1 rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs font-medium"
          >
            <Copy size={12} /> 复制
          </button>
        )}
      </div>
      {f.type === "select" && f.options ? (
        <Select
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={disabled}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          value={data[f.key] ?? f.options[0]?.value ?? ""}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        >
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      ) : f.rows ? (
        <textarea
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={disabled}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          rows={f.rows}
          value={data[f.key] ?? ""}
          placeholder={f.placeholder}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        />
      ) : (
        <input
          id={`field-${f.key}`}
          aria-label={f.label}
          disabled={disabled}
          className={`${inputCls} mt-1 disabled:opacity-60`}
          type={f.type === "number" ? "number" : "text"}
          inputMode={f.type === "number" ? "decimal" : undefined}
          min={f.min}
          max={f.max}
          step={f.step}
          value={data[f.key] ?? ""}
          placeholder={f.placeholder}
          onChange={(e) => setData((d) => ({ ...d, [f.key]: e.target.value }))}
        />
      )}
    </div>
  );
}
