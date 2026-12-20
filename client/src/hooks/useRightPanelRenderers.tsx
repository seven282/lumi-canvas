// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { GeneratePanel } from "../components/panels/AiPanels";
import { AiChatComposer } from "../components/panels/AiChatComposer";
import { Inspector } from "../components/panels/Inspector";
import { referenceNodeFor, referencePayloadFor } from "../lib/image-tools";
import { frameMembers } from "../lib/node-utils";
import { measureTextHeight, textStyleOf } from "../lib/text-style";
import { type UseMutationResult } from "@tanstack/react-query";
import { type RefObject, type Dispatch, type SetStateAction } from "react";
import { type CanvasNode, type CanvasEdge } from "../lib/types";
import { type PatchBoard } from "../lib/board-patch";

export function useRightPanelRenderers(props: {
  activeBoardId: number | null;
  aiPresence: { mounted: boolean; leaving: boolean; };
  createAngleSlots: (character: CanvasNode) => Promise<Record<string, string>>;
  edges: CanvasEdge[];
  exportVideoPack: (shot: CanvasNode) => Promise<void>;
  flushInspector: () => Promise<boolean>;
  generateFromCard: UseMutationResult<{ node: CanvasNode; generationId: number; referenceUsed: boolean; edge: CanvasEdge; }, Error, { sourceNodeId: number; instruction?: string | undefined; orientation?: "square" | "landscape" | "portrait" | undefined; reference?: { dataBase64: string; mimeType: "image/png" | "image/jpeg"; title?: string | undefined; } | undefined; styleReference?: { dataBase64: string; mimeType: "image/png" | "image/jpeg"; title?: string | undefined; } | undefined; styleRefWeight?: number | undefined; titleOverride?: string | undefined; seed?: string | undefined; }, void>;
  generatePresence: { mounted: boolean; leaving: boolean; };
  generatingId: number | null;
  inspectorFocus: { nodeId: number; section: "frames" | "anim"; nonce: number; } | null;
  inspectorNode: CanvasNode | null;
  inspectorPresence: { mounted: boolean; leaving: boolean; };
  inspectorWidth: number;
  invalidateBoard: (reason: string) => void;
  patchBoard: PatchBoard;
  lastSavedUpdatedAtRef: RefObject<Map<number, string>>;
  linkedAudioOf: (shotId: number) => CanvasNode[];
  linkedCharactersOf: (shotId: number) => CanvasNode[];
  linkedPromptsOf: (shotId: number) => CanvasNode[];
  nodes: CanvasNode[];
  pickLottieFor: (nodeId: number | null) => void;
  readOnly: boolean;
  registerInspectorFlush: (fn: (() => Promise<boolean>) | null) => void;
  selected: CanvasNode | null;
  selectedIds: number[];
  selectedImageRefs: CanvasNode[];
  setInspectorWidth: (w: number) => void;
  setOpenPanel: Dispatch<SetStateAction<{ kind: "generate" | "inspector"; nodeId: number; } | null>>;
  setSelectedId: (id: number | null) => void;
  setShowAiChat: Dispatch<SetStateAction<boolean>>;
  setUiEditorId: Dispatch<SetStateAction<number | null>>;
  setVariantInstruction: Dispatch<SetStateAction<string>>;
  setVariantNodeId: Dispatch<SetStateAction<number | null>>;
  showNotice: (text: string, opts?: { kind?: "success" | "error" | "info" | undefined; actionLabel?: string | undefined; onAction?: (() => void) | undefined; } | undefined) => void;
  toggleShotLink: (shot: CanvasNode, target: CanvasNode) => Promise<void>;
  runPromptAb: (
    node: CanvasNode,
    instructionA: string,
    instructionB: string,
    orientation: "portrait" | "square" | "landscape",
  ) => Promise<void>;
  updateNode: UseMutationResult<{ ok: true; updatedAt: string; }, Error, { id: number; title?: string | undefined; x?: number | undefined; y?: number | undefined; w?: number | undefined; h?: number | undefined; z?: number | undefined; color?: string | undefined; data?: Record<string, string> | undefined; expectedUpdatedAt?: string | undefined; }, unknown>;
}) {
  const {
    activeBoardId, aiPresence, createAngleSlots, edges, exportVideoPack, flushInspector,
    generateFromCard, generatePresence, generatingId, inspectorFocus, inspectorNode, inspectorPresence,
    inspectorWidth, invalidateBoard, patchBoard, lastSavedUpdatedAtRef, linkedAudioOf, linkedCharactersOf, linkedPromptsOf,
    nodes, pickLottieFor, readOnly, registerInspectorFlush, selected, selectedIds,
    selectedImageRefs, setInspectorWidth, setOpenPanel, setSelectedId, setShowAiChat, setUiEditorId,
    setVariantInstruction, setVariantNodeId, showNotice, toggleShotLink, updateNode, runPromptAb,
  } = props;
  const renderInspector = () => {
    const node = inspectorNode;
    if (!node) return null;
    return (
        <Inspector
          key={node.id}
          leaving={inspectorPresence.leaving}
          node={node}
          linkedCharacters={
            node.kind === "shot"
              ? linkedCharactersOf(node.id)
              : []
          }
          linkedPrompts={
            node.kind === "shot"
              ? linkedPromptsOf(node.id)
              : []
          }
          linkedAudio={node.kind === "shot" ? linkedAudioOf(node.id) : []}
          onToggleShotLink={(target) => void toggleShotLink(node, target)}
          onVideoPack={() => void exportVideoPack(node)}
          onOpenUiDesign={() => setUiEditorId(node.id)}
          onPickLottie={() => pickLottieFor(node.id)}
          memberCount={
            node.kind === "frame"
              ? frameMembers(node, nodes).length
              : 0
          }
          width={inspectorWidth}
          onWidthChange={setInspectorWidth}
          registerFlush={registerInspectorFlush}
          onClose={() => setOpenPanel(null)}
          onSave={async (patch) => {
            const known = lastSavedUpdatedAtRef.current.get(node.id);
            const expectedUpdatedAt =
              known && Date.parse(known) > Date.parse(node.updatedAt)
                ? known
                : node.updatedAt;
            await updateNode.mutateAsync({
              id: node.id,
              expectedUpdatedAt,
              ...patch,
              ...(node.kind === "text"
                ? {
                    h: measureTextHeight(
                      patch.data.text ?? "",
                      node.w,
                      textStyleOf(patch.data),
                    ),
                  }
                : {}),
            });
          }}
          showNotice={showNotice}
          onSelectNode={(id) => setSelectedId(id)}
          allNodes={nodes}
          onCreateAngleSlots={() => createAngleSlots(node)}
          focusSection={
            inspectorFocus?.nodeId === node.id ? inspectorFocus : null
          }
        />
    );
  };

  // Generate panel: only after the top-bar 生成 icon is tapped.
  const renderGeneratePanel = () => {
    const node = inspectorNode;
    if (!node) return null;
    return (
      <GeneratePanel
        key={node.id}
        leaving={generatePresence.leaving}
        node={node}
        generating={generatingId === node.id}
        onClose={() => setOpenPanel(null)}
        flushBefore={flushInspector}
        invalidate={invalidateBoard}
        patchBoard={patchBoard}
        showNotice={showNotice}
        referenceNode={referenceNodeFor(node, nodes, edges)}
        styleCandidates={nodes.filter((n) => n.id !== node.id && n.kind !== "audio" && (n.imageUrl || n.thumbUrl))}
        onGenerateFromCard={(instruction, orientation, useReference, seed, styleRefNode, styleRefWeight) => {
          void (async () => {
            generateFromCard.mutate({
              sourceNodeId: node.id,
              instruction,
              orientation,
              seed: seed || undefined,
              reference: useReference
                ? await referencePayloadFor(referenceNodeFor(node, nodes, edges))
                : undefined,
              styleReference: styleRefNode
                ? await referencePayloadFor(styleRefNode)
                : undefined,
              styleRefWeight,
            });
          })();
        }}
        onOpenVariants={(instruction) => {
          setVariantInstruction(instruction);
          setVariantNodeId(node.id);
        }}
        onRunAbTest={(instructionA, instructionB, orientation) => {
          void runPromptAb(node, instructionA, instructionB, orientation);
        }}
        onSelectNode={(id) => setSelectedId(id)}
      />
    );
  };

  // 与 AI 对话 composer: opens from the capsule / card top bar and
  // senses the current selection as reference chips, live.
  const renderAiChat = () => (
    <AiChatComposer
      leaving={aiPresence.leaving}
      boardId={activeBoardId}
      refs={selectedImageRefs}
      singleNode={selectedIds.length <= 1 ? selected : null}
      nodes={nodes}
      readOnly={readOnly}
      onClose={() => setShowAiChat(false)}
      flushBefore={flushInspector}
      invalidate={invalidateBoard}
      patchBoard={patchBoard}
      showNotice={showNotice}
      onSelectNode={(id) => setSelectedId(id)}
    />
  );

  return { renderInspector, renderGeneratePanel, renderAiChat };
}
