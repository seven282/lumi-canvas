// Editor AI + speech (v1.7.7): AI edits dispatch through
// the same command layer as the UI (source-tagged, undoable);
// ASR/TTS go through the owner's BYOK endpoint server-side,
// honestly unavailable without a configured key.
import { useState } from "react";
import { bytesToBase64 } from "@hatch/space-sdk/client";
import { api } from "../api";
import {
  clipDocsOf, parseAiCommands, type EditCommand,
} from "../lib/editor-commands";
import { fetchRequired } from "../lib/export-fetch";
import type { EditorClip } from "../lib/studio";
import type { CanvasNode, StringMap } from "../lib/types";

export function useEditorAi(props: {
  shots: CanvasNode[]; sel: EditorClip | null;
  editorNode: CanvasNode | null; readOnly: boolean;
  dispatch: (cmd: EditCommand, source: "ui" | "ai") => boolean;
  updateShot: (shot: CanvasNode, patch: StringMap) => void;
  showNotice: (msg: string) => void;
}) {
  const [aiOpen, setAiOpen] = useState(false);
  const [aiText, setAiText] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const { sel, showNotice } = props;

  const onSpeech = async (kind: "asr" | "tts") => {
    if (!sel || props.readOnly) return;
    try {
      const { models } = await api.listAiModels({});
      const model = models.find((m) => m.keyHint);
      if (!model) {
        showNotice(kind === "asr"
          ? "自动字幕不可用：先在 AI 助手里配置自己的模型 Key"
          : "配音合成不可用：先在 AI 助手里配置自己的模型 Key");
        return;
      }
      if (kind === "tts") {
        const text = sel.subtitle || sel.shot.data.dialogue || "";
        if (text.trim().length === 0) {
          setAiError("先写字幕或台词，再合成配音");
          showNotice("先写字幕或台词，再合成配音");
          return;
        }
        const r = await api.editorSpeech({
          kind, modelId: model.id, text });
        if (r.audioUrl) {
          props.updateShot(sel.shot, { ttsAudioUrl: r.audioUrl });
          showNotice("配音已合成并连到这一镜");
        }
      } else {
        const url = sel.media.hasVideo ? sel.media.url : null;
        if (!url) {
          showNotice("这一镜还没有真视频，无法识别字幕");
          return;
        }
        const blob = await (await fetchRequired(url)).blob();
        if (blob.size > 20 * 1024 * 1024) {
          showNotice("片段文件太大，识别上限 20MB");
          return;
        }
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const r = await api.editorSpeech({
          kind, modelId: model.id, text: "",
          audioBase64: bytesToBase64(bytes),
          audioMime: blob.type || "video/mp4" });
        if (r.text) {
          props.updateShot(sel.shot, { subtitleText: r.text });
          showNotice("自动字幕已写入这一镜");
        }
      }
    } catch (e) {
      showNotice(e instanceof Error
        ? e.message : "语音接口失败，请再试一次");
    }
  };

  const runAiEdit = async () => {
    const nodeId = props.editorNode?.id ?? sel?.shot.id;
    if (aiText.trim().length === 0) {
      setAiError("先写 AI 剪辑要求");
      return;
    }
    setAiError("");
    if (!nodeId || aiBusy) return;
    setAiBusy(true);
    try {
      const docs = clipDocsOf(props.shots);
      const r = await api.aiAssist({
        nodeId, mode: "ask", modelId: null,
        instruction:
          `You are an editing assistant. Clips (clipId/index/durSec): ` +
          docs.map((d) =>
            `${d.id}/${d.index + 1}/${d.durSec}`).join("，") +
          `. Output only a JSON array of commands, no explanation, format: ` +
          `[{"type":"trim","clipId":1,"durSec":2.5},` +
          `{"type":"speed","clipId":1,"speed":1.5},` +
          `{"type":"move","clipId":1,"toIndex":0},` +
          `{"type":"subtitle","clipId":1,"patch":` +
          `{"subtitleText":"..."}}]. User request: ${aiText.trim()}`,
      });
      const commands = parseAiCommands(r.text);
      if (!commands.length) {
        showNotice("AI 没有给出可执行的剪辑命令");
        return;
      }
      let applied = 0;
      for (const cmd of commands)
        if (props.dispatch(cmd, "ai")) applied += 1;
      showNotice(
        `AI 剪辑已执行 ${applied}/${commands.length} 步，可撤销`);
      setAiOpen(false);
    } catch {
      showNotice("AI 剪辑失败，请再试一次");
    } finally {
      setAiBusy(false);
    }
  };
  return { aiOpen, setAiOpen, aiText, setAiText, aiBusy, aiError,
    onSpeech, runAiEdit };
}
