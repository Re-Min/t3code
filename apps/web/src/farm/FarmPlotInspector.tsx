import { useAtomValue } from "@effect/atom-react";
import { worktreeSetupStageLabel } from "@t3tools/client-runtime/contract-labels";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { formatWorkingDurationLabel } from "@t3tools/client-runtime/state/models";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadStructure } from "@t3tools/client-runtime/state/shell";
import { limitRecoveryOwnsSnooze } from "@t3tools/client-runtime/state/thread-execution";
import { PUSH_HOOKS_APPROVAL_QUESTION } from "@t3tools/client-runtime/state/thread-requests";
import { canSnooze, snoozeWakeLabel } from "@t3tools/client-runtime/state/thread-settled";
import {
  pullRequestListLines,
  resolveThreadCurrentPullRequestLink,
  resolveThreadPullRequestChains,
  threadPullRequestKeyOf,
} from "@t3tools/client-runtime/thread-pull-requests";
import {
  AuthOrchestrationOperateScope,
  AuthPreviewOperateScope,
  AuthSourceControlWriteScope,
  AuthTerminalOperateScope,
} from "@t3tools/contracts/auth";
import type {
  EnvironmentId,
  GuestMessageId,
  RuntimeRequestId,
  ThreadId,
} from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { threadIssueKeyOf, type ThreadIssueLink } from "@t3tools/contracts/issue";
import type { OrchestrationV2LimitRecoveryUpdate } from "@t3tools/contracts/orchestrationV2";
import type { DiscoveredLocalServer } from "@t3tools/contracts/preview";
import type { ProjectScript } from "@t3tools/contracts/project";
import type { ProviderApprovalDecision } from "@t3tools/contracts/providerPolicy";
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import type { T3ProjectFileScript } from "@t3tools/contracts/t3ProjectFile";
import type { ThreadPullRequestLink } from "@t3tools/contracts/threadPullRequest";
import { projectScriptTerminalInput, resolveProjectScripts } from "@t3tools/shared/projectScripts";
import { T, msg, part, plural, useGT, useMessages } from "gt-react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BotIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  Code2Icon,
  CopyIcon,
  DownloadIcon,
  EllipsisIcon,
  EyeIcon,
  EyeOffIcon,
  FileDiffIcon,
  GitBranchIcon,
  GlobeIcon,
  MessageSquareIcon,
  OctagonAlertIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  RotateCcwIcon,
  SendHorizontalIcon,
  SettingsIcon,
  SquareIcon,
  SunIcon,
  TerminalIcon,
  Trash2Icon,
  XIcon,
  ZoomInIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { resolveDiscoveredServerUrl } from "~/browser/browserTargetResolver";
import { openUrlInPreview } from "~/browser/openFileInPreview";
import { isPreviewAvailableFor } from "~/browser/previewRuntime";
import { ApprovalText } from "~/components/chat/ApprovalText";
import { ChildThreadApprovals } from "~/components/chat/ChildThreadApprovals";
import { ComposerPendingApprovalActions } from "~/components/chat/ComposerPendingApprovalActions";
import { PushHooksApprovalDetails } from "~/components/chat/PushHooksApprovalDetails";
import { useForceStopThread } from "~/components/chat/useForceStopThread";
import { requestCustomSnooze } from "~/components/customSnoozeDialogStore";
import { IssueGlyph } from "~/components/issue/issuePresentation";
import { openDiscoveredPort } from "~/components/preview/openDiscoveredPort";
import { ScriptIcon } from "~/components/projectScriptEditor";
import { PullRequestGlyph } from "~/components/pullRequest/pullRequestIcons";
import { pickSnoozePreset, resolveSnoozePresets } from "~/components/Sidebar.snooze";
import { useThreadTerminalActions } from "~/components/terminal/useThreadTerminalActions";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { toastManager } from "~/components/ui/toast";
import { openInEditorMenuLabel } from "~/editorLabels";
import { useOpenInPreferredEditor, usePreferredEditor } from "~/editorPreferences";
import { writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import { useDeadlinePassed } from "~/hooks/useDeadline";
import { useNowSecond } from "~/hooks/useNowSecond";
import { useProjectPin } from "~/hooks/useProjectGroupUpdate";
import { useClientSettings } from "~/hooks/useSettings";
import { useT3ProjectFileState } from "~/hooks/useT3ProjectFileScripts";
import { useThreadActionMenu } from "~/hooks/useThreadActionMenu";
import { useThreadActions } from "~/hooks/useThreadActions";
import { newMessageId } from "~/lib/utils";
import { useThreadDiscoveredPorts } from "~/portDiscoveryState";
import { useRightPanelStore } from "~/rightPanelStore";
import { derivePendingApprovals } from "~/session-logic";
import { useProject } from "~/state/entities";
import { environmentPresentations } from "~/state/presentation";
import { previewEnvironment } from "~/state/preview";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useEnvironmentScope } from "~/state/session";
import { useThreadRunningTerminalIds } from "~/state/terminalSessions";
import {
  childThreadApprovalsAtom,
  environmentThreadDetails,
  threadEnvironment,
} from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import { vcsEnvironment } from "~/state/vcs";
import { useTerminalUiStateStore } from "~/terminalUiStateStore";
import { formatUpcomingTimestamp } from "~/timestampFormat";
import { DEFAULT_INTERACTION_MODE, DEFAULT_RUNTIME_MODE } from "~/types";
import {
  isPlotActiveWorkStage,
  type FarmDraftPlot,
  type FarmPlotItem,
  type FarmPlotStage,
  type FarmProjectPlot,
  type FarmThreadPlot,
} from "./farmProjection";

export function farmStageBadgeVariant(
  stage: FarmPlotStage,
): "warning" | "error" | "info" | "success" | "secondary" {
  switch (stage) {
    case "approval":
    case "action":
    case "request":
    case "limited":
    case "woke":
      return "warning";
    case "failed":
      return "error";
    case "input":
    case "preparing":
    case "working":
    case "waiting":
      return "info";
    case "plan":
    case "ripe_unseen":
      return "success";
    case "offline":
    case "ready":
    case "sprout":
    case "snoozed":
    case "settled":
      return "secondary";
  }
}

export function useFarmStageLabel(): (stage: FarmPlotStage) => string {
  const gt = useGT();
  return (stage: FarmPlotStage): string => {
    switch (stage) {
      case "approval":
        return gt`Needs approval`;
      case "action":
        return gt`Needs action`;
      case "input":
        return gt`Needs input`;
      case "request":
        return gt`Guest message`;
      case "plan":
        return gt`Review plan`;
      case "failed":
        return gt`Failed`;
      case "limited":
        return gt`Usage limit`;
      case "offline":
        return gt`Offline`;
      case "preparing":
        return gt`Setting up`;
      case "working":
        return gt`Working`;
      case "waiting":
        return gt`Waiting`;
      case "woke":
        return gt`Woke`;
      case "ripe_unseen":
        return gt`Ready · New`;
      case "ready":
        return gt`Ready`;
      case "sprout":
        return gt`New`;
      case "snoozed":
        return gt`Snoozed`;
      case "settled":
        return gt`Settled`;
    }
  };
}

function redactBroadcastHomePath(workspaceRoot: string, broadcastMode: boolean): string {
  if (!broadcastMode) return workspaceRoot;
  return workspaceRoot
    .replace(/^\/Users\/[^/]+/, "~")
    .replace(/^\/home\/[^/]+/, "~")
    .replace(/^[A-Za-z]:\\Users\\[^\\]+/, "~");
}

function WorkingDurationTag({ startedAt }: { readonly startedAt: string }) {
  const m = useMessages();
  const nowMs = useNowSecond();
  const startMs = Date.parse(startedAt);
  if (!Number.isFinite(startMs)) return null;
  const elapsed = Math.max(0, nowMs - startMs);
  return (
    <span className="shrink-0 font-mono text-2xs text-muted-foreground tabular-nums">
      {formatWorkingDurationLabel(elapsed, m)}
    </span>
  );
}

const selectGuestShare = (thread: EnvironmentThreadStructure | null) =>
  thread?.projection.thread.guestShare ?? null;

