import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  approvalTextParts,
  pushHooksApprovalRows,
  type ThreadPendingApproval,
  type ThreadPendingUserInput,
} from "@t3tools/client-runtime/state/thread-requests";
import {
  MessageId,
  type EnvironmentId,
  type RuntimeRequestId,
  type ThreadId,
  type TurnItemId,
} from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";
import type {
  ProviderApprovalDecision,
  ProviderInteractionMode,
  RuntimeMode,
} from "@t3tools/contracts/providerPolicy";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Cause from "effect/Cause";
import * as Option from "effect/Option";
import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronRight,
  Clock,
  GitFork,
  Lock,
  Pin,
  RotateCcw,
  Send,
  ShieldAlert,
  Square,
  Terminal,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { appAtomRegistry } from "../boot/atomRegistry";
import { randomUUID } from "../boot/uuid";
import {
  answerSecretRequestCommand,
  environmentThreadDetails,
  orchestrationEnvironment,
  serverEnvironment,
  threadEnvironment,
} from "../boot/state";
import { computeThreadProgress, isThreadSettled } from "../farm/farmProjection";
import {
  PixelBadge,
  PixelButton,
  PixelKeycap,
  PixelProgressBar,
  PixelSwitch,
} from "../ui/PixelPrimitives";

const RUNTIME_MODES: ReadonlyArray<{ readonly value: RuntimeMode; readonly label: string }> = [
  { value: "approval-required", label: "逐步审批 (Supervised)" },
  { value: "auto-accept-edits", label: "自动接受编辑" },
  { value: "auto", label: "自动模式" },
  { value: "full-access", label: "完全权限 (Full Access)" },
];

/** Leaf streaming subscriber: updates ONLY this message during 60fps token streaming. */
function StreamingAssistantMessage(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly itemId: TurnItemId;
  readonly fallbackText: string;
}) {
  const liveText = useAtomValue(
    environmentThreadDetails.assistantMessageTextAtom(
      { environmentId: props.environmentId, threadId: props.threadId },
      props.itemId,
    ),
  );
  const text = liveText ?? props.fallbackText;
  return (
    <div className="select-text-ok whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#2c1b12]">
      {text || <span className="italic opacity-60">生成中…</span>}
    </div>
  );
}

type ProjectedTurnItem = OrchestrationV2ProjectedTurnItem["item"];

/** Expand-on-demand live command stdout bypass via CommandOutputHub (zero wire cost when collapsed). */
function CommandExecutionRow(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly item: Extract<ProjectedTurnItem, { readonly type: "command_execution" }>;
}) {
  const [expanded, setExpanded] = useState(false);
  const running = props.item.status === "running" || props.item.status === "pending";
  return (
    <div className="border-2 border-[#7d4f32] bg-[#efe0bd]">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-left text-xs font-semibold text-[#2c1b12] hover:bg-[#e7d3a8]"
      >
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5" />
        )}
        <Terminal className="h-3.5 w-3.5 text-[#5c3e2c]" />
        <span className="truncate font-code text-[11px]">
          {props.item.description || props.item.input}
        </span>
        <span className="ml-auto shrink-0">
          <PixelBadge tone={props.item.status === "failed" ? "red" : running ? "green" : "neutral"}>
            {running
              ? "运行中"
              : props.item.exitCode !== undefined
                ? `exit ${props.item.exitCode}`
                : props.item.status}
          </PixelBadge>
        </span>
      </button>
      {expanded && (
        <LiveCommandOutputBody
          environmentId={props.environmentId}
          threadId={props.threadId}
          itemId={props.item.id}
          inlineOutput={props.item.output ?? null}
        />
      )}
    </div>
  );
}

function LiveCommandOutputBody(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly itemId: TurnItemId;
  readonly inlineOutput: string | null;
}) {
  const result = useAtomValue(
    orchestrationEnvironment.v2.commandOutput({
      environmentId: props.environmentId,
      input: { threadId: props.threadId, itemId: props.itemId },
    }),
  );
  const streamed = AsyncResult.getOrElse(result, () => null);
  const streamedText = streamed?.output.text ?? "";
  const text = streamedText || props.inlineOutput || "（无输出或正在拉取实时缓冲…）";
  return (
    <pre className="select-text-ok px-scroll max-h-60 overflow-auto border-t border-[#7d4f32] bg-[#1a1412] p-2.5 font-code text-[11px] leading-snug text-[#f2e8d5]">
      {text}
    </pre>
  );
}

