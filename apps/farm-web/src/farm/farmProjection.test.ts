import type { EnvironmentPresentation } from "@t3tools/client-runtime/connection";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentShellStatus } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { buildFarmSceneModel, classifyThreadStage } from "./farmProjection";

const ENV_1 = "env-local" as EnvironmentId;

function makeProject(
  id: string,
  title: string,
  overrides: Partial<EnvironmentProject> = {},
): EnvironmentProject {
  return {
    environmentId: ENV_1,
    id: id as ProjectId,
    title,
    workspaceRoot: `/workspace/${id}`,
    defaultModelSelection: null,
    scripts: [],
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
    ...overrides,
  };
}

function makeThread(
  id: string,
  projectId: string,
  overrides: {
    readonly title?: string;
    readonly status?: string;
    readonly runtimeStatus?: string;
    readonly pinnedAt?: string | null;
    readonly snoozedUntil?: string | null;
    readonly settledAt?: string | null;
    readonly settledOverride?: "active" | "settled" | null;
    readonly hasPendingApprovals?: boolean;
    readonly hasPendingUserInput?: boolean;
    readonly userOnly?: boolean;
    readonly worktreePath?: string | null;
    readonly unseenCompletion?: boolean;
    readonly lastVisitedAt?: string | null;
    readonly latestRunCompletedAt?: string | null;
    readonly usageLimitResetAt?: string | null;
    readonly relationshipToParent?: "subagent" | null;
  } = {},
): EnvironmentThreadShell {
  const now = "2026-12-24T12:00:00.000Z";
  const completedAt =
    overrides.latestRunCompletedAt !== undefined
      ? overrides.latestRunCompletedAt
      : overrides.unseenCompletion
        ? "2026-12-24T11:59:00.000Z"
        : null;
  const lastVisitedAt =
    overrides.lastVisitedAt !== undefined
      ? overrides.lastVisitedAt
      : overrides.unseenCompletion
        ? "2026-12-24T11:00:00.000Z"
        : now;
  const runtimeStatus = (overrides.runtimeStatus ?? overrides.status ?? "idle") as NonNullable<
    EnvironmentThreadShell["runtime"]
  >["status"];

  const source = {
    id: id as ThreadId,
    projectId: projectId as ProjectId,
    title: overrides.title ?? `Task ${id}`,
    status: overrides.status ?? "idle",
    archivedAt: null,
    deletedAt: null,
    pinnedAt: overrides.pinnedAt ?? null,
    snoozedUntil: overrides.snoozedUntil ?? null,
    snoozedAt: overrides.snoozedUntil ? now : null,
    settledAt: overrides.settledAt ?? null,
    settledOverride: overrides.settledOverride ?? null,
    unsettledAt: null,
    hasActionableProposedPlan: false,
    runningSubagentCount: 0,
    pendingBackgroundTasks: [],
    pendingRuntimeRequest: overrides.userOnly
      ? { kind: "user_input", userOnly: true, requestId: "req-1" }
      : overrides.hasPendingApprovals
        ? { kind: "command", requestId: "req-2" }
        : overrides.hasPendingUserInput
          ? { kind: "user_input", requestId: "req-3" }
          : null,
    lineage: {
      rootThreadId: id as ThreadId,
      parentThreadId: overrides.relationshipToParent ? ("root-1" as ThreadId) : null,
      relationshipToParent: overrides.relationshipToParent ?? null,
    },
    linkedPullRequest: null,
    usageLimitResetAt: overrides.usageLimitResetAt ?? null,
    goal: null,
    lastVisitedAt,
    latestRunCompletedAt: completedAt,
  };

  return {
    environmentId: ENV_1,
    id: id as ThreadId,
    projectId: projectId as ProjectId,
    title: overrides.title ?? `Task ${id}`,
    branch: null,
    worktreePath: overrides.worktreePath ?? null,
    pullRequests: [],
    linkedPullRequest: null,
    branchPullRequest: null,
    issues: [],
    lineage: source.lineage,
    forkedFrom: null,
    linkOrigin: null,
    delegatedFrom: null,
    handoff: null,
    workflowRun: null,
    activeProviderThreadId: null,
    connectionPhase: "connected",
    latestRun: completedAt
      ? {
          runId: "run-1" as never,
          status: "completed",
          requestedAt: completedAt,
          startedAt: completedAt,
          completedAt,
          assistantMessageId: null,
        }
      : null,
    runtime: {
      status: runtimeStatus,
      activeRunId: runtimeStatus === "running" ? ("run-live" as never) : null,
      providerInstanceId: "codex" as never,
      providerName: "Codex",
      lastError: runtimeStatus === "failed" ? "boom" : null,
      usageLimitResetAt: overrides.usageLimitResetAt ?? null,
      updatedAt: now,
    },
    blockedOnThreadWait: false,
    latestUserMessageAt: now,
    hasPendingApprovals: Boolean(overrides.hasPendingApprovals),
    hasPendingUserInput: Boolean(overrides.hasPendingUserInput || overrides.userOnly),
    pendingUserInputAt: null,
    pendingSubagentRequest: null,
    pendingGuestMessageCount: 0,
    hasActionableProposedPlan: false,
    pendingBackgroundTasks: [],
    runningSubagentCount: 0,
    providerInstanceHistory: [],
    goal: null,
    itemCount: 2,
    visibleItemCount: 2,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    settledOverride: overrides.settledOverride ?? null,
    settledAt: overrides.settledAt ?? null,
    unsettledAt: null,
    snoozedUntil: overrides.snoozedUntil ?? null,
    snoozedAt: overrides.snoozedUntil ? now : null,
    limitRecovery: null,
    pinnedAt: overrides.pinnedAt ?? null,
    autoSettleDisabledAt: null,
    pinOrderKey: null,
    activeOrderKey: null,
    lastVisitedAt,
    opens: null,
    titleRegeneration: null,
    deletedAt: null,
    source: source as unknown as EnvironmentThreadShell["source"],
  } as unknown as EnvironmentThreadShell;
}

