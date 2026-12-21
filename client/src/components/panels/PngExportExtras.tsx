// PNG export extras （水印预览 + 格式转换， v1.2.7 split from
// PngExportDialog): watermark text/position/opacity fold and the
// PNG/JPEG/WebP format picker with lossy quality.
import { AdvancedFold } from "../ui/Controls";
import { Input } from "../ui/Input";
import { ToggleChip } from "../ui/Button";
import { CutoutSlider } from "./CutoutSlider";
import {
WATERMARK_POSITIONS,
type WatermarkPosition,
} from "../../lib/watermark";
import { IMAGE_FORMATS, type ImageFormat } from "../../lib/image-format";

export function FormatPicker(props: {
  format: ImageFormat;
  quality: number;
  transparentMode: boolean;
  onFormat: (format: ImageFormat) => void;
  onQuality: (quality: number) => void;
}) {
  return (
    <div className="mt-3">
      <div className="wrap-row" role="group" aria-label="导出格式">
        <span className="field-label">格式</span>
        {IMAGE_FORMATS.map((f) => (
          <ToggleChip
            key={f.key}
            aria-label={`导出格式 ${f.label}`}
            aria-pressed={props.format === f.key}
            onClick={() => props.onFormat(f.key)}
            active={props.format === f.key} size="sm"
          >
            {f.label}
          </ToggleChip>
        ))}
        <span className="text-caption text-dim">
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
        <p className="mt-1.5 text-xs text-warning">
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
    <AdvancedFold label="水印预览" hint={props.text || "可空"}>
      <div className="space-y-2.5">
        <Input variant="compact" aria-label="水印文字，留空不加水印" value={props.text} maxLength={40} onChange={(e) => props.onText(e.target.value)} placeholder="水印文字，如：小鹿 lumi · 样张（留空不加）" />
        <div className="wrap-row" role="group" aria-label="水印位置">
          <span className="field-label">位置</span>
          {WATERMARK_POSITIONS.map((pos) => (
            <ToggleChip
              key={pos.key}
              aria-label={`水印位置 ${pos.label}`}
              aria-pressed={props.position === pos.key}
              onClick={() => props.onPosition(pos.key)}
              active={props.position === pos.key} size="sm"
            >
              {pos.label}
            </ToggleChip>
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
        <p className="text-xs leading-relaxed text-dim">
          预览就在图上；下载时烧录进图，「存为新卡」不带水印。
        </p>
      </div>
    </AdvancedFold>
  );
}
