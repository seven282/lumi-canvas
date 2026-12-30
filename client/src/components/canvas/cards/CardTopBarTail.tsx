// layer lock, inspector toggle and the more-menu, split from
// CardTopBar so neither file sits at the size cap.
import { DarkBarButton, DarkBarDivider } from "../../ui/Button";
import { ICON_SIZE } from "../../../lib/tokens";
import { Lock, LockOpen, SlidersHorizontal, MoreHorizontal } from "lucide-react";
import { MoreCardMenu } from "./MoreCardMenu";
import type { CardTopBarProps } from "./CardTopBarProps";

export function CardTopBarTail(input: CardTopBarProps) {
  const { confirmDelete, confirmDeleteGroup, copyInBar, favorite, hasImage,
    isAdapterKind, isAudio, isFrame, isLottie, layerLocked, lockedCard,
    menuMaxH, menuUp, moreOpen, moreRef, node, props, setConfirmDelete,
    setConfirmDeleteGroup, setMoreOpen } = input;
  return (
    <>
      <DarkBarDivider />
      <DarkBarButton
        type="button"
        aria-label={layerLocked ? "解锁位置（防误拖）" : "锁定位置（防误拖，与提示词防改锁不同）"}
        aria-pressed={layerLocked}
        title={layerLocked ? "位置已锁定（防误拖），点解锁（Ctrl+Shift+L）" : "锁定位置（防误拖/缩放；提示词防改在属性面板，Ctrl+Shift+L）"}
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