/** High-contrast engineering approval card — NEVER softens dangerous host commands. */
function HighContrastApprovalCard(props: {
  readonly approval: ThreadPendingApproval;
  readonly busy: boolean;
  readonly onRespond: (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
    feedback?: string,
  ) => void;
}) {
  const { approval } = props;
  const [feedback, setFeedback] = useState("");
  const isDanger = Boolean(approval.pushHooks || approval.fullAccessOverride);
  const scan = approval.detail ? approvalTextParts(approval.detail) : null;
  const hookRows = approval.pushHooks ? pushHooksApprovalRows(approval.pushHooks) : [];

  return (
    <div className={`${isDanger ? "safety-card-danger" : "safety-card"} p-3`}>
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-300">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
        <span>
          {approval.pushHooks
            ? "宿主机 Git Push Hook 安全审批"
            : approval.fullAccessOverride
              ? "越出沙箱 / 宿主权限审批"
              : `权限审批 (${approval.requestKind})`}
        </span>
        {approval.responseCapability !== "live" && (
          <span className="ml-auto text-[10px] text-red-400">[不可恢复]</span>
        )}
      </div>

      {approval.reason && <p className="mt-1.5 text-xs text-neutral-200">{approval.reason}</p>}

      {scan && (scan.parts.length > 0 || scan.tail.length > 0) && (
        <pre className="select-text-ok mt-2 max-h-44 overflow-auto border border-amber-500/40 bg-black/70 p-2 font-code text-[11px] leading-relaxed text-amber-100">
          {(() => {
            let headOffset = 0;
            return scan.parts.map((part) => {
              const partKey = `h-${headOffset}-${part.named ? "1" : "0"}`;
              headOffset += part.text.length;
              return part.named ? (
                <span key={partKey} className="bg-red-700 px-0.5 text-white">
                  {part.text}
                </span>
              ) : (
                <span key={partKey}>{part.text}</span>
              );
            });
          })()}
          {scan.hiddenLength > 0 && (
            <span className="mx-1 bg-amber-900 px-1 text-amber-200">
              […已折叠 {scan.hiddenLength} 字符…]
            </span>
          )}
          {(() => {
            let tailOffset = 0;
            return scan.tail.map((part) => {
              const partKey = `t-${tailOffset}-${part.named ? "1" : "0"}`;
              tailOffset += part.text.length;
              return part.named ? (
                <span key={partKey} className="bg-red-700 px-0.5 text-white">
                  {part.text}
                </span>
              ) : (
                <span key={partKey}>{part.text}</span>
              );
            });
          })()}
        </pre>
      )}

      {hookRows.length > 0 && (
        <div className="mt-2 space-y-1 border border-red-500/50 bg-black/60 p-2 font-code text-[11px]">
          {hookRows.map((row) => (
            <div key={`${row.label}:${row.name ?? ""}:${row.code}`} className="flex gap-2">
              <span className="shrink-0 text-red-300">
                {row.label}
                {row.name ? ` (${row.name})` : ""}:
              </span>
              <span className="break-all text-neutral-100">{row.code}</span>
            </div>
          ))}
        </div>
      )}

      {approval.supportsFeedback && (
        <input
          type="text"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="可选：填写拒绝理由或补充约束..."
          className="select-text-ok mt-2 w-full border border-neutral-600 bg-black/60 px-2 py-1 text-xs text-white outline-none focus:border-amber-400"
        />
      )}

      <div className="mt-2.5 flex flex-wrap gap-2">
        <PixelButton
          variant="green"
          size="sm"
          disabled={props.busy || approval.responseCapability !== "live"}
          onClick={() => props.onRespond(approval.requestId, "accept")}
        >
          允许一次 (Allow)
        </PixelButton>
        <PixelButton
          variant="blue"
          size="sm"
          disabled={props.busy || approval.responseCapability !== "live"}
          onClick={() => props.onRespond(approval.requestId, "acceptForSession")}
        >
          本会话允许
        </PixelButton>
        <PixelButton
          variant="red"
          size="sm"
          disabled={props.busy || approval.responseCapability !== "live"}
          onClick={() =>
            props.onRespond(
              approval.requestId,
              "decline",
              feedback.trim() ? feedback.trim() : undefined,
            )
          }
        >
          拒绝 (Decline)
        </PixelButton>
      </div>
    </div>
  );
}