function makePresentations(): ReadonlyMap<EnvironmentId, EnvironmentPresentation> {
  return new Map([
    [
      ENV_1,
      {
        connection: { phase: "connected", label: "Local" },
        descriptor: { environmentId: ENV_1, label: "Local", kind: "primary", alwaysOn: true },
      } as unknown as EnvironmentPresentation,
    ],
  ]);
}

function makeShellStatuses(): ReadonlyMap<EnvironmentId, EnvironmentShellStatus> {
  return new Map([[ENV_1, "live"]]);
}

describe("farmProjection", () => {
  it("switches auto-granularity to projects when >=4 projects exist", () => {
    const projects = [
      makeProject("p1", "Alpha"),
      makeProject("p2", "Beta"),
      makeProject("p3", "Gamma"),
      makeProject("p4", "Delta"),
    ];
    const scene = buildFarmSceneModel({
      projects,
      threads: [makeThread("t1", "p1", { runtimeStatus: "running" })],
      presentations: makePresentations(),
      shellStatusByEnv: makeShellStatuses(),
      hostPressureByEnv: new Map(),
      workflowNeedsYouCount: 0,
      workflowsEnabled: false,
      filterEnvironmentId: null,
      granularityPreference: "auto",
      zoom: { level: "manor" },
      nowIso: "2026-12-24T12:00:00.000Z",
    });

    expect(scene.resolvedGranularity).toBe("projects");
    expect(scene.plots.filter((p) => p.kind === "project")).toHaveLength(4);
    expect(scene.plots.find((p) => p.projectId === "p1")?.hasActiveRun).toBe(true);
    expect(scene.plots.find((p) => p.projectId === "p2")?.hasActiveRun).toBe(false);
    expect(scene.plots.some((p) => p.kind === "new-action")).toBe(true);
    // Watermill is capability-gated and hidden when workflowsEnabled is false
    expect(scene.buildings.find((b) => b.id === "watermill")?.visible).toBe(false);
    expect(scene.buildings.find((b) => b.id === "post-office")?.active).toBe(false);
  });

  it("switches auto-granularity to threads when <=3 projects and >=6 active threads", () => {
    const projects = [makeProject("p1", "Solo")];
    const threads = Array.from({ length: 6 }, (_, i) =>
      makeThread(`t${i}`, "p1", { runtimeStatus: i === 0 ? "running" : "idle" }),
    );
    const scene = buildFarmSceneModel({
      projects,
      threads,
      presentations: makePresentations(),
      shellStatusByEnv: makeShellStatuses(),
      hostPressureByEnv: new Map(),
      workflowNeedsYouCount: 2,
      workflowsEnabled: true,
      filterEnvironmentId: null,
      granularityPreference: "auto",
      zoom: { level: "manor" },
      nowIso: "2026-12-24T12:00:00.000Z",
    });

    expect(scene.resolvedGranularity).toBe("threads");
    expect(scene.plots.filter((p) => p.kind === "thread")).toHaveLength(6);
    expect(scene.buildings.find((b) => b.id === "watermill")?.visible).toBe(true);
    expect(scene.buildings.find((b) => b.id === "watermill")?.active).toBe(true);
    expect(scene.telemetry.attentionCount).toBe(2);
  });

  it("prioritizes user_only > approval > failed > working in project rollup", () => {
    const projects = [
      makeProject("p1", "P1"),
      makeProject("p2", "P2"),
      makeProject("p3", "P3"),
      makeProject("p4", "P4"),
    ];
    const threads = [
      makeThread("t-work", "p1", { runtimeStatus: "running" }),
      makeThread("t-fail", "p1", { runtimeStatus: "failed" }),
      makeThread("t-approval", "p1", { hasPendingApprovals: true }),
      makeThread("t-secret", "p2", { userOnly: true }),
    ];

    expect(classifyThreadStage(threads[3]!).stage).toBe("user_only");
    expect(classifyThreadStage(threads[2]!).stage).toBe("approval");

    const scene = buildFarmSceneModel({
      projects,
      threads,
      presentations: makePresentations(),
      shellStatusByEnv: makeShellStatuses(),
      hostPressureByEnv: new Map(),
      workflowNeedsYouCount: 0,
      workflowsEnabled: false,
      filterEnvironmentId: null,
      granularityPreference: "projects",
      zoom: { level: "manor" },
      nowIso: "2026-12-24T12:00:00.000Z",
    });

    const projectPlots = scene.plots.filter((p) => p.kind === "project");
    // p2 (user_only) sorts ahead of p1 (approval)
    expect(projectPlots[0]!.projectId).toBe("p2");
    expect(projectPlots[0]!.stage).toBe("user_only");
    expect(projectPlots[1]!.projectId).toBe("p1");
    expect(projectPlots[1]!.stage).toBe("approval");
  });

  it("orders L2 plot zoom threads into greenhouse -> field -> coldframe -> barn zones", () => {
    const projects = [makeProject("p1", "Main")];
    const threads = [
      makeThread("t-settled", "p1", { settledAt: "2026-12-24T10:00:00.000Z" }),
      makeThread("t-snoozed", "p1", { snoozedUntil: "2026-12-24T15:00:00.000Z" }),
      makeThread("t-active", "p1", { runtimeStatus: "running", worktreePath: "/tmp/wt-1" }),
      makeThread("t-pinned", "p1", { pinnedAt: "2026-12-24T09:00:00.000Z" }),
    ];

    const scene = buildFarmSceneModel({
      projects,
      threads,
      presentations: makePresentations(),
      shellStatusByEnv: makeShellStatuses(),
      hostPressureByEnv: new Map(),
      workflowNeedsYouCount: 0,
      workflowsEnabled: false,
      filterEnvironmentId: null,
      granularityPreference: "auto",
      zoom: { level: "plot", environmentId: ENV_1, projectId: "p1" as ProjectId },
      nowIso: "2026-12-24T12:00:00.000Z",
    });

    const threadPlots = scene.plots.filter((p) => p.kind === "thread");
    expect(threadPlots.map((p) => `${p.threadId}:${p.zone}:${p.bedKind}:${p.stage}`)).toEqual([
      "t-pinned:greenhouse:greenhouse:waiting",
      "t-active:field:worktree:working",
      "t-snoozed:coldframe:coldframe:waiting",
      "t-settled:barn:barn:settled",
    ]);
  });

  it("filters out subagent threads from top-level farm plots", () => {
    const projects = [makeProject("p1", "Solo")];
    const threads = [
      makeThread("t-root", "p1"),
      makeThread("t-sub", "p1", { relationshipToParent: "subagent" }),
    ];
    const scene = buildFarmSceneModel({
      projects,
      threads,
      presentations: makePresentations(),
      shellStatusByEnv: makeShellStatuses(),
      hostPressureByEnv: new Map(),
      workflowNeedsYouCount: 0,
      workflowsEnabled: false,
      filterEnvironmentId: null,
      granularityPreference: "threads",
      zoom: { level: "manor" },
      nowIso: "2026-12-24T12:00:00.000Z",
    });

    expect(scene.plots.filter((p) => p.kind === "thread")).toHaveLength(1);
    expect(scene.telemetry.totalThreads).toBe(1);
  });

  it("treats disconnected alwaysOn:false environments quietly without pier alarm", () => {
    const presentations = new Map<EnvironmentId, EnvironmentPresentation>([
      [
        ENV_1,
        {
          connection: { phase: "connected", label: "Local" },
          serverConfig: { environment: { alwaysOn: true } },
        } as unknown as EnvironmentPresentation,
      ],
      [
        "env-wsl" as EnvironmentId,
        {
          connection: { phase: "offline", label: "WSL Ubuntu" },
          serverConfig: { environment: { alwaysOn: false } },
        } as unknown as EnvironmentPresentation,
      ],
    ]);

    const scene = buildFarmSceneModel({
      projects: [],
      threads: [],
      presentations,
      shellStatusByEnv: new Map([[ENV_1, "live"]]),
      hostPressureByEnv: new Map(),
      workflowNeedsYouCount: 0,
      workflowsEnabled: false,
      filterEnvironmentId: null,
      granularityPreference: "auto",
      zoom: { level: "manor" },
      nowIso: "2026-12-24T12:00:00.000Z",
    });

    expect(scene.buildings.find((b) => b.id === "pier")?.statusTone).toBe("ok");
  });
});
