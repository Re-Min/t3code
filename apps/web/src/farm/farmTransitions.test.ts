import { describe, expect, it } from "vite-plus/test";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { projectFarmManor } from "./farmProjection";
import { detectFarmTransitions } from "./farmTransitions";

const ENV_LOCAL = EnvironmentId.make("env-local");
const PROJ_A = ProjectId.make("proj-a");
const NOW = "2026-12-25T12:00:00.000Z";

function makeProject(): EnvironmentProject {
  return {
    environmentId: ENV_LOCAL,
    id: PROJ_A,
    title: "Alpha",
    workspaceRoot: "/repo/alpha",
    scripts: [],
    createdAt: "2026-12-24T00:00:00.000Z",
    updatedAt: "2026-12-24T00:00:00.000Z",
    pinnedAt: null,
    archivedAt: null,
  } as unknown as EnvironmentProject;
}

function makeThread(
  id: string,
  overrides: Partial<EnvironmentThreadShell> = {},
): EnvironmentThreadShell {
  return {
    environmentId: ENV_LOCAL,
    id: ThreadId.make(id),
    projectId: PROJ_A,
    title: `Thread ${id}`,
    providerInstanceId: "claude-default" as never,
    modelSelection: { instanceId: "claude-default" as never, model: "claude-sonnet-4-5" },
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

function project(threads: ReadonlyArray<EnvironmentThreadShell>) {
  return projectFarmManor({
    projects: [makeProject()],
    threads,
    environments: [],
    environmentFilter: "all",
    granularity: "threads",
    zoomedProjectKey: null,
    showSettled: false,
    showSnoozed: false,
    now: NOW,
    pullRequestsSupported: true,
    workflowsEnabled: true,
    hasMcpFailures: false,
  });
}

describe("detectFarmTransitions", () => {
  it("stays silent on first baseline and hidden tab", () => {
    const next = project([makeThread("t-1", { hasPendingApprovals: true })]);
    expect(detectFarmTransitions(null, next, { nowMs: 1000 })).toEqual([]);
    const prev = project([makeThread("t-1")]);
    expect(detectFarmTransitions(prev, next, { nowMs: 1000, visible: false })).toEqual([]);
  });

  it("emits harvest_burst, alert_pop, guest_courier, and wake_ripple on exact state edges", () => {
    const prev = project([
      makeThread("t-work", {
        lastVisitedAt: "2026-12-25T09:00:00.000Z",
        runtime: {
          status: "running",
          activeRunId: "r-1" as never,
          providerInstanceId: "claude-default" as never,
          providerName: "Claude",
          lastError: null,
          updatedAt: NOW,
        },
      }),
      makeThread("t-idle"),
      makeThread("t-guest"),
    ]);

    const next = project([
      makeThread("t-work", {
        lastVisitedAt: "2026-12-25T09:00:00.000Z",
        latestRun: {
          runId: "r-1" as never,
          status: "completed",
          requestedAt: "2026-12-25T11:50:00.000Z",
          startedAt: "2026-12-25T11:50:00.000Z",
          completedAt: "2026-12-25T11:59:00.000Z",
        } as never,
      }),
      makeThread("t-idle", { hasPendingApprovals: true }),
      makeThread("t-guest", { pendingGuestMessageCount: 1 }),
      makeThread("t-woke", {
        lastVisitedAt: "2026-12-25T09:00:00.000Z",
        snoozedAt: "2026-12-25T09:05:00.000Z",
        snoozedUntil: "2026-12-25T11:30:00.000Z",
      }),
    ]);

    const effects = detectFarmTransitions(prev, next, { nowMs: 2000 });
    expect(effects.map((effect) => effect.kind).toSorted()).toEqual([
      "alert_pop",
      "guest_courier",
      "harvest_burst",
      "wake_ripple",
    ]);
  });

  it("suppresses bulk reconnect bursts exceeding maxBatchPlotTransitions", () => {
    const prev = project(Array.from({ length: 8 }, (_, index) => makeThread(`t-${index}`)));
    const next = project(
      Array.from({ length: 8 }, (_, index) =>
        makeThread(`t-${index}`, { hasPendingApprovals: true }),
      ),
    );
    expect(detectFarmTransitions(prev, next, { nowMs: 3000 })).toEqual([]);
  });

  it("emits crate_harvest on settle (both hidden and visible settled) and sprout_plant on newly added thread", () => {
    const t1 = makeThread("t-1");
    const t2 = makeThread("t-2");
    const base = project([t1]);

    const planted = project([t1, t2]);
    const plantFx = detectFarmTransitions(base, planted, { nowMs: 2000 });
    expect(plantFx.map((f) => f.kind)).toEqual(["sprout_plant"]);

    const settledHidden = project([
      makeThread("t-1", { settledOverride: "settled", settledAt: NOW }),
      t2,
    ]);
    const harvestHiddenFx = detectFarmTransitions(planted, settledHidden, { nowMs: 3000 });
    expect(harvestHiddenFx.map((f) => f.kind)).toEqual(["crate_harvest"]);
    expect(harvestHiddenFx[0]?.fromU).toBeDefined();

    const prevShown = projectFarmManor({
      projects: [makeProject()],
      threads: [t1],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: true,
      showSnoozed: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    const nextShown = projectFarmManor({
      projects: [makeProject()],
      threads: [makeThread("t-1", { settledOverride: "settled", settledAt: NOW })],
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: true,
      showSnoozed: false,
      now: NOW,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });
    const harvestShownFx = detectFarmTransitions(prevShown, nextShown, { nowMs: 4000 });
    expect(harvestShownFx.map((f) => f.kind)).toEqual(["crate_harvest"]);
  });
});
