// PNG export extras （水印预览 + 格式转换， v1.2.7 split from
// PngExportDialog): watermark text/position/opacity fold and the
// PNG/JPEG/WebP format picker with lossy quality.
import { AdvancedFold } from "../ui";
import { CutoutSlider } from "./CutoutSlider";
import {
WATERMARK_POSITIONS,
type WatermarkPosition,
} from "../../lib/watermark";
import { IMAGE_FORMATS, type ImageFormat } from "../../lib/image-format";

export function chipBtn(active: boolean): string {
  return `rounded-full px-3 py-1.5 text-[13px] font-medium ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`;
}

export function FormatPicker(props: {
  format: ImageFormat;
  quality: number;
  transparentMode: boolean;
  onFormat: (format: ImageFormat) => void;
  onQuality: (quality: number) => void;
}) {
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="导出格式">
        <span className="text-xs font-medium text-[var(--dim)]">格式</span>
        {IMAGE_FORMATS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-label={`导出格式 ${f.label}`}
            aria-pressed={props.format === f.key}
            onClick={() => props.onFormat(f.key)}
            className={chipBtn(props.format === f.key)}
          >
            {f.label}
          </button>
        ))}
        <span className="text-[11px] text-[var(--dim)]">
          {props.format === "png"
            ? "无损，保留透明"
            : props.format === "jpeg"
              ? "体积小，无透明（垫白底）"
              : "体积小，保留透明"}
        </span>
      </div>
      {props.format !== "png" && (
        <div className="mt-2">
          <CutoutSlider
            label="压缩质量"
            valueLabel={`${props.quality}%`}
            min={40}
            max={100}
            step={5}
            value={props.quality}
            onChange={props.onQuality}
          />
        </div>
      )}
      {props.format === "jpeg" && props.transparentMode && (
        <p className="mt-1.5 text-xs text-[var(--warning)]">
          JPEG 没有透明通道，抠好的透明底会垫成白色；要透明请选 PNG 或 WebP。
        </p>
      )}
    </div>
  );
}

export function WatermarkFold(props: {
  text: string;
  position: WatermarkPosition;
  opacity: number;
  onText: (text: string) => void;
  onPosition: (position: WatermarkPosition) => void;
  onOpacity: (opacity: number) => void;
}) {
  return (
    <AdvancedFold hint={`水印预览${props.text ? ` · ${props.text}` : ""}`}>
      <div className="space-y-2.5">
        <input
          aria-label="水印文字，留空不加水印"
          value={props.text}
          maxLength={40}
          onChange={(e) => props.onText(e.target.value)}
          placeholder="水印文字，如：小鹿 lumi · 样张（留空不加）"
          className="w-full rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
        />
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="水印位置">
          <span className="text-xs font-medium text-[var(--dim)]">位置</span>
          {WATERMARK_POSITIONS.map((pos) => (
            <button
              key={pos.key}
              type="button"
              aria-label={`水印位置 ${pos.label}`}
              aria-pressed={props.position === pos.key}
              onClick={() => props.onPosition(pos.key)}
              className={chipBtn(props.position === pos.key)}
            >
              {pos.label}
            </button>
          ))}
        </div>
        <CutoutSlider
          label="水印不透明度"
          valueLabel={`${props.opacity}%`}
          min={10}
          max={90}
          step={5}
          value={props.opacity}
          onChange={props.onOpacity}
        />
        <p className="text-xs leading-relaxed text-[var(--dim)]">
          预览就在图上；下载时烧录进图，「存为新卡」不带水印。
        </p>
      </div>
    </AdvancedFold>
  );
}
