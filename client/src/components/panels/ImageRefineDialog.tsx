// 图片精修 (v1.4.2, batch 1 of the approved plan): one dialog,
// four tools for a card that already has a picture — 提示词反推
// (vision reverse-engineers a reusable prompt), 宫格切分 (slice an
// expression sheet / storyboard into cards), 三视图预设 (one-click
// presets over the existing multi-angle generation), 拆图层
// (subject/background layers via the existing cutout engine).
// Entry: card top bar → 更多 → 图片精修. Results land as new
// cards beside the source; source overwritten only on 写回提示词.
import { api } from "../../api";
import { copyText as copyTextCompat } from "../../lib/app-shared";
import { CUTOUT_DEFAULTS } from "../../lib/cutout";
import { GRID_PRESETS, VIEW_PRESETS, cleanReversePrompt, gridTiles,
  splitLayerPixels, tileCardPositions, type ReversePromptResult } from "../../lib/image-refine";
import { canvasToUpload, computeCutout, loadImageElement,
  referencePayloadFor } from "../../lib/image-tools";
import { isLocked } from "../../lib/node-utils";
import { type CanvasNode } from "../../lib/types";
import { applyNodeEdgePatch, type PatchBoard } from "../../lib/board-patch";
import { Button, DialogHeader, DialogPanel, DialogShell, Segmented, Spinner, Textarea, RowButton, ToggleChip } from "../ui";
import { Copy, Grid2x2, Layers, Rotate3d, ScanSearch, Wand2 } from "lucide-react";
import { useState } from "react";

type RefineTab = "reverse" | "grid" | "views" | "layers";

const TABS: { key: RefineTab; label: string; icon: typeof ScanSearch }[] = [
  { key: "reverse", label: "提示词反推", icon: ScanSearch },
  { key: "grid", label: "宫格切分", icon: Grid2x2 },
  { key: "views", label: "三视图预设", icon: Rotate3d },
  { key: "layers", label: "拆图层", icon: Layers },
];

