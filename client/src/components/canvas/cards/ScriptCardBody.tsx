// Script node: setting / episode outline / body + doctor, asset
// parse, shot split, previs and publish check actions.
import type { CanvasNode } from "../../../lib/types";
import type { StudioActionFn } from "../../../lib/studio";
import { parseScriptAssets, scriptDoctor } from "../../../lib/script";
import { Button } from "../../ui/Button";

export function ScriptCardBody(props: {
  node: CanvasNode; shots: CanvasNode[]; onStudioAction: StudioActionFn;
}) {
  const { node } = props;
  const body = node.data.scriptBody || node.data.text || "";
  const assets = parseScriptAssets(body);
  const doctor = scriptDoctor(body);
  const act = (a: Parameters<StudioActionFn>[0]) => props.onStudioAction(a, node);
  const section = (label: string, text: string) => (
    <div>
      <p className="text-label font-medium">{label}</p>
      <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-xs text-dim">
        {text || "在属性里填写"}
      </p>
    </div>
  );
  return (
    <div className="flex h-full flex-col gap-2 overflow-hidden p-3" aria-label="剧本节点">
      {section("故事设定", node.data.scriptSetting ?? "")}
      {section("分集大纲", node.data.scriptOutline ?? "")}
      {section("正文", body)}
      <p className="text-xs text-dim">
        角色 {assets.characters.length} · 场景 {assets.scenes.length} · 道具 {assets.props.length}
        {" · "}{doctor.map((d) => `${d.area}${d.ok ? "✓" : "!"}`).join(" ")}
      </p>
      <div className="mt-auto grid grid-cols-3 gap-1.5">
        {([["script-doctor", "剧本医生"], ["script-assets", "解析资产"],
          ["script-shots", "拆分镜"], ["previs", "低成本预演"],
          ["publish-check", "发布检查"]] as const).map(([a, label]) => (
          <Button key={a} size="sm" aria-label={label} onClick={() => act(a)}>{label}</Button>
        ))}
      </div>
    </div>
  );
}