/** High-contrast structured user input card. */
function UserInputQuestionCard(props: {
  readonly inputRequest: ThreadPendingUserInput;
  readonly busy: boolean;
  readonly onSubmit: (requestId: RuntimeRequestId, answers: Record<string, string>) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});

  return (
    <div className="safety-card border-sky-400 p-3">
      <div className="font-pixel text-xs font-bold text-sky-300">Agent 需要你的确认 / 回答</div>
      <div className="mt-2 space-y-3">
        {props.inputRequest.questions.map((q) => (
          <div key={q.id} className="space-y-1.5">
            <div className="text-xs font-semibold text-white">{q.question}</div>
            {q.options && q.options.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((opt) => {
                  const chosen = answers[q.id] === opt.label;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.label }))}
                      className={`border px-2 py-1 text-left text-xs ${
                        chosen
                          ? "border-sky-300 bg-sky-700 text-white"
                          : "border-neutral-600 bg-black/50 text-neutral-200 hover:border-sky-400"
                      }`}
                    >
                      <div className="font-semibold">{opt.label}</div>
                      {opt.description && (
                        <div className="text-[10px] opacity-80">{opt.description}</div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            <input
              type="text"
              value={answers[q.id] ?? ""}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
              placeholder="或输入自定义回答…"
              className="select-text-ok w-full border border-neutral-600 bg-black/60 px-2 py-1 text-xs text-white outline-none focus:border-sky-400"
            />
          </div>
        ))}
      </div>
      <div className="mt-3 flex justify-end">
        <PixelButton
          variant="blue"
          size="sm"
          disabled={props.busy || props.inputRequest.responseCapability !== "live"}
          onClick={() => props.onSubmit(props.inputRequest.requestId, answers)}
        >
          提交回答
        </PixelButton>
      </div>
    </div>
  );
}

/** High-contrast `userOnly` Secret Request Card — plaintext never enters event log or model context. */
function SecretRequestCard(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly item: Extract<ProjectedTurnItem, { readonly type: "secret_request" }>;
}) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const isPending = props.item.secretStatus === "pending";

  const submit = async (action: "save" | "decline") => {
    setBusy(true);
    setStatusNote(null);
    const res = await runAtomCommand(appAtomRegistry, answerSecretRequestCommand, {
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        turnItemId: props.item.id,
        answer: action === "save" ? { type: "save", secret: value.trim() } : { type: "decline" },
      },
    });
    setBusy(false);
    if (res._tag === "Success") {
      setValue("");
      setStatusNote(action === "save" ? "已安全写入一次性 Secret Store" : "已拒绝提供密钥");
    } else {
      setStatusNote(`操作失败: ${Cause.pretty(res.cause)}`);
    }
  };

  return (
    <div className="safety-card-danger p-3">
      <div className="flex items-center gap-2 text-xs font-bold text-red-300">
        <Lock className="h-4 w-4 shrink-0" />
        <span>仅人工可见密钥请求 ({props.item.label})</span>
        <span className="ml-auto text-[10px] text-neutral-300">[{props.item.secretStatus}]</span>
      </div>
      {props.item.reason && <p className="mt-1 text-xs text-neutral-200">{props.item.reason}</p>}
      <p className="mt-1 text-[11px] text-amber-200/90">
        明文直接存入宿主机 24h 临时密钥库，绝不写入对话历史或发送给上级协调 Agent。
      </p>
      {isPending && (
        <div className="mt-2 flex flex-col gap-2">
          <input
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="输入密钥 / Token / 密码..."
            className="select-text-ok border border-red-400/60 bg-black/70 px-2 py-1.5 font-code text-xs text-white outline-none"
          />
          <div className="flex gap-2">
            <PixelButton
              variant="green"
              size="sm"
              disabled={busy || !value}
              onClick={() => void submit("save")}
            >
              安全提交
            </PixelButton>
            <PixelButton
              variant="red"
              size="sm"
              disabled={busy}
              onClick={() => void submit("decline")}
            >
              拒绝
            </PixelButton>
          </div>
        </div>
      )}
      {statusNote && <div className="mt-1.5 text-[11px] text-emerald-300">{statusNote}</div>}
    </div>
  );
}

