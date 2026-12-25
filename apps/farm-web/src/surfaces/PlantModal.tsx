import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  MessageId,
  ThreadId,
  type EnvironmentId,
  type ProjectId,
} from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";
import * as Cause from "effect/Cause";
import { useState } from "react";

import { appAtomRegistry } from "../boot/atomRegistry";
import { projectEnvironment, serverEnvironment, threadEnvironment } from "../boot/state";
import { randomUUID } from "../boot/uuid";
import { PixelButton, PixelModal, PixelSwitch } from "../ui/PixelPrimitives";

const STARTER_SEEDS: ReadonlyArray<{ readonly title: string; readonly prompt: string }> = [
  {
    title: "整理文件夹",
    prompt: "请先列出当前目录的文件结构，给出整理分类方案，等我确认后再移动或重命名文件。",
  },
  {
    title: "制作网页",
    prompt: "请帮我创建一个简洁美观的单页 HTML 网页，先确认需求与视觉风格，再开始编写并预览。",
  },
  {
    title: "文档与汇报摘要",
    prompt: "请读取当前目录中的文档资料，提炼核心要点与行动清单，输出清晰的结构化 Markdown 摘要。",
  },
  {
    title: "代码分析与修复",
    prompt: "请先排查当前仓库的核心结构和测试状态，向我汇报发现的问题并给出修复计划。",
  },
];

export interface PlantModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly defaultEnvironmentId: EnvironmentId | null;
  readonly defaultProjectId: ProjectId | null;
  readonly onPlanted: (environmentId: EnvironmentId, threadId: ThreadId) => void;
}

