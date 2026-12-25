import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { classifyThreadStage, projectFarmManor } from "./farmProjection";

const ENV_LOCAL = EnvironmentId.make("env-local");
const PROJ_A = ProjectId.make("proj-a");
const PROJ_B = ProjectId.make("proj-b");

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
    updatedAt: "2026-12-24T01:00:00.000Z",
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

describe("farmProjection", () => {
  it("prioritizes pending approvals and user input ahead of working and ripe stages", () => {
    const approvalThread = makeThread("t-approval", PROJ_A, { hasPendingApprovals: true });
    const workingThread = makeThread("t-working", PROJ_A, {
      runtime: {
        status: "running",
        activeRunId: "run-1" as never,
        providerInstanceId: "claude-default" as never,
        providerName: "Claude",
        lastError: null,
        updatedAt: "2026-12-24T02:00:00.000Z",
      },
    });
    const settledThread = makeThread("t-settled", PROJ_A, {
      settledAt: "2026-12-24T03:00:00.000Z",
    });

    expect(classifyThreadStage(approvalThread)).toEqual({
      stage: "attention",
      attentionCode: "approval",
    });
    expect(classifyThreadStage(workingThread)).toEqual({
      stage: "working",
      attentionCode: null,
    });
    expect(classifyThreadStage(settledThread)).toEqual({
      stage: "settled",
      attentionCode: null,
    });
  });

  it("maps 30+ parallel tasks onto isometric anchors and assigns helpers to active plots", () => {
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
                  updatedAt: "2026-12-24T02:00:00.000Z",
                }
              : null,
        }),
      );
    }

    const projection = projectFarmManor({
      projects,
      threads,
      environments: [],
      environmentFilter: "all",
      granularity: "threads",
      zoomedProjectKey: null,
      showSettled: true,
      pullRequestsSupported: true,
      workflowsEnabled: true,
      hasMcpFailures: false,
    });

    expect(projection.resolvedMode).toBe("threads");
    expect(projection.plots.length).toBe(32);
    expect(projection.telemetry.workingCount).toBe(3);
    expect(projection.helpers.filter((h) => h.mode === "tending").length).toBe(3);
    expect(projection.plots[0]?.bedSprite).toBe("bed_worktree");
    expect(projection.plots[30]?.anchor.row).toBeGreaterThanOrEqual(5);
  });

  it("switches to project aggregation when granularity is projects and supports L2 zoom", () => {
    const projects = [makeProject(PROJ_A, "Alpha"), makeProject(PROJ_B, "Beta")];
    const threads = [
      makeThread("t-1", PROJ_A, { hasPendingUserInput: true }),
      makeThread("t-2", PROJ_B, { itemCount: 5 }),
    ];

    const overview = projectFarmManor({
      projects,
      threads,
      environments: [],
      environmentFilter: "all",
      granularity: "projects",
      zoomedProjectKey: null,
      showSettled: false,
      pullRequestsSupported: true,
      workflowsEnabled: false,
      hasMcpFailures: true,
    });

    expect(overview.resolvedMode).toBe("projects");
    expect(overview.plots.filter((p) => p.kind === "project").length).toBe(2);
    expect(overview.plots[0]?.stage).toBe("attention");
    expect(overview.buildings.find((b) => b.id === "tool-shed")?.statusTone).toBe("warning");
  });
});