export interface ThreadConversationProps {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly shell: EnvironmentThreadShell | null;
  readonly onSettleWithUndo: (envId: EnvironmentId, threadId: ThreadId) => void;
  readonly onForkCreated: (envId: EnvironmentId, newThreadId: ThreadId) => void;
}

export function ThreadConversation(props: ThreadConversationProps) {
  const ref = { environmentId: props.environmentId, threadId: props.threadId };
  const threadState = useAtomValue(environmentThreadDetails.stateAtom(ref));
  const visibleItems = useAtomValue(environmentThreadDetails.visibleTurnItemsAtom(ref));
  const pendingRequests = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref));
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(props.environmentId));

  const projection = Option.getOrNull(threadState.data);
  const thread = projection?.thread ?? null;

  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [threadOverride, setThreadOverride] = useState<{
    readonly threadId: ThreadId;
    readonly model?: ModelSelection | null;
    readonly runtimeMode?: RuntimeMode;
    readonly interactionMode?: ProviderInteractionMode;
  } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const activeOverride =
    threadOverride && threadOverride.threadId === props.threadId ? threadOverride : null;
  const selectedModel =
    activeOverride?.model !== undefined ? activeOverride.model : (thread?.modelSelection ?? null);
  const runtimeMode: RuntimeMode =
    activeOverride?.runtimeMode ?? thread?.runtimeMode ?? "approval-required";
  const interactionMode: ProviderInteractionMode =
    activeOverride?.interactionMode ?? thread?.interactionMode ?? "default";

  const setSelectedModel = (model: ModelSelection | null) =>
    setThreadOverride((prev) => ({
      ...(prev?.threadId === props.threadId ? prev : {}),
      threadId: props.threadId,
      model,
    }));
  const setRuntimeMode = (nextMode: RuntimeMode) =>
    setThreadOverride((prev) => ({
      ...(prev?.threadId === props.threadId ? prev : {}),
      threadId: props.threadId,
      runtimeMode: nextMode,
    }));
  const setInteractionMode = (nextMode: ProviderInteractionMode) =>
    setThreadOverride((prev) => ({
      ...(prev?.threadId === props.threadId ? prev : {}),
      threadId: props.threadId,
      interactionMode: nextMode,
    }));

  // Mark thread visited when opened so ripe gold glow clears faithfully per T3 semantics
  useEffect(() => {
    void runAtomCommand(appAtomRegistry, threadEnvironment.visit, {
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        visitedAt: new Date().toISOString(),
        opened: true,
      },
    });
  }, [props.environmentId, props.threadId]);

  const itemCount = visibleItems.length;
  useEffect(() => {
    if (itemCount > 0) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [itemCount]);

  const providers = serverConfig?.providers ?? [];
  const activeProvider =
    providers.find((p) => p.instanceId === selectedModel?.instanceId) ?? providers[0] ?? null;
  const supportedRuntimeModes = activeProvider?.supportedRuntimeModes;
  const visibleRuntimeModes =
    supportedRuntimeModes && supportedRuntimeModes.length > 0
      ? RUNTIME_MODES.filter((m) => supportedRuntimeModes.includes(m.value))
      : RUNTIME_MODES;
  const showPlanToggle = activeProvider?.showInteractionModeToggle !== false;
  const supportsRollback = activeProvider?.supportsConversationRollback !== false;
  const activeRun =
    projection?.runs.find(
      (r) =>
        r.status === "preparing" ||
        r.status === "queued" ||
        r.status === "starting" ||
        r.status === "running" ||
        r.status === "waiting",
    ) ?? null;

  const isPinned = props.shell?.source.pinnedAt != null;
  const isSettled = props.shell ? isThreadSettled(props.shell) : false;

  const sendMessage = async (modeOverride?: "auto" | "steer" | "queue", customText?: string) => {
    const text = (customText ?? draft).trim();
    if (!text) return;
    setBusy(true);
    setFeedbackBanner(null);
    const res = await runAtomCommand(appAtomRegistry, threadEnvironment.startTurn, {
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        message: {
          messageId: MessageId.make(randomUUID()),
          role: "user",
          text,
          attachments: [],
        },
        ...(selectedModel ? { modelSelection: selectedModel } : {}),
        runtimeMode,
        interactionMode,
        dispatchMode: modeOverride ?? "auto",
      },
    });
    setBusy(false);
    if (res._tag === "Success") {
      if (!customText) setDraft("");
    } else {
      setFeedbackBanner(`发送失败: ${Cause.pretty(res.cause)}`);
    }
  };

  const handleInterrupt = async () => {
    setBusy(true);
    await runAtomCommand(appAtomRegistry, threadEnvironment.interruptTurn, {
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        ...(activeRun ? { runId: activeRun.id } : {}),
      },
    });
    setBusy(false);
  };

  const handleApproval = async (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
    feedback?: string,
  ) => {
    setBusy(true);
    const res = await runAtomCommand(appAtomRegistry, threadEnvironment.respondToApproval, {
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        requestId,
        decision,
        ...(feedback ? { feedback } : {}),
      },
    });
    setBusy(false);
    if (res._tag === "Failure") {
      setFeedbackBanner(`审批提交失败: ${Cause.pretty(res.cause)}`);
    }
  };

  const handleUserInput = async (requestId: RuntimeRequestId, answers: Record<string, string>) => {
    setBusy(true);
    const res = await runAtomCommand(appAtomRegistry, threadEnvironment.respondToUserInput, {
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        requestId,
        answers,
      },
    });
    setBusy(false);
    if (res._tag === "Failure") {
      setFeedbackBanner(`回答提交失败: ${Cause.pretty(res.cause)}`);
    }
  };

  const handleTogglePin = async () => {
    await runAtomCommand(
      appAtomRegistry,
      isPinned ? threadEnvironment.unpin : threadEnvironment.pin,
      {
        environmentId: props.environmentId,
        input: { threadId: props.threadId },
      },
    );
  };

  const handleSnooze1h = async () => {
    const until = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await runAtomCommand(appAtomRegistry, threadEnvironment.snooze, {
      environmentId: props.environmentId,
      input: { threadId: props.threadId, snoozedUntil: until },
    });
    setFeedbackBanner("已放入覆膜床休眠 1 小时（有新审批/报错会自动醒来）。");
  };

  const handleForkLatest = async () => {
    const latestRun = projection?.runs.at(-1);
    if (!latestRun) return;
    const newId = randomUUID() as ThreadId;
    const res = await runAtomCommand(appAtomRegistry, threadEnvironment.forkFromRun, {
      environmentId: props.environmentId,
      input: {
        sourceThreadId: props.threadId,
        targetThreadId: newId,
        runId: latestRun.id,
      },
    });
    if (res._tag === "Success") {
      props.onForkCreated(props.environmentId, newId);
    } else {
      setFeedbackBanner(`分叉失败: ${Cause.pretty(res.cause)}`);
    }
  };

  const handleRollback = async (checkpointId: string) => {
    if (!window.confirm("确认回滚到此检查点？这将还原工作区文件与支持回滚的会话状态。")) {
      return;
    }
    const res = await runAtomCommand(appAtomRegistry, threadEnvironment.revertCheckpoint, {
      environmentId: props.environmentId,
      input: {
        threadId: props.threadId,
        checkpointId,
        restoreFiles: true,
      },
    });
    if (res._tag === "Failure") {
      setFeedbackBanner(`回滚失败: ${Cause.pretty(res.cause)}`);
    }
  };

  const handleLoadEarlier = async () => {
    await runAtomCommand(appAtomRegistry, threadEnvironment.loadEarlierHistory, {
      environmentId: props.environmentId,
      input: { threadId: props.threadId },
    });
  };

  const goalProgress = props.shell ? computeThreadProgress(props.shell) : null;

  return (
    <div className="flex h-full flex-col">
      {/* Real T3 Thread Lifecycle Action Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b-2 border-[#7d4f32] bg-[#efe0bd] px-2.5 py-1.5">
        <PixelButton
          variant={isPinned ? "blue" : "default"}
          size="sm"
          onClick={() => void handleTogglePin()}
        >
          <Pin className="h-3 w-3" />
          <span>{isPinned ? "移出温室" : "置顶"}</span>
        </PixelButton>
        <PixelButton
          variant={isSettled ? "default" : "amber"}
          size="sm"
          onClick={() => {
            if (isSettled) {
              void runAtomCommand(appAtomRegistry, threadEnvironment.unsettle, {
                environmentId: props.environmentId,
                input: { threadId: props.threadId, reason: "user" },
              });
            } else {
              props.onSettleWithUndo(props.environmentId, props.threadId);
            }
          }}
        >
          <Archive className="h-3 w-3" />
          <span>{isSettled ? "重新激活" : "收获 / Settle"}</span>
        </PixelButton>
        <PixelButton variant="default" size="sm" onClick={() => void handleSnooze1h()}>
          <Clock className="h-3 w-3" />
          <span>休眠 1h</span>
        </PixelButton>
        <PixelButton
          variant="default"
          size="sm"
          disabled={!projection?.runs.length}
          onClick={() => void handleForkLatest()}
        >
          <GitFork className="h-3 w-3" />
          <span>分枝 Fork</span>
        </PixelButton>
        <PixelButton
          variant="default"
          size="sm"
          disabled={busy}
          onClick={() => void sendMessage("auto", "/compact")}
          title="触发 Provider 原生上下文压缩 (/compact)"
        >
          <span>压缩 /compact</span>
        </PixelButton>
        <span className="ml-auto font-pixel text-[10px] text-[#6c4d39]">
          同步: {threadState.status}
        </span>
      </div>

      {/* Real Goal Token Budget progress bar (ONLY shown when server supplies goal.tokenBudget) */}
      {goalProgress !== null && (
        <div className="border-b border-[#d8c092] bg-[#f4e5c3] px-3 py-1.5">
          <PixelProgressBar
            value={goalProgress}
            tone={goalProgress > 0.85 ? "amber" : "green"}
            label={`Goal 预算 ${Math.round(goalProgress * 100)}%`}
          />
        </div>
      )}

      {/* Timeline */}
      <div className="px-scroll flex-1 space-y-2.5 overflow-y-auto bg-[#fbf3df] p-3">
        {threadState.history.hasMoreHistory && (
          <div className="flex justify-center">
            <PixelButton variant="default" size="sm" onClick={() => void handleLoadEarlier()}>
              加载更早历史消息…
            </PixelButton>
          </div>
        )}

        {visibleItems.length === 0 && threadState.status !== "live" && (
          <div className="py-8 text-center text-xs text-[#6c4d39]">正在同步实时对话投影…</div>
        )}

        {visibleItems.map((entry) => {
          const item = entry.item;
          if (item.type === "user_message") {
            return (
              <div
                key={item.id}
                className="ml-6 border-2 border-[#4a2d1f] bg-[#e9f5dc] p-2.5 text-[13px] text-[#1e2d18]"
              >
                <div className="font-pixel mb-1 text-[10px] text-[#2e6535]">你</div>
                <div className="select-text-ok whitespace-pre-wrap break-words">{item.text}</div>
              </div>
            );
          }

          if (item.type === "assistant_message") {
            return (
              <div
                key={item.id}
                className="mr-4 border-2 border-[#7d4f32] bg-[#fffdf7] p-2.5 shadow-[2px_2px_0_rgba(74,45,31,0.18)]"
              >
                <div className="font-pixel mb-1 text-[10px] text-[#7d4f32]">Agent</div>
                <StreamingAssistantMessage
                  environmentId={props.environmentId}
                  threadId={props.threadId}
                  itemId={item.id}
                  fallbackText={item.text}
                />
              </div>
            );
          }

          if (item.type === "command_execution") {
            return (
              <CommandExecutionRow
                key={item.id}
                environmentId={props.environmentId}
                threadId={props.threadId}
                item={item}
              />
            );
          }

          if (item.type === "file_change") {
            return (
              <div
                key={item.id}
                className="border border-[#a26d44] bg-[#f4e7c9] px-2.5 py-1.5 font-code text-[11px] text-[#3a2414]"
              >
                文件变更 ({item.operation ?? "edit"}):{" "}
                <span className="font-bold">{item.fileName}</span>
                {item.additions !== undefined || item.deletions !== undefined ? (
                  <span className="ml-2 text-[10px]">
                    +{item.additions ?? 0} / -{item.deletions ?? 0}
                  </span>
                ) : null}
              </div>
            );
          }

          if (item.type === "reasoning") {
            return (
              <details
                key={item.id}
                className="border border-dashed border-[#a26d44] bg-[#f6ecd4] px-2.5 py-1.5 text-xs text-[#5c3e2c]"
              >
                <summary className="cursor-pointer font-semibold">思考过程 (Reasoning)</summary>
                <div className="select-text-ok mt-1 whitespace-pre-wrap text-[11px]">
                  {item.text}
                </div>
              </details>
            );
          }

          if (item.type === "checkpoint") {
            return (
              <div
                key={item.id}
                className="flex items-center justify-between border border-[#7d4f32] bg-[#efe0bd] px-2.5 py-1 text-[11px]"
              >
                <span>
                  检查点 #{item.ordinal} · {item.files?.length ?? 0} 个文件快照
                </span>
                {supportsRollback && (
                  <PixelButton
                    variant="default"
                    size="sm"
                    onClick={() => void handleRollback(item.checkpointId)}
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>回滚</span>
                  </PixelButton>
                )}
              </div>
            );
          }

          if (item.type === "compaction") {
            return (
              <div
                key={item.id}
                className="border-y border-dashed border-[#7d4f32] py-1 text-center font-pixel text-[10px] text-[#6c4d39]"
              >
                ── 上下文已压缩 ({item.beforeTokenCount ?? "?"} → {item.afterTokenCount ?? "?"}{" "}
                tokens) ──
              </div>
            );
          }

          if (item.type === "proposed_plan") {
            return (
              <div key={item.id} className="border-2 border-[#3888d4] bg-[#eef7ff] p-2.5 text-xs">
                <div className="font-pixel mb-1 font-bold text-[#1f538c]">
                  提议计划 (Proposed Plan)
                </div>
                <div className="select-text-ok whitespace-pre-wrap text-[#1e293b]">
                  {item.markdown}
                </div>
              </div>
            );
          }

          if (item.type === "secret_request") {
            return (
              <SecretRequestCard
                key={item.id}
                environmentId={props.environmentId}
                threadId={props.threadId}
                item={item}
              />
            );
          }

          if (item.type === "error") {
            return (
              <div
                key={item.id}
                className="safety-card-danger flex items-start gap-2 p-2.5 text-xs"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <div className="select-text-ok break-words">{item.failure.message}</div>
              </div>
            );
          }

          if (item.type === "subagent") {
            return (
              <div
                key={item.id}
                className="border border-[#4e9e42] bg-[#edf8e8] px-2.5 py-1.5 text-xs text-[#234d20]"
              >
                子任务：{item.title || item.prompt.slice(0, 80)} [{item.status}]
              </div>
            );
          }

          return null;
        })}

        {/* High-contrast live approvals & user input requests */}
        {(pendingRequests?.approvals ?? []).map((approval) => (
          <HighContrastApprovalCard
            key={approval.requestId}
            approval={approval}
            busy={busy}
            onRespond={(id, decision, fb) => void handleApproval(id, decision, fb)}
          />
        ))}
        {(pendingRequests?.userInputs ?? []).map((inp) => (
          <UserInputQuestionCard
            key={inp.requestId}
            inputRequest={inp}
            busy={busy}
            onSubmit={(id, ans) => void handleUserInput(id, ans)}
          />
        ))}

        <div ref={endRef} />
      </div>

      {feedbackBanner && (
        <div className="border-t-2 border-[#b45309] bg-[#fef3c7] px-3 py-1.5 text-xs text-[#78350f]">
          {feedbackBanner}
        </div>
      )}

      {/* Real T3 Composer */}
      <div className="border-t-2 border-[#4a2d1f] bg-[#efe0bd] p-2.5">
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
          {/* Provider / Model selector (real server providers) */}
          <select
            value={selectedModel ? `${selectedModel.instanceId}::${selectedModel.model}` : ""}
            onChange={(e) => {
              const [instanceId, model] = e.target.value.split("::");
              if (!instanceId || !model) return;
              const next: ModelSelection = {
                instanceId: instanceId as ModelSelection["instanceId"],
                model,
              };
              setSelectedModel(next);
              void runAtomCommand(appAtomRegistry, threadEnvironment.setModelSelection, {
                environmentId: props.environmentId,
                input: { threadId: props.threadId, modelSelection: next },
              });
            }}
            className="max-w-44 border-2 border-[#4a2d1f] bg-[#fff9ea] px-1.5 py-0.5 text-[11px] text-[#2c1b12]"
          >
            {providers.flatMap((p) =>
              p.models.map((m) => (
                <option key={`${p.instanceId}::${m.slug}`} value={`${p.instanceId}::${m.slug}`}>
                  {p.displayName ?? p.instanceId} / {m.name}
                </option>
              )),
            )}
            {providers.length === 0 && selectedModel && (
              <option value={`${selectedModel.instanceId}::${selectedModel.model}`}>
                {selectedModel.model}
              </option>
            )}
          </select>

          {/* RuntimeMode selector */}
          <select
            value={runtimeMode}
            onChange={(e) => {
              const next = e.target.value as RuntimeMode;
              setRuntimeMode(next);
              void runAtomCommand(appAtomRegistry, threadEnvironment.setRuntimeMode, {
                environmentId: props.environmentId,
                input: { threadId: props.threadId, runtimeMode: next },
              });
            }}
            className="border-2 border-[#4a2d1f] bg-[#fff9ea] px-1.5 py-0.5 text-[11px] text-[#2c1b12]"
          >
            {visibleRuntimeModes.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          {/* Plan vs Default toggle (capability-gated by provider.showInteractionModeToggle) */}
          {showPlanToggle && (
            <PixelSwitch
              checked={interactionMode === "plan"}
              onChange={(checked) => {
                const next: ProviderInteractionMode = checked ? "plan" : "default";
                setInteractionMode(next);
                void runAtomCommand(appAtomRegistry, threadEnvironment.setInteractionMode, {
                  environmentId: props.environmentId,
                  input: { threadId: props.threadId, interactionMode: next },
                });
              }}
              label="Plan 模式"
            />
          )}
        </div>

        <textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void sendMessage();
            }
          }}
          placeholder={
            activeRun
              ? "任务正在运行中：输入补充指令以 Steer 插话或排队 (⌘↵)…"
              : "输入指令发给 Agent (⌘↵ 发送)…"
          }
          className="px-frame-inset select-text-ok w-full resize-none p-2 text-xs"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {activeRun && (
              <>
                <PixelButton
                  variant="red"
                  size="sm"
                  disabled={busy}
                  onClick={() => void handleInterrupt()}
                >
                  <Square className="h-3 w-3" />
                  <span>停止当前回合</span>
                </PixelButton>
                <PixelButton
                  variant="amber"
                  size="sm"
                  disabled={busy || !draft.trim()}
                  onClick={() => void sendMessage("steer")}
                >
                  <span>插话 Steer</span>
                </PixelButton>
              </>
            )}
          </div>
          <PixelButton
            variant="green"
            size="sm"
            disabled={busy || !draft.trim()}
            onClick={() => void sendMessage()}
          >
            <Send className="h-3 w-3" />
            <span>{activeRun ? "排队发送" : "发送"}</span>
            <PixelKeycap>⌘↵</PixelKeycap>
          </PixelButton>
        </div>
      </div>
    </div>
  );
}