const selectLatestAssistantSnippet = (thread: EnvironmentThreadStructure | null): string | null => {
  const messages = thread?.projection.messages;
  if (!messages || messages.length === 0) return null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message?.role === "assistant") {
      const cleaned = message.text.trim().replace(/\s+/g, " ");
      if (cleaned.length > 0) return cleaned;
    }
  }
  return null;
};

export interface FarmPlotInspectorProps {
  readonly plot: Exclude<FarmPlotItem, { readonly kind: "empty" }>;
  readonly nowIso: string;
  readonly broadcastMode?: boolean;
  readonly renameRequestToken?: number | null;
  readonly onConsumeRenameRequest?: () => void;
  readonly onClose: () => void;
  readonly onOpenThread: (ref: ScopedThreadRef) => void;
  readonly onOpenDraft?: (draftId: string) => void;
  readonly onDiscardDraft?: (draftId: string) => void;
  readonly onZoomProject: (projectKey: string) => void;
  readonly onNewThreadInProject: (plot: FarmProjectPlot) => void;
  readonly onOpenProjectSettings?: (plot: FarmProjectPlot) => void;
  readonly onPreparingStagesChange?: (stagesDone: number | null) => void;
}

export function FarmPlotInspector(props: FarmPlotInspectorProps) {
  if (props.plot.kind === "thread") {
    return (
      <ThreadPlotInspector
        key={props.plot.key}
        plot={props.plot}
        nowIso={props.nowIso}
        broadcastMode={props.broadcastMode ?? false}
        renameRequestToken={props.renameRequestToken ?? null}
        onConsumeRenameRequest={props.onConsumeRenameRequest}
        onClose={props.onClose}
        onOpenThread={props.onOpenThread}
        onPreparingStagesChange={props.onPreparingStagesChange}
      />
    );
  }
  if (props.plot.kind === "draft") {
    const draftPlot = props.plot;
    return (
      <DraftPlotInspector
        key={draftPlot.key}
        plot={draftPlot}
        broadcastMode={props.broadcastMode ?? false}
        onClose={props.onClose}
        onOpenDraft={() => props.onOpenDraft?.(draftPlot.draftId)}
        onDiscardDraft={() => props.onDiscardDraft?.(draftPlot.draftId)}
      />
    );
  }
  const projectPlot = props.plot;
  return (
    <ProjectPlotInspector
      key={projectPlot.key}
      plot={projectPlot}
      broadcastMode={props.broadcastMode ?? false}
      onClose={props.onClose}
      onZoomIn={() => props.onZoomProject(projectPlot.key)}
      onNewThread={() => props.onNewThreadInProject(projectPlot)}
      onOpenThread={props.onOpenThread}
      onOpenSettings={() => props.onOpenProjectSettings?.(projectPlot)}
    />
  );
}

