// Image editor text panel (v1.3.9 review split): shape/text layer
// controls, split verbatim out of ImageEditor.tsx so every source
// file stays under the 700-line cap. Receives the editor hook state.
import { FONT_PRESETS, MAX_OVERLAY_LAYERS, SHAPE_TYPES, newOverlayLayer } from "../../lib/core";
import { IMAGE_TEXT_PRESETS } from "../../lib/image-tools";
import { TEXT_COLORS } from "../../lib/text-style";
import { LayerSwatches } from "./LayersPanel";
import { Bold, Trash2 } from "lucide-react";
import type { useImageEditor } from "../../hooks/useImageEditor";

export function ImageTextPanel(props: {
  ed: ReturnType<typeof useImageEditor>;
  showNotice: (t: string) => void;
}) {
  const { tab, textLayers, setTextLayers, shapeLayers, setShapeLayers, selectedShapeId, setSelectedShapeId, setSelectedLayerId, selectedLayer, patchLayer } = props.ed;
  return (
    <>
      {tab === "text" && (
        <div className="mt-3">
          <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[var(--dim)]">添加图形层</span>
            {SHAPE_TYPES.slice(0, 4).map((t) => (
              <button
                key={t.key}
                type="button"
                aria-label={`添加${t.label}图形层`}
                onClick={() => {
                  if (shapeLayers.length + textLayers.length >= MAX_OVERLAY_LAYERS) {
                    props.showNotice(`一张卡最多 ${MAX_OVERLAY_LAYERS} 个添加图层`);
                    return;
                  }
                  const layer = {
                    ...newOverlayLayer("shape", shapeLayers.length + textLayers.length),
                    shapeType: t.key,
                  };
                  setShapeLayers((prev) => [...prev, layer]);
                  setSelectedShapeId(layer.id);
                  setSelectedLayerId(null);
                }}
                className="flex h-8 items-center rounded-full bg-[var(--surface-2)] px-2.5 text-xs font-medium"
              >
                {t.label}
              </button>
            ))}
          </div>
          {selectedShapeId && shapeLayers.some((l) => l.id === selectedShapeId) && (
            <div className="mb-2.5 space-y-2">
              <p className="text-xs font-medium text-[var(--dim)]">图形填充颜色（拖动图形移动位置）</p>
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <LayerSwatches
                    label="图形层填充颜色"
                    value={shapeLayers.find((l) => l.id === selectedShapeId)?.fill ?? ""}
                    noneLabel="无填充"
                    onPick={(color) =>
                      setShapeLayers((prev) =>
                        prev.map((l) => (l.id === selectedShapeId ? { ...l, fill: color } : l)),
                      )
                    }
                  />
                </div>
                <button
                  type="button"
                  aria-label="删除这个图形层"
                  onClick={() => {
                    setShapeLayers((prev) => prev.filter((l) => l.id !== selectedShapeId));
                    setSelectedShapeId(null);
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          )}
          {!selectedLayer ? (
            <p className="text-xs text-[var(--dim)]">
              点图片任意位置加字，拖动文字或图形移动位置。保存后是独立图层，不烧进原图，导出时自动合并。
            </p>
          ) : (
            <>
              <div className="flex items-start gap-1.5">
                <textarea
                  aria-label="图片文字内容"
                  rows={2}
                  value={selectedLayer.text}
                  placeholder="输入文字，支持换行"
                  onChange={(e) =>
                    patchLayer(selectedLayer.id, { text: e.target.value })
                  }
                  className="min-w-0 flex-1 resize-none rounded-xl border border-transparent bg-[var(--surface-2)] px-3 py-2 text-sm outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)] focus:bg-[var(--surface)]"
                />
                <button
                  type="button"
                  aria-label="删除这段文字"
                  onClick={() => {
                    setTextLayers((prev) =>
                      prev.filter((l) => l.id !== selectedLayer.id),
                    );
                    setSelectedLayerId(null);
                  }}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--danger)] hover:bg-[var(--surface-2)]"
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {IMAGE_TEXT_PRESETS.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    aria-label={`套用${preset.label}预设`}
                    onClick={() =>
                      patchLayer(selectedLayer.id, { ...preset.style })
                    }
                    className="rounded-full bg-[var(--surface-2)] px-3.5 py-1.5 text-[13px] font-medium"
                  >
                    {preset.label}
                  </button>
                ))}
                <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-[var(--border)]" />
                <button
                  type="button"
                  aria-label={selectedLayer.bold ? "取消加粗" : "加粗"}
                  aria-pressed={selectedLayer.bold}
                  onClick={() =>
                    patchLayer(selectedLayer.id, {
                      bold: !selectedLayer.bold,
                    })
                  }
                  className={`flex h-9 w-9 items-center justify-center rounded-full ${
                    selectedLayer.bold
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "bg-[var(--surface-2)]"
                  }`}
                >
                  <Bold size={16} />
                </button>
                <button
                  type="button"
                  aria-label={selectedLayer.stroke ? "关闭描边" : "开启描边"}
                  aria-pressed={selectedLayer.stroke}
                  onClick={() =>
                    patchLayer(selectedLayer.id, {
                      stroke: !selectedLayer.stroke,
                    })
                  }
                  className={`rounded-full px-3.5 py-2 text-[13px] font-medium ${
                    selectedLayer.stroke
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "bg-[var(--surface-2)]"
                  }`}
                >
                  描边
                </button>
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                  大小
                </span>
                <input
                  type="range"
                  aria-label="文字大小"
                  min={0.02}
                  max={0.18}
                  step={0.002}
                  value={selectedLayer.size}
                  onChange={(e) =>
                    patchLayer(selectedLayer.id, {
                      size: Number(e.target.value),
                    })
                  }
                  className="min-w-0 flex-1"
                />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="文字字体">
                {FONT_PRESETS.map((f) => (
                  <button key={f.key} type="button" aria-label={`字体：${f.label}`} aria-pressed={(selectedLayer.font ?? "sans") === f.key}
                    onClick={() => patchLayer(selectedLayer.id, { font: f.key })}
                    className={`rounded-full px-3 py-1.5 text-[13px] font-medium ${(selectedLayer.font ?? "sans") === f.key ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)]"}`}
                    style={{ fontFamily: f.family }}>{f.label}</button>
                ))}
              </div>
              <div className="mt-2.5 flex items-center gap-2">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">弯曲</span>
                <input type="range" aria-label="文字弯曲程度" min={-100} max={100} step={5} value={selectedLayer.curve ?? 0}
                  onChange={(e) => patchLayer(selectedLayer.id, { curve: Number(e.target.value) })} className="min-w-0 flex-1" />
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                  颜色
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  {TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`文字颜色 ${hex}`}
                      aria-pressed={selectedLayer.color === hex}
                      onClick={() =>
                        patchLayer(selectedLayer.id, { color: hex })
                      }
                      className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                      style={{
                        background: hex,
                        borderColor:
                          selectedLayer.color === hex
                            ? "var(--text)"
                            : "var(--border)",
                      }}
                    />
                  ))}
                  <label
                    className="relative flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[var(--border)] text-[11px] text-white"
                    title="自定义文字颜色"
                    style={{
                      background:
                        "conic-gradient(#ef4444,#f59e0b,#6d9c2e,#1a9e8f,#2f8fc4,#8a6fd6,#ec4899,#ef4444)",
                    }}
                  >
                    +
                    <input
                      type="color"
                      aria-label="自定义文字颜色"
                      className="absolute inset-0 cursor-pointer opacity-0"
                      value={selectedLayer.color}
                      onChange={(e) =>
                        patchLayer(selectedLayer.id, {
                          color: e.target.value,
                        })
                      }
                    />
                  </label>
                </div>
              </div>
              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="w-10 shrink-0 text-xs font-medium text-[var(--dim)]">
                  背景
                </span>
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="无背景"
                    aria-pressed={!selectedLayer.bg}
                    onClick={() =>
                      patchLayer(selectedLayer.id, { bg: "" })
                    }
                    className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                    style={{
                      background:
                        "linear-gradient(to top right, transparent 46%, #ef4444 46%, #ef4444 54%, transparent 54%)",
                      borderColor: !selectedLayer.bg
                        ? "var(--text)"
                        : "var(--border)",
                    }}
                  />
                  {TEXT_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      aria-label={`背景色 ${hex}`}
                      aria-pressed={selectedLayer.bg === hex}
                      onClick={() =>
                        patchLayer(selectedLayer.id, { bg: hex })
                      }
                      className="color-swatch box-border h-7 w-7 min-h-0 shrink-0 rounded-full border-2 p-0"
                      style={{
                        background: hex,
                        borderColor:
                          selectedLayer.bg === hex
                            ? "var(--text)"
                            : "var(--border)",
                      }}
                    />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}
      </>
  );
}
