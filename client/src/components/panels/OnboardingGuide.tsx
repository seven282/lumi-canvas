// Three-step onboarding panel (see below).
import { Link2, PersonStanding, Sparkles, X } from "lucide-react";
import { Button, DialogShell, IconButton } from "../ui";

/** Three-step onboarding: 建卡 → 连线 → 生成. Shown once, skippable,
 *  reopenable from help and the empty canvas. */
export function OnboardingGuide(props: {
  step: number;
  onStep: (n: number) => void;
  onSkip: () => void;
  onFinish: () => void;
  onCreateCharacter: () => void;
}) {
  const steps = [
    {
      icon: <PersonStanding size={26} />,
      title: "第一步：建人物卡",
      body: "一张人物卡就是一个角色的底稿：外貌、服装、气质写具体，再上传或 AI 生成定妆参考图。之后每集都用同一张卡，人物就不容易变脸。",
      tip: "双击画布空白处，也能在那个位置直接新建卡片。",
    },
    {
      icon: <Link2 size={26} />,
      title: "第二步：连到镜头卡",
      body: "新建镜头卡写场景、动作、运镜，选中人物卡点「连线」再点镜头卡。复制镜头提示词时，会自动带上出场人物的一致性提示词。",
      tip: "连线中间有关系标签，点标签能改文字或删线。",
    },
    {
      icon: <Sparkles size={26} />,
      title: "第三步：生成与导出",
      body: "选中卡片点「生成」，新图自动落回画布成新卡；做完点右上角「导出」，资产包 ZIP、单张透明 PNG、分镜表都能带走存电脑。",
      tip: "按 Ctrl+K 全局搜索卡片、提示词和标签，资产再多也找得到。",
    },
  ];
  const step = steps[props.step] ?? steps[0] ?? {
    icon: null,
    title: "",
    body: "",
    tip: "",
  };
  const last = props.step >= steps.length - 1;
  return (
    <DialogShell onClose={props.onSkip}>
      <div
        role="dialog"
        aria-label="三步新手引导"
        className="glass-panel dialog-in w-full max-w-md rounded-t-[24px] px-6 pb-safe-offset-6 pt-6 sm:rounded-[24px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <span className="text-xs font-medium text-[var(--dim)]">
            新手引导 · {props.step + 1} / {steps.length}
          </span>
          <IconButton
            type="button"
            aria-label="跳过新手引导"
            onClick={props.onSkip}
            className="-mr-2 -mt-2"
          >
            <X size={18} />
          </IconButton>
        </div>
        <div key={props.step} className="rise-in flex flex-col items-center text-center">
          <span
            className="empty-medallion mt-2"
            style={{ width: 64, height: 64, borderRadius: 22 }}
            aria-hidden="true"
          >
            {step.icon}
          </span>
          <h2 className="mt-4 text-lg font-semibold tracking-tight">
            {step.title}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--dim)]">
            {step.body}
          </p>
        </div>
        <div
          className="mt-6 flex items-center justify-center gap-1.5"
          aria-hidden="true"
        >
          {steps.map((_, i) => (
            <span
              key={i}
              className="h-1.5 rounded-full transition-all"
              style={{
                width: i === props.step ? 20 : 6,
                background:
                  i === props.step ? "var(--accent)" : "var(--border)",
              }}
            />
          ))}
        </div>
        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            aria-label="跳过引导，直接开始"
            onClick={props.onSkip}
            className="px-2 py-2 text-sm font-medium text-[var(--dim)] hover:text-[var(--text)]"
          >
            跳过
          </button>
          <span className="flex-1" />
          {props.step > 0 && (
            <Button
              type="button"
              aria-label="上一步"
              onClick={() => props.onStep(props.step - 1)}
              variant="ghost"
            >
              上一步
            </Button>
          )}
          {last ? (
            <>
              <Button
                type="button"
                aria-label="新建人物卡并开始"
                onClick={props.onCreateCharacter}
                variant="ghost"
              >
                <PersonStanding size={15} /> 新建人物卡
              </Button>
              <Button
                type="button"
                aria-label="完成引导，开始使用"
                onClick={props.onFinish}
                variant="primary"
              >
                开始使用
              </Button>
            </>
          ) : (
            <Button
              type="button"
              aria-label="下一步"
              onClick={() => props.onStep(props.step + 1)}
              variant="primary"
            >
              下一步
            </Button>
          )}
        </div>
      </div>
    </DialogShell>
  );
}
