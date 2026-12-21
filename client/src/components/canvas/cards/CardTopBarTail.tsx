// Card top-bar tail (review #420 split): text/shape menus,
// layer lock, inspector toggle and the more-menu, split from
// CardTopBar so neither file sits at the size cap.
import { DarkBarButton, DarkBarDivider } from "../../ui/Button";
import { ICON_SIZE } from "../../../lib/tokens";
import { Lock, LockOpen, SlidersHorizontal, MoreHorizontal } from "lucide-react";
import { ShapeCardMenu } from "./ShapeCardMenu";
import { TextCardMenu } from "./TextCardMenu";
import { MoreCardMenu } from "./MoreCardMenu";
import type { CardTopBarProps } from "./CardTopBarProps";

export function CardTopBarTail(input: CardTopBarProps) {
  const { barFlipped, confirmDelete, confirmDeleteGroup, copyInBar, favorite, hasImage,
    isAdapterKind, isAudio, isFrame, isLottie, isShape, isText, layerLocked, lockedCard,
    menuMaxH, menuUp, moreOpen, moreRef, node, props, setConfirmDelete,
    setConfirmDeleteGroup, setMoreOpen, setShapeMenu, setTextMenu, shapeMenu, shapeStyle,
    textMenu, textStyle } = input;
  return (
    <>
      <TextCardMenu barFlipped={barFlipped} isText={isText} props={props} setTextMenu={setTextMenu} textMenu={textMenu} textStyle={textStyle} />
      <ShapeCardMenu barFlipped={barFlipped} isShape={isShape} props={props} setShapeMenu={setShapeMenu} shapeMenu={shapeMenu} shapeStyle={shapeStyle} />
      <DarkBarDivider />
      <DarkBarButton
        type="button"
        aria-label={layerLocked ? "解锁卡片" : "锁定卡片，防误拖"}
        aria-pressed={layerLocked}
        title={layerLocked ? "卡片已锁定，点解锁" : "锁定卡片（防误拖/缩放）"}
        iconOnly className="shrink-0"
        onClick={props.onToggleLayerLock}
      >
        {layerLocked ? <Lock size={ICON_SIZE.md} /> : <LockOpen size={ICON_SIZE.md} />}
      </DarkBarButton>
      <DarkBarButton
        type="button"
        aria-label={props.inspectorOpen ? "收起属性面板" : "编辑属性"}
        aria-pressed={props.inspectorOpen}
        title="属性"
        iconOnly className="shrink-0"
        onClick={props.onToggleInspector}
      >
        <SlidersHorizontal size={ICON_SIZE.md} />
      </DarkBarButton>
      <div ref={moreRef} className="relative shrink-0">
        <DarkBarButton
          type="button"
          aria-label="更多操作"
          aria-haspopup="menu"
          aria-expanded={moreOpen}
          title="更多"
          iconOnly
          onClick={() => {
            setMoreOpen((o) => !o);
            setConfirmDelete(false);
            setConfirmDeleteGroup(false);
          }}
        >
          <MoreHorizontal size={ICON_SIZE.md} />
        </DarkBarButton>
        <MoreCardMenu
          menuUp={menuUp} menuMaxH={menuMaxH} confirmDelete={confirmDelete} confirmDeleteGroup={confirmDeleteGroup} copyInBar={copyInBar} favorite={favorite}
          hasImage={hasImage} isAdapterKind={isAdapterKind} isAudio={isAudio} isFrame={isFrame} isLottie={isLottie}
          lockedCard={lockedCard} moreOpen={moreOpen} node={node} props={props} setConfirmDelete={setConfirmDelete}
          setConfirmDeleteGroup={setConfirmDeleteGroup} setMoreOpen={setMoreOpen}
        />
      </div>
    </>
  );
}
