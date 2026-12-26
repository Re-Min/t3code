import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { shownHostPressureKinds } from "@t3tools/client-runtime/host-pressure-dismissals";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { DesktopUpdateState } from "@t3tools/contracts/ipc";
import type { HostPressure } from "@t3tools/contracts/resourceTelemetry";
import { reportedScheduledRunStatus, type ScheduledTask } from "@t3tools/contracts/scheduledTask";
import type { ServerProvider } from "@t3tools/contracts/server";
import type { WorkflowRunsSnapshot } from "@t3tools/contracts/workflow";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { useDesktopUpdateState } from "~/state/desktopUpdate";
import { environmentAtomList, environmentIdsKey } from "~/state/environmentAtomList";
import {
  useEnvironmentProvidersIgnoringCheckedAt,
  useProviderUpdateCandidates,
  type EnvironmentPresentation,
} from "~/state/environments";
import { usePortForwards } from "~/state/portForwards";
import { environmentHostPressureAtom, mcpFailuresByEnvironmentAtom } from "~/state/presentation";
import { serverEnvironment } from "~/state/server";

export type FarmBuildingBadgeTone = "normal" | "active" | "success" | "warning" | "error";
export type FarmLighthouseTone = "emerald" | "amber" | "coral" | "slate";
export type FarmChimneyTone = "normal" | "elevated" | "severe";

export interface FarmBuildingSummary {
  readonly count: number;
  readonly statusTone: FarmBuildingBadgeTone;
  readonly enabled: boolean;
}

export interface FarmBuildingSignals {
  readonly watermill: FarmBuildingSummary & {
    readonly activeAutomationCount: number;
    readonly openQuestionCount: number;
    readonly pausedWorkflowCount: number;
    readonly failedTaskCount: number;
    readonly enabledTaskCount: number;
    readonly hasDefinitionProblem: boolean;
  };
  readonly pier: FarmBuildingSummary & {
    readonly lighthouseTone: FarmLighthouseTone;
    readonly connectedCount: number;
    readonly totalCount: number;
    readonly activeHandoffCount: number;
    readonly failedHandoffCount: number;
    readonly activeForwardCount: number;
  };
  readonly postOffice: FarmBuildingSummary & {
    readonly openPrCount: number;
    readonly failingPrCount: number;
    readonly conflictingPrCount: number;
    readonly approvedPrCount: number;
    readonly pendingGuestCount: number;
    readonly linkedIssueCount: number;
  };
  readonly toolShed: FarmBuildingSummary & {
    readonly chimneyTone: FarmChimneyTone;
    readonly hostPressureAlertCount: number;
    readonly providerErrorCount: number;
    readonly lowQuotaCount: number;
    readonly mcpFailureCount: number;
    readonly updateCount: number;
  };
  readonly hotThreadKeys: ReadonlySet<string>;
  readonly handoffThreadKeys: ReadonlySet<string>;
}

export interface SummarizeFarmBuildingsInput {
  readonly environments: ReadonlyArray<EnvironmentPresentation>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly workflowSnapshotsByEnv: ReadonlyMap<EnvironmentId, WorkflowRunsSnapshot>;
  readonly scheduledTasksByEnv: ReadonlyMap<EnvironmentId, ReadonlyArray<ScheduledTask>>;
  readonly hostPressureByEnv: ReadonlyMap<EnvironmentId, HostPressure>;
  readonly providersByEnv: ReadonlyMap<EnvironmentId, ReadonlyArray<ServerProvider>>;
  readonly mcpFailureCount: number;
  readonly desktopUpdateReady: boolean;
  readonly providerUpdateCount: number;
  readonly portForwardCount: number;
  readonly pullRequestsSupported: boolean;
  readonly workflowsEnabled: boolean;
}

const workflowsLiveListAtom = environmentAtomList(
  "farm-workflows-live",
  (environmentId: EnvironmentId) => serverEnvironment.workflowsLive({ environmentId, input: {} }),
);

const scheduledTasksLiveListAtom = environmentAtomList(
  "farm-scheduled-tasks-live",
  (environmentId: EnvironmentId) =>
    serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
);

function isHostPressureElevatedOrSevere(pressure: HostPressure): {
  readonly elevated: boolean;
  readonly severe: boolean;
} {
  const levels = [pressure.memory, pressure.disk, pressure.cpu, pressure.io];
  const severe = levels.includes("severe");
  const elevated = severe || levels.includes("elevated");
  return { elevated, severe };
}

