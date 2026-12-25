// 图生视频 dialog: per-shot BYOK generation, first frame +
import { api } from "../../api";
import { fetchRequired } from "../../lib/export-fetch";
import { bytesToBase64 } from "@hatch/space-sdk/client";
import { isVideoProviderKey, videoErrorText } from "../../lib/ai-models";
import { buildAdjacency, linkedFromAdjacency, shotImageNode } from "../../lib/node-utils";
import { clipSeconds } from "../../lib/primitives";
import { blobArrayBuffer } from "../../lib/compat";
import { resolveShotMedia, shotGenStatusOf } from "../../lib/shot-media";
import { STANDARD_NEGATIVE } from "../../lib/shot-pipeline";
import type { CanvasEdge, CanvasNode } from "../../lib/types";
import { Button } from "../ui/Button";
import { DialogHeader, DialogPanel, DialogShell } from "../ui/Dialog";
import { EmptyState } from "../ui/Feedback";
import { Select } from "../ui/Input";
import { AiModelSettings } from "./AiModelSettings";
import { PUBLIC_BUILD } from "../../lib/flavor";
import { useAiModels } from "./AiModelPicker";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ShowNotice, VoidFn } from "../../lib/app-shared";

type ShotState =
  | { status: "idle" }
  | { status: "running"; note: string }
  | { status: "succeeded"; videoUrl: string }
  | { status: "failed"; error: string };

async function imagePayload(url: string): Promise<{ base64: string; mime: string }> {
  const res = await fetchRequired(url);
  if (!res.ok) throw new Error("参考图读不出来，刷新画布再试。");
  const blob = await res.blob();
  if (blob.size > 4_500_000)
    throw new Error("参考图超过 4.5MB，先在图片编辑里压缩再生成。");
  const bytes = new Uint8Array(await blobArrayBuffer(blob));
  return { base64: bytesToBase64(bytes), mime: blob.type || "image/png" };
}

const activePolls = new Set<string>();

