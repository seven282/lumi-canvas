import { memo } from "react";
import { chromePropsEqual } from "../../lib/memo-chrome";
import type { BuiltinLayerState, OverlayLayer } from "../../lib/card-layers";
import { AssetList, LibraryPanel, type CardSearchNav } from "../panels/AssetPanels";
import { GenerationHistoryPanel } from "../panels/GenerationHistoryPanel";
import { LayersPanel } from "../panels/LayersPanel";
import { SubjectPanel } from "../panels/SubjectPanel";
import type { CanvasEdge, CanvasNode, StringMap } from "../../lib/types";
import type { AddNodeFn, SetBoolState, SetIdState, NodeFn, Setter } from "../../lib/app-shared";

export const AssetColumn = memo(function AssetColumn(props: {
  edges: CanvasEdge[];
  activeBoardId: number | null;
  activeLayerId: string | null;
  addNode: AddNodeFn;
  addOverlayLayer: (node: CanvasNode, type: "text" | "shape") => void;
  assetsPresence: { mounted: boolean; leaving: boolean; };
  assetsTab: "list" | "library" | "subjects" | "history";
  cardSearchNav: CardSearchNav | null;
  deleteOverlayLayer: (node: CanvasNode, layerId: string) => void;
  duplicateOverlayLayer: (node: CanvasNode, layerId: string) => void;
  focusNode: NodeFn;
  insertFromLibrary: (sourceNodeId: number, at?: { x: number; y: number; } | undefined) => Promise<void>;
  insertSubjectAndLink: (sourceNodeId: number) => Promise<void>;
  applySubjectAsset: (assetId: number) => Promise<void>;
  layerOrder: () => CanvasNode[];
  moveLayer: (node: CanvasNode, mode: "top" | "up" | "down" | "bottom") => void;
  nodes: CanvasNode[];
  openImageEditor: (id: number, tab?: "text" | "crop" | "upscale" | "annotate") => void;
  openPngExport: (id: number, mode?: "transparent" | "original") => void;
  patchBuiltinLayer: (node: CanvasNode, layerId: string, patch: BuiltinLayerState) => void;
  patchOverlayLayer: (node: CanvasNode, layerId: string, patch: Partial<OverlayLayer>) => void;
  pickImageFor: (nodeId: number | null) => void;
  readOnly: boolean;
  reorderCardLayers: (node: CanvasNode, topFirstIds: string[]) => void;
  reorderLayersTopFirst: (topFirst: CanvasNode[]) => void;
  saveCardLayerData: (node: CanvasNode, dataPatch: StringMap, extra?: { title?: string | undefined; color?: string | undefined; } | undefined) => void;
  selected: CanvasNode | null;
  selectedId: number | null;
  selectedIds: number[];
  setActiveLayerId: Setter<string | null>;
  setAssetsTab: Setter<"list" | "library" | "subjects" | "history">;
  setCardSearchNav: Setter<CardSearchNav | null>;
  setPreviewId: SetIdState;
  setShowAssets: SetBoolState;
  setShowLayers: SetBoolState;
  showLayers: boolean;
  stepCardSearch: (delta: number) => void;
  toggleFavorite: (targets: CanvasNode[]) => void;
  toggleHidden: NodeFn;
  toggleLayerLock: NodeFn;
}) {
  const {
    edges, activeBoardId, activeLayerId, addNode, addOverlayLayer, assetsPresence, assetsTab,
    cardSearchNav, deleteOverlayLayer, duplicateOverlayLayer, focusNode, insertFromLibrary, insertSubjectAndLink, applySubjectAsset,
    layerOrder, moveLayer, nodes, openImageEditor, openPngExport, patchBuiltinLayer,
    patchOverlayLayer, pickImageFor, readOnly, reorderCardLayers, reorderLayersTopFirst, saveCardLayerData,
    selected, selectedId, selectedIds, setActiveLayerId, setAssetsTab, setCardSearchNav,
    setPreviewId, setShowAssets, setShowLayers, showLayers, stepCardSearch, toggleFavorite,
    toggleHidden, toggleLayerLock,
  } = props;
  return (
    <>
      {/* Asset column (Jimeng 资产管理): a separate docked column
          left of the canvas — never floating over it. Opening it
          shrinks the canvas area; closing returns full width.
          On phones it takes the whole screen and tapping a card
          closes it before flying there. */}
      {showLayers && (
        <LayersPanel
          nodes={[...layerOrder()].reverse()}
          selectedId={selectedId}
          card={selectedIds.length <= 1 ? selected : null}
          activeLayerId={activeLayerId}
          onActiveLayer={setActiveLayerId}
          onPatchBuiltin={patchBuiltinLayer}
          onPatchOverlay={patchOverlayLayer}
          onAddOverlay={addOverlayLayer}
          onDeleteOverlay={deleteOverlayLayer}
          onDuplicateOverlay={duplicateOverlayLayer}
          onReorderCardLayers={reorderCardLayers}
          onSaveCardText={(node, dataPatch, title) =>
            saveCardLayerData(node, dataPatch, title != null ? { title } : undefined)
          }
          onPickImage={(node) => pickImageFor(node.id)}
          onCutout={(node) => openPngExport(node.id, "transparent")}
          onEditImageText={(node) => openImageEditor(node.id, "text")}
          readOnly={readOnly}
          onSelect={(n) => {
            if (window.innerWidth < 640) {
              setShowLayers(false);
              window.setTimeout(() => focusNode(n), 230);
            } else focusNode(n);
          }}
          onToggleHidden={(n) => toggleHidden(n)}
          onToggleLock={(n) => toggleLayerLock(n)}
          onReorder={(topFirst) => reorderLayersTopFirst(topFirst)}
          onMove={(n, dir) => moveLayer(n, dir === -1 ? "up" : "down")}
          onClose={() => setShowLayers(false)}
        />
      )}
      {assetsPresence.mounted &&
        (assetsTab === "history" ? (
          <GenerationHistoryPanel
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            boardId={activeBoardId}
            nodes={nodes}
            readOnly={readOnly}
            onFocus={(n) => {
              if (window.innerWidth < 640) {
                setShowAssets(false);
                window.setTimeout(() => focusNode(n), 230);
              } else focusNode(n);
            }}
            onClose={() => setShowAssets(false)}
          />
        ) : assetsTab === "subjects" ? (
          <SubjectPanel
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            readOnly={readOnly}
            selectedShotTitle={
              selected?.kind === "shot" ? selected.title || "未命名镜头" : null
            }
            onInsert={(id) => void insertFromLibrary(id)}
            onInsertAndLink={(id) => void insertSubjectAndLink(id)}
            onApplyAsset={(id) => void applySubjectAsset(id)}
            onCreateSubject={() => {
              if (window.innerWidth < 640) setShowAssets(false);
              if (!readOnly) addNode("subject");
            }}
            onClose={() => setShowAssets(false)}
          />
        ) : assetsTab === "list" ? (
          <AssetList
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            nodes={nodes}
            edges={edges}
            boardId={activeBoardId}
            searchNav={cardSearchNav}
            onSearchNavChange={setCardSearchNav}
            onSearchNavStep={stepCardSearch}
            onFocus={(n) => {
              if (window.innerWidth < 640) {
                setShowAssets(false);
                window.setTimeout(() => focusNode(n), 230);
              } else {
                focusNode(n);
              }
            }}
            onClose={() => setShowAssets(false)}
            onPreview={(n) => {
              if (window.innerWidth < 640) setShowAssets(false);
              setPreviewId(n.id);
            }}
            onToggleFavorite={(n) => toggleFavorite([n])}
            onToggleHidden={(n) => toggleHidden(n)}
            readOnly={readOnly}
            onCreateCharacter={() => {
              setShowAssets(false);
              if (!readOnly) addNode("character");
            }}
          />
        ) : (
          <LibraryPanel
            leaving={assetsPresence.leaving}
            tab={assetsTab}
            onTabChange={setAssetsTab}
            activeBoardId={activeBoardId}
            readOnly={readOnly}
            onInsert={(id) => {
              if (window.innerWidth < 640) {
                setShowAssets(false);
                window.setTimeout(() => void insertFromLibrary(id), 230);
              } else {
                void insertFromLibrary(id);
              }
            }}
            onClose={() => setShowAssets(false)}
          />
        ))}
    </>
  );
}, chromePropsEqual);