export function PlantModal(props: PlantModalProps) {
  const [selectedProjOverride, setSelectedProjOverride] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("");
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode>("approval-required");
  const [useWorktree, setUseWorktree] = useState(false);
  const [modelOverride, setModelOverride] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const defaultProjKey =
    props.defaultEnvironmentId && props.defaultProjectId
      ? `${props.defaultEnvironmentId}:${props.defaultProjectId}`
      : props.projects[0]
        ? `${props.projects[0].environmentId}:${props.projects[0].id}`
        : "";
  const selectedProjKey = selectedProjOverride ?? defaultProjKey;

  const activeProject =
    props.projects.find((p) => `${p.environmentId}:${p.id}` === selectedProjKey) ??
    props.projects[0] ??
    null;
  const targetEnvId = activeProject?.environmentId ?? props.defaultEnvironmentId;
  const serverConfig = useAtomValue(
    targetEnvId
      ? serverEnvironment.configValueAtom(targetEnvId)
      : serverEnvironment.configValueAtom("__none__" as EnvironmentId),
  );
  const providers = serverConfig?.providers ?? [];
  const defaultReadyProvider =
    providers.find((p) => p.status === "ready" && p.models.length > 0) ?? providers[0];
  const defaultModelKey =
    defaultReadyProvider && defaultReadyProvider.models[0]
      ? `${defaultReadyProvider.instanceId}::${defaultReadyProvider.models[0].slug}`
      : "";
  const modelKey = modelOverride ?? defaultModelKey;
  const selectedInstanceId = modelKey.split("::")[0];
  const selectedProvider =
    providers.find((p) => p.instanceId === selectedInstanceId) ?? providers[0] ?? null;
  const allRuntimeModeOptions: ReadonlyArray<{
    readonly value: RuntimeMode;
    readonly label: string;
  }> = [
    { value: "approval-required", label: "逐步审批（推荐·每步确认）" },
    { value: "auto-accept-edits", label: "自动接受文件编辑" },
    { value: "auto", label: "自动模式" },
    { value: "full-access", label: "完全权限（谨慎：免确认执行）" },
  ];
  const allowedModes = selectedProvider?.supportedRuntimeModes;
  const visibleRuntimeModes =
    allowedModes && allowedModes.length > 0
      ? allRuntimeModeOptions.filter((m) => allowedModes.includes(m.value))
      : allRuntimeModeOptions;

  if (!props.open) return null;

  const handlePlant = async () => {
    if (!prompt.trim()) {
      setError("请输入你想让 Agent 完成的任务内容。");
      return;
    }
    setBusy(true);
    setError(null);

    let envId = activeProject?.environmentId ?? targetEnvId;
    let projectId = activeProject?.id ?? null;
    let projectCwd = activeProject?.workspaceRoot ?? "";

    // Zero-Git approachable entry: automatically provision Scratch workspace when no project exists
    if (!projectId && envId) {
      const scratchRes = await runAtomCommand(appAtomRegistry, projectEnvironment.openScratch, {
        environmentId: envId,
        input: {},
      });
      if (scratchRes._tag === "Success") {
        projectId = scratchRes.value.id;
        projectCwd = scratchRes.value.workspaceRoot;
      } else {
        setBusy(false);
        setError(`创建免 Git 试验田失败: ${Cause.pretty(scratchRes.cause)}`);
        return;
      }
    }

    if (!envId || !projectId) {
      setBusy(false);
      setError("尚未连接到可用 T3 环境，请先检查顶部连接状态。");
      return;
    }

    const [instanceId, model] = modelKey.split("::");
    const fallbackProv = providers[0];
    const resolvedInstanceId = (instanceId ||
      fallbackProv?.instanceId ||
      "codex") as ModelSelection["instanceId"];
    const resolvedModel = model || fallbackProv?.models[0]?.slug || "default";
    const modelSelection: ModelSelection = {
      instanceId: resolvedInstanceId,
      model: resolvedModel,
    };

    const threadId = ThreadId.make(randomUUID());
    const effectiveTitle = title.trim() || prompt.trim().slice(0, 36);

    const res = await runAtomCommand(appAtomRegistry, threadEnvironment.startTurn, {
      environmentId: envId,
      input: {
        threadId,
        message: {
          messageId: MessageId.make(randomUUID()),
          role: "user",
          text: prompt.trim(),
          attachments: [],
        },
        modelSelection,
        titleSeed: effectiveTitle,
        runtimeMode,
        interactionMode: "default",
        bootstrap: {
          createThread: {
            projectId,
            title: effectiveTitle,
            modelSelection,
            runtimeMode,
            interactionMode: "default",
            branch: null,
            worktreePath: null,
            createdAt: new Date().toISOString(),
          },
          ...(useWorktree && projectCwd
            ? {
                prepareWorktree: {
                  requireWorktree: true,
                  projectCwd,
                  startFromOrigin: true,
                },
              }
            : {}),
        },
      },
    });

    setBusy(false);
    if (res._tag === "Success") {
      setPrompt("");
      setTitle("");
      setSelectedProjOverride(null);
      setModelOverride(null);
      setError(null);
      props.onPlanted(envId, threadId);
      props.onClose();
    } else {
      setError(`启动任务失败: ${Cause.pretty(res.cause)}`);
    }
  };

  return (
    <PixelModal title="播种新任务 (orchestration.launchThread)" onClose={props.onClose}>
      <div className="space-y-3">
        {/* Plain-language starter templates (real editable prompts, zero gimmick) */}
        <div>
          <div className="font-pixel mb-1.5 text-[11px] font-bold text-[#4a2d1f]">
            常用任务模板（点击填充，可任意修改）
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {STARTER_SEEDS.map((seed) => (
              <button
                key={seed.title}
                type="button"
                onClick={() => {
                  setTitle(seed.title);
                  setPrompt(seed.prompt);
                }}
                className="px-frame-inset px-2.5 py-1.5 text-left text-xs font-semibold text-[#2c1b12] transition-colors hover:bg-[#ffe9a8]"
              >
                {seed.title}
              </button>
            ))}
          </div>
        </div>

        {/* Target project */}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="font-pixel text-[11px] font-bold">目标地块（项目）</span>
            <select
              value={selectedProjKey}
              onChange={(e) => setSelectedProjOverride(e.target.value)}
              className="px-frame-inset px-2 py-1.5 text-xs text-[#2c1b12]"
            >
              {props.projects.map((p) => (
                <option key={`${p.environmentId}:${p.id}`} value={`${p.environmentId}:${p.id}`}>
                  {p.title}
                </option>
              ))}
              {props.projects.length === 0 && (
                <option value="">自动创建免 Git 临时试验田 (Scratch)</option>
              )}
            </select>
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-pixel text-[11px] font-bold">Agent / 模型</span>
            <select
              value={modelKey}
              onChange={(e) => setModelOverride(e.target.value)}
              className="px-frame-inset px-2 py-1.5 text-xs text-[#2c1b12]"
            >
              {providers.flatMap((p) =>
                p.models.map((m) => (
                  <option key={`${p.instanceId}::${m.slug}`} value={`${p.instanceId}::${m.slug}`}>
                    {p.displayName ?? p.instanceId} / {m.name}{" "}
                    {p.status !== "ready" ? `[${p.status}]` : ""}
                  </option>
                )),
              )}
              {providers.length === 0 && <option value="">等待服务端 Provider 列表…</option>}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="font-pixel text-[11px] font-bold">安全权限模式</span>
            <select
              value={runtimeMode}
              onChange={(e) => setRuntimeMode(e.target.value as RuntimeMode)}
              className="px-frame-inset px-2 py-1.5 text-xs text-[#2c1b12]"
            >
              {visibleRuntimeModes.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end pb-1">
            <PixelSwitch
              checked={useWorktree}
              onChange={setUseWorktree}
              label="隔离围栏（创建独立 Git Worktree）"
            />
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="font-pixel text-[11px] font-bold">任务标题（可选）</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="留空则按内容自动生成"
            className="select-text-ok px-frame-inset px-2 py-1.5 text-xs text-[#2c1b12]"
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-pixel text-[11px] font-bold">告诉 Agent 你想做什么</span>
          <textarea
            rows={4}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="例如：帮我把当前目录里的会议纪要汇总成一页行动清单…"
            className="select-text-ok px-frame-inset p-2 text-xs text-[#2c1b12] outline-none focus:border-[#3888d4]"
          />
        </label>

        {error && (
          <div className="border-2 border-[#b91c1c] bg-[#fef2f2] px-2.5 py-1.5 text-xs text-[#991b1b]">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <PixelButton variant="default" onClick={props.onClose}>
            取消
          </PixelButton>
          <PixelButton
            variant="green"
            disabled={busy || !prompt.trim()}
            onClick={() => void handlePlant()}
          >
            {busy ? "启动中..." : "播种并启动任务"}
          </PixelButton>
        </div>
      </div>
    </PixelModal>
  );
}