function ThreadPlotInspector({
  plot,
  nowIso,
  broadcastMode,
  renameRequestToken,
  onConsumeRenameRequest,
  onClose,
  onOpenThread,
  onPreparingStagesChange,
}: {
  readonly plot: FarmThreadPlot;
  readonly nowIso: string;
  readonly broadcastMode: boolean;
  readonly renameRequestToken: number | null;
  readonly onConsumeRenameRequest?: (() => void) | undefined;
  readonly onClose: () => void;
  readonly onOpenThread: (ref: ScopedThreadRef) => void;
  readonly onPreparingStagesChange?: ((stagesDone: number | null) => void) | undefined;
}) {
  const gt = useGT();
  const m = useMessages();
  const stageLabel = useFarmStageLabel();
  const threadRef = scopeThreadRef(plot.environmentId, plot.threadId);
  const projectRef = scopeProjectRef(plot.environmentId, plot.projectId);
  const project = useProject(projectRef);
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(plot.environmentId));
  const threadActions = useThreadActions();
  const terminalActions = useThreadTerminalActions(threadRef);
  const timestampFormat = useClientSettings((s) => s.timestampFormat);
  const canOperate = useEnvironmentScope(plot.environmentId, AuthOrchestrationOperateScope);
  const canWriteVcs = useEnvironmentScope(plot.environmentId, AuthSourceControlWriteScope);
  const canOpenPreview = useEnvironmentScope(plot.environmentId, AuthPreviewOperateScope);
  const canOperateTerminal = useEnvironmentScope(plot.environmentId, AuthTerminalOperateScope);
  const canStopServer = useAtomValue(
    previewEnvironment.stopLocalServer.permissionAtom(plot.environmentId),
  );
  const supportsStopServer = serverConfig?.environment.capabilities.localServerStop === true;
  const offersIssues = useAtomValue(
    environmentPresentations.serverConfigsAtom,
    (configs) => configs.get(plot.environmentId)?.environment.capabilities.issues === true,
  );

  // Lazy per-selected-thread subscriptions: 0 extra streams for unselected courtyard plots.
  const pendingRequests = useAtomValue(environmentThreadDetails.pendingRequestsAtom(threadRef));
  const childApprovals = useAtomValue(childThreadApprovalsAtom(threadRef));
  const runStop = useAtomValue(environmentThreadDetails.runStopAtom(threadRef));
  const guestShare = useAtomValue(
    environmentThreadDetails.quietThreadAtom(threadRef),
    selectGuestShare,
  );
  const latestAssistantSnippet = useAtomValue(
    environmentThreadDetails.quietThreadAtom(threadRef),
    selectLatestAssistantSnippet,
  );
  const discoveredPorts = useThreadDiscoveredPorts({
    environmentId: plot.environmentId,
    threadId: plot.threadId,
  });
  const runningTerminalIds = useThreadRunningTerminalIds({
    environmentId: plot.environmentId,
    threadId: plot.threadId,
  });
  const gitCwd = plot.worktreePath ?? project?.workspaceRoot ?? null;
  const vcsStatusQuery = useEnvironmentQuery(
    gitCwd
      ? vcsEnvironment.status({
          environmentId: plot.environmentId,
          input: { cwd: gitCwd, includeRemote: true, omitWorkingTreeFiles: false },
        })
      : null,
  );
  const vcsStatus = vcsStatusQuery.isSuccess ? vcsStatusQuery.data : null;
  const worktreeSetupQuery = useEnvironmentQuery(
    plot.stage === "preparing"
      ? vcsEnvironment.worktreeSetup({
          environmentId: plot.environmentId,
          input: { threadId: plot.threadId },
        })
      : null,
  );
  const worktreeSetup = worktreeSetupQuery.isSuccess ? worktreeSetupQuery.data : null;

  const projectScripts = project
    ? resolveProjectScripts(serverConfig?.settings ?? DEFAULT_SERVER_SETTINGS, project)
    : [];
  const t3ProjectFile = useT3ProjectFileState(plot.environmentId, gitCwd);
  const savedScriptNames = new Set(projectScripts.map((script) => script.name.toLowerCase()));
  const unimportedFileScripts = t3ProjectFile.scripts.filter(
    (script) => !savedScriptNames.has(script.name.toLowerCase()),
  );

  const availableEditors = serverConfig?.availableEditors ?? [];
  const [preferredEditor] = usePreferredEditor(availableEditors);
  const openInPreferredEditor = useOpenInPreferredEditor(
    plot.environmentId,
    availableEditors,
    project?.workspaceRoot ?? undefined,
  );

  const completedSetupStages =
    worktreeSetup?.stages.filter((stage) => stage.status === "done" || stage.status === "skipped")
      .length ?? null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- forwards selected plot's live worktree setup stage count to the canvas progress bar
  useEffect(() => {
    onPreparingStagesChange?.(plot.stage === "preparing" ? completedSetupStages : null);
    return () => {
      onPreparingStagesChange?.(null);
    };
  }, [completedSetupStages, onPreparingStagesChange, plot.stage]);

  const respondToApproval = useOrchestrationCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const resolveGuestMessage = useOrchestrationCommand(threadEnvironment.resolveGuestMessage, {
    label: "resolve guest message",
  });
  const updateMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, {
    reportFailure: false,
  });
  const interruptTurn = useOrchestrationCommand(threadEnvironment.interruptTurn, {
    reportFailure: false,
  });
  const cancelWorktreeSetup = useAtomCommand(vcsEnvironment.cancelWorktreeSetup, {
    reportFailure: false,
  });
  const pullRepo = useAtomCommand(vcsEnvironment.pull, { reportFailure: false });
  const watchPullRequest = useAtomCommand(threadEnvironment.watchPullRequest, {
    reportFailure: false,
  });
  const openPreview = useAtomCommand(previewEnvironment.open, { reportFailure: false });
  const stopLocalServer = useAtomCommand(previewEnvironment.stopLocalServer, {
    reportFailure: false,
  });
  const { canForceStop, stoppingThreadId, forceStopThread } = useForceStopThread(
    plot.environmentId,
  );
  const [renamingTitle, setRenamingTitle] = useState<string | null>(null);
  const [handledRenameToken, setHandledRenameToken] = useState<number | null>(null);
  const [showChangedFiles, setShowChangedFiles] = useState(false);
  const [quickReplyText, setQuickReplyText] = useState("");
  const [sendingQuickReply, setSendingQuickReply] = useState(false);
  const renameCommittedRef = useRef(false);

  const startRename = () => {
    if (!canOperate) return;
    renameCommittedRef.current = false;
    setRenamingTitle(plot.label);
  };

  if (renameRequestToken !== null && renameRequestToken !== handledRenameToken) {
    setHandledRenameToken(renameRequestToken);
    if (canOperate) {
      setRenamingTitle(plot.label);
    }
  }

  const commitRename = (rawTitle: string) => {
    setRenamingTitle(null);
    onConsumeRenameRequest?.();
    if (!canOperate) return;
    const trimmed = rawTitle.trim();
    if (trimmed.length === 0) {
      toastManager.add({ type: "warning", title: gt`Thread title cannot be empty` });
      return;
    }
    if (trimmed === plot.label) return;
    void updateMetadata({
      environmentId: plot.environmentId,
      input: { threadId: plot.threadId, title: trimmed },
    }).then((result) => {
      if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
        toastManager.add({
          type: "error",
          title: gt`Failed to rename thread`,
          description:
            thrownErrorMessage(squashAtomCommandFailure(result), m) ?? gt`An error occurred.`,
        });
      }
    });
  };

  const actionMenu = useThreadActionMenu({
    threadRef,
    projectCwd: gitCwd,
    onStartRename: canOperate ? startRename : undefined,
    canShareWithGuest: true,
  });

  const [respondingApprovalId, setRespondingApprovalId] = useState<RuntimeRequestId | null>(null);
  const [busyGuestIds, setBusyGuestIds] = useState<ReadonlySet<GuestMessageId>>(() => new Set());
  const [limitBusy, setLimitBusy] = useState<"resume" | "snooze" | null>(null);
  const [stopping, setStopping] = useState(false);
  const [pullingVcs, setPullingVcs] = useState(false);
  const [watchingPrKey, setWatchingPrKey] = useState<string | null>(null);
  const [stoppingServerKey, setStoppingServerKey] = useState<string | null>(null);
  const [runningScriptId, setRunningScriptId] = useState<string | null>(null);

  const pendingApprovals = derivePendingApprovals(pendingRequests?.approvals ?? []);
  const activeApproval = pendingApprovals[0] ?? null;
  const pendingGuestMessages =
    guestShare?.messages.filter((message) => message.status === "pending") ?? [];

  const canSnoozeNow = canSnooze(plot.thread, { now: nowIso });
  const snoozePresets = resolveSnoozePresets(
    new Date(nowIso),
    timestampFormat,
    plot.environmentId,
    m,
  );

  const limitResetAt = plot.usageLimitResetAt;
  const limitResetMs = limitResetAt ? Date.parse(limitResetAt) : null;
  const limitResetPassed = useDeadlinePassed(
    limitResetMs !== null && Number.isFinite(limitResetMs) ? limitResetMs : null,
  );
  const limitRunId = plot.thread.latestRun?.runId ?? plot.thread.limitRecovery?.runId ?? null;
  const limitScheduledResume =
    limitRunId !== null &&
    limitResetAt !== null &&
    plot.thread.limitRecovery?.runId === limitRunId &&
    plot.thread.limitRecovery.resetAt === limitResetAt &&
    plot.thread.limitRecovery.autoResume;
  const limitSnoozed =
    limitRunId !== null &&
    limitResetAt !== null &&
    limitRecoveryOwnsSnooze({
      runId: limitRunId,
      resetAt: limitResetAt,
      recovery: plot.thread.limitRecovery ?? null,
      snoozedUntil: plot.snoozedUntil,
    }) &&
    !limitResetPassed;

  const activeWork = isPlotActiveWorkStage(plot.stage);
  const isUnresponsiveStop = runStop?.state === "unresponsive";

  const openWithSurface = (surface: "diff" | "terminal" | "subagents" | "pull-request") => {
    if (surface === "terminal") {
      useTerminalUiStateStore.getState().setTerminalOpen(threadRef, true);
    } else if (surface === "diff") {
      useRightPanelStore.getState().open(threadRef, "diff");
    } else if (surface === "subagents") {
      useRightPanelStore.getState().open(threadRef, "subagents");
    } else if (surface === "pull-request") {
      const currentLink = resolveThreadCurrentPullRequestLink(plot.thread.pullRequests);
      if (currentLink) {
        useRightPanelStore.getState().openPullRequest(threadRef, {
          environmentId: plot.environmentId,
          projectId: plot.projectId,
          host: currentLink.host,
          repository: currentLink.repository,
          number: currentLink.number,
          url: currentLink.url,
        });
      } else {
        useRightPanelStore.getState().open(threadRef, "pull-requests");
      }
    }
    onOpenThread(threadRef);
  };

  const handleOpenInEditor = async () => {
    if (!gitCwd) return;
    const result = await openInPreferredEditor(gitCwd);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not open editor")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const handleSendQuickReply = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = quickReplyText.trim();
    if (!text || !canOperate || sendingQuickReply) return;
    setSendingQuickReply(true);
    const result = await startTurn({
      environmentId: plot.environmentId,
      input: {
        threadId: plot.threadId,
        message: {
          messageId: newMessageId(),
          role: "user",
          text,
          attachments: [],
        },
        runtimeMode: plot.thread.runtimeMode ?? DEFAULT_RUNTIME_MODE,
        interactionMode: plot.thread.interactionMode ?? DEFAULT_INTERACTION_MODE,
        dispatchMode: "queue",
      },
    });
    setSendingQuickReply(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not send reply")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
      return;
    }
    setQuickReplyText("");
    toastManager.add({
      type: "success",
      title: gt`Sent reply to ${{ thread: plot.label }}`,
    });
  };

  const handleRespondToApproval = async (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
  ) => {
    if (!canOperate || respondingApprovalId !== null) return;
    setRespondingApprovalId(requestId);
    const result = await respondToApproval({
      environmentId: plot.environmentId,
      input: { threadId: plot.threadId, requestId, decision },
    });
    setRespondingApprovalId(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Failed to submit approval decision.")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const handleResolveGuest = async (
    guestMessageId: GuestMessageId,
    decision: "send" | "dismiss",
  ) => {
    setBusyGuestIds((prev) => new Set(prev).add(guestMessageId));
    await resolveGuestMessage({
      environmentId: plot.environmentId,
      input: { threadId: plot.threadId, guestMessageId, decision },
    });
    setBusyGuestIds((prev) => {
      const next = new Set(prev);
      next.delete(guestMessageId);
      return next;
    });
  };

  const handleToggleLimitRecovery = async (action: "resume" | "snooze") => {
    if (!limitRunId || !limitResetAt || limitBusy !== null) return;
    setLimitBusy(action);
    const recovery: OrchestrationV2LimitRecoveryUpdate = {
      runId: limitRunId,
      resetAt: limitResetAt,
      ...(action === "resume" ? { autoResume: !limitScheduledResume } : { snooze: !limitSnoozed }),
    };
    const result = await updateMetadata({
      environmentId: plot.environmentId,
      input: { threadId: plot.threadId, limitRecovery: recovery },
    });
    setLimitBusy(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not update limit recovery")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const handleStopRun = async () => {
    if (!canOperate || stopping) return;
    setStopping(true);
    const result = await interruptTurn({
      environmentId: plot.environmentId,
      input: {
        threadId: plot.threadId,
        ...(plot.thread.runtime?.activeRunId ? { runId: plot.thread.runtime.activeRunId } : {}),
      },
    });
    setStopping(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Failed to stop thread")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const handlePickSnooze = async (presetId: string) => {
    const preset =
      presetId === "custom"
        ? await requestCustomSnooze()
        : pickSnoozePreset(snoozePresets, presetId, timestampFormat, plot.environmentId, m);
    if (!preset) return;
    const result = await threadActions.snoozeThread(threadRef, preset.snoozedUntil);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Failed to snooze thread")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const handleOpenChildThread = (childThreadId: ThreadId, envId?: EnvironmentId) => {
    onOpenThread(scopeThreadRef(envId ?? plot.environmentId, childThreadId));
  };

  const handlePullVcs = async () => {
    if (!gitCwd || !canWriteVcs || pullingVcs) return;
    setPullingVcs(true);
    const result = await pullRepo({
      environmentId: plot.environmentId,
      input: { cwd: gitCwd },
    });
    setPullingVcs(false);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Failed to pull branch")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    } else if (result._tag === "Success") {
      toastManager.add({
        type: "success",
        title: m(msg("Pulled latest commits")),
      });
    }
  };

  const handleTogglePrWatch = async (link: ThreadPullRequestLink) => {
    const key = threadPullRequestKeyOf(link);
    if (!canOperate || watchingPrKey !== null) return;
    setWatchingPrKey(key);
    const watching = link.watch === undefined;
    const result = await watchPullRequest({
      environmentId: plot.environmentId,
      input: {
        threadId: plot.threadId,
        host: link.host,
        repository: link.repository,
        number: link.number,
        watching,
      },
    });
    setWatchingPrKey(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: watching
          ? m(msg("Failed to watch pull request"))
          : m(msg("Failed to stop watching pull request")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const handleOpenPullRequestLink = (link: ThreadPullRequestLink) => {
    useRightPanelStore.getState().openPullRequest(threadRef, {
      environmentId: plot.environmentId,
      projectId: plot.projectId,
      host: link.host,
      repository: link.repository,
      number: link.number,
      url: link.url,
    });
    onOpenThread(threadRef);
  };

  const handleOpenIssueLink = (link: ThreadIssueLink) => {
    if (offersIssues) {
      useRightPanelStore.getState().openIssue(threadRef, link);
      onOpenThread(threadRef);
      return;
    }
    window.open(link.url, "_blank", "noopener,noreferrer");
  };

  const handleOpenDiscoveredServer = async (server: DiscoveredLocalServer) => {
    if (!canOpenPreview) return;
    const result = await openDiscoveredPort({ threadRef, port: server, openPreview });
    if (result._tag === "Failure") {
      if (!isAtomCommandInterrupted(result)) {
        toastManager.add({
          type: "error",
          title: m(msg("Unable to open preview")),
          description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
        });
      }
      return;
    }
    onOpenThread(threadRef);
  };

  const handleStopDiscoveredServer = async (server: DiscoveredLocalServer) => {
    if (server.pid === null || stoppingServerKey !== null) return;
    const key = `${server.pid}:${server.port}`;
    setStoppingServerKey(key);
    const result = await stopLocalServer({
      environmentId: plot.environmentId,
      input: { pid: server.pid, port: server.port },
    });
    setStoppingServerKey(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not stop server")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const runScriptCommand = async (script: {
    readonly id: string;
    readonly name: string;
    readonly command: string;
    readonly stopOnSettle?: boolean | undefined;
    readonly autoOpenPreview?: boolean | undefined;
    readonly previewUrl?: string | null | undefined;
  }) => {
    if (!project || !canOperateTerminal || runningScriptId !== null) return;
    const targetCwd = gitCwd ?? project.workspaceRoot;
    setRunningScriptId(script.id);
    const launched = terminalActions.launchTerminal({
      place: (terminalId) => useTerminalUiStateStore.getState().newTerminal(threadRef, terminalId),
      location: { cwd: targetCwd, worktreePath: plot.worktreePath },
      stopOnSettle: script.stopOnSettle ?? false,
      size: { cols: 120, rows: 30 },
    });
    if (!launched) {
      setRunningScriptId(null);
      return;
    }
    const openResult = await launched.result;
    if (openResult._tag === "Failure") {
      setRunningScriptId(null);
      if (!isAtomCommandInterrupted(openResult)) {
        toastManager.add({
          type: "error",
          title: m(msg`Failed to run script "${{ name: script.name }}"`),
          description: thrownErrorMessage(squashAtomCommandFailure(openResult), m) ?? undefined,
        });
      }
      return;
    }
    const writeResult = await terminalActions.writeToTerminal(
      launched.terminalId,
      projectScriptTerminalInput(script.command),
      () => {
        toastManager.add({
          type: "error",
          title: m(msg`Failed to run script "${{ name: script.name }}"`),
        });
      },
    );
    setRunningScriptId(null);
    if (!writeResult || writeResult._tag === "Failure") {
      if (writeResult && !isAtomCommandInterrupted(writeResult)) {
        toastManager.add({
          type: "error",
          title: m(msg`Failed to run script "${{ name: script.name }}"`),
          description: thrownErrorMessage(squashAtomCommandFailure(writeResult), m) ?? undefined,
        });
      }
      return;
    }
    if (script.autoOpenPreview && script.previewUrl && isPreviewAvailableFor(plot.environmentId)) {
      void openUrlInPreview({
        threadRef,
        url: resolveDiscoveredServerUrl(plot.environmentId, script.previewUrl),
        openPreview,
      });
    }
    toastManager.add({
      type: "success",
      title: m(msg`Started "${{ name: script.name }}"`),
      actionProps: {
        children: gt`Open terminal`,
        onClick: () => openWithSurface("terminal"),
      },
    });
  };

  const handleRunProjectScript = (script: ProjectScript) =>
    runScriptCommand({
      id: script.id,
      name: script.name,
      command: script.command,
      stopOnSettle: script.stopOnSettle,
      autoOpenPreview: script.autoOpenPreview,
      previewUrl: script.previewUrl,
    });

  const handleRunFileScript = (script: T3ProjectFileScript, index: number) =>
    runScriptCommand({
      id: `t3-file:${index}:${script.name}`,
      name: script.name,
      command: script.command,
      stopOnSettle: script.stopOnSettle,
      autoOpenPreview: script.autoOpenPreview,
      previewUrl: script.previewUrl,
    });

  const visiblePullRequests = pullRequestListLines(
    resolveThreadPullRequestChains(plot.thread.pullRequests),
  )
    .map((line) => line.link)
    .slice(0, 2);
  const visibleIssues = (plot.thread.issues ?? []).slice(0, 3);
  const workingTreeFiles = vcsStatus?.workingTree.files ?? [];
  const vcsFileCount =
    workingTreeFiles.length > 0 ? workingTreeFiles.length : (vcsStatus?.workingTree.fileCount ?? 0);
  const canFastForwardPull =
    vcsStatus !== null &&
    vcsStatus.isRepo &&
    vcsStatus.hasUpstream &&
    vcsStatus.behindCount > 0 &&
    vcsStatus.aheadCount === 0 &&
    !vcsStatus.hasWorkingTreeChanges &&
    canWriteVcs;
  const behindTooltip = vcsStatus?.hasWorkingTreeChanges
    ? gt`Commit or stash local changes to fast-forward pull`
    : (vcsStatus?.aheadCount ?? 0) > 0
      ? gt`Branch diverged from upstream. Open terminal to rebase or merge.`
      : gt`${{ count: vcsStatus?.behindCount ?? 0 }} behind upstream`;

  const prBadgeVariant =
    plot.prHealth === "failing"
      ? "error"
      : plot.prHealth === "conflicting"
        ? "warning"
        : plot.prHealth === "approved"
          ? "success"
          : "info";

  const runningSetupStage =
    worktreeSetup?.stages.find((stage) => stage.status === "running") ?? null;
  const canQuickReply =
    canOperate && !activeWork && plot.stage !== "offline" && plot.stage !== "settled";

  return (
    <>
      {/* Header: exact 17-state status, workspace badges, live duration & close */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={farmStageBadgeVariant(plot.stage)}>
              {stageLabel(plot.stage)}
            </Badge>
            {plot.isPinned ? (
              <Badge size="sm" variant="secondary">
                <PinIcon />
                <T>Pinned</T>
              </Badge>
            ) : null}
            {plot.isWorktree ? (
              <Badge size="sm" variant="outline">
                <GitBranchIcon />
                <T>Worktree</T>
              </Badge>
            ) : null}
            {plot.pullRequestCount > 0 ? (
              <Badge size="sm" variant={prBadgeVariant}>
                <PullRequestGlyph.pullRequest />
                {plot.pullRequestCount}
              </Badge>
            ) : null}
            {plot.groupName ? (
              <Badge size="sm" variant="secondary">
                {plot.groupName}
              </Badge>
            ) : null}
            {plot.hasUnsentDraft ? (
              <Badge size="sm" variant="outline">
                <T>Draft</T>
              </Badge>
            ) : null}
            {activeWork && plot.workingStartedAt ? (
              <WorkingDurationTag startedAt={plot.workingStartedAt} />
            ) : null}
          </div>
          {renamingTitle !== null ? (
            <input
              autoFocus
              dir="auto"
              aria-label={gt`Thread title`}
              className="w-full rounded-sm bg-background/80 px-1.5 py-0.5 text-sm font-semibold text-foreground outline-none ring-1 ring-ring"
              defaultValue={renamingTitle}
              onFocus={(event) => {
                renameCommittedRef.current = false;
                event.currentTarget.select();
              }}
              onBlur={(event) => {
                if (renameCommittedRef.current) return;
                commitRename(event.currentTarget.value);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  renameCommittedRef.current = true;
                  commitRename(event.currentTarget.value);
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  renameCommittedRef.current = true;
                  setRenamingTitle(null);
                  onConsumeRenameRequest?.();
                }
              }}
            />
          ) : (
            <h2
              className="truncate text-sm font-semibold text-foreground"
              onDoubleClick={canOperate ? startRename : undefined}
            >
              {plot.label}
            </h2>
          )}
          {/* Independent flex spans keep separators glued to wrapped items so no dangling dot appears */}
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
            <span className="max-w-32 truncate">{plot.projectTitle}</span>
            {plot.branch ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <span aria-hidden>·</span>
                <span className="max-w-28 truncate font-mono text-2xs">{plot.branch}</span>
              </span>
            ) : null}
            {plot.modelLabel ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <span aria-hidden>·</span>
                <span className="max-w-28 truncate">{plot.modelLabel}</span>
              </span>
            ) : null}
            {plot.isSnoozed && plot.snoozedUntil ? (
              <span className="inline-flex shrink-0 items-center gap-1">
                <span aria-hidden>·</span>
                <span>{snoozeWakeLabel(plot.snoozedUntil, { now: nowIso }, m)}</span>
              </span>
            ) : null}
          </div>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close inspector`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      {/* Scrollable middle section keeps Header and Bottom CTA anchored on small screens */}
      <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {/* Conditional in-situ decision cards (zero clutter when calm) */}
        {activeApproval ? (
          <section
            aria-label={gt`Pending approval`}
            className="flex flex-col gap-2 rounded-md border border-warning/40 bg-warning/8 p-2.5 text-xs"
          >
            {activeApproval.pushHooks ? (
              <>
                <p className="font-medium text-foreground">{m(PUSH_HOOKS_APPROVAL_QUESTION)}</p>
                <PushHooksApprovalDetails pushHooks={activeApproval.pushHooks} />
              </>
            ) : (
              <div className="max-h-20 overflow-y-auto">
                <ApprovalText text={activeApproval.detail || activeApproval.requestKind} />
              </div>
            )}
            {activeApproval.reason ? (
              <p className="line-clamp-2 text-muted-foreground">{activeApproval.reason}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-1.5">
              <ComposerPendingApprovalActions
                environmentId={plot.environmentId}
                requestId={activeApproval.requestId}
                isResponding={respondingApprovalId === activeApproval.requestId}
                canRespond={activeApproval.responseCapability === "live"}
                disabled={!canOperate}
                options={activeApproval.options}
                onRespondToApproval={handleRespondToApproval}
              />
            </div>
          </section>
        ) : null}

        {childApprovals.length > 0 ? (
          <div className="max-h-44 overflow-y-auto">
            <ChildThreadApprovals threadRef={threadRef} onOpenThread={handleOpenChildThread} />
          </div>
        ) : null}

        {pendingGuestMessages.length > 0 ? (
          <section
            aria-label={gt`Guest messages waiting`}
            className="flex flex-col gap-2 rounded-md border border-warning/40 bg-warning/8 p-2.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                {guestShare?.guestName ?? gt`Guest`} · {pendingGuestMessages.length}
              </span>
            </div>
            {pendingGuestMessages.slice(0, 2).map((message) => {
              const busy = busyGuestIds.has(message.id);
              return (
                <div key={message.id} className="flex flex-col gap-1.5">
                  <p className="line-clamp-3 whitespace-pre-wrap text-foreground/90">
                    {message.text || gt`Attachment`}
                  </p>
                  {canOperate ? (
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => void handleResolveGuest(message.id, "dismiss")}
                      >
                        <T>Dismiss</T>
                      </Button>
                      <Button
                        size="xs"
                        variant="default"
                        disabled={busy}
                        onClick={() => void handleResolveGuest(message.id, "send")}
                      >
                        <T>Send</T>
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {plot.stage === "limited" ? (
          <section
            aria-label={gt`Usage limit recovery`}
            className="flex flex-col gap-2 rounded-md border border-warning/40 bg-warning/8 p-2.5 text-xs"
          >
            <p className="text-foreground">
              {limitResetAt
                ? limitResetPassed
                  ? gt`Usage limit reset. Ready to resume.`
                  : gt`Resets ${{
                      time: formatUpcomingTimestamp(
                        limitResetAt,
                        timestampFormat,
                        undefined,
                        undefined,
                        m,
                      ),
                    }}`
                : gt`Usage limit reached.`}
            </p>
            {limitRunId && limitResetAt && canOperate ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  size="xs"
                  variant="default"
                  disabled={limitBusy !== null}
                  onClick={() => void handleToggleLimitRecovery("resume")}
                >
                  {limitScheduledResume
                    ? gt`Cancel auto-resume`
                    : limitResetPassed
                      ? gt`Resume now`
                      : gt`Resume at reset`}
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={limitBusy !== null || (!limitSnoozed && limitResetPassed)}
                  onClick={() => void handleToggleLimitRecovery("snooze")}
                >
                  {limitSnoozed ? gt`Wake now` : gt`Snooze until reset`}
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}

        {plot.stage === "preparing" && worktreeSetup ? (
          <section
            aria-label={gt`Worktree setup`}
            className="flex items-center justify-between gap-2 rounded-md border border-info/35 bg-info/8 px-2.5 py-2 text-xs"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-foreground">
                {runningSetupStage
                  ? worktreeSetupStageLabel(runningSetupStage.id, m)
                  : gt`Setting up worktree…`}
                {runningSetupStage?.percent != null ? ` (${runningSetupStage.percent}%)` : ""}
              </p>
              <p className="text-2xs text-muted-foreground tabular-nums">
                {completedSetupStages ?? 0} / {worktreeSetup.stages.length}
              </p>
            </div>
            {worktreeSetup.phase === "running" && canOperate ? (
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  void cancelWorktreeSetup({
                    environmentId: plot.environmentId,
                    input: { threadId: plot.threadId },
                  })
                }
              >
                <T>Cancel</T>
              </Button>
            ) : null}
          </section>
        ) : null}

        {(plot.stage === "working" || plot.stage === "waiting" || isUnresponsiveStop) &&
        canOperate ? (
          <div className="flex items-center justify-between gap-2 rounded-md border border-border/60 bg-background/40 px-2.5 py-1.5 text-xs">
            <span className="truncate text-muted-foreground">
              {isUnresponsiveStop
                ? gt`Not responding to Stop`
                : plot.isStopRequested
                  ? gt`Stopping…`
                  : plot.stage === "waiting"
                    ? plot.isWatchingPr
                      ? gt`Watching pull request checks`
                      : gt`Waiting on background work`
                    : plot.runningSubagentCount > 0
                      ? gt`${{ count: plot.runningSubagentCount }} subagent(s) active`
                      : gt`Agent is running`}
            </span>
            {isUnresponsiveStop && canForceStop ? (
              <Button
                size="xs"
                variant="destructive"
                disabled={stoppingThreadId === plot.threadId}
                onClick={() => void forceStopThread(plot.threadId, runStop?.runId)}
              >
                <OctagonAlertIcon />
                <span>
                  <T>Force stop</T>
                </span>
              </Button>
            ) : (
              <Button
                size="xs"
                variant="outline"
                disabled={stopping || plot.isStopRequested}
                onClick={() => void handleStopRun()}
              >
                <SquareIcon />
                <span>
                  <T>Stop</T>
                </span>
              </Button>
            )}
          </div>
        ) : null}

        {(plot.stage === "failed" || plot.cropSprite === "crop_wilted") &&
        plot.thread.runtime?.lastError ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/8 px-2.5 py-1.5 text-xs text-destructive-foreground">
            <p className="line-clamp-2 break-words">{plot.thread.runtime.lastError}</p>
          </div>
        ) : null}

        {/* Latest assistant message preview for at-a-glance triage (hidden in Broadcast Mode) */}
        {latestAssistantSnippet && !broadcastMode ? (
          <section
            aria-label={gt`Latest reply`}
            className="rounded-md border border-border/50 bg-background/35 px-2.5 py-1.5 text-2xs text-muted-foreground"
          >
            <p className="line-clamp-2 text-foreground/85">{latestAssistantSnippet}</p>
          </section>
        ) : null}

        {/* Lazy Git / VCS working-tree & upstream sync summary with expandable file preview */}
        {vcsStatus?.isRepo ? (
          <section
            aria-label={gt`Repository status`}
            className="flex flex-col gap-1.5 rounded-md border border-border/60 bg-background/45 px-2.5 py-1.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  className="flex min-w-0 items-center gap-1.5 text-left transition-colors hover:text-foreground"
                  onClick={() => openWithSurface("diff")}
                >
                  <FileDiffIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  {vcsStatus.hasWorkingTreeChanges ? (
                    <span className="flex items-center gap-1.5 font-mono text-2xs tabular-nums">
                      <span className="text-success">+{vcsStatus.workingTree.insertions}</span>
                      <span className="text-destructive">-{vcsStatus.workingTree.deletions}</span>
                      <span className="font-sans text-muted-foreground">
                        {gt`${plural(
                          { count: vcsFileCount },
                          {
                            one: part`${{ count: vcsFileCount }} file`,
                            other: part`${{ count: vcsFileCount }} files`,
                          },
                        )}`}
                      </span>
                    </span>
                  ) : (
                    <span className="text-2xs text-muted-foreground">
                      <T>Clean tree</T>
                    </span>
                  )}
                </button>
                {workingTreeFiles.length > 0 ? (
                  <Button
                    size="icon-tiny"
                    variant="ghost"
                    aria-label={showChangedFiles ? gt`Hide changed files` : gt`Show changed files`}
                    aria-expanded={showChangedFiles}
                    onClick={() => setShowChangedFiles((prev) => !prev)}
                  >
                    {showChangedFiles ? <ChevronUpIcon /> : <ChevronDownIcon />}
                  </Button>
                ) : null}
              </div>

              <div className="flex items-center gap-1.5">
                {vcsStatus.hasUpstream &&
                (vcsStatus.aheadCount > 0 || vcsStatus.behindCount > 0) ? (
                  <span className="flex items-center gap-1 font-mono text-2xs text-muted-foreground tabular-nums">
                    {vcsStatus.aheadCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5">
                        <ArrowUpIcon className="size-3" />
                        {vcsStatus.aheadCount}
                      </span>
                    ) : null}
                    {vcsStatus.behindCount > 0 ? (
                      <SharedTooltipTrigger
                        render={
                          <span className="inline-flex cursor-help items-center gap-0.5 text-warning">
                            <ArrowDownIcon className="size-3" />
                            {vcsStatus.behindCount}
                          </span>
                        }
                        label={behindTooltip}
                      />
                    ) : null}
                  </span>
                ) : null}
                {canFastForwardPull ? (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={pullingVcs}
                    onClick={() => void handlePullVcs()}
                  >
                    <DownloadIcon />
                    <span>{pullingVcs ? <T>Pulling…</T> : <T>Pull</T>}</span>
                  </Button>
                ) : null}
              </div>
            </div>

            {showChangedFiles && workingTreeFiles.length > 0 ? (
              <div className="flex flex-col gap-0.5 border-t border-border/40 pt-1">
                {workingTreeFiles.slice(0, 5).map((file) => (
                  <div key={file.path} className="flex items-center justify-between gap-2 text-2xs">
                    <span className="min-w-0 truncate font-mono text-muted-foreground">
                      {file.path}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">
                      <span className="text-success">+{file.insertions}</span>{" "}
                      <span className="text-destructive">-{file.deletions}</span>
                    </span>
                  </div>
                ))}
                {workingTreeFiles.length > 5 ? (
                  <span className="text-2xs text-muted-foreground">
                    {gt`+${{ count: workingTreeFiles.length - 5 }} more`}
                  </span>
                ) : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Pull Requests & Linked Issues */}
        {visiblePullRequests.length > 0 || visibleIssues.length > 0 ? (
          <section
            aria-label={gt`Linked pull requests and issues`}
            className="flex flex-col gap-1.5 rounded-md border border-border/60 bg-background/45 p-2 text-xs"
          >
            {visiblePullRequests.map((link) => {
              const prKey = threadPullRequestKeyOf(link);
              const isWatching = link.watch !== undefined;
              const snapshot = link.snapshot;
              const ciTone =
                snapshot?.checksState === "failing"
                  ? "error"
                  : snapshot?.mergeability === "conflicting" || snapshot?.rebaseRequired
                    ? "warning"
                    : snapshot?.reviewDecision === "approved" && snapshot.checksState === "passing"
                      ? "success"
                      : "secondary";
              return (
                <div key={prKey} className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left transition-colors hover:bg-muted/60"
                    onClick={() => handleOpenPullRequestLink(link)}
                  >
                    <PullRequestGlyph.pullRequest className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="shrink-0 font-mono text-2xs font-medium text-foreground">
                      #{link.number}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {snapshot?.title ?? link.repository}
                    </span>
                    {snapshot?.checksState ? (
                      <Badge size="sm" variant={ciTone}>
                        {snapshot.checksState === "failing"
                          ? gt`CI fail`
                          : snapshot.mergeability === "conflicting"
                            ? gt`Conflict`
                            : snapshot.checksState === "pending"
                              ? gt`CI`
                              : snapshot.reviewDecision === "approved"
                                ? gt`Approved`
                                : gt`Pass`}
                      </Badge>
                    ) : null}
                  </button>
                  {canOperate ? (
                    <SharedTooltipTrigger
                      render={
                        <Button
                          size="icon-xs"
                          variant={isWatching ? "secondary" : "ghost"}
                          disabled={watchingPrKey === prKey}
                          aria-label={
                            isWatching
                              ? gt`Stop watching pull request #${{ number: link.number }}`
                              : gt`Watch pull request #${{ number: link.number }}`
                          }
                          onClick={() => void handleTogglePrWatch(link)}
                        >
                          {isWatching ? <EyeIcon /> : <EyeOffIcon />}
                        </Button>
                      }
                      label={isWatching ? gt`Watching PR (click to unwatch)` : gt`Watch PR`}
                    />
                  ) : null}
                </div>
              );
            })}

            {visibleIssues.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                {visibleIssues.map((issue) => (
                  <Button
                    key={threadIssueKeyOf(issue)}
                    size="xs"
                    variant="outline"
                    onClick={() => handleOpenIssueLink(issue)}
                  >
                    <IssueGlyph.issue />
                    <span className="max-w-36 truncate">{issue.displayKey}</span>
                  </Button>
                ))}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Local Dev Servers running in this thread */}
        {discoveredPorts.length > 0 ? (
          <section
            aria-label={gt`Running dev servers`}
            className="flex flex-col gap-1 rounded-md border border-warning/35 bg-warning/8 p-2 text-xs"
          >
            {discoveredPorts.slice(0, 3).map((server) => {
              const key = `${server.pid ?? "x"}:${server.port}`;
              const stoppable = canStopServer && supportsStopServer && server.pid !== null;
              return (
                <div key={key} className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    disabled={!canOpenPreview}
                    className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left transition-colors hover:bg-background/50 disabled:opacity-60"
                    onClick={() => void handleOpenDiscoveredServer(server)}
                  >
                    <GlobeIcon className="size-3.5 shrink-0 text-warning" />
                    <span className="shrink-0 font-mono text-2xs font-medium text-foreground">
                      localhost:{server.port}
                    </span>
                    {server.processName ? (
                      <span className="min-w-0 flex-1 truncate text-2xs text-muted-foreground">
                        {server.processName}
                      </span>
                    ) : null}
                  </button>
                  {stoppable ? (
                    <SharedTooltipTrigger
                      render={
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          disabled={stoppingServerKey === key}
                          aria-label={gt`Stop localhost:${{ port: server.port }}`}
                          onClick={() => void handleStopDiscoveredServer(server)}
                        >
                          <SquareIcon />
                        </Button>
                      }
                      label={gt`Stop server`}
                    />
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {/* Project Scripts & unimported t3.json Scripts quick-launch strip */}
        {(projectScripts.length > 0 || unimportedFileScripts.length > 0) &&
        canOperateTerminal &&
        project ? (
          <div className="flex flex-wrap items-center gap-1">
            {projectScripts.slice(0, 4).map((script) => (
              <Button
                key={script.id}
                size="xs"
                variant="outline"
                disabled={runningScriptId !== null}
                onClick={() => void handleRunProjectScript(script)}
              >
                <ScriptIcon icon={script.icon} className="size-3" />
                <span className="max-w-24 truncate">{script.name}</span>
              </Button>
            ))}
            {unimportedFileScripts
              .slice(0, Math.max(0, 4 - projectScripts.length))
              .map((script, idx) => (
                <SharedTooltipTrigger
                  key={`t3json:${script.name}:${script.command}`}
                  render={
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={runningScriptId !== null}
                      onClick={() => void handleRunFileScript(script, idx)}
                    >
                      <ScriptIcon icon={script.icon ?? "play"} className="size-3" />
                      <span className="max-w-24 truncate">{script.name}</span>
                    </Button>
                  }
                  label={gt`Run from t3.json`}
                />
              ))}
          </div>
        ) : null}

        {/* Inline 1-line Quick Reply so users can steer a plot without leaving /farm */}
        {canQuickReply ? (
          <form onSubmit={(event) => void handleSendQuickReply(event)} className="flex gap-1">
            <input
              type="text"
              value={quickReplyText}
              disabled={sendingQuickReply}
              aria-label={gt`Quick reply`}
              placeholder={gt`Send quick reply…`}
              className="h-7 min-w-0 flex-1 rounded-md border border-input bg-background/80 px-2 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
              onChange={(event) => setQuickReplyText(event.currentTarget.value)}
            />
            <SharedTooltipTrigger
              render={
                <Button
                  type="submit"
                  size="icon-xs"
                  variant="secondary"
                  disabled={sendingQuickReply || quickReplyText.trim().length === 0}
                  aria-label={gt`Send reply`}
                >
                  <SendHorizontalIcon />
                </Button>
              }
              label={gt`Send quick reply`}
            />
          </form>
        ) : null}
      </div>

      {/* Direct right-panel surface & editor shortcuts */}
      <div className="flex flex-wrap items-center gap-1 border-y border-border/50 py-1.5">
        <Button size="xs" variant="ghost" onClick={() => openWithSurface("diff")}>
          <FileDiffIcon />
          <span>
            <T>Diff</T>
          </span>
        </Button>
        <Button size="xs" variant="ghost" onClick={() => openWithSurface("terminal")}>
          <TerminalIcon />
          <span>
            <T>Terminal</T>
            {runningTerminalIds.length > 0 ? ` (${runningTerminalIds.length})` : ""}
          </span>
        </Button>
        {availableEditors.length > 0 && gitCwd ? (
          <SharedTooltipTrigger
            render={
              <Button size="xs" variant="ghost" onClick={() => void handleOpenInEditor()}>
                <Code2Icon />
                <span>
                  <T>Editor</T>
                </span>
              </Button>
            }
            label={openInEditorMenuLabel(preferredEditor, m)}
          />
        ) : null}
        {plot.runningSubagentCount > 0 ? (
          <Button size="xs" variant="ghost" onClick={() => openWithSurface("subagents")}>
            <BotIcon />
            <span>{plot.runningSubagentCount}</span>
          </Button>
        ) : null}
        {plot.pullRequestCount > 0 ? (
          <Button size="xs" variant="ghost" onClick={() => openWithSurface("pull-request")}>
            <PullRequestGlyph.pullRequest />
            <span>
              <T>PR</T>
            </span>
          </Button>
        ) : null}
      </div>

      {/* Bottom primary CTA + quick triage + full 22-action T3 menu */}
      <div className="flex items-center gap-1.5">
        {plot.stage === "ripe_unseen" ? (
          <>
            <Button
              size="sm"
              variant="default"
              className="flex-1"
              onClick={() => openWithSurface("diff")}
            >
              <FileDiffIcon />
              <span>
                <T>Inspect diff</T>
              </span>
            </Button>
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={gt`Open thread`}
                  onClick={() => onOpenThread(threadRef)}
                >
                  <MessageSquareIcon />
                </Button>
              }
              label={gt`Open thread`}
            />
          </>
        ) : (
          <Button
            size="sm"
            variant="default"
            className="flex-1"
            onClick={() => onOpenThread(threadRef)}
          >
            <MessageSquareIcon />
            <span>
              {plot.stage === "plan" ? (
                <T>Review plan</T>
              ) : plot.stage === "input" || plot.stage === "action" ? (
                <T>Answer in thread</T>
              ) : (
                <T>Open thread</T>
              )}
            </span>
          </Button>
        )}

        <SharedTooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={plot.stage === "settled" ? gt`Reopen thread` : gt`Settle thread`}
              onClick={() => {
                if (plot.stage === "settled") {
                  void threadActions.unsettleThread(threadRef);
                } else {
                  void threadActions.settleThread(threadRef);
                }
              }}
            >
              {plot.stage === "settled" ? <RotateCcwIcon /> : <CheckIcon />}
            </Button>
          }
          label={plot.stage === "settled" ? gt`Reopen` : gt`Settle`}
        />

        {plot.isSnoozed || plot.isWokeUnseen ? (
          <SharedTooltipTrigger
            render={
              <Button
                size="icon-sm"
                variant="outline"
                aria-label={gt`Wake thread`}
                onClick={() => void threadActions.unsnoozeThread(threadRef)}
              >
                <SunIcon />
              </Button>
            }
            label={gt`Wake`}
          />
        ) : canSnoozeNow ? (
          <Menu>
            <SharedTooltipTrigger
              render={
                <MenuTrigger
                  render={
                    <Button size="icon-sm" variant="outline" aria-label={gt`Snooze thread`}>
                      <ClockIcon />
                    </Button>
                  }
                />
              }
              label={gt`Snooze`}
            />
            <MenuPopup side="top" align="end" width="content">
              {snoozePresets.map((preset) => (
                <MenuItem key={preset.id} onClick={() => void handlePickSnooze(preset.id)}>
                  <span className="flex w-full items-center justify-between gap-4">
                    <span>{preset.label}</span>
                    {preset.whenLabel ? (
                      <span className="text-xs text-muted-foreground">{preset.whenLabel}</span>
                    ) : null}
                  </span>
                </MenuItem>
              ))}
              <MenuSeparator />
              <MenuItem onClick={() => void handlePickSnooze("custom")}>
                <T>Custom…</T>
              </MenuItem>
            </MenuPopup>
          </Menu>
        ) : (
          <SharedTooltipTrigger
            render={
              <Button size="icon-sm" variant="outline" disabled aria-label={gt`Cannot snooze now`}>
                <ClockIcon />
              </Button>
            }
            label={gt`Finish active work or approvals before snoozing`}
          />
        )}

        <SharedTooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={plot.isPinned ? gt`Unpin thread` : gt`Pin thread`}
              onClick={() => {
                if (plot.isPinned) {
                  void threadActions.confirmAndUnpinThread(threadRef);
                } else {
                  void threadActions.pinThread(threadRef);
                }
              }}
            >
              {plot.isPinned ? <PinOffIcon /> : <PinIcon />}
            </Button>
          }
          label={plot.isPinned ? gt`Unpin` : gt`Pin`}
        />

        <SharedTooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={gt`More thread actions`}
              onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                // Keep the fallback context menu inside short landscape viewports and off the trigger.
                actionMenu.openMenu({
                  x: Math.max(8, Math.min(rect.left - 248, window.innerWidth - 260)),
                  y: Math.max(8, Math.min(rect.top - 420, window.innerHeight - 340)),
                });
              }}
            >
              <EllipsisIcon />
            </Button>
          }
          label={gt`More actions`}
        />
      </div>
    </>
  );
}

