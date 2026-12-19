// Component engineering (v1.0.0): extracted verbatim from App.tsx
// — see docs/COMPONENTS.md. Behaviour unchanged.
import { type ShapeStyle, type CardLayer } from "../../../lib/core";

import { type TextStyle } from "../../../lib/text-style";

import { type NodeCardProps } from "../NodeCard";

import { type CSSProperties, type RefObject, type ReactNode, type Dispatch, type SetStateAction } from "react";
import { GenericCardBody } from "./GenericCardBody";
import { UiCardBody } from "./UiCardBody";
import { TextCardBody } from "./TextCardBody";
import { LottieCardBody } from "./LottieCardBody";
import { AudioCardBody } from "./AudioCardBody";
import { ShapeCardBody } from "./ShapeCardBody";
import { type FieldDef, type CanvasNode } from "../../../lib/types";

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
  lottiePlaying: boolean;
  meta: { label: string; icon: ReactNode; w: number; h: number; color: string; defaultTitle: string; defaultData?: Record<string, string> | undefined; fields: FieldDef[]; };
  node: CanvasNode;
  props: NodeCardProps;
  setAudioDur: Dispatch<SetStateAction<number>>;
  setAudioPlaying: Dispatch<SetStateAction<boolean>>;
  setAudioTime: Dispatch<SetStateAction<number>>;
  setLottiePlaying: Dispatch<SetStateAction<boolean>>;
  setTextDraft: Dispatch<SetStateAction<string>>;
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
    lines, lottiePlaying, meta, node, props, setAudioDur,
    setAudioPlaying, setAudioTime, setLottiePlaying, setTextDraft, shapeStyle, strokeLayer,
    tags, textDraft, textStyle, zOf,
  } = input;
  return (
    <>
        {isShape ? (
          <ShapeCardBody layerMap={layerMap} node={node} shapeStyle={shapeStyle} strokeLayer={strokeLayer} zOf={zOf} />
        ) : isAudio ? (
          <AudioCardBody
            audioDur={audioDur} audioPlaying={audioPlaying} audioRef={audioRef} audioTime={audioTime} favorite={favorite}
            layerLocked={layerLocked} layerVis={layerVis} node={node} setAudioDur={setAudioDur} setAudioPlaying={setAudioPlaying}
            setAudioTime={setAudioTime}
          />
        ) : isLottie ? (
          <LottieCardBody
            favorite={favorite} layerLocked={layerLocked} layerVis={layerVis} lottiePlaying={lottiePlaying} node={node}
            setLottiePlaying={setLottiePlaying}
          />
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
