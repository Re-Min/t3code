import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import {
  hostPressureExplanation,
  hostPressureTitle,
  shownHostPressureKinds,
} from "@t3tools/client-runtime/host-pressure-dismissals";
import { hostReportsMoveBlockers, threadCanMoveNow } from "@t3tools/client-runtime/state/peerLinks";
import {
  isAtomCommandInterrupted,
  settlePromise,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type {
  EnvironmentThreadShell,
  EnvironmentThreadStructure,
} from "@t3tools/client-runtime/state/shell";
import { threadPullRequestKeyOf } from "@t3tools/client-runtime/thread-pull-requests";
import type { EnvironmentMcpFailures } from "@t3tools/client-runtime/tools-settings";
import { readWorkflowQuestion } from "@t3tools/client-runtime/workflows";
import { AuthOrchestrationOperateScope, AuthProvidersManageScope } from "@t3tools/contracts/auth";
import type { EnvironmentId, GuestMessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { DesktopPortForward, DesktopUpdateState } from "@t3tools/contracts/ipc";
import {
  hostPressureRanking,
  type HostPressure,
  type HostPressureAgent,
} from "@t3tools/contracts/resourceTelemetry";
import { reportedScheduledRunStatus, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import type { ServerProvider } from "@t3tools/contracts/server";
import type { ThreadPullRequestLink } from "@t3tools/contracts/threadPullRequest";
import type {
  WorkflowQuestion,
  WorkflowRun,
  WorkflowRunsSnapshot,
} from "@t3tools/contracts/workflow";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { useNavigate } from "@tanstack/react-router";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { T, msg, part, plural, useGT, useMessages } from "gt-react";
import {
  AnchorIcon,
  ArrowRightIcon,
  CableIcon,
  CalendarClockIcon,
  CrosshairIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FilterIcon,
  GaugeIcon,
  Link2Icon,
  OctagonAlertIcon,
  PlayIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SendIcon,
  TriangleAlertIcon,
  WorkflowIcon,
  WrenchIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { useForceStopThread } from "~/components/chat/useForceStopThread";
import {
  ConnectionStatusDot,
  connectionPhaseDotClassName,
  connectionPhasePingClassName,
} from "~/components/ConnectionStatusDot";
import type { ProviderUpdateCandidate } from "~/components/ProviderUpdateLaunchNotification.logic";
import { readIssueListPreferences } from "~/components/issue/issueListPreferences";
import { PullRequestGlyph } from "~/components/pullRequest/pullRequestIcons";
import { readPullRequestListPreferences } from "~/components/pullRequest/pullRequestListPreferences";
import { ScheduledRelativeLabel } from "~/components/settings/ScheduledRelativeLabel";
import { scheduleLabel } from "~/components/settings/scheduledTasksSettings.logic";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Switch } from "~/components/ui/switch";
import { toastManager } from "~/components/ui/toast";
import { environmentCatalog } from "~/connection/catalog";
import { useClientSettings } from "~/hooks/useSettings";
import { formatBytes } from "~/lib/formatBytes";
import { cn } from "~/lib/utils";
import { readLocalApi } from "~/localApi";
import { useRightPanelStore } from "~/rightPanelStore";
import { useQuietThreadShell, useServerConfigs } from "~/state/entities";
import { environmentIdsKey } from "~/state/environmentAtomList";
import { useIssuesSupported, type EnvironmentPresentation } from "~/state/environments";
import { peerLinkListsAtom, usePeerLinkHosts } from "~/state/peerLinks";
import { stopPortForward } from "~/state/portForwards";
import { serverEnvironment } from "~/state/server";
import { useEnvironmentScope, useEnvironmentsWithScope } from "~/state/session";
import { canMoveThreadsAtom, openThreadHandoffDialog } from "~/state/threadHandoff";
import { environmentThreadDetails, threadEnvironment } from "~/state/threads";
import { useAtomCommand } from "~/state/use-atom-command";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";
import {
  isDesktopUpdateActionable,
  type FarmBuildingBadgeTone,
  type FarmBuildingSignals,
} from "./farmBuildingTelemetry";
import type { FarmBuildingId } from "./farmSceneMeta";

function buildingToneBadgeVariant(
  tone: FarmBuildingBadgeTone,
): "error" | "warning" | "success" | "info" | "secondary" {
  switch (tone) {
    case "error":
      return "error";
    case "warning":
      return "warning";
    case "success":
      return "success";
    case "active":
      return "info";
    case "normal":
      return "secondary";
  }
}

export interface FarmBuildingPopoverProps {
  readonly buildingId: FarmBuildingId;
  readonly signals: FarmBuildingSignals;
  readonly environments: ReadonlyArray<EnvironmentPresentation>;
  readonly environmentFilter: EnvironmentId | "all";
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly workflowSnapshotsByEnv: ReadonlyMap<EnvironmentId, WorkflowRunsSnapshot>;
  readonly scheduledTasksByEnv: ReadonlyMap<EnvironmentId, ReadonlyArray<ScheduledTask>>;
  readonly hostPressureByEnv: ReadonlyMap<EnvironmentId, HostPressure>;
  readonly providersByEnv: ReadonlyMap<EnvironmentId, ReadonlyArray<ServerProvider>>;
  readonly mcpFailures: ReadonlyArray<EnvironmentMcpFailures>;
  readonly desktopUpdate: DesktopUpdateState | null;
  readonly providerUpdateCandidates: ReadonlyMap<
    EnvironmentId,
    ReadonlyArray<ProviderUpdateCandidate>
  >;
  readonly portForwards: ReadonlyArray<DesktopPortForward>;
  readonly pullRequestsSupported: boolean;
  readonly broadcastMode: boolean;
  readonly nowIso: string;
  readonly onClose: () => void;
  readonly onOpenThread: (ref: ScopedThreadRef) => void;
  readonly onFocusPlotKey: (plotKey: string) => void;
  readonly onSetEnvironmentFilter: (filter: EnvironmentId | "all") => void;
}

export function FarmBuildingPopover(props: FarmBuildingPopoverProps) {
  switch (props.buildingId) {
    case "watermill":
      return <WatermillPopover {...props} />;
    case "pier":
      return <PierPopover {...props} />;
    case "post-office":
      return <PostOfficePopover {...props} />;
    case "tool-shed":
      return <ToolShedPopover {...props} />;
  }
}

const TASK_STATUS_DOT: Record<ReturnType<typeof reportedScheduledRunStatus>, string> = {
  never: "bg-muted-foreground/45",
  running: "bg-info",
  queued: "bg-warning",
  succeeded: "bg-success",
  failed: "bg-destructive",
};

function WatermillPopover({
  signals,
  environments,
  workflowSnapshotsByEnv,
  scheduledTasksByEnv,
  broadcastMode,
  onClose,
  onOpenThread,
}: FarmBuildingPopoverProps) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const timestampFormat = useClientSettings((s) => s.timestampFormat);
  const operableEnvs = useEnvironmentsWithScope(environments, AuthOrchestrationOperateScope);

  const answerQuestion = useAtomCommand(serverEnvironment.answerWorkflowQuestion, {
    reportFailure: false,
  });
  const runTaskNow = useAtomCommand(serverEnvironment.runScheduledTaskNow, {
    reportFailure: false,
  });
  const setTaskEnabled = useAtomCommand(serverEnvironment.setScheduledTaskEnabled, {
    reportFailure: false,
  });

  const [busyKey, setBusyKey] = useState<string | null>(null);

  const formatEnvLabel = (env: EnvironmentPresentation, index: number) => {
    if (!broadcastMode) return env.label;
    return !env.relayManaged && index === 0 ? gt`Local machine` : gt`Host ${{ n: index + 1 }}`;
  };
  const envLabelById = new Map(
    environments.map((env, index) => [env.environmentId, formatEnvLabel(env, index)]),
  );
  const openQuestions: Array<{
    readonly environmentId: EnvironmentId;
    readonly question: WorkflowQuestion;
    readonly runTitle: string;
  }> = [];
  const activeRuns: Array<{
    readonly environmentId: EnvironmentId;
    readonly run: WorkflowRun;
  }> = [];

  for (const [environmentId, snapshot] of workflowSnapshotsByEnv) {
    const runTitleById = new Map(
      snapshot.runs.map((run) => [run.runId, run.title || run.workflow]),
    );
    for (const question of snapshot.questions) {
      openQuestions.push({
        environmentId,
        question,
        runTitle: runTitleById.get(question.runId) ?? question.name,
      });
    }
    for (const run of snapshot.runs) {
      if (run.status === "running" || run.status === "waiting" || run.status === "paused") {
        activeRuns.push({ environmentId, run });
      }
    }
  }

  const allTasks: Array<{
    readonly environmentId: EnvironmentId;
    readonly task: ScheduledTask;
    readonly status: ReturnType<typeof reportedScheduledRunStatus>;
  }> = [];
  for (const [environmentId, tasks] of scheduledTasksByEnv) {
    for (const task of tasks) {
      allTasks.push({ environmentId, task, status: reportedScheduledRunStatus(task) });
    }
  }
  const taskRank = (status: ReturnType<typeof reportedScheduledRunStatus>) =>
    status === "running" ? 0 : status === "failed" ? 1 : status === "queued" ? 2 : 3;
  allTasks.sort((a, b) => {
    const diff = taskRank(a.status) - taskRank(b.status);
    if (diff !== 0) return diff;
    if (a.task.enabled !== b.task.enabled) return a.task.enabled ? -1 : 1;
    return (a.task.nextRunAt ?? "z").localeCompare(b.task.nextRunAt ?? "z");
  });

  const handleAnswer = async (
    environmentId: EnvironmentId,
    question: WorkflowQuestion,
    choiceValue: string,
  ) => {
    const key = `${environmentId}:${question.runId}:${question.name}`;
    if (busyKey !== null || !operableEnvs.has(environmentId)) return;
    setBusyKey(key);
    const result = await answerQuestion({
      environmentId,
      input: { runId: question.runId, name: question.name, choice: choiceValue },
    });
    setBusyKey(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not submit workflow answer")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const handleRunTaskNow = async (environmentId: EnvironmentId, task: ScheduledTask) => {
    const key = `run:${environmentId}:${task.id}`;
    if (busyKey !== null || !operableEnvs.has(environmentId)) return;
    setBusyKey(key);
    const result = await runTaskNow({ environmentId, input: { id: task.id } });
    setBusyKey(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not run scheduled task")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    } else if (result._tag === "Success") {
      toastManager.add({
        type: "success",
        title: m(msg`Triggered "${{ title: task.title }}"`),
      });
    }
  };

  const handleToggleTask = async (
    environmentId: EnvironmentId,
    task: ScheduledTask,
    enabled: boolean,
  ) => {
    const key = `toggle:${environmentId}:${task.id}`;
    if (busyKey !== null || !operableEnvs.has(environmentId)) return;
    setBusyKey(key);
    const result = await setTaskEnabled({ environmentId, input: { id: task.id, enabled } });
    setBusyKey(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not update scheduled task")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    }
  };

  const isEmpty = openQuestions.length === 0 && activeRuns.length === 0 && allTasks.length === 0;
  const wm = signals.watermill;

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={buildingToneBadgeVariant(wm.statusTone)}>
              <WorkflowIcon />
              {wm.failedTaskCount > 0 ? (
                gt`${{ count: wm.failedTaskCount }} failed`
              ) : wm.openQuestionCount > 0 ? (
                gt`${{ count: wm.openQuestionCount }} needs answer`
              ) : wm.activeAutomationCount > 0 ? (
                gt`${{ count: wm.activeAutomationCount }} running`
              ) : (
                <T>Idle</T>
              )}
            </Badge>
            {wm.enabledTaskCount > 0 ? (
              <Badge size="sm" variant="secondary">
                {gt`${{ count: wm.enabledTaskCount }} scheduled`}
              </Badge>
            ) : null}
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">
            <T>Workflows & Automations</T>
          </h2>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close panel`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {openQuestions.slice(0, 3).map(({ environmentId, question, runTitle }) => {
          const view = readWorkflowQuestion(question);
          const qKey = `${environmentId}:${question.runId}:${question.name}`;
          const canAnswer = operableEnvs.has(environmentId);
          return (
            <section
              key={qKey}
              className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/8 p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-foreground">{view.title}</span>
                <span className="shrink-0 text-2xs text-muted-foreground">{runTitle}</span>
              </div>
              {view.body ? (
                <p className="line-clamp-2 text-2xs text-muted-foreground">{view.body}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-1">
                {canAnswer
                  ? view.choices.slice(0, 3).map((choice) => (
                      <Button
                        key={choice.value}
                        size="xs"
                        variant="outline"
                        disabled={busyKey !== null}
                        onClick={() => {
                          if (choice.requireReason) {
                            void navigate({ to: "/workflows" });
                          } else {
                            void handleAnswer(environmentId, question, choice.value);
                          }
                        }}
                      >
                        {choice.value}
                      </Button>
                    ))
                  : null}
                {question.thread ? (
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() =>
                      onOpenThread(
                        scopeThreadRef(
                          (question.thread?.environmentId as EnvironmentId | null) ?? environmentId,
                          question.thread!.threadId as ThreadId,
                        ),
                      )
                    }
                  >
                    <T>Open thread</T>
                  </Button>
                ) : null}
              </div>
            </section>
          );
        })}

        {activeRuns.length > 0 ? (
          <section className="flex flex-col gap-1 rounded-md border border-border/60 bg-background/45 p-2 text-xs">
            <p className="text-2xs font-medium text-muted-foreground">
              <T>Active workflow runs</T>
            </p>
            {activeRuns.slice(0, 4).map(({ environmentId, run }) => (
              <button
                key={`${environmentId}:${run.runId}`}
                type="button"
                className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-muted/60"
                onClick={() => void navigate({ to: "/workflows" })}
              >
                <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                  {run.title || run.workflow}
                </span>
                <Badge size="sm" variant={run.status === "paused" ? "warning" : "info"}>
                  {run.status === "paused"
                    ? gt`Paused`
                    : run.status === "waiting"
                      ? gt`Waiting`
                      : gt`Running`}
                </Badge>
              </button>
            ))}
          </section>
        ) : null}

        {allTasks.length > 0 ? (
          <section className="flex flex-col gap-1.5 rounded-md border border-border/60 bg-background/45 p-2 text-xs">
            <p className="text-2xs font-medium text-muted-foreground">
              <T>Scheduled tasks</T>
            </p>
            {allTasks.slice(0, 5).map(({ environmentId, task, status }) => {
              const canOperate = operableEnvs.has(environmentId);
              const envName = envLabelById.get(environmentId);
              return (
                <div
                  key={`${environmentId}:${task.id}`}
                  className="flex items-center justify-between gap-2 rounded px-1 py-0.5"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-1.5">
                    <span
                      aria-hidden
                      className={cn(
                        "mt-1.5 size-1.5 shrink-0 rounded-full",
                        TASK_STATUS_DOT[status],
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-foreground">{task.title}</p>
                      <p className="truncate text-2xs text-muted-foreground">
                        {scheduleLabel(
                          task.schedule,
                          timestampFormat,
                          undefined,
                          task.nextRunAt,
                          m,
                        )}
                        {task.enabled && task.nextRunAt ? (
                          <>
                            {" · "}
                            <ScheduledRelativeLabel value={task.nextRunAt} />
                          </>
                        ) : !task.enabled ? (
                          <>
                            {" · "}
                            <T>Paused</T>
                          </>
                        ) : null}
                        {environments.length > 1 && envName ? ` · ${envName}` : ""}
                      </p>
                    </div>
                  </div>
                  {canOperate ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <SharedTooltipTrigger
                        render={
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            disabled={busyKey !== null}
                            aria-label={gt`Run "${{ title: task.title }}" now`}
                            onClick={() => void handleRunTaskNow(environmentId, task)}
                          >
                            <PlayIcon />
                          </Button>
                        }
                        label={gt`Run now`}
                      />
                      <Switch
                        checked={task.enabled}
                        disabled={busyKey !== null}
                        aria-label={gt`Toggle "${{ title: task.title }}"`}
                        onCheckedChange={(checked) =>
                          void handleToggleTask(environmentId, task, checked)
                        }
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {isEmpty ? (
          <p className="rounded-md border border-border/50 bg-background/35 px-3 py-2.5 text-xs text-muted-foreground">
            <T>
              No active workflows or scheduled tasks yet. Create durable workflows or recurring
              automations to run here.
            </T>
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5 border-t border-border/50 pt-2">
        <Button
          size="sm"
          variant="default"
          className="flex-1"
          onClick={() => void navigate({ to: "/workflows" })}
        >
          <WorkflowIcon />
          <span>
            <T>Workflows</T>
          </span>
          <ArrowRightIcon />
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void navigate({ to: "/settings/scheduled-tasks" })}
        >
          <CalendarClockIcon />
          <span>
            <T>Schedules</T>
          </span>
        </Button>
      </div>
    </>
  );
}

function PierPeerLinksSection({ broadcastMode }: { readonly broadcastMode: boolean }) {
  const gt = useGT();
  const hosts = usePeerLinkHosts();
  const hostIds = hosts.map((host) => host.environmentId);
  const lists = useAtomValue(peerLinkListsAtom(environmentIdsKey(hostIds)));

  const items: Array<{
    readonly sourceLabel: string;
    readonly targetId: EnvironmentId;
    readonly targetLabel: string;
    readonly status: "reachable" | "unreachable" | "expired";
  }> = [];
  hosts.forEach((host, index) => {
    const result = lists[index];
    if (!result || !AsyncResult.isSuccess(result)) return;
    result.value.links.forEach((link, linkIndex) => {
      items.push({
        sourceLabel: broadcastMode
          ? index === 0
            ? gt`Local machine`
            : gt`Host ${{ n: index + 1 }}`
          : host.label,
        targetId: link.environmentId,
        targetLabel: broadcastMode ? gt`Peer ${{ n: linkIndex + 1 }}` : link.label,
        status: link.status,
      });
    });
  });

  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-1 rounded-md border border-border/60 bg-background/45 p-2 text-xs">
      <p className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
        <Link2Icon className="size-3" />
        <T>Linked environments</T>
      </p>
      {items.slice(0, 4).map((item) => (
        <div
          key={`${item.sourceLabel}:${item.targetId}`}
          className="flex items-center justify-between gap-2 px-1 py-0.5"
        >
          <span className="min-w-0 truncate text-foreground">
            {item.sourceLabel} → {item.targetLabel}
          </span>
          <Badge
            size="sm"
            variant={
              item.status === "reachable"
                ? "success"
                : item.status === "expired"
                  ? "error"
                  : "warning"
            }
          >
            {item.status === "reachable"
              ? gt`Reachable`
              : item.status === "expired"
                ? gt`Expired`
                : gt`Unreachable`}
          </Badge>
        </div>
      ))}
    </section>
  );
}

function PierPopover({
  signals,
  environments,
  environmentFilter,
  threads,
  portForwards,
  broadcastMode,
  onClose,
  onOpenThread,
  onFocusPlotKey,
  onSetEnvironmentFilter,
}: FarmBuildingPopoverProps) {
  const gt = useGT();
  const navigate = useNavigate();
  const retryNow = useAtomCommand(environmentCatalog.retryNow, { reportFailure: false });
  const setEnabled = useAtomCommand(environmentCatalog.setEnabled, { reportFailure: false });
  const [busyEnvId, setBusyEnvId] = useState<EnvironmentId | null>(null);
  const [stoppingForward, setStoppingForward] = useState<string | null>(null);

  const formatEnvLabel = (env: EnvironmentPresentation, index: number) => {
    if (!broadcastMode) return env.label;
    return !env.relayManaged && index === 0 ? gt`Local machine` : gt`Host ${{ n: index + 1 }}`;
  };
  const envLabelById = new Map(
    environments.map((env, index) => [env.environmentId, formatEnvLabel(env, index)]),
  );
  const handoffThreads = threads.filter(
    (thread) =>
      thread.deletedAt === null &&
      thread.archivedAt === null &&
      (thread.handoff?.state === "pending" ||
        thread.handoff?.state === "departing" ||
        thread.handoff?.state === "failed"),
  );

  const handleReconnect = async (env: EnvironmentPresentation) => {
    if (busyEnvId !== null) return;
    setBusyEnvId(env.environmentId);
    if (env.entry.enabled === false) {
      await setEnabled({ environmentId: env.environmentId, enabled: true });
    } else {
      await retryNow(env.environmentId);
    }
    setBusyEnvId(null);
  };

  const handleStopForward = async (forward: DesktopPortForward) => {
    const key = `${forward.environmentId}:${forward.remotePort}`;
    if (stoppingForward !== null) return;
    setStoppingForward(key);
    await stopPortForward(forward.environmentId, forward.remotePort);
    setStoppingForward(null);
  };

  const pier = signals.pier;

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={buildingToneBadgeVariant(pier.statusTone)}>
              <AnchorIcon />
              {gt`${{ connected: pier.connectedCount }}/${{ total: pier.totalCount }} online`}
            </Badge>
            {pier.activeHandoffCount > 0 ? (
              <Badge size="sm" variant="info">
                {gt`${{ count: pier.activeHandoffCount }} moving`}
              </Badge>
            ) : null}
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">
            <T>Environments & Fleet</T>
          </h2>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close panel`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {handoffThreads.length > 0 ? (
          <section className="flex flex-col gap-1 rounded-md border border-warning/40 bg-warning/8 p-2 text-xs">
            <p className="text-2xs font-medium text-foreground">
              <T>Thread transfers</T>
            </p>
            {handoffThreads.slice(0, 3).map((thread) => {
              const ref = scopeThreadRef(thread.environmentId, thread.id);
              const tKey = scopedThreadKey(ref);
              const failed = thread.handoff?.state === "failed";
              return (
                <div key={tKey} className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    className="min-w-0 flex-1 truncate text-left font-medium text-foreground hover:underline"
                    onClick={() => onOpenThread(ref)}
                  >
                    {thread.title}
                  </button>
                  <Badge size="sm" variant={failed ? "error" : "info"}>
                    {failed ? gt`Failed` : gt`Moving`}
                  </Badge>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={gt`Locate plot`}
                    onClick={() => onFocusPlotKey(tKey)}
                  >
                    <CrosshairIcon />
                  </Button>
                </div>
              );
            })}
          </section>
        ) : null}

        <section className="flex flex-col gap-1 rounded-md border border-border/60 bg-background/45 p-2 text-xs">
          {environments.map((env, envIndex) => {
            const isConnected = env.connection.phase === "connected";
            const isDisabled = env.entry.enabled === false;
            const isFiltered = environmentFilter === env.environmentId;
            const displayLabel = formatEnvLabel(env, envIndex);
            return (
              <div
                key={env.environmentId}
                className="flex items-center justify-between gap-1.5 rounded px-1 py-1"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                  <ConnectionStatusDot
                    dotClassName={connectionPhaseDotClassName(env.connection.phase)}
                    pingClassName={connectionPhasePingClassName(env.connection.phase)}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-foreground">{displayLabel}</p>
                    <p className="truncate text-2xs text-muted-foreground">
                      {env.relayManaged
                        ? gt`T3 Connect`
                        : broadcastMode || !env.displayUrl
                          ? gt`Local`
                          : env.displayUrl}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {environments.length > 1 ? (
                    <SharedTooltipTrigger
                      render={
                        <Button
                          size="icon-xs"
                          variant={isFiltered ? "secondary" : "ghost"}
                          aria-label={
                            isFiltered
                              ? gt`Show all environments`
                              : gt`Filter manor to ${{ label: displayLabel }}`
                          }
                          onClick={() =>
                            onSetEnvironmentFilter(isFiltered ? "all" : env.environmentId)
                          }
                        >
                          <FilterIcon />
                        </Button>
                      }
                      label={isFiltered ? gt`Clear filter` : gt`Filter manor`}
                    />
                  ) : null}
                  {!isConnected ? (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={busyEnvId === env.environmentId}
                      onClick={() => void handleReconnect(env)}
                    >
                      <RefreshCwIcon />
                      <span>{isDisabled ? <T>Turn on</T> : <T>Reconnect</T>}</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </section>

        <PierPeerLinksSection broadcastMode={broadcastMode} />

        {portForwards.length > 0 ? (
          <section className="flex flex-col gap-1 rounded-md border border-border/60 bg-background/45 p-2 text-xs">
            <p className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
              <CableIcon className="size-3" />
              <T>Forwarded ports</T>
            </p>
            {portForwards.slice(0, 4).map((forward) => {
              const key = `${forward.environmentId}:${forward.remotePort}`;
              const machine = envLabelById.get(forward.environmentId) ?? forward.environmentId;
              return (
                <div key={key} className="flex items-center justify-between gap-1.5 px-1 py-0.5">
                  <span className="min-w-0 truncate font-mono text-2xs text-foreground">
                    :{forward.localPort} → {machine}:{forward.remotePort}
                  </span>
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={stoppingForward === key}
                    onClick={() => void handleStopForward(forward)}
                  >
                    <T>Stop</T>
                  </Button>
                </div>
              );
            })}
          </section>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5 border-t border-border/50 pt-2">
        <Button
          size="sm"
          variant="default"
          className="flex-1"
          onClick={() => void navigate({ to: "/settings/connections" })}
        >
          <AnchorIcon />
          <span>
            <T>Connections</T>
          </span>
          <ArrowRightIcon />
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void navigate({ to: "/settings/devices" })}
        >
          <span>
            <T>Devices</T>
          </span>
        </Button>
      </div>
    </>
  );
}

const selectGuestShare = (thread: EnvironmentThreadStructure | null) =>
  thread?.projection.thread.guestShare ?? null;

function PostOfficeGuestThreadCard({
  thread,
  onOpenThread,
}: {
  readonly thread: EnvironmentThreadShell;
  readonly onOpenThread: (ref: ScopedThreadRef) => void;
}) {
  const gt = useGT();
  const threadRef = scopeThreadRef(thread.environmentId, thread.id);
  const canOperate = useEnvironmentScope(thread.environmentId, AuthOrchestrationOperateScope);
  const guestShare = useAtomValue(
    environmentThreadDetails.quietThreadAtom(threadRef),
    selectGuestShare,
  );
  const resolveGuestMessage = useOrchestrationCommand(threadEnvironment.resolveGuestMessage, {
    label: "resolve guest message",
  });
  const [busyId, setBusyId] = useState<GuestMessageId | null>(null);

  const pending = guestShare?.messages.filter((message) => message.status === "pending") ?? [];
  const first = pending[0];
  if (!first) return null;

  const handleResolve = async (decision: "send" | "dismiss") => {
    setBusyId(first.id);
    await resolveGuestMessage({
      environmentId: thread.environmentId,
      input: { threadId: thread.id, guestMessageId: first.id, decision },
    });
    setBusyId(null);
  };

  return (
    <div className="flex flex-col gap-1.5 rounded-md border border-warning/40 bg-warning/8 p-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className="min-w-0 truncate text-left font-medium text-foreground hover:underline"
          onClick={() => onOpenThread(threadRef)}
        >
          {guestShare?.guestName ?? gt`Guest`} · {thread.title}
        </button>
        <Badge size="sm" variant="warning">
          {pending.length}
        </Badge>
      </div>
      <p className="line-clamp-2 text-2xs text-foreground/90">{first.text || gt`Attachment`}</p>
      {canOperate ? (
        <div className="flex items-center justify-end gap-1">
          <Button
            size="xs"
            variant="ghost"
            disabled={busyId !== null}
            onClick={() => void handleResolve("dismiss")}
          >
            <T>Dismiss</T>
          </Button>
          <Button
            size="xs"
            variant="default"
            disabled={busyId !== null}
            onClick={() => void handleResolve("send")}
          >
            <SendIcon />
            <span>
              <T>Send</T>
            </span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function PostOfficePopover({
  signals,
  environments,
  threads,
  onClose,
  onOpenThread,
  onFocusPlotKey,
}: FarmBuildingPopoverProps) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const issuesSupported = useIssuesSupported();
  const operableEnvs = useEnvironmentsWithScope(environments, AuthOrchestrationOperateScope);
  const watchPullRequest = useAtomCommand(threadEnvironment.watchPullRequest, {
    reportFailure: false,
  });
  const [watchingKey, setWatchingKey] = useState<string | null>(null);

  const guestThreads = threads
    .filter(
      (thread) =>
        thread.deletedAt === null &&
        thread.archivedAt === null &&
        (thread.pendingGuestMessageCount ?? 0) > 0,
    )
    .slice(0, 3);

  const prRows: Array<{
    readonly key: string;
    readonly link: ThreadPullRequestLink;
    readonly thread: EnvironmentThreadShell;
    readonly rank: number;
  }> = [];
  const seenPrs = new Set<string>();

  for (const thread of threads) {
    if (thread.deletedAt !== null || thread.archivedAt !== null) continue;
    for (const link of thread.pullRequests) {
      if (link.source === "stack-dismissed") continue;
      const key = threadPullRequestKeyOf(link);
      if (seenPrs.has(key)) continue;
      seenPrs.add(key);
      const snap = link.snapshot;
      if (snap && snap.state !== "open") continue;
      const rank =
        snap?.checksState === "failing"
          ? 0
          : snap?.mergeability === "conflicting" || snap?.rebaseRequired
            ? 1
            : link.watch !== undefined || snap?.checksState === "pending"
              ? 2
              : snap?.reviewDecision === "approved" && snap.checksState === "passing"
                ? 3
                : 4;
      prRows.push({ key, link, thread, rank });
    }
  }
  prRows.sort((a, b) => a.rank - b.rank || b.link.number - a.link.number);

  const handleOpenPr = (thread: EnvironmentThreadShell, link: ThreadPullRequestLink) => {
    const ref = scopeThreadRef(thread.environmentId, thread.id);
    useRightPanelStore.getState().openPullRequest(ref, {
      environmentId: thread.environmentId,
      projectId: thread.projectId,
      host: link.host,
      repository: link.repository,
      number: link.number,
      url: link.url,
    });
    onOpenThread(ref);
  };

  const handleToggleWatch = async (thread: EnvironmentThreadShell, link: ThreadPullRequestLink) => {
    const key = threadPullRequestKeyOf(link);
    if (watchingKey !== null || !operableEnvs.has(thread.environmentId)) return;
    setWatchingKey(key);
    const watching = link.watch === undefined;
    const result = await watchPullRequest({
      environmentId: thread.environmentId,
      input: {
        threadId: thread.id,
        host: link.host,
        repository: link.repository,
        number: link.number,
        watching,
      },
    });
    setWatchingKey(null);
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

  const po = signals.postOffice;
  const isEmpty = guestThreads.length === 0 && prRows.length === 0;

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={buildingToneBadgeVariant(po.statusTone)}>
              <PullRequestGlyph.pullRequest />
              {po.failingPrCount > 0 ? (
                gt`${{ count: po.failingPrCount }} failing`
              ) : po.conflictingPrCount > 0 ? (
                gt`${{ count: po.conflictingPrCount }} conflicting`
              ) : po.openPrCount > 0 ? (
                gt`${{ count: po.openPrCount }} open`
              ) : (
                <T>All clear</T>
              )}
            </Badge>
            {po.pendingGuestCount > 0 ? (
              <Badge size="sm" variant="warning">
                {gt`${{ count: po.pendingGuestCount }} guest`}
              </Badge>
            ) : null}
            {po.linkedIssueCount > 0 ? (
              <Badge size="sm" variant="secondary">
                {gt`${{ count: po.linkedIssueCount }} issues`}
              </Badge>
            ) : null}
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">
            <T>Pull Requests & Mail</T>
          </h2>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close panel`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {guestThreads.map((thread) => (
          <PostOfficeGuestThreadCard
            key={scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id))}
            thread={thread}
            onOpenThread={onOpenThread}
          />
        ))}

        {prRows.length > 0 ? (
          <section className="flex flex-col gap-1 rounded-md border border-border/60 bg-background/45 p-2 text-xs">
            {prRows.slice(0, 6).map(({ key, link, thread }) => {
              const snap = link.snapshot;
              const isWatching = link.watch !== undefined;
              const canOperate = operableEnvs.has(thread.environmentId);
              const tKey = scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id));
              const badgeVariant =
                snap?.checksState === "failing"
                  ? "error"
                  : snap?.mergeability === "conflicting" || snap?.rebaseRequired
                    ? "warning"
                    : snap?.reviewDecision === "approved" && snap.checksState === "passing"
                      ? "success"
                      : "secondary";
              return (
                <div key={key} className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-1 text-left transition-colors hover:bg-muted/60"
                    onClick={() => handleOpenPr(thread, link)}
                  >
                    <PullRequestGlyph.pullRequest className="size-3.5 shrink-0 text-muted-foreground" />
                    <span className="shrink-0 font-mono text-2xs font-medium text-foreground">
                      #{link.number}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {snap?.title ?? link.repository}
                    </span>
                    {snap?.checksState ? (
                      <Badge size="sm" variant={badgeVariant}>
                        {snap.checksState === "failing"
                          ? gt`CI fail`
                          : snap.mergeability === "conflicting"
                            ? gt`Conflict`
                            : snap.checksState === "pending"
                              ? gt`CI`
                              : snap.reviewDecision === "approved"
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
                          disabled={watchingKey === key}
                          aria-label={
                            isWatching
                              ? gt`Unwatch #${{ number: link.number }}`
                              : gt`Watch #${{ number: link.number }}`
                          }
                          onClick={() => void handleToggleWatch(thread, link)}
                        >
                          {isWatching ? <EyeIcon /> : <EyeOffIcon />}
                        </Button>
                      }
                      label={isWatching ? gt`Watching PR` : gt`Watch PR`}
                    />
                  ) : null}
                  <SharedTooltipTrigger
                    render={
                      <Button
                        size="icon-xs"
                        variant="ghost"
                        aria-label={gt`Locate plot`}
                        onClick={() => onFocusPlotKey(tKey)}
                      >
                        <CrosshairIcon />
                      </Button>
                    }
                    label={gt`Locate plot`}
                  />
                </div>
              );
            })}
          </section>
        ) : null}

        {isEmpty ? (
          <p className="rounded-md border border-border/50 bg-background/35 px-3 py-2.5 text-xs text-muted-foreground">
            <T>
              No linked pull requests or pending guest messages across active plots. Open the full
              inbox to browse repository pull requests.
            </T>
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5 border-t border-border/50 pt-2">
        <Button
          size="sm"
          variant="default"
          className="flex-1"
          onClick={() =>
            void navigate({
              to: "/pull-requests",
              search: readPullRequestListPreferences(),
            })
          }
        >
          <PullRequestGlyph.pullRequest />
          <span>
            <T>All Pull Requests</T>
          </span>
          <ArrowRightIcon />
        </Button>
        {issuesSupported ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => void navigate({ to: "/issues", search: readIssueListPreferences() })}
          >
            <span>
              <T>Issues</T>
            </span>
          </Button>
        ) : null}
      </div>
    </>
  );
}

function ToolShedCulpritRow({
  environmentId,
  agent,
  rankedBy,
  onFocusPlotKey,
}: {
  readonly environmentId: EnvironmentId;
  readonly agent: HostPressureAgent;
  readonly rankedBy: "memory" | "cpu";
  readonly onFocusPlotKey: (plotKey: string) => void;
}) {
  const gt = useGT();
  const threadId = agent.threadId as ThreadId | null;
  const threadRef = threadId ? scopeThreadRef(environmentId, threadId) : null;
  const thread = useQuietThreadShell(threadRef);
  const forceStop = useForceStopThread(environmentId);
  const configs = useServerConfigs();
  const canMove =
    useAtomValue(canMoveThreadsAtom(environmentId)) &&
    hostReportsMoveBlockers(configs.get(environmentId)) &&
    thread !== null &&
    threadCanMoveNow(thread);

  const label =
    thread?.title ?? (threadId === null ? gt`${{ agent: agent.agent }} (shared)` : agent.agent);
  const metric =
    rankedBy === "memory" || agent.cpuCores === null
      ? formatBytes(agent.memoryBytes)
      : gt`${plural(
          { count: agent.cpuCores },
          {
            one: part`${{ count: agent.cpuCores }} core`,
            other: part`${{ count: agent.cpuCores }} cores`,
          },
        )}`;

  return (
    <div className="flex items-center justify-between gap-1.5 text-2xs">
      <span className="min-w-0 flex-1 truncate font-medium text-foreground">{label}</span>
      <span className="shrink-0 font-mono text-muted-foreground tabular-nums">{metric}</span>
      {threadRef ? (
        <SharedTooltipTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt`Locate plot`}
              onClick={() => onFocusPlotKey(scopedThreadKey(threadRef))}
            >
              <CrosshairIcon />
            </Button>
          }
          label={gt`Locate plot`}
        />
      ) : null}
      {threadRef && canMove ? (
        <Button size="xs" variant="outline" onClick={() => openThreadHandoffDialog(threadRef)}>
          <T>Move</T>
        </Button>
      ) : null}
      {threadId && forceStop.canForceStop ? (
        <Button
          size="xs"
          variant="destructive"
          disabled={forceStop.stoppingThreadId === threadId}
          onClick={() => void forceStop.forceStopThread(threadId)}
        >
          <OctagonAlertIcon />
          <span>
            <T>Stop</T>
          </span>
        </Button>
      ) : null}
    </div>
  );
}

function ToolShedPopover({
  signals,
  environments,
  hostPressureByEnv,
  providersByEnv,
  mcpFailures,
  desktopUpdate,
  providerUpdateCandidates,
  broadcastMode,
  nowIso,
  onClose,
  onFocusPlotKey,
}: FarmBuildingPopoverProps) {
  const gt = useGT();
  const m = useMessages();
  const navigate = useNavigate();
  const manageableEnvs = useEnvironmentsWithScope(environments, AuthProvidersManageScope);
  const consumeResetCredit = useAtomCommand(serverEnvironment.consumeResetCredit, {
    reportFailure: false,
  });
  const [redeemingKey, setRedeemingKey] = useState<string | null>(null);

  const parsedNowMs = Date.parse(nowIso);
  const nowMs = Number.isFinite(parsedNowMs) ? parsedNowMs : 0;
  const connectedEnvs = environments.filter((env) => env.connection.phase === "connected");

  const displayHostLabel = (env: EnvironmentPresentation, index: number) =>
    broadcastMode
      ? !env.relayManaged && index === 0
        ? gt`Local machine`
        : gt`Host ${{ n: index + 1 }}`
      : env.label;

  const strainedHosts = connectedEnvs.flatMap((env, index) => {
    const pressure = hostPressureByEnv.get(env.environmentId);
    if (!pressure) return [];
    const kinds = shownHostPressureKinds([], { environmentId: env.environmentId, pressure }, nowMs);
    return kinds.length > 0
      ? [{ env, displayLabel: displayHostLabel(env, index), pressure, kinds }]
      : [];
  });

  const providerCards: Array<{
    readonly key: string;
    readonly environmentId: EnvironmentId;
    readonly envLabel: string;
    readonly provider: ServerProvider;
  }> = [];
  for (let index = 0; index < connectedEnvs.length; index += 1) {
    const env = connectedEnvs[index]!;
    for (const provider of providersByEnv.get(env.environmentId) ?? []) {
      if (!provider.enabled) continue;
      const hasWindows = (provider.usageLimits?.windows.length ?? 0) > 0;
      const isAlert = provider.status === "error" || provider.status === "warning";
      if (!hasWindows && !isAlert) continue;
      providerCards.push({
        key: `${env.environmentId}:${provider.instanceId}`,
        environmentId: env.environmentId,
        envLabel: displayHostLabel(env, index),
        provider,
      });
    }
  }

  let providerUpdateCount = 0;
  for (const list of providerUpdateCandidates.values()) {
    providerUpdateCount += list.length;
  }
  const hasDesktopUpdate = isDesktopUpdateActionable(desktopUpdate);

  const handleRedeemCredit = async (environmentId: EnvironmentId, provider: ServerProvider) => {
    const credits = provider.usageLimits?.resetCredits;
    if (!credits || credits.availableCount <= 0 || redeemingKey !== null) return;
    const localApi = readLocalApi();
    if (localApi) {
      const confirmed = await settlePromise(() =>
        localApi.dialogs.confirm(
          gt`Use a reset credit for ${{ provider: provider.displayName ?? String(provider.driver) }}?`,
        ),
      );
      if (confirmed._tag === "Failure" || !confirmed.value) return;
    }
    const key = `${environmentId}:${provider.instanceId}`;
    setRedeemingKey(key);
    const result = await consumeResetCredit({
      environmentId,
      input: {
        instanceId: provider.instanceId,
        ...(credits.nextCreditId ? { creditId: credits.nextCreditId } : {}),
      },
    });
    setRedeemingKey(null);
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: m(msg("Could not redeem reset credit")),
        description: thrownErrorMessage(squashAtomCommandFailure(result), m) ?? undefined,
      });
    } else if (result._tag === "Success") {
      toastManager.add({
        type: "success",
        title: m(msg("Usage window reset")),
      });
    }
  };

  const ts = signals.toolShed;
  const isHealthyCalm =
    strainedHosts.length === 0 &&
    providerCards.length === 0 &&
    mcpFailures.length === 0 &&
    !hasDesktopUpdate &&
    providerUpdateCount === 0;

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={buildingToneBadgeVariant(ts.statusTone)}>
              <WrenchIcon />
              {ts.count > 0 ? (
                gt`${plural({ count: ts.count }, { one: part`${{ count: ts.count }} notice`, other: part`${{ count: ts.count }} notices` })}`
              ) : (
                <T>Healthy</T>
              )}
            </Badge>
            {ts.mcpFailureCount > 0 ? (
              <Badge size="sm" variant="warning">
                {gt`${{ count: ts.mcpFailureCount }} MCP`}
              </Badge>
            ) : null}
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">
            <T>Workshop & System</T>
          </h2>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close panel`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      <div className="flex max-h-96 flex-col gap-2 overflow-y-auto">
        {strainedHosts.map(({ env, displayLabel, pressure, kinds }) => {
          const rankedBy = hostPressureRanking(pressure);
          const isSevere = ts.chimneyTone === "severe";
          return (
            <section
              key={env.environmentId}
              className={cn(
                "flex flex-col gap-1.5 rounded-md border p-2.5 text-xs",
                isSevere
                  ? "border-destructive/40 bg-destructive/8"
                  : "border-warning/40 bg-warning/8",
              )}
            >
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <TriangleAlertIcon className="size-3.5 shrink-0 text-warning" />
                <span className="truncate">{m(hostPressureTitle(kinds[0]!, displayLabel))}</span>
              </div>
              <p className="text-2xs text-muted-foreground">
                {m(hostPressureExplanation(kinds[0]!, pressure, formatBytes))}
              </p>
              {pressure.heaviestAgents.slice(0, 3).map((agent, index) => (
                <ToolShedCulpritRow
                  key={agent.threadId ?? `${agent.agent}:${index}`}
                  environmentId={env.environmentId}
                  agent={agent}
                  rankedBy={rankedBy}
                  onFocusPlotKey={onFocusPlotKey}
                />
              ))}
            </section>
          );
        })}

        {providerCards.length > 0 ? (
          <section className="flex flex-col gap-2 rounded-md border border-border/60 bg-background/45 p-2.5 text-xs">
            <p className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
              <GaugeIcon className="size-3" />
              <T>Providers & usage windows</T>
            </p>
            {providerCards.slice(0, 4).map(({ key, environmentId, envLabel, provider }) => {
              const name = provider.displayName ?? String(provider.driver);
              const credits = provider.usageLimits?.resetCredits;
              const canRedeem =
                manageableEnvs.has(environmentId) && (credits?.availableCount ?? 0) > 0;
              const isAlert = provider.status === "error" || provider.status === "warning";
              return (
                <div key={key} className="flex flex-col gap-1">
                  {isAlert ? (
                    <button
                      type="button"
                      className="flex items-center justify-between gap-2 rounded px-1 py-0.5 text-left transition-colors hover:bg-muted/60"
                      onClick={() => void navigate({ to: "/settings/providers" })}
                    >
                      <span className="min-w-0 truncate font-medium text-foreground">
                        {name}
                        {connectedEnvs.length > 1 ? ` · ${envLabel}` : ""}
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        <Badge
                          size="sm"
                          variant={provider.status === "error" ? "error" : "warning"}
                        >
                          {provider.status === "error" ? gt`Error` : gt`Warning`}
                        </Badge>
                        <ArrowRightIcon className="size-3 text-muted-foreground" />
                      </span>
                    </button>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span className="min-w-0 truncate font-medium text-foreground">
                        {name}
                        {connectedEnvs.length > 1 ? ` · ${envLabel}` : ""}
                      </span>
                    </div>
                  )}
                  {isAlert && provider.message ? (
                    <p className="line-clamp-2 px-1 text-2xs text-muted-foreground">
                      {provider.message}
                    </p>
                  ) : null}
                  {(provider.usageLimits?.windows ?? []).slice(0, 2).map((window) => {
                    const leftPct = Math.max(
                      0,
                      Math.min(100, Math.round(remainingPercent(window))),
                    );
                    const resetLabel = formatResetsIn(window, nowMs, m, "in");
                    return (
                      <div key={window.id} className="flex flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-2 text-2xs text-muted-foreground">
                          <span className="truncate">{window.label}</span>
                          <span className="shrink-0 font-mono tabular-nums">
                            {leftPct}%{resetLabel ? ` · ${resetLabel}` : ""}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              leftPct <= 15
                                ? "bg-destructive"
                                : leftPct <= 35
                                  ? "bg-warning"
                                  : "bg-success",
                            )}
                            style={{ width: `${leftPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  {canRedeem ? (
                    <div className="flex justify-end pt-0.5">
                      <Button
                        size="xs"
                        variant="outline"
                        disabled={redeemingKey === key}
                        onClick={() => void handleRedeemCredit(environmentId, provider)}
                      >
                        <RotateCcwIcon />
                        <span>
                          <T>Use reset credit</T> ({credits?.availableCount})
                        </span>
                      </Button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {mcpFailures.length > 0 ? (
          <section className="flex flex-col gap-1 rounded-md border border-warning/40 bg-warning/8 p-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-foreground">
                <T>MCP tool issues</T>
              </span>
              <Button
                size="xs"
                variant="outline"
                onClick={() => void navigate({ to: "/settings/tools" })}
              >
                <T>Inspect</T>
              </Button>
            </div>
            {mcpFailures.slice(0, 3).map((entry, idx) => {
              const matchedIndex = connectedEnvs.findIndex(
                (env) => env.environmentId === entry.environmentId,
              );
              const label =
                matchedIndex >= 0
                  ? displayHostLabel(connectedEnvs[matchedIndex]!, matchedIndex)
                  : broadcastMode
                    ? gt`Host ${{ n: idx + 1 }}`
                    : entry.label;
              return (
                <p key={entry.environmentId} className="truncate text-2xs text-muted-foreground">
                  {label}: {entry.failures.map((item) => item.name).join(", ")}
                </p>
              );
            })}
          </section>
        ) : null}

        {hasDesktopUpdate || providerUpdateCount > 0 ? (
          <section className="flex items-center justify-between gap-2 rounded-md border border-info/35 bg-info/8 px-2.5 py-2 text-xs">
            <span className="min-w-0 truncate text-foreground">
              {hasDesktopUpdate ? (
                <T>App update ready</T>
              ) : (
                gt`${plural({ count: providerUpdateCount }, { one: part`${{ count: providerUpdateCount }} provider update`, other: part`${{ count: providerUpdateCount }} provider updates` })}`
              )}
            </span>
            <Button
              size="xs"
              variant="outline"
              onClick={() =>
                void navigate({ to: hasDesktopUpdate ? "/settings/about" : "/settings/providers" })
              }
            >
              <ExternalLinkIcon />
              <span>
                <T>Review</T>
              </span>
            </Button>
          </section>
        ) : null}

        {isHealthyCalm ? (
          <p className="rounded-md border border-border/50 bg-background/35 px-3 py-2.5 text-xs text-muted-foreground">
            <T>
              All connected hosts, providers, and MCP servers look healthy. Open Usage or Settings
              to tune models and tools.
            </T>
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-1.5 border-t border-border/50 pt-2">
        <Button
          size="sm"
          variant="default"
          className="flex-1"
          onClick={() => void navigate({ to: "/settings" })}
        >
          <WrenchIcon />
          <span>
            <T>Settings</T>
          </span>
          <ArrowRightIcon />
        </Button>
        <Button size="sm" variant="outline" onClick={() => void navigate({ to: "/usage" })}>
          <GaugeIcon />
          <span>
            <T>Usage</T>
          </span>
        </Button>
      </div>
    </>
  );
}