function DraftPlotInspector({
  plot,
  broadcastMode,
  onClose,
  onOpenDraft,
  onDiscardDraft,
}: {
  readonly plot: FarmDraftPlot;
  readonly broadcastMode: boolean;
  readonly onClose: () => void;
  readonly onOpenDraft: () => void;
  readonly onDiscardDraft: () => void;
}) {
  const gt = useGT();
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant="outline">
              <T>Unsent draft</T>
            </Badge>
            {plot.attachmentCount > 0 ? (
              <Badge size="sm" variant="secondary">
                {gt`${plural(
                  { count: plot.attachmentCount },
                  {
                    one: part`${{ count: plot.attachmentCount }} attachment`,
                    other: part`${{ count: plot.attachmentCount }} attachments`,
                  },
                )}`}
              </Badge>
            ) : null}
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">
            {plot.label || gt`Unsent draft`}
          </h2>
          <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <span className="max-w-36 truncate">{plot.projectTitle}</span>
            {plot.branch ? (
              <>
                <span aria-hidden>·</span>
                <span className="max-w-28 truncate font-mono text-2xs">{plot.branch}</span>
              </>
            ) : null}
          </div>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close inspector`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      {plot.promptPreview && !broadcastMode ? (
        <p className="line-clamp-4 rounded-md border border-border/50 bg-background/40 px-2.5 py-2 text-xs text-foreground/90">
          {plot.promptPreview}
        </p>
      ) : null}

      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="default" className="flex-1" onClick={onOpenDraft}>
          <MessageSquareIcon />
          <span>
            <T>Continue draft</T>
          </span>
        </Button>
        <SharedTooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={gt`Discard draft`}
              onClick={onDiscardDraft}
            >
              <Trash2Icon />
            </Button>
          }
          label={gt`Discard draft`}
        />
      </div>
    </>
  );
}

function ProjectPlotInspector({
  plot,
  broadcastMode,
  onClose,
  onZoomIn,
  onNewThread,
  onOpenThread,
  onOpenSettings,
}: {
  readonly plot: FarmProjectPlot;
  readonly broadcastMode: boolean;
  readonly onClose: () => void;
  readonly onZoomIn: () => void;
  readonly onNewThread: () => void;
  readonly onOpenThread: (ref: ScopedThreadRef) => void;
  readonly onOpenSettings: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const stageLabel = useFarmStageLabel();
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(plot.environmentId));
  const availableEditors = serverConfig?.availableEditors ?? [];
  const [preferredEditor] = usePreferredEditor(availableEditors);
  const openInPreferredEditor = useOpenInPreferredEditor(
    plot.environmentId,
    availableEditors,
    plot.workspaceRoot,
  );
  const { canPinProjectGroup, toggleProjectGroupPin } = useProjectPin();
  const pinGroup = {
    memberProjects: [
      {
        environmentId: plot.environmentId,
        id: plot.projectId,
        environmentLabel: plot.environmentLabel,
      },
    ],
    pinned: plot.isPinned,
  };
  const canPin = canPinProjectGroup(pinGroup);
  const previewThreads = plot.threads.slice(0, 5);
  const displayWorkspaceRoot = redactBroadcastHomePath(plot.workspaceRoot, broadcastMode);

  const handleCopyPath = () => {
    void writeTextToClipboard(plot.workspaceRoot).then((ok) => {
      if (ok) {
        toastManager.add({ type: "success", title: gt`Copied path` });
      }
    });
  };

  const handleOpenInEditor = async () => {
    const result = await openInPreferredEditor(plot.workspaceRoot);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not open editor")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={farmStageBadgeVariant(plot.stage)}>
              {stageLabel(plot.stage)}
            </Badge>
            <Badge size="sm" variant="secondary">
              {gt`${plural(
                { count: plot.threadCount },
                {
                  one: part`${{ count: plot.threadCount }} thread`,
                  other: part`${{ count: plot.threadCount }} threads`,
                },
              )}`}
            </Badge>
            {plot.draftCount > 0 ? (
              <Badge size="sm" variant="outline">
                {gt`${plural(
                  { count: plot.draftCount },
                  {
                    one: part`${{ count: plot.draftCount }} draft`,
                    other: part`${{ count: plot.draftCount }} drafts`,
                  },
                )}`}
              </Badge>
            ) : null}
            {plot.attentionCount + plot.failedCount + plot.limitedCount > 0 ? (
              <Badge size="sm" variant="warning">
                {plot.attentionCount + plot.failedCount + plot.limitedCount} <T>needs you</T>
              </Badge>
            ) : null}
            {plot.ripeUnseenCount > 0 ? (
              <Badge size="sm" variant="success">
                {plot.ripeUnseenCount} <T>new</T>
              </Badge>
            ) : null}
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">{plot.label}</h2>
          <p className="truncate font-mono text-2xs text-muted-foreground">
            {displayWorkspaceRoot}
          </p>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close inspector`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      {previewThreads.length > 0 ? (
        <div className="flex flex-col gap-1 border-t border-border/50 pt-2">
          {previewThreads.map(({ thread, stage }) => (
            <Button
              key={thread.id}
              size="xs"
              variant="ghost"
              className="w-full justify-between"
              onClick={() => onOpenThread(scopeThreadRef(plot.environmentId, thread.id))}
            >
              <span className="min-w-0 truncate">{thread.title}</span>
              <Badge size="sm" variant={farmStageBadgeVariant(stage)}>
                {stageLabel(stage)}
              </Badge>
            </Button>
          ))}
        </div>
      ) : null}

      {/* Project parity strip: Copy path, Open in Editor, Pin/Unpin, Project settings */}
      <div className="flex flex-wrap items-center gap-1 border-y border-border/50 py-1.5">
        <Button size="xs" variant="ghost" onClick={handleCopyPath}>
          <CopyIcon />
          <span>
            <T>Copy path</T>
          </span>
        </Button>
        {availableEditors.length > 0 ? (
          <SharedTooltipTrigger
            render={
              <Button size="xs" variant="ghost" onClick={() => void handleOpenInEditor()}>
                <Code2Icon />
                <span>
                  <T>Editor</T>
                </span>
              </Button>
            }
            label={openInEditorMenuLabel(preferredEditor, m)}
          />
        ) : null}
        {canPin ? (
          <Button size="xs" variant="ghost" onClick={() => toggleProjectGroupPin(pinGroup)}>
            {plot.isPinned ? <PinOffIcon /> : <PinIcon />}
            <span>{plot.isPinned ? <T>Unpin</T> : <T>Pin</T>}</span>
          </Button>
        ) : null}
        <Button size="xs" variant="ghost" onClick={onOpenSettings}>
          <SettingsIcon />
          <span>
            <T>Settings</T>
          </span>
        </Button>
      </div>

      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="default" className="flex-1" onClick={onZoomIn}>
          <ZoomInIcon />
          <span>
            <T>Inspect plot</T>
          </span>
        </Button>
        <Button size="sm" variant="outline" onClick={onNewThread}>
          <PlusIcon />
          <span>
            <T>New thread</T>
          </span>
        </Button>
      </div>
    </>
  );
}
