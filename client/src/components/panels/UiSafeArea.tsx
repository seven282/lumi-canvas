// Safe-area preview + touch-target check （安全区预览 / 触控区
// 检查， v1.2.8 split from UiDesign): toolbar toggles with live
// counts, and the board overlay — translucent safe zones plus
// red outlines on interactive elements under 44pt.
import { Chip } from "../ui";
import type { UiDesign } from "../../lib/ui-design";
import {
  isPhoneFrame,
  safeAreaIntrusions,
  safeAreaZones,
  touchTargetIssues,
} from "../../lib/ui-safe-area";

export function UiSafeAreaControls(props: {
  design: UiDesign;
  showSafeArea: boolean;
  onToggleSafeArea: () => void;
  showTouchCheck: boolean;
  onToggleTouchCheck: () => void;
}) {
  const intrusions = safeAreaIntrusions(props.design).length;
  const touchIssues = touchTargetIssues(props.design).length;
  return (
    <>
      <span className="ml-1 text-[11px] font-medium text-[var(--dim)]">
        安全区
      </span>
      <Chip
        label={isPhoneFrame(props.design.frame) ? "安全区预览" : "安全区（手机画板）"}
        ariaLabel={
          props.showSafeArea
            ? "关闭安全区预览"
            : "开启安全区预览（灵动岛与 Home 指示条区域）"
        }
        pressed={props.showSafeArea}
        onClick={props.onToggleSafeArea}
      />
      {props.showSafeArea && (
        <span
          role="status"
          className={`text-xs ${intrusions > 0 ? "font-medium text-[var(--danger)]" : "text-[var(--dim)]"}`}
        >
          {!isPhoneFrame(props.design.frame)
            ? "当前不是手机画板，没有 iOS 安全区"
            : intrusions > 0
              ? `${intrusions} 个可点元素侵入安全区`
              : "可点元素都在安全区内"}
        </span>
      )}
      <Chip
        label="触控区检查"
        ariaLabel={
          props.showTouchCheck
            ? "关闭触控区检查"
            : "开启触控区检查（标出小于 44pt 的可点元素）"
        }
        pressed={props.showTouchCheck}
        onClick={props.onToggleTouchCheck}
      />
      {props.showTouchCheck && (
        <span
          role="status"
          className={`text-xs ${touchIssues > 0 ? "font-medium text-[var(--danger)]" : "text-[var(--dim)]"}`}
        >
          {touchIssues > 0
            ? `${touchIssues} 个可点元素小于 44pt（红框标出）`
            : "触控目标都 ≥44pt"}
        </span>
      )}
    </>
  );
}

export function UiSafeAreaOverlay(props: {
  design: UiDesign;
  previewW: number;
  showSafeArea: boolean;
  showTouchCheck: boolean;
}) {
  const zones = props.showSafeArea
    ? safeAreaZones({ w: props.previewW, h: props.design.frame.h })
    : [];
  const issues = props.showTouchCheck
    ? touchTargetIssues(props.design)
    : [];
  if (zones.length === 0 && issues.length === 0) return null;
  const issueIds = new Set(issues.map((i) => i.id));
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      {zones.map((zone) => (
        <div
          key={zone.key}
          className="absolute left-0 bg-[var(--danger)] opacity-15 outline outline-1 outline-dashed outline-[var(--danger)]"
          style={{ top: zone.y, width: zone.w, height: zone.h }}
        >
          <span className="absolute left-1 top-0.5 text-[10px] font-medium text-[var(--danger)]">
            {zone.label}
          </span>
        </div>
      ))}
      {props.design.elements
        .filter((el) => !el.hidden && issueIds.has(el.id))
        .map((el) => (
          <div
            key={el.id}
            className="absolute outline outline-2 outline-[var(--danger)]"
            style={{ left: el.x, top: el.y, width: el.w, height: el.h }}
          />
        ))}
    </div>
  );
}