export function VideoGenDialog(props: {
  focusShotId?: number | null;
  shots: CanvasNode[];
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  showNotice: ShowNotice;
  onClose: VoidFn;
}) {
  const modelsQuery = useAiModels();
  const videoModels = (modelsQuery.data?.models ?? []).filter((m) => isVideoProviderKey(m.provider),);
  const [modelId, setModelId] = useState<number | null>(null);
  const activeModel =
    videoModels.find((m) => m.id === modelId) ?? videoModels[0] ?? null;
  const [states, setStates] = useState<Record<number, ShotState>>({});
  const [running, setRunning] = useState(false);
  const [showModelSettings, setShowModelSettings] = useState(false);
  const stopRef = useRef(false);
  // Review18 #598: unmount stops polling (no setState/requests
  // after close, no double poll on reopen).
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; stopRef.current = true; };
  }, []);
  const idempotencyRef = useRef(new Map<number, string>());
  const queryClient = useQueryClient();
  const adjacency = useMemo(() => buildAdjacency(props.nodes, props.edges), [props.nodes, props.edges],);
  const setShot = (id: number, state: ShotState) => {
    if (mountedRef.current)
      setStates((prev) => ({ ...prev, [id]: state }));
  };

  const frameNode = (shot: CanvasNode, key: string) => {
    const node = props.nodes.find((n) => n.id === Number(shot.data[key]));
    return node?.imageUrl ? node : null;
  };

  // URL, then the board is invalidated so the canvas reads it back.
  const pollTask = async (shot: CanvasNode, taskId: string): Promise<boolean> => {
    if (!activeModel) return false;
    // #598 same-task dedupe across dialog instances.
    if (activePolls.has(taskId)) {
      setShot(shot.id, { status: "running", note: "已在等待这一镜，不重复轮询…" });
      return false;
    }
    activePolls.add(taskId);
    try {
      setShot(shot.id, { status: "running", note: "生成中，逐镜等待…" });
      let delayMs = 8000;
      let transientFailures = 0;
      for (let i = 0; i < 75 && !stopRef.current; i++) {
        await new Promise((r) => setTimeout(r, delayMs));
        if (stopRef.current) break;
        let poll;
        try {
          poll = await api.pollShotVideo({ modelId: activeModel.id, nodeId: shot.id, taskId, });
        } catch (e) {
          // #598 transient failure: back off 8→16→32s, retry a
          // few times before declaring the shot failed.
          transientFailures += 1;
          if (transientFailures > 3) throw e;
          delayMs = Math.min(32_000, 8000 * 2 ** transientFailures);
          setShot(shot.id, { status: "running",
            note: `网络抖动，${delayMs / 1000} 秒后重试等待…` });
          continue;
        }
        transientFailures = 0;
        delayMs = 8000;
        if (poll.status === "succeeded") {
          setShot(shot.id, { status: "succeeded", videoUrl: poll.videoUrl });
          await queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] === "board", });
          return true;
        }
        if (poll.status === "failed") throw new Error(poll.error);
      }
      throw new Error(stopRef.current ? "已停止等待，任务状态已存镜头卡，回来可继续等待。" : "等了 10 分钟还没出片，稍后只重出这一镜。",);
    } catch (e) {
      setShot(shot.id, {
        status: "failed",
        error: videoErrorText(e instanceof Error ? e.message : "生成失败，只重出这一镜。"),
      });
      return false;
    } finally {
      activePolls.delete(taskId);
    }
  };

  const runShot = async (shot: CanvasNode): Promise<boolean> => {
    if (!activeModel) return false;
    try {
      const first = frameNode(shot, "firstFrameId") ??
        shotImageNode(shot, props.nodes, props.edges);
      if (!first?.imageUrl)
        throw new Error("这一镜还没有首帧图，先挂首帧或连主体/图片卡。");
      const last = frameNode(shot, "lastFrameId");
      const subjects = linkedFromAdjacency(adjacency, shot.id, [
        "subject",
        "character",
      ]);
      const refs = subjects.filter((n) => n.imageUrl).slice(0, 3);
      setShot(shot.id, { status: "running", note: "提交中（首帧 + 主体参考图）…" });
      const range = (shot.data.regenRange ?? "").split("-").map(Number);
      const prompt =
        ((shot.data.prompt ?? "").trim() ||

        [
          shot.data.action,
          shot.data.shotSize && `景别：${shot.data.shotSize}`,
          shot.data.camera && `运镜：${shot.data.camera}`,
          shot.data.lighting && `光线：${shot.data.lighting}`,
          shot.data.beats && `节拍：${shot.data.beats}`,
        ]
          .filter(Boolean)
          .join("；")) +
        (range.length === 2 && range.every(Number.isFinite)
          ? `；只重生成 ${range[0]}–${range[1]} 秒这一段，其余画面与镜头保持不变`
          : "");
      const idempotencyKey =
        idempotencyRef.current.get(shot.id) ??
        (typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`);
      idempotencyRef.current.set(shot.id, idempotencyKey);
      const started = await api.startShotVideo({
        idempotencyKey,
        modelId: activeModel.id,
        nodeId: shot.id,
        prompt: prompt || "主体按首帧画面自然动起来，构图不变",
        negative: (shot.data.negative ?? "").trim() || STANDARD_NEGATIVE,
        durationSec: range.length === 2 && range.every(Number.isFinite) ? Math.max(1, Math.round(range[1]! - range[0]!)) : clipSeconds(shot.data) || 5,
        subjectText: subjects .map((n) => n.data.appearance || n.data.description || n.title) .filter(Boolean)
          .join("；"),
        firstFrame: await imagePayload(first.imageUrl),
        lastFrame: last?.imageUrl ? await imagePayload(last.imageUrl) : null,
        refs: await Promise.all(refs.map((n) => imagePayload(n.imageUrl!))),
      });
      if (started.note) props.showNotice(videoErrorText(started.note));
      const done = await pollTask(shot, started.taskId);
      if (done) idempotencyRef.current.delete(shot.id);
      return done;
    } catch (e) {
      const raw = e instanceof Error ? e.message : "";
      if (raw.includes("video:submit-unknown")) {
        // The next click is the user's explicit new submission.
        idempotencyRef.current.delete(shot.id);
      }
      setShot(shot.id, {
        status: "failed",
        error: videoErrorText(e instanceof Error ? e.message : "生成失败，只重出这一镜。"),
      });
      return false;
    }
  };

  const runAll = async () => {
    if (running || !activeModel) return;
    stopRef.current = false;
    setRunning(true);
    let done = 0;
    let total = 0;
    for (const shot of props.shots) {
      if (stopRef.current) break;
      if (resolveShotMedia(shot).hasVideo &&
          states[shot.id]?.status !== "failed")
        continue;
      total++;
      if (await runShot(shot)) done++;
    }
    setRunning(false);
    props.showNotice(
      total === 0
        ? "每一镜都已有真视频，卡面可直接播放下载。"
        : `图生视频完成 ${done}/${total} 镜；失败的只重出该镜，真视频已回镜头卡面。`,
    );
  };

  return createPortal(
    <div className="fixed inset-0 z-dialog">
      <DialogShell onClose={props.onClose}>
        <DialogPanel label="图生视频" scroll maxHeight="92%">
          <DialogHeader
            title="图生视频 · 逐镜生成"
            subtitle={props.focusShotId ? "只重生成这一镜，其余镜头保留" : "首帧 + 定妆图，每镜单独生成"}
            onClose={props.onClose}
            closeLabel="关闭图生视频"
          />
          {modelsQuery.isPending ? (
            <p className="mt-4 text-sm text-dim">正在读取已配置的模型…</p>
          ) : videoModels.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                compact
                title={PUBLIC_BUILD ? "公开版不带视频生成" : "还没有配置视频模型"}
                hint={PUBLIC_BUILD
                  ? "公开版没有填密钥入口：复制分镜提示词到你的视频工具生成，再把成片传回画布。缺真视频的镜标缺失，不用图片顶替。"
                  : "填自己的视频模型 Key 后逐镜生成；缺真视频的镜标缺失，不用图片顶替。"}
                actionLabel={PUBLIC_BUILD ? undefined : "去配置模型"}
                onAction={PUBLIC_BUILD ? undefined : () => setShowModelSettings(true)}
              />
            </div>
          ) : (
            <>
              <div className="mt-3 u-row2">
                <span className="shrink-0 text-label text-dim">视频模型</span>
                <Select
                  variant="compact"
                  aria-label="选择视频模型"
                  value={activeModel?.id ?? ""}
                  onChange={(e) => setModelId(Number(e.target.value))}
                >
                  {videoModels.map((m) => (<option key={m.id} value={m.id}> {m.name} · {m.model} </option>))}
                </Select>
                <span className="text-caption text-dim">配置在 AI 助手</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-dim">
                每镜单独提交：首帧图 + 连线主体的定妆图 + 提示词/负面词/时长。失败只重出该镜；成片回镜头卡，合并导出成片优先用真视频段。
              </p>
              <div className="mt-3 space-y-2">
                {props.shots.filter((shot) => !props.focusShotId || shot.id === props.focusShotId).map((shot) => {
                  const state = states[shot.id] ?? { status: "idle" as const };
                  const persisted = shotGenStatusOf(shot.data);
                  const media = resolveShotMedia(shot);
                  const hasClip = media.hasVideo;
                  const clipUrl = state.status === "succeeded" ? state.videoUrl
                    : media.hasVideo ? media.url : null;
                  const resumeTask = persisted === "running"
                    ? shot.data.genTaskId || shot.data.genVideoTaskId : "";
                  return (
                    <div key={shot.id} className="u-row2 u-card2 px-3 py-2" >
                      <div className="u-mf">
                        <p className="truncate text-sm font-medium" data-i18n-ignore title={shot.title || "未命名镜头"} data-tooltip-text={shot.title || "未命名镜头"}>
                          {shot.title || "未命名镜头"}
                        </p>
                        <p className="u-xs-dim">
                          {state.status === "running"
                            ? state.note
                            : state.status === "succeeded"
                              ? "成片已回画布（服务端已确认）"
                              : state.status === "failed"
                                ? state.error
                                : persisted === "running"
                                  ? "生成中（关掉弹窗回来可继续等待）"
                                  : persisted === "failed"
                                    ? shot.data.genError || "生成失败，只重出这一镜"
                                    : hasClip
                                      ? `${media.label} · 已有成片（重出会覆盖）`
                                      : "待生成"}
                        </p>
                      </div>
                      {clipUrl && (
                        <video
                          className="h-10 w-16 shrink-0 rounded-control object-cover"
                          src={clipUrl}
                          controls
                          playsInline
                          preload="none"
                          aria-label="看成片"
                        />
                      )}
                      {resumeTask && state.status !== "running" ? (
                        <Button variant="ghost" size="sm" disabled={running}
                          aria-label={`继续等待这一镜的生成：${shot.title || "未命名镜头"}`}
                          onClick={() => {
                            stopRef.current = false;
                            setRunning(true);
                            void pollTask(shot, resumeTask) .finally(() => setRunning(false));
                          }}>
                          继续等待
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={running}
                          aria-label={`只生成这一镜：${shot.title || "未命名镜头"}`}
                          onClick={() => {
                            stopRef.current = false;
                            setRunning(true);
                            void runShot(shot).finally(() => setRunning(false));
                          }}
                        >
                          {hasClip || state.status === "failed" ||
                            persisted === "failed" ? "重出" : "生成"}
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex gap-2">
                <Button
                  variant="primary"
                  disabled={running || props.shots.length === 0}
                  aria-label="逐镜生成全部镜头"
                  onClick={() => void runAll()}
                >
                  {running ? "逐镜生成中…" : "逐镜生成全部"}
                </Button>
                {running && (
                  <Button
                    variant="ghost"
                    aria-label="停止等待生成"
                    onClick={() => {
                      stopRef.current = true;
                    }}
                  >
                    停止等待
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogPanel>
      </DialogShell>
      {showModelSettings && !PUBLIC_BUILD && (
        <AiModelSettings
          onClose={() => setShowModelSettings(false)}
          showNotice={props.showNotice}
        />
      )}
    </div>,
    document.body,
  );
}
