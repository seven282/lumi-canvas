// Three-step onboarding panel (see below).
import { Link2, PersonStanding, Sparkles, X } from "lucide-react";
import { Button, DialogPanel, DialogShell, IconButton, TextButton } from "../ui";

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
      body: "写清外貌服装气质，上传或生成定妆图；之后每集用同一张卡。",
      tip: "双击空白处也能建卡。",
    },
    {
      icon: <Link2 size={26} />,
      title: "第二步：连到镜头卡",
      body: "镜头写场景动作运镜，人物连到镜头，复制自动带人物提示词。",
      tip: "点连线标签可改字或删线。",
    },
    {
      icon: <Sparkles size={26} />,
      title: "第三步：生成与导出",
      body: "点生成新图落回画布；点导出带走资产包与分镜表。",
      tip: "Ctrl+K 全局搜索。",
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
      <DialogPanel label="三步新手引导" roomy>
        <div className="flex items-start justify-between">
          <span className="field-label">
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
          <TextButton
            aria-label="跳过引导，直接开始"
            onClick={props.onSkip}
            tone="dim" size="md" className="px-2 py-2 text-sm text-[var(--dim)]"
          >
            跳过
          </TextButton>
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
      </DialogPanel>
    </DialogShell>
  );
}