async function loadSourceImage(node: CanvasNode): Promise<HTMLImageElement> {
  const res = await fetch(node.imageUrl ?? "");
  if (!res.ok) throw new Error("图片读取失败，确认这张卡的图片能打开");
  const url = URL.createObjectURL(await res.blob());
  try {
    return await loadImageElement(url);
  } finally {
    // The decoded bitmap stays usable after revoke in browsers.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

export function ImageRefineDialog(props: {
  node: CanvasNode;
  onClose: () => void;
  showNotice: (t: string) => void;
  invalidate: (reason: string) => void;
  patchBoard: PatchBoard;
  onSelectNode: (id: number) => void;
  onRunViews: (angleKeys: string[]) => void;
}) {
  const { node } = props;
  const [tab, setTab] = useState<RefineTab>("reverse");
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<ReversePromptResult | null>(null);
  const [gridKey, setGridKey] = useState("3x3");
  const [inset, setInset] = useState(1);
  const grid = GRID_PRESETS.find((g) => g.key === gridKey) ?? GRID_PRESETS[1]!;
  const locked = isLocked(node);
  const title = node.title || "图片";

  const placeCard = async (
    cardTitle: string,
    pos: { x: number; y: number },
    data: Record<string, string>,
    canvas: HTMLCanvasElement | null,
    edgeLabel: string,
  ): Promise<{ id: number; linked: boolean }> => {
    const { node: created } = await api.createNode({
      boardId: node.boardId,
      kind: canvas ? "image" : "prompt",
      title: cardTitle.slice(0, 80),
      x: pos.x,
      y: pos.y,
      w: 264,
      h: 330,
      color: "violet",
      data,
    });
    let uploaded: Awaited<ReturnType<typeof api.uploadImage>> | null = null;
    if (canvas) {
      uploaded = await api.uploadImage({ nodeId: created.id, ...(await canvasToUpload(canvas)) });
    }
    // Link failure is partial success: callers say so in their
    // closing notice instead of implying the card is wired in.
    const link = await api
      .createEdge({ boardId: node.boardId, fromId: node.id, toId: created.id, label: edgeLabel })
      .catch(() => null);
    // Land the card locally (151); callers no longer refetch.
    if (!props.patchBoard(
      (old) => applyNodeEdgePatch(old, {
        nodes: [created],
        edges: link ? [link.edge] : [],
        nodePatches: uploaded
          ? new Map([[created.id, {
              imageUrl: uploaded.imageUrl, thumbUrl: uploaded.thumbUrl,
              imageBlobKey: uploaded.imageBlobKey,
              thumbBlobKey: uploaded.thumbBlobKey,
              updatedAt: uploaded.updatedAt,
            }]])
          : undefined,
      }),
      1 + (uploaded ? 1 : 0) + (link?.created ? 1 : 0),
    )) props.invalidate("no-cache-fallback");
    return { id: created.id, linked: link != null };
  };

  const runReverse = async () => {
    if (busy) return;
    setBusy("reverse");
    try {
      const image = await referencePayloadFor(node);
      if (!image) throw new Error("图片读取失败，确认这张卡的图片能打开");
      const r = await api.reversePrompt({
        nodeId: node.id,
        image: { ...image, annotations: "" },
      });
      setResult(cleanReversePrompt(r));
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "提示词反推失败，请再试一次");
    } finally {
      setBusy(null);
    }
  };

  const savePromptCard = async () => {
    if (!result || busy) return;
    setBusy("save-prompt");
    try {
      const { id, linked } = await placeCard(
        `${title} · 反推提示词`,
        { x: Math.round(node.x + node.w + 64), y: Math.round(node.y) },
        {
          prompt: result.promptEn,
          negative: result.negative,
          note: result.promptZh,
          category: "反推提示词",
        },
        null,
        "反推自",
      );
      props.onSelectNode(id);
      props.showNotice(linked ? "已存为提示词卡" : "已存为提示词卡，但连线没连上，可手动连");
      props.onClose();
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "存提示词卡失败，请再试一次");
    } finally {
      setBusy(null);
    }
  };

  const writeBackPrompt = async () => {
    if (!result || busy || locked) return;
    setBusy("write-back");
    try {
      const data = { ...node.data, prompt: result.promptEn, negative: result.negative };
      const { updatedAt } = await api.updateNode({ id: node.id, data });
      if (!props.patchBoard(
        (old) => applyNodeEdgePatch(old, {
          nodePatches: new Map([[node.id, { data, updatedAt }]]),
        }),
        1,
      )) props.invalidate("no-cache-fallback");
      props.showNotice("已写回本卡");
      props.onClose();
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "写回失败，请再试一次");
    } finally {
      setBusy(null);
    }
  };

  const runGrid = async () => {
    if (busy) return;
    setBusy("grid");
    let done = 0;
    try {
      const img = await loadSourceImage(node);
      const scale = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const tiles = gridTiles(w, h, grid.cols, grid.rows, inset);
      const positions = tileCardPositions(node, grid.cols, tiles.length);
      let firstId: number | null = null;
      let linkFailed = 0;
      for (const [i, tile] of tiles.entries()) {
        const canvas = document.createElement("canvas");
        canvas.width = tile.w;
        canvas.height = tile.h;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("这个浏览器不支持画布切分");
        ctx.drawImage(img, tile.x / scale, tile.y / scale, tile.w / scale, tile.h / scale, 0, 0, tile.w, tile.h);
        const { id, linked } = await placeCard(
          `${title} · ${tile.row + 1}-${tile.col + 1}`,
          positions[i] ?? { x: node.x + node.w + 64, y: node.y },
          { caption: `由「${title}」${grid.label}切分（第 ${tile.row + 1} 行第 ${tile.col + 1} 列）`, category: "宫格切分" },
          canvas,
          "切分自",
        );
        firstId ??= id;
        if (!linked) linkFailed += 1;
        done += 1;
        setBusy(`grid-${done}/${tiles.length}`);
      }
      if (firstId != null) props.onSelectNode(firstId);
      props.showNotice(
        linkFailed > 0
          ? `宫格切分完成：${done} 张卡已按原位排在原图右侧，${linkFailed} 条连线没连上，可手动连`
          : `宫格切分完成：${done} 张卡已按原位排在原图右侧`,
      );
      props.onClose();
    } catch (e) {
      // Tiles that landed already patched themselves in (151).
      props.showNotice(
        done > 0
          ? `宫格切分中途失败，已落 ${done} 张卡；${e instanceof Error ? e.message : "请再试一次"}`
          : e instanceof Error
            ? e.message
            : "宫格切分失败，请再试一次",
      );
    } finally {
      setBusy(null);
    }
  };

  const runLayers = async () => {
    if (busy) return;
    setBusy("layers");
    try {
      const img = await loadSourceImage(node);
      // 1400px cap: full-size PNG layers can exceed the upload
      // limit on photo-like art; layer cards stay crisp at 1400.
      const cutout = computeCutout(img, CUTOUT_DEFAULTS, 1400);
      const { subject, background } = splitLayerPixels(cutout.rgba, cutout.alpha, cutout.bg);
      const toCanvas = (pixels: Uint8ClampedArray) => {
        const canvas = document.createElement("canvas");
        canvas.width = cutout.width;
        canvas.height = cutout.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("这个浏览器不支持画布处理");
        const imageData = ctx.createImageData(cutout.width, cutout.height);
        imageData.data.set(pixels);
        ctx.putImageData(imageData, 0, 0);
        return canvas;
      };
      const baseX = Math.round(node.x + node.w + 64);
      const bg = await placeCard(
        `${title} · 背景层`,
        { x: baseX, y: Math.round(node.y) },
        { caption: `由「${title}」拆图层得到：背景层（主体处以底色补齐）`, category: "拆图层" },
        toCanvas(background),
        "拆图层自",
      );
      const subjectCard = await placeCard(
        `${title} · 主体层`,
        { x: baseX + 292, y: Math.round(node.y) },
        { caption: `由「${title}」拆图层得到：主体层（透明背景）`, category: "拆图层" },
        toCanvas(subject),
        "拆图层自",
      );
      props.onSelectNode(subjectCard.id);
      const linkNote = bg.linked && subjectCard.linked ? "" : "，但连线没连上，可手动连";
      props.showNotice(
        (cutout.alreadyTransparent
          ? "拆图层完成：主体层透明、背景层为底色补齐版，两层叠回可还原"
          : "拆图层完成：背景层 + 透明主体层已落到原图右侧") + linkNote,
      );
      props.onClose();
    } catch (e) {
      props.showNotice(e instanceof Error ? e.message : "拆图层失败，请再试一次");
    } finally {
      setBusy(null);
    }
  };

  const copyText = async (text: string, label: string) => {
    const ok = await copyTextCompat(text);
    props.showNotice(
      ok ? `${label}已复制` : "复制失败，长按或选中文字手动复制",
    );
  };

  return (
    <DialogShell onClose={props.onClose}>
      <DialogPanel label={`图片精修：${title}`} size="lg" scroll maxHeight="92%">
        <DialogHeader
          title="图片精修"
          subtitle={`${title} · 反推 / 切分 / 三视图 / 拆图层，结果都落新卡不覆盖原图`}
          onClose={props.onClose}
          closeLabel="关闭图片精修"
        />
        <div className="mt-3 flex gap-1.5" role="tablist" aria-label="图片精修工具">
          {TABS.map(({ key, label, icon: Icon }) => (
            <ToggleChip
              key={key}
              role="tab"
              aria-selected={tab === key}
              aria-label={label}
              onClick={() => setTab(key)}
              active={tab === key} size="xs" className="flex-1 justify-center gap-1 px-1 py-2 whitespace-nowrap text-xs text-label"
            >
              <Icon size={15} /> {label}
            </ToggleChip>
          ))}
        </div>

        {tab === "reverse" && (
          <div className="mt-4">
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              AI 看图反推出可复现同款画面的提示词：英文提示词、中文说明、负面词和风格标签，可改再存。
            </p>
            {!result ? (
              <Button variant="primary" className="mt-3 w-full"
                aria-label="开始提示词反推"
                disabled={busy != null}
                onClick={() => void runReverse()}
              >
                {busy === "reverse" ? <Spinner size={15} /> : <Wand2 size={15} />}
                {busy === "reverse" ? "正在看图反推…" : "反推这张图的提示词"}
              </Button>
            ) : (
              <div className="mt-3 space-y-3">
                <label className="block text-xs font-medium text-[var(--dim)]">
                  英文提示词
                  <Textarea
                    aria-label="反推的英文提示词"
                    value={result.promptEn}
                    rows={4}
                    onChange={(e) => setResult({ ...result, promptEn: e.target.value })}
                    className="mt-1 w-full"
                  />
                </label>
                <label className="block text-xs font-medium text-[var(--dim)]">
                  中文说明
                  <Textarea
                    aria-label="反推的中文说明"
                    value={result.promptZh}
                    rows={2}
                    onChange={(e) => setResult({ ...result, promptZh: e.target.value })}
                    className="mt-1 w-full"
                  />
                </label>
                <label className="block text-xs font-medium text-[var(--dim)]">
                  负面提示词
                  <Textarea
                    aria-label="反推的负面提示词"
                    value={result.negative}
                    rows={2}
                    onChange={(e) => setResult({ ...result, negative: e.target.value })}
                    className="mt-1 w-full"
                  />
                </label>
                {result.styleTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" aria-label="风格标签">
                    {result.styleTags.map((tag) => (
                      <span key={tag} className="rounded-full bg-[var(--surface-2)] px-2 py-1 text-xs">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" size="sm" className="gap-1"  aria-label="复制英文提示词" onClick={() => void copyText(result.promptEn, "英文提示词")} >
                    <Copy size={15} /> 复制英文
                  </Button>
                  <Button variant="primary" size="sm"  aria-label="存为提示词卡" disabled={busy != null} onClick={() => void savePromptCard()} >
                    存为提示词卡
                  </Button>
                  <Button variant="ghost" size="sm"  aria-label="写回本卡提示词" disabled={busy != null || locked} title={locked ? "已锁定，先解锁" : undefined} onClick={() => void writeBackPrompt()} >
                    写回本卡{locked ? "（已锁定）" : ""}
                  </Button>
                  <Button variant="ghost" size="sm"  aria-label="重新反推" disabled={busy != null} onClick={() => void runReverse()} >
                    重新反推
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "grid" && (
          <div className="mt-4">
            <div className="flex justify-center overflow-hidden rounded-card bg-[var(--surface-2)]">
              <div className="relative">
              {node.imageUrl && (
                <img src={node.thumbUrl ?? node.imageUrl} alt={`${title}宫格切分预览`} className="block max-h-64 w-auto max-w-full" draggable={false} loading="lazy" decoding="async" />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid"
                style={{
                  gridTemplateColumns: `repeat(${grid.cols}, 1fr)`,
                  gridTemplateRows: `repeat(${grid.rows}, 1fr)`,
                }}
              >
                {Array.from({ length: grid.cols * grid.rows }, (_, i) => (
                  <div key={i} className="border border-[var(--solid-border-strong)] shadow-inset-line" />
                ))}
              </div>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-1.5" role="group" aria-label="选择宫格规格">
              {GRID_PRESETS.map((preset) => (
                <ToggleChip
                  key={preset.key}
                  aria-label={`宫格规格${preset.label}`}
                  aria-pressed={gridKey === preset.key}
                  onClick={() => setGridKey(preset.key)}
                  active={gridKey === preset.key} size="md" className="px-2 py-2 text-label"
                >
                  {preset.label}
                </ToggleChip>
              ))}
            </div>
            <Segmented
              label="裁掉格线边距"
              value={inset}
              options={[0, 1, 2, 4].map((v) => ({ value: v, label: v === 0 ? "不裁" : `${v}%` }))}
              onChange={setInset}
            />
            <p className="mt-2 text-xs leading-relaxed text-[var(--dim)]">
              表情集、分镜拼图、设定页切成一张张卡，按原位排在原图右侧并连回原图；边距裁剪可去掉格线和留白。
            </p>
            <Button variant="primary" className="mt-3 w-full"
              aria-label={`按${grid.label}切分并落卡`}
              disabled={busy != null}
              onClick={() => void runGrid()}
            >
              {busy?.startsWith("grid") ? <Spinner size={15} /> : <Grid2x2 size={15} />}
              {busy?.startsWith("grid") ? `切分落卡中 ${busy.slice(5)}…` : `切成 ${grid.cols * grid.rows} 张卡`}
            </Button>
          </div>
        )}

        {tab === "views" && (
          <div className="mt-4 space-y-2">
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              一键预设走多角度生成（参考图转文字描述，不能锁脸），每个角度一张卡，自动填进资产槽。
            </p>
            {VIEW_PRESETS.map((preset) => (
              <RowButton
                key={preset.key}
                aria-label={`生成${preset.label}`}
                onClick={() => {
                  props.onClose();
                  props.onRunViews(preset.angleKeys);
                }}
                variant="surface" size="lg" className="w-full rounded-card gap-3 px-4 py-3"
              >
                <Rotate3d size={17} className="shrink-0 text-[var(--accent)]" />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{preset.label}</span>
                  <span className="block truncate text-xs text-[var(--dim)]" title={preset.desc}>{preset.desc}</span>
                </span>
              </RowButton>
            ))}
          </div>
        )}

        {tab === "layers" && (
          <div className="mt-4">
            <p className="text-xs leading-relaxed text-[var(--dim)]">
              用精细抠图引擎把图拆成两层：透明背景的「主体层」和主体处以底色补齐的「背景层」，两张卡叠回可还原原图，方便单独换背景或挪主体。纯色/浅色背景效果最好。
            </p>
            <Button variant="primary" className="mt-3 w-full"
              aria-label="拆成主体层和背景层并落卡"
              disabled={busy != null}
              onClick={() => void runLayers()}
            >
              {busy === "layers" ? <Spinner size={15} /> : <Layers size={15} />}
              {busy === "layers" ? "正在拆图层…" : "拆成主体层 + 背景层"}
            </Button>
          </div>
        )}
      </DialogPanel>
    </DialogShell>
  );
}
