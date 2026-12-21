import type { ShapeStyle, CardLayer } from "../../../lib/card-layers";

import type { TextStyle } from "../../../lib/text-style";

import type { NodeCardProps } from "./NodeCardProps";

import type { CSSProperties, RefObject, ReactNode } from "react";
import { GenericCardBody } from "./GenericCardBody";
import { UiCardBody } from "./UiCardBody";
import { TextCardBody } from "./TextCardBody";
import { LottieCardBody } from "./LottieCardBody";
import { AudioCardBody } from "./AudioCardBody";
import { ShapeCardBody } from "./ShapeCardBody";
import { EditorCardBody } from "./EditorCardBody";
import { ScriptCardBody } from "./ScriptCardBody";
import { isScriptNode } from "../../../lib/script";
import { isEditorNode } from "../../../lib/studio";
import type { FieldDef, CanvasNode, StringMap } from "../../../lib/types";
import type { Setter } from "../../../lib/app-shared";

export interface CardBodyProps {
  animWrapRef: RefObject<HTMLDivElement | null>;
  audioDur: number;
  audioPlaying: boolean;
  audioRef: RefObject<HTMLAudioElement | null>;
  audioTime: number;
  cardAnimLabel: string | null;
  favorite: boolean;
  hasImage: boolean;
  hasMeta: boolean;
  isAudio: boolean;
  isFrame: boolean;
  isLottie: boolean;
  isShape: boolean;
  isText: boolean;
  isUi: boolean;
  layerLocked: boolean;
  layerMap: Map<string, CardLayer>;
  layerVis: (id: string) => CSSProperties;
  lines: string[];
  meta: { label: string; icon: ReactNode; w: number; h: number; color: string; defaultTitle: string; defaultData?: StringMap | undefined; fields: FieldDef[]; };
  node: CanvasNode;
  props: NodeCardProps;
  setAudioDur: Setter<number>;
  setAudioPlaying: Setter<boolean>;
  setAudioTime: Setter<number>;
  setTextDraft: Setter<string>;
  shapeStyle: ShapeStyle;
  strokeLayer: CardLayer | undefined;
  tags: string[];
  textDraft: string;
  textStyle: TextStyle;
  zOf: (id: string) => number;
}

export function CardBody(input: CardBodyProps) {
  const {
    animWrapRef, audioDur, audioPlaying, audioRef, audioTime, cardAnimLabel,
    favorite, hasImage, hasMeta, isAudio, isFrame, isLottie,
    isShape, isText, isUi, layerLocked, layerMap, layerVis,
    lines, meta, node, props, setAudioDur,
    setAudioPlaying, setAudioTime, setTextDraft, shapeStyle, strokeLayer,
    tags, textDraft, textStyle, zOf,
  } = input;
  return (
    <>
        {isEditorNode(node) ? (
          <EditorCardBody node={node} shots={props.studioShots} nodes={props.studioNodes} readOnly={props.readOnly}
            onSelectShot={props.onSelectShot}
            onAction={(a, shot, range) => props.onStudioAction(a, node, shot, range)} />
        ) : isScriptNode(node) ? (
          <ScriptCardBody node={node} shots={props.studioShots}
            onStudioAction={(a, n) => props.onStudioAction(a, n)} />
        ) : isShape ? (
          <ShapeCardBody layerMap={layerMap} node={node} shapeStyle={shapeStyle} strokeLayer={strokeLayer} zOf={zOf} />
        ) : isAudio ? (
          <AudioCardBody
            audioDur={audioDur} audioPlaying={audioPlaying} audioRef={audioRef} audioTime={audioTime} favorite={favorite}
            layerLocked={layerLocked} layerVis={layerVis} node={node} setAudioDur={setAudioDur} setAudioPlaying={setAudioPlaying}
            setAudioTime={setAudioTime}
          />
        ) : isLottie ? (
          <LottieCardBody favorite={favorite} layerLocked={layerLocked} layerVis={layerVis} node={node} />
        ) : isText ? (
          <TextCardBody layerVis={layerVis} node={node} props={props} setTextDraft={setTextDraft} textDraft={textDraft} textStyle={textStyle} zOf={zOf} />
        ) : isUi ? (
          <UiCardBody layerVis={layerVis} node={node} />
        ) : (
          <GenericCardBody
            animWrapRef={animWrapRef} cardAnimLabel={cardAnimLabel} favorite={favorite} hasImage={hasImage} hasMeta={hasMeta}
            isFrame={isFrame} layerLocked={layerLocked} layerVis={layerVis} lines={lines} meta={meta}
            node={node} props={props} tags={tags}
          />
        )}
    </>
  );
}