export function isDesktopUpdateActionable(update: DesktopUpdateState | null): boolean {
  if (!update) return false;
  return update.status === "available" || update.status === "downloaded";
}

/** Pure aggregator mapping live T3 infra snapshots onto the 4 Manor building hubs. */
export function summarizeFarmBuildings(input: SummarizeFarmBuildingsInput): FarmBuildingSignals {
  // 1. Watermill: Workflows + Scheduled Tasks
  let activeWorkflowRuns = 0;
  let openQuestionCount = 0;
  let pausedWorkflowCount = 0;
  let hasDefinitionProblem = false;

  for (const snapshot of input.workflowSnapshotsByEnv.values()) {
    openQuestionCount += snapshot.questions.length + (snapshot.unlisted?.questions ?? 0);
    if (snapshot.definition?.problem != null) hasDefinitionProblem = true;
    for (const run of snapshot.runs) {
      if (run.status === "running" || run.status === "waiting") {
        activeWorkflowRuns += 1;
      } else if (run.status === "paused") {
        pausedWorkflowCount += 1;
      }
    }
  }

  let runningScheduledTasks = 0;
  let failedTaskCount = 0;
  let enabledTaskCount = 0;

  for (const tasks of input.scheduledTasksByEnv.values()) {
    for (const task of tasks) {
      if (task.enabled) enabledTaskCount += 1;
      const runStatus = reportedScheduledRunStatus(task);
      if (runStatus === "running" || runStatus === "queued") {
        runningScheduledTasks += 1;
      } else if (runStatus === "failed") {
        failedTaskCount += 1;
      }
    }
  }

  const activeAutomationCount = activeWorkflowRuns + runningScheduledTasks;
  const watermillNeedsYou = openQuestionCount + pausedWorkflowCount;
  const watermillErrorCount = failedTaskCount + (hasDefinitionProblem ? 1 : 0);
  const watermillTone: FarmBuildingBadgeTone =
    watermillErrorCount > 0
      ? "error"
      : watermillNeedsYou > 0
        ? "warning"
        : activeAutomationCount > 0
          ? "active"
          : "normal";
  const watermillCount =
    watermillErrorCount > 0
      ? watermillErrorCount + watermillNeedsYou
      : watermillNeedsYou > 0
        ? watermillNeedsYou
        : activeAutomationCount > 0
          ? activeAutomationCount
          : enabledTaskCount;

  // 2. Pier: Fleet Connections + Handoffs + Port Forwards
  let connectedCount = 0;
  let enabledEnvCount = 0;
  let errorEnvCount = 0;
  let transitionalEnvCount = 0;
  const connectedEnvIds = new Set<EnvironmentId>();

  for (const env of input.environments) {
    if (env.entry.enabled === false) continue;
    enabledEnvCount += 1;
    const phase = env.connection.phase;
    if (phase === "connected") {
      connectedCount += 1;
      connectedEnvIds.add(env.environmentId);
    } else if (phase === "error" || phase === "unsupported") {
      errorEnvCount += 1;
    } else if (
      phase === "connecting" ||
      phase === "reconnecting" ||
      env.connection.awaitingApproval === true ||
      env.connection.signInMissing === true
    ) {
      transitionalEnvCount += 1;
    }
  }

  let activeHandoffCount = 0;
  let failedHandoffCount = 0;
  const handoffThreadKeys = new Set<string>();

  for (const thread of input.threads) {
    if (thread.deletedAt !== null || thread.archivedAt !== null) continue;
    const state = thread.handoff?.state;
    if (state === "pending" || state === "departing") {
      activeHandoffCount += 1;
      handoffThreadKeys.add(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)));
    } else if (state === "failed") {
      failedHandoffCount += 1;
      handoffThreadKeys.add(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)));
    }
  }

  const lighthouseTone: FarmLighthouseTone =
    errorEnvCount > 0 || failedHandoffCount > 0
      ? "coral"
      : transitionalEnvCount > 0 || activeHandoffCount > 0
        ? "amber"
        : connectedCount > 0
          ? "emerald"
          : "slate";
  const pierTone: FarmBuildingBadgeTone =
    lighthouseTone === "coral"
      ? "error"
      : lighthouseTone === "amber"
        ? "warning"
        : lighthouseTone === "emerald"
          ? "success"
          : "normal";
  const pierCount =
    errorEnvCount + failedHandoffCount > 0
      ? errorEnvCount + failedHandoffCount
      : enabledEnvCount > 0
        ? connectedCount
        : 0;

  // 3. Post Office: PRs + Guest Messages + Issues across visible threads
  const seenPrKeys = new Set<string>();
  const seenIssueKeys = new Set<string>();
  let openPrCount = 0;
  let failingPrCount = 0;
  let conflictingPrCount = 0;
  let approvedPrCount = 0;
  let pendingGuestCount = 0;

  for (const thread of input.threads) {
    if (thread.deletedAt !== null || thread.archivedAt !== null) continue;
    pendingGuestCount += thread.pendingGuestMessageCount ?? 0;

    for (const issue of thread.issues ?? []) {
      seenIssueKeys.add(`${issue.tracker}:${issue.host}:${issue.scope}:${issue.key}`);
    }

    for (const link of thread.pullRequests) {
      if (link.source === "stack-dismissed") continue;
      const prKey = `${link.host}:${link.repository}#${link.number}`;
      if (seenPrKeys.has(prKey)) continue;
      seenPrKeys.add(prKey);

      const snap = link.snapshot;
      if (snap && snap.state !== "open") continue;
      openPrCount += 1;
      if (snap?.checksState === "failing") {
        failingPrCount += 1;
      } else if (snap?.mergeability === "conflicting" || snap?.rebaseRequired === true) {
        conflictingPrCount += 1;
      } else if (snap?.reviewDecision === "approved" && snap.checksState === "passing") {
        approvedPrCount += 1;
      }
    }
  }

  const postOfficeTone: FarmBuildingBadgeTone =
    failingPrCount > 0
      ? "error"
      : conflictingPrCount > 0 || pendingGuestCount > 0
        ? "warning"
        : approvedPrCount > 0
          ? "success"
          : openPrCount > 0
            ? "active"
            : "normal";
  const postOfficeCount = openPrCount + pendingGuestCount;

  // 4. Tool Shed: Host Pressure + Providers + Quotas + MCP + Updates
  let severeHostCount = 0;
  let elevatedHostCount = 0;
  let actionableHostAlertCount = 0;
  const hotThreadKeys = new Set<string>();

  for (const [environmentId, pressure] of input.hostPressureByEnv) {
    if (!connectedEnvIds.has(environmentId)) continue;
    const { elevated, severe } = isHostPressureElevatedOrSevere(pressure);
    const actionable = shownHostPressureKinds([], { environmentId, pressure }, 0).length > 0;
    if (severe) severeHostCount += 1;
    else if (elevated) elevatedHostCount += 1;
    if (actionable) {
      actionableHostAlertCount += 1;
    }
    if (elevated || actionable) {
      for (const agent of pressure.heaviestAgents) {
        if (agent.threadId !== null) {
          hotThreadKeys.add(
            scopedThreadKey(scopeThreadRef(environmentId, agent.threadId as ThreadId)),
          );
        }
      }
    }
  }

  let providerErrorCount = 0;
  let lowQuotaCount = 0;
  for (const [environmentId, providers] of input.providersByEnv) {
    if (!connectedEnvIds.has(environmentId)) continue;
    for (const provider of providers) {
      if (!provider.enabled) continue;
      if (provider.status === "error") {
        providerErrorCount += 1;
      }
      for (const window of provider.usageLimits?.windows ?? []) {
        if (remainingPercent(window) <= 15) {
          lowQuotaCount += 1;
          break;
        }
      }
    }
  }

  const hostPressureAlertCount = actionableHostAlertCount;
  const updateCount = (input.desktopUpdateReady ? 1 : 0) + input.providerUpdateCount;
  const chimneyTone: FarmChimneyTone =
    severeHostCount > 0 ? "severe" : elevatedHostCount > 0 ? "elevated" : "normal";
  const toolShedAlertCount =
    hostPressureAlertCount +
    providerErrorCount +
    input.mcpFailureCount +
    lowQuotaCount +
    updateCount;
  const toolShedTone: FarmBuildingBadgeTone =
    severeHostCount > 0 || providerErrorCount > 0
      ? "error"
      : toolShedAlertCount > 0
        ? "warning"
        : "normal";

  return {
    watermill: {
      count: watermillCount,
      statusTone: watermillTone,
      enabled: input.workflowsEnabled || enabledTaskCount > 0,
      activeAutomationCount,
      openQuestionCount,
      pausedWorkflowCount,
      failedTaskCount,
      enabledTaskCount,
      hasDefinitionProblem,
    },
    pier: {
      count: pierCount,
      statusTone: pierTone,
      enabled: true,
      lighthouseTone,
      connectedCount,
      totalCount: input.environments.length,
      activeHandoffCount,
      failedHandoffCount,
      activeForwardCount: input.portForwardCount,
    },
    postOffice: {
      count: postOfficeCount,
      statusTone: postOfficeTone,
      enabled: input.pullRequestsSupported || postOfficeCount > 0,
      openPrCount,
      failingPrCount,
      conflictingPrCount,
      approvedPrCount,
      pendingGuestCount,
      linkedIssueCount: seenIssueKeys.size,
    },
    toolShed: {
      count: toolShedAlertCount,
      statusTone: toolShedTone,
      enabled: true,
      chimneyTone,
      hostPressureAlertCount,
      providerErrorCount,
      lowQuotaCount,
      mcpFailureCount: input.mcpFailureCount,
      updateCount,
    },
    hotThreadKeys,
    handoffThreadKeys,
  };
}

