import { describe, expect, it } from "vite-plus/test";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { classifyThreadPlotState, projectFarmManor } from "./farmProjection";

const ENV_LOCAL = EnvironmentId.make("env-local");
const PROJ_A = ProjectId.make("proj-a");
const PROJ_B = ProjectId.make("proj-b");
const NOW = "2026-12-25T12:00:00.000Z";

function makeProject(id: ProjectId, title: string): EnvironmentProject {
  return {
    environmentId: ENV_LOCAL,
    id,
    title,
    workspaceRoot: `/repo/${title.toLowerCase()}`,
    scripts: [],
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
    pinnedAt: null,
    archivedAt: null,
  } as unknown as EnvironmentProject;
}

function makeThread(
  id: string,
  projectId: ProjectId,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell {
  return {
    environmentId: ENV_LOCAL,
    id: ThreadId.make(id),
    projectId,
    title: `Thread ${id}`,
    providerInstanceId: "claude-default" as EnvironmentThreadShell["providerInstanceId"],
    modelSelection: {
      instanceId: "claude-default" as EnvironmentThreadShell["providerInstanceId"],
      model: "claude-sonnet-4-5",
    },
    runtimeMode: "approval-required",
    interactionMode: "default",
    branch: "main",
    worktreePath: null,
    lineage: {
      parentThreadId: null,
      relationshipToParent: null,
      rootThreadId: ThreadId.make(id),
    },
    forkedFrom: null,
    linkOrigin: null,
    delegatedFrom: null,
    handoff: null,
    workflowRun: null,
    activeProviderThreadId: null,
    latestRun: null,
    runtime: null,
    latestUserMessageAt: null,
    hasPendingApprovals: false,
    hasPendingUserInput: false,
    hasActionableProposedPlan: false,
    pendingBackgroundTasks: [],
    providerInstanceHistory: [],
    goal: null,
    itemCount: 1,
    visibleItemCount: 1,
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-25T10:00:00.000Z",
    lastVisitedAt: "2026-12-25T10:00:00.000Z",
    archivedAt: null,
    settledOverride: null,
    settledAt: null,
    unsettledAt: null,
    snoozedUntil: null,
    snoozedAt: null,
    pinnedAt: null,
    pinOrderKey: null,
    activeOrderKey: null,
    pullRequests: [],
    deletedAt: null,
    source: {} as EnvironmentThreadShell["source"],
    ...overrides,
  };
}

describe("farmProjection Phase 1 canonical 17-state model", () => {
  it("classifies all canonical T3 thread states accurately including unseen completion, limited, woke, and seen-failure demotion", () => {
    const approval = makeThread("t-approval", PROJ_A, { hasPendingApprovals: true });
    const action = makeThread("t-action", PROJ_A, {
      hasPendingUserInput: true,
      pendingBackgroundTasks: [{ taskId: "bg-1", kind: "background_task", needsUserAction: true }],
    });
    const input = makeThread("t-input", PROJ_A, { hasPendingUserInput: true });
    const guestReq = makeThread("t-guest", PROJ_A, { pendingGuestMessageCount: 2 });
    const plan = makeThread("t-plan", PROJ_A, { hasActionableProposedPlan: true });
    const failedUnseen = makeThread("t-failed-unseen", PROJ_A, {
      lastVisitedAt: "2026-12-25T09:00:00.000Z",
      latestRun: {
        runId: "r-fail" as never,
        status: "failed",
        requestedAt: "2026-12-25T09:30:00.000Z",
        startedAt: "2026-12-25T09:30:00.000Z",
        completedAt: "2026-12-25T10:00:00.000Z",
      } as never,
      runtime: {
        status: "failed",
        activeRunId: null,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: "Exit code 1",
        lastErrorClass: "provider_error",
        updatedAt: "2026-12-25T10:00:00.000Z",
      },
    });
    const failedAlreadySeen = makeThread("t-failed-seen", PROJ_A, {
      lastVisitedAt: "2026-12-25T11:00:00.000Z",
      latestRun: failedUnseen.latestRun,
      runtime: failedUnseen.runtime,
    });
    const limited = makeThread("t-limited", PROJ_A, {
      runtime: {
        status: "failed",
        activeRunId: null,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: "Rate limited",
        lastErrorClass: "usage_limit",
        usageLimitResetAt: "2026-12-25T13:00:00.000Z",
        updatedAt: "2026-12-25T10:00:00.000Z",
      },
    });
    const preparing = makeThread("t-prep", PROJ_A, {
      runtime: {
        status: "preparing",
        activeRunId: "r-prep" as never,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: null,
        updatedAt: "2026-12-25T11:55:00.000Z",
      },
    });
    const waiting = makeThread("t-wait", PROJ_A, {
      blockedOnThreadWait: true,
      runtime: {
        status: "running",
        activeRunId: "r-wait" as never,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: null,
        updatedAt: "2026-12-25T11:55:00.000Z",
      },
    });
    const ripeUnseen = makeThread("t-ripe-unseen", PROJ_A, {
      lastVisitedAt: "2026-12-25T09:00:00.000Z",
      latestRun: {
        runId: "r-ok" as never,
        status: "completed",
        requestedAt: "2026-12-25T09:30:00.000Z",
        startedAt: "2026-12-25T09:30:00.000Z",
        completedAt: "2026-12-25T11:30:00.000Z",
      } as never,
    });
    const readyVisited = makeThread("t-ready", PROJ_A, {
      lastVisitedAt: "2026-12-25T11:45:00.000Z",
      latestRun: ripeUnseen.latestRun,
    });
    const snoozed = makeThread("t-snoozed", PROJ_A, {
      snoozedAt: "2026-12-25T11:00:00.000Z",
      snoozedUntil: "2026-12-25T15:00:00.000Z",
    });
    const woke = makeThread("t-woke", PROJ_A, {
      lastVisitedAt: "2026-12-25T10:00:00.000Z",
      snoozedAt: "2026-12-25T10:05:00.000Z",
      snoozedUntil: "2026-12-25T11:30:00.000Z",
    });

    expect(classifyThreadPlotState(approval, { now: NOW }).stage).toBe("approval");
    expect(classifyThreadPlotState(action, { now: NOW }).stage).toBe("action");
    expect(classifyThreadPlotState(input, { now: NOW }).stage).toBe("input");
    expect(classifyThreadPlotState(guestReq, { now: NOW }).stage).toBe("request");
    expect(classifyThreadPlotState(plan, { now: NOW }).stage).toBe("plan");
    expect(classifyThreadPlotState(failedUnseen, { now: NOW }).stage).toBe("failed");
    const seenFailedState = classifyThreadPlotState(failedAlreadySeen, { now: NOW });
    expect(seenFailedState.stage).toBe("ready");
    expect(seenFailedState.hasSeenFailure).toBe(true);
    const seenFailedProjection = projectFarmManor({
      projects: [makeProject(PROJ_A, "Alpha")],
      threads: [failedAlreadySeen],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    const seenFailedPlot = seenFailedProjection.plots.find((p) => p.kind === "thread");
    expect(seenFailedPlot?.cropSprite).toBe("crop_wilted");
    expect(classifyThreadPlotState(limited, { now: NOW }).stage).toBe("limited");
    expect(classifyThreadPlotState(preparing, { now: NOW }).stage).toBe("preparing");
    expect(classifyThreadPlotState(waiting, { now: NOW }).stage).toBe("waiting");
    expect(classifyThreadPlotState(ripeUnseen, { now: NOW }).stage).toBe("ripe_unseen");
    expect(classifyThreadPlotState(readyVisited, { now: NOW }).stage).toBe("ready");
    expect(classifyThreadPlotState(snoozed, { now: NOW }).stage).toBe("snoozed");
    expect(classifyThreadPlotState(woke, { now: NOW }).stage).toBe("woke");
  });

  it("filters out subagents, side chats, archived threads, and delegated children, and respects showSnoozed", () => {
    const projects = [makeProject(PROJ_A, "Alpha")];
    const parent = makeThread("t-parent", PROJ_A, {
      runningSubagentCount: 2,
      runtime: {
        status: "running",
        activeRunId: "r-1" as never,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: null,
        updatedAt: NOW,
      },
    });
    const subagent = makeThread("t-sub", PROJ_A, {
      lineage: {
        parentThreadId: parent.id,
        relationshipToParent: "subagent",
        rootThreadId: parent.id,
      },
    });
    const sideChat = makeThread("t-side", PROJ_A, {
      lineage: {
        parentThreadId: parent.id,
        relationshipToParent: "fork",
        rootThreadId: parent.id,
        sideChat: true,
      },
    });
    const archived = makeThread("t-arch", PROJ_A, { archivedAt: NOW });
    const delegated = makeThread("t-del", PROJ_A);
    const snoozed = makeThread("t-snooze", PROJ_A, {
      snoozedAt: "2026-12-25T11:00:00.000Z",
      snoozedUntil: "2026-12-25T16:00:00.000Z",
    });

    const delegatedSet = new Set([
      scopedThreadKey({ environmentId: ENV_LOCAL, threadId: delegated.id }),
    ]);

    const hiddenSnoozed = projectFarmManor({
      projects,
      threads: [parent, subagent, sideChat, archived, delegated, snoozed],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      showSnoozed: false,
      delegatedUnderParent: delegatedSet,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    const threadPlots = hiddenSnoozed.plots.filter((p) => p.kind === "thread");
    expect(threadPlots.map((p) => p.threadId)).toEqual([parent.id]);
    expect(hiddenSnoozed.telemetry.snoozedCount).toBe(1);
    expect(hiddenSnoozed.helpers.filter((h) => h.mode === "tending").length).toBe(1);
    expect(hiddenSnoozed.helpers.filter((h) => h.mode === "subagent").length).toBe(2);

    const shownSnoozed = projectFarmManor({
      projects,
      threads: [parent, snoozed],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      showSnoozed: true,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    expect(shownSnoozed.plots.filter((p) => p.kind === "thread").length).toBe(2);
    expect(
      shownSnoozed.plots.find((p) => p.kind === "thread" && p.threadId === snoozed.id)?.bedSprite,
    ).toBe("bed_coldframe");
  });

  it("never hides a pinned failure inside a closed greenhouse and keeps limited crops un-wilted", () => {
    const projects = [makeProject(PROJ_A, "Alpha")];
    const pinnedFailed = makeThread("t-pin-fail", PROJ_A, {
      pinnedAt: "2026-12-25T08:00:00.000Z",
      lastVisitedAt: "2026-12-25T08:00:00.000Z",
      latestRun: {
        runId: "r-f" as never,
        status: "failed",
        requestedAt: "2026-12-25T09:00:00.000Z",
        startedAt: "2026-12-25T09:00:00.000Z",
        completedAt: "2026-12-25T09:05:00.000Z",
      } as never,
      runtime: {
        status: "failed",
        activeRunId: null,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: "Crash",
        lastErrorClass: "provider_error",
        updatedAt: "2026-12-25T09:05:00.000Z",
      },
    });
    const limited = makeThread("t-limit", PROJ_A, {
      runtime: {
        status: "failed",
        activeRunId: null,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: "Quota reached",
        lastErrorClass: "usage_limit",
        usageLimitResetAt: "2026-12-25T14:00:00.000Z",
        updatedAt: "2026-12-25T10:00:00.000Z",
      },
    });

    const projection = projectFarmManor({
      projects,
      threads: [pinnedFailed, limited],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    const failPlot = projection.plots.find(
      (p) => p.kind === "thread" && p.threadId === pinnedFailed.id,
    );
    const limitPlot = projection.plots.find(
      (p) => p.kind === "thread" && p.threadId === limited.id,
    );
    expect(failPlot?.bedSprite).toBe("bed_tilled_dry");
    expect(failPlot?.cropSprite).toBe("crop_wilted");
    expect(failPlot?.isPinned).toBe(true);
    expect(limitPlot?.stage).toBe("limited");
    expect(limitPlot?.cropSprite).toBe("crop_growing");
    expect(projection.attentionPlotKeys.length).toBe(2);
  });

  it("clusters ThreadGroup members adjacently and preserves unsent draft & PR health flags", () => {
    const projects = [makeProject(PROJ_A, "Alpha"), makeProject(PROJ_B, "Beta")];
    const groupA = {
      id: "grp-1" as never,
      name: "Release",
      icon: { kind: "lucide" as const, name: "rocket" as const, color: "emerald" as const },
    };
    const t1 = makeThread("t-1", PROJ_A, {
      group: groupA,
      updatedAt: "2026-12-25T11:50:00.000Z",
      itemCount: 4,
    });
    const t2 = makeThread("t-2", PROJ_B, {
      updatedAt: "2026-12-25T11:40:00.000Z",
      itemCount: 4,
    });
    const t3 = makeThread("t-3", PROJ_A, {
      group: groupA,
      updatedAt: "2026-12-25T11:10:00.000Z",
      itemCount: 4,
      pullRequests: [
        {
          host: "github.com",
          repository: "org/repo",
          number: 42,
          url: "https://github.com/org/repo/pull/42",
          source: "created",
          linkedAt: NOW,
          snapshot: {
            state: "open",
            isDraft: false,
            title: "Fix",
            baseBranch: "main",
            headBranch: "fix",
            headSha: "abc",
            checksState: "failing",
            reviewDecision: null,
            mergeability: "mergeable",
            updatedAt: NOW,
          },
          stack: null,
        } as never,
      ],
    });

    const draftKey = scopedThreadKey({ environmentId: ENV_LOCAL, threadId: t2.id });
    const projection = projectFarmManor({
      projects,
      threads: [t1, t2, t3],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      unsentDraftKeys: new Set([draftKey]),
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    const ids = projection.plots.filter((p) => p.kind === "thread").map((p) => p.threadId);
    expect(ids).toEqual([t1.id, t3.id, t2.id]);
    const t3Plot = projection.plots.find((p) => p.kind === "thread" && p.threadId === t3.id);
    const t2Plot = projection.plots.find((p) => p.kind === "thread" && p.threadId === t2.id);
    expect(t3Plot?.groupColor).toBe("emerald");
    expect(t3Plot?.prHealth).toBe("failing");
    expect(t2Plot?.hasUnsentDraft).toBe(true);
  });

  it("maps 30+ parallel tasks onto isometric slots and aggregates Projects by strict stage precedence", () => {
    const projects = [makeProject(PROJ_A, "Alpha"), makeProject(PROJ_B, "Beta")];
    const threads: EnvironmentThreadShell[] = [];
    for (let i = 0; i < 32; i += 1) {
      threads.push(
        makeThread(`thread-${i}`, i % 2 === 0 ? PROJ_A : PROJ_B, {
          worktreePath: i % 4 === 0 ? `/tmp/wt-${i}` : null,
          itemCount: 4,
          runtime:
            i < 3
              ? {
                  status: "running",
                  activeRunId: `run-${i}` as never,
                  providerInstanceId: "claude-default" as never,
                  providerName: "Claude",
                  lastError: null,
                  updatedAt: NOW,
                }
              : null,
        }),
      );
    }

    const threadProjection = projectFarmManor({
      projects,
      threads,
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: true,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    expect(threadProjection.resolvedMode).toBe("threads");
    expect(threadProjection.plots.length).toBe(32);
    expect(threadProjection.telemetry.workingCount).toBe(3);
    expect(threadProjection.helpers.filter((h) => h.mode === "tending").length).toBe(3);
    expect(threadProjection.plots[0]?.bedSprite).toBe("bed_worktree");
    expect(threadProjection.plots[30]?.anchor.row).toBeGreaterThanOrEqual(5);

    const projectOverview = projectFarmManor({
      projects,
      threads: [
        makeThread("p-1", PROJ_A, { hasPendingUserInput: true }),
        makeThread("p-2", PROJ_B, { itemCount: 5 }),
      ],
      environments: [],
      environmentFilter: "all",
      granularity: "projects",
      zoomedProjectKey: null,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: false,
      hasMcpFailures: true,
    });

    expect(projectOverview.resolvedMode).toBe("projects");
    expect(projectOverview.plots.filter((p) => p.kind === "project").length).toBe(2);
    expect(projectOverview.plots[0]?.stage).toBe("input");
    expect(projectOverview.buildings.find((b) => b.id === "tool-shed")?.statusTone).toBe("warning");
  });

  it("propagates Phase 2 localServerCount, runningTerminalCount, and linkedIssueCount onto thread and project plots", () => {
    const projects = [makeProject(PROJ_A, "Alpha")];
    const t1 = makeThread("srv-1", PROJ_A, {
      issues: [
        {
          tracker: "github",
          host: "github.com",
          scope: "org/repo",
          key: "101",
          displayKey: "#101",
          title: "Fix manor lantern",
          url: "https://github.com/org/repo/issues/101",
          source: "manual",
          linkedAt: NOW,
        } as never,
      ],
    });
    const t2 = makeThread("srv-2", PROJ_A);
    const key1 = scopedThreadKey({ environmentId: ENV_LOCAL, threadId: t1.id });
    const key2 = scopedThreadKey({ environmentId: ENV_LOCAL, threadId: t2.id });
    const serverCounts = new Map<string, number>([
      [key1, 2],
      [key2, 1],
    ]);
    const terminalCounts = new Map<string, number>([[key1, 3]]);

    const threadView = projectFarmManor({
      projects,
      threads: [t1, t2],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      localServerCountByThreadKey: serverCounts,
      runningTerminalCountByThreadKey: terminalCounts,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    const p1 = threadView.plots.find((p) => p.kind === "thread" && p.threadId === t1.id);
    expect(p1?.localServerCount).toBe(2);
    expect(p1?.runningTerminalCount).toBe(3);
    expect(p1?.linkedIssueCount).toBe(1);

    const projectView = projectFarmManor({
      projects,
      threads: [t1, t2],
      environments: [],
      environmentFilter: "all",
      granularity: "projects",
      zoomedProjectKey: null,
      showSettled: false,
      localServerCountByThreadKey: serverCounts,
      runningTerminalCountByThreadKey: terminalCounts,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    const projPlot = projectView.plots.find((p) => p.kind === "project");
    expect(projPlot?.localServerCount).toBe(3);
    expect(projPlot?.runningTerminalCount).toBe(3);
    expect(projPlot?.linkedIssueCount).toBe(1);
  });

  it("omits empty scratch projects in Projects mode while keeping active scratch projects", () => {
    const scratchProject = {
      ...makeProject(ProjectId.make("proj-scratch"), "No project"),
      isScratch: true as const,
    };
    const realProject = makeProject(PROJ_A, "Alpha");

    const emptyScratchView = projectFarmManor({
      projects: [realProject, scratchProject],
      threads: [makeThread("t-1", PROJ_A)],
      environments: [],
      environmentFilter: "all",
      granularity: "projects",
      zoomedProjectKey: null,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    expect(
      emptyScratchView.plots.filter((p) => p.kind === "project").map((p) => p.projectId),
    ).toEqual([PROJ_A]);

    const activeScratchView = projectFarmManor({
      projects: [realProject, scratchProject],
      threads: [makeThread("t-1", PROJ_A), makeThread("t-s", scratchProject.id)],
      environments: [],
      environmentFilter: "all",
      granularity: "projects",
      zoomedProjectKey: null,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    expect(
      activeScratchView.plots.filter((p) => p.kind === "project").map((p) => p.projectId),
    ).toEqual([PROJ_A, scratchProject.id]);
  });

  it("reads scoped localLastVisitedAtByThreadId keys on legacy servers while letting server lastVisitedAt win on modern servers", () => {
    const projects = [makeProject(PROJ_A, "Alpha")];
    const completedLegacy = makeThread("t-visited-legacy", PROJ_A, {
      lastVisitedAt: undefined as unknown as string,
      latestRun: {
        runId: "r-done" as never,
        status: "completed",
        requestedAt: "2026-12-25T09:30:00.000Z",
        startedAt: "2026-12-25T09:30:00.000Z",
        completedAt: "2026-12-25T11:30:00.000Z",
      } as never,
    });
    const completedServerRewound = makeThread("t-visited-modern", PROJ_A, {
      lastVisitedAt: "2026-12-25T09:00:00.000Z",
      latestRun: completedLegacy.latestRun,
    });
    const legacyKey = scopedThreadKey({ environmentId: ENV_LOCAL, threadId: completedLegacy.id });
    const modernKey = scopedThreadKey({
      environmentId: ENV_LOCAL,
      threadId: completedServerRewound.id,
    });

    const visited = projectFarmManor({
      projects,
      threads: [completedLegacy, completedServerRewound],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      localLastVisitedAtByThreadId: {
        [legacyKey]: "2026-12-25T11:45:00.000Z",
        [modernKey]: "2026-12-25T11:45:00.000Z",
      },
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    const legacyPlot = visited.plots.find(
      (p) => p.kind === "thread" && p.threadId === completedLegacy.id,
    );
    const modernPlot = visited.plots.find(
      (p) => p.kind === "thread" && p.threadId === completedServerRewound.id,
    );
    expect(legacyPlot?.stage).toBe("ready");
    expect(modernPlot?.stage).toBe("ripe_unseen");
    expect(visited.telemetry.ripeUnseenCount).toBe(1);
  });

  it("projects typed unsent drafts, respects showSnoozed/showSettled in Projects mode, and renders bare soil for empty projects", () => {
    const projects = [makeProject(PROJ_A, "Alpha"), makeProject(PROJ_B, "Beta")];
    const settled = makeThread("t-settled", PROJ_A, { settledOverride: "settled", settledAt: NOW });
    const snoozed = makeThread("t-snoozed", PROJ_A, {
      snoozedAt: "2026-12-25T11:00:00.000Z",
      snoozedUntil: "2026-12-25T16:00:00.000Z",
    });

    const projectViewHidden = projectFarmManor({
      projects,
      threads: [settled, snoozed],
      draftThreads: [
        {
          draftId: "draft-1",
          environmentId: ENV_LOCAL,
          projectId: PROJ_B,
          promptPreview: "Refactor payment webhook retries",
          attachmentCount: 1,
          branch: "feat/webhooks",
          createdAt: NOW,
        },
      ],
      environments: [],
      environmentFilter: "all",
      granularity: "projects",
      zoomedProjectKey: null,
      showSnoozed: false,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    const projA = projectViewHidden.plots.find(
      (p) => p.kind === "project" && p.projectId === PROJ_A,
    );
    const projB = projectViewHidden.plots.find(
      (p) => p.kind === "project" && p.projectId === PROJ_B,
    );
    expect(projA?.kind === "project" && projA.threadCount).toBe(0);
    expect(projA?.bedSprite).toBe("bed_tilled_dry");
    expect(projA?.cropSprite).toBeNull();
    expect(projB?.kind === "project" && projB.draftCount).toBe(1);
    expect(projB?.hasUnsentDraft).toBe(true);

    const projectViewShown = projectFarmManor({
      projects,
      threads: [settled, snoozed],
      environments: [],
      environmentFilter: "all",
      granularity: "projects",
      zoomedProjectKey: null,
      showSnoozed: true,
      showSettled: true,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    const projAShown = projectViewShown.plots.find(
      (p) => p.kind === "project" && p.projectId === PROJ_A,
    );
    expect(projAShown?.kind === "project" && projAShown.threadCount).toBe(2);

    const threadViewWithDraft = projectFarmManor({
      projects,
      threads: [],
      draftThreads: [
        {
          draftId: "draft-1",
          environmentId: ENV_LOCAL,
          projectId: PROJ_B,
          promptPreview: "Refactor payment webhook retries",
          attachmentCount: 1,
          branch: "feat/webhooks",
          createdAt: NOW,
        },
      ],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    const draftPlot = threadViewWithDraft.plots.find((p) => p.kind === "draft");
    expect(draftPlot?.kind).toBe("draft");
    expect(draftPlot?.label).toBe("Refactor payment webhook retries");
  });

  it("supports sortMode (project & recent), in-Manor filters, and working/ready jump lists", () => {
    const projects = [makeProject(PROJ_A, "Alpha"), makeProject(PROJ_B, "Beta")];
    const tBetaWorking = makeThread("t-beta-work", PROJ_B, {
      title: "Build search indexer",
      updatedAt: "2026-12-25T11:50:00.000Z",
      runtime: {
        status: "running",
        activeRunId: "r-w" as never,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: null,
        updatedAt: NOW,
      },
    });
    const tAlphaReady = makeThread("t-alpha-ready", PROJ_A, {
      title: "Polish manor footer",
      updatedAt: "2026-12-25T11:59:00.000Z",
      lastVisitedAt: "2026-12-25T09:00:00.000Z",
      latestRun: {
        runId: "r-ok" as never,
        status: "completed",
        requestedAt: "2026-12-25T11:00:00.000Z",
        startedAt: "2026-12-25T11:00:00.000Z",
        completedAt: "2026-12-25T11:59:00.000Z",
      } as never,
    });

    const byProject = projectFarmManor({
      projects,
      threads: [tBetaWorking, tAlphaReady],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      sortMode: "project",
      zoomedProjectKey: null,
      showSettled: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    expect(byProject.plots.filter((p) => p.kind === "thread").map((p) => p.threadId)).toEqual([
      tAlphaReady.id,
      tBetaWorking.id,
    ]);
    expect(byProject.workingPlotKeys).toHaveLength(1);
    expect(byProject.readyPlotKeys).toHaveLength(1);

    const byRecent = projectFarmManor({
      projects,
      threads: [tBetaWorking, tAlphaReady],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      sortMode: "recent",
      zoomedProjectKey: null,
      showSettled: false,
      searchQuery: "indexer",
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    expect(byRecent.plots.filter((p) => p.kind === "thread").map((p) => p.threadId)).toEqual([
      tAlphaReady.id,
      tBetaWorking.id,
    ]);
    expect(byRecent.matchedPlotKeys?.size).toBe(1);
    expect(
      byRecent.matchedPlotKeys?.has(
        scopedThreadKey({ environmentId: ENV_LOCAL, threadId: tBetaWorking.id }),
      ),
    ).toBe(true);
  });
});