/** Lightweight ambient telemetry hub shared by FarmManorPage and FarmBuildingPopover. */
export function useFarmBuildingTelemetry(input: {
  readonly environments: ReadonlyArray<EnvironmentPresentation>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly workflowEnvironmentIds: ReadonlyArray<EnvironmentId>;
  readonly pullRequestsSupported: boolean;
}) {
  const connectedIds = input.environments
    .filter((env) => env.connection.phase === "connected")
    .map((env) => env.environmentId);

  const workflowResults = useAtomValue(
    workflowsLiveListAtom(environmentIdsKey(input.workflowEnvironmentIds)),
  );
  const scheduledTaskResults = useAtomValue(
    scheduledTasksLiveListAtom(environmentIdsKey(connectedIds)),
  );
  const hostPressureByEnv = useAtomValue(environmentHostPressureAtom);
  const providersByEnv = useEnvironmentProvidersIgnoringCheckedAt();
  const mcpFailures = useAtomValue(mcpFailuresByEnvironmentAtom);
  const desktopUpdate = useDesktopUpdateState();
  const providerUpdateCandidates = useProviderUpdateCandidates();
  const portForwards = usePortForwards();

  const workflowSnapshotsByEnv = new Map<EnvironmentId, WorkflowRunsSnapshot>();
  input.workflowEnvironmentIds.forEach((envId, index) => {
    const result = workflowResults[index];
    if (result && AsyncResult.isSuccess(result)) {
      workflowSnapshotsByEnv.set(envId, result.value);
    }
  });

  const scheduledTasksByEnv = new Map<EnvironmentId, ReadonlyArray<ScheduledTask>>();
  connectedIds.forEach((envId, index) => {
    const result = scheduledTaskResults[index];
    if (result && AsyncResult.isSuccess(result)) {
      scheduledTasksByEnv.set(envId, result.value.tasks);
    }
  });

  let mcpFailureCount = 0;
  for (const entry of mcpFailures) {
    mcpFailureCount += entry.failures.length;
  }

  let providerUpdateCount = 0;
  for (const candidates of providerUpdateCandidates.values()) {
    providerUpdateCount += candidates.length;
  }

  const signals = summarizeFarmBuildings({
    environments: input.environments,
    threads: input.threads,
    workflowSnapshotsByEnv,
    scheduledTasksByEnv,
    hostPressureByEnv,
    providersByEnv,
    mcpFailureCount,
    desktopUpdateReady: isDesktopUpdateActionable(desktopUpdate),
    providerUpdateCount,
    portForwardCount: portForwards.length,
    pullRequestsSupported: input.pullRequestsSupported,
    workflowsEnabled: input.workflowEnvironmentIds.length > 0,
  });

  return {
    signals,
    workflowSnapshotsByEnv,
    scheduledTasksByEnv,
    hostPressureByEnv,
    providersByEnv,
    mcpFailures,
    desktopUpdate,
    providerUpdateCandidates,
    portForwards,
  };
}
