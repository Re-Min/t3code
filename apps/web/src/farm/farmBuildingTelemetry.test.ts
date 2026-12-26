import { describe, expect, it } from "vite-plus/test";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { HostPressure } from "@t3tools/contracts/resourceTelemetry";
import type { ScheduledTask } from "@t3tools/contracts/scheduledTask";
import type { ServerProvider } from "@t3tools/contracts/server";
import type { WorkflowRunsSnapshot } from "@t3tools/contracts/workflow";
import type { EnvironmentPresentation } from "~/state/environments";
import { summarizeFarmBuildings } from "./farmBuildingTelemetry";

const ENV_LOCAL = EnvironmentId.make("env-local");
const ENV_REMOTE = EnvironmentId.make("env-remote");
const PROJ_A = ProjectId.make("proj-a");

function makeEnv(
  environmentId: EnvironmentId,
  phase: EnvironmentPresentation["connection"]["phase"],
  extra?: { readonly enabled?: boolean },
): EnvironmentPresentation {
  return {
    environmentId,
    label: environmentId,
    displayUrl: null,
    relayManaged: false,
    pinned: false,
    entry: {
      enabled: extra?.enabled ?? true,
      target: { label: environmentId },
    },
    connection: {
      phase,
    },
    serverConfig: null,
  } as unknown as EnvironmentPresentation;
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
    deletedAt: null,
    archivedAt: null,
    handoff: null,
    pullRequests: [],
    issues: [],
    pendingGuestMessageCount: 0,
    ...overrides,
  } as unknown as EnvironmentThreadShell;
}

describe("summarizeFarmBuildings Phase 3 infrastructure telemetry", () => {
  it("resolves calm connected healthy baseline accurately", () => {
    const signals = summarizeFarmBuildings({
      environments: [makeEnv(ENV_LOCAL, "connected")],
      threads: [makeThread("t-1")],
      workflowSnapshotsByEnv: new Map(),
      scheduledTasksByEnv: new Map(),
      hostPressureByEnv: new Map(),
      providersByEnv: new Map(),
      mcpFailureCount: 0,
      desktopUpdateReady: false,
      providerUpdateCount: 0,
      portForwardCount: 0,
      pullRequestsSupported: true,
      workflowsEnabled: true,
    });

    expect(signals.pier.lighthouseTone).toBe("emerald");
    expect(signals.pier.statusTone).toBe("success");
    expect(signals.pier.count).toBe(1);
    expect(signals.watermill.statusTone).toBe("normal");
    expect(signals.postOffice.statusTone).toBe("normal");
    expect(signals.toolShed.chimneyTone).toBe("normal");
    expect(signals.toolShed.statusTone).toBe("normal");
    expect(signals.hotThreadKeys.size).toBe(0);
  });

  it("escalates Watermill tone across failed tasks > open questions > active runs", () => {
    const activeSnapshot = {
      workflows: [],
      runs: [{ runId: "r-1", status: "running" }],
      questions: [{ runId: "r-1", name: "approve" }],
    } as unknown as WorkflowRunsSnapshot;
    const failedTask = {
      id: "task-1",
      title: "Nightly audit",
      enabled: true,
      lastRunStatus: "failed",
      lastRunInProgress: false,
      lastRunQueued: false,
    } as unknown as ScheduledTask;

    const warningOnly = summarizeFarmBuildings({
      environments: [makeEnv(ENV_LOCAL, "connected")],
      threads: [],
      workflowSnapshotsByEnv: new Map([[ENV_LOCAL, activeSnapshot]]),
      scheduledTasksByEnv: new Map(),
      hostPressureByEnv: new Map(),
      providersByEnv: new Map(),
      mcpFailureCount: 0,
      desktopUpdateReady: false,
      providerUpdateCount: 0,
      portForwardCount: 0,
      pullRequestsSupported: true,
      workflowsEnabled: true,
    });
    expect(warningOnly.watermill.statusTone).toBe("warning");
    expect(warningOnly.watermill.openQuestionCount).toBe(1);
    expect(warningOnly.watermill.activeAutomationCount).toBe(1);

    const errorCase = summarizeFarmBuildings({
      environments: [makeEnv(ENV_LOCAL, "connected")],
      threads: [],
      workflowSnapshotsByEnv: new Map([[ENV_LOCAL, activeSnapshot]]),
      scheduledTasksByEnv: new Map([[ENV_LOCAL, [failedTask]]]),
      hostPressureByEnv: new Map(),
      providersByEnv: new Map(),
      mcpFailureCount: 0,
      desktopUpdateReady: false,
      providerUpdateCount: 0,
      portForwardCount: 0,
      pullRequestsSupported: true,
      workflowsEnabled: true,
    });
    expect(errorCase.watermill.statusTone).toBe("error");
    expect(errorCase.watermill.failedTaskCount).toBe(1);
    expect(errorCase.watermill.count).toBe(2);
  });

  it("maps Pier lighthouse 4-tone priority and tracks active/failed thread handoffs", () => {
    const departingThread = makeThread("t-move", {
      handoff: { state: "departing" } as unknown as EnvironmentThreadShell["handoff"],
    });
    const amber = summarizeFarmBuildings({
      environments: [makeEnv(ENV_LOCAL, "connected"), makeEnv(ENV_REMOTE, "reconnecting")],
      threads: [departingThread],
      workflowSnapshotsByEnv: new Map(),
      scheduledTasksByEnv: new Map(),
      hostPressureByEnv: new Map(),
      providersByEnv: new Map(),
      mcpFailureCount: 0,
      desktopUpdateReady: false,
      providerUpdateCount: 0,
      portForwardCount: 2,
      pullRequestsSupported: true,
      workflowsEnabled: false,
    });
    expect(amber.pier.lighthouseTone).toBe("amber");
    expect(amber.pier.statusTone).toBe("warning");
    expect(amber.pier.activeHandoffCount).toBe(1);
    expect(amber.pier.activeForwardCount).toBe(2);
    expect(
      amber.handoffThreadKeys.has(
        scopedThreadKey(scopeThreadRef(ENV_LOCAL, ThreadId.make("t-move"))),
      ),
    ).toBe(true);

    const coral = summarizeFarmBuildings({
      environments: [makeEnv(ENV_LOCAL, "connected"), makeEnv(ENV_REMOTE, "error")],
      threads: [],
      workflowSnapshotsByEnv: new Map(),
      scheduledTasksByEnv: new Map(),
      hostPressureByEnv: new Map(),
      providersByEnv: new Map(),
      mcpFailureCount: 0,
      desktopUpdateReady: false,
      providerUpdateCount: 0,
      portForwardCount: 0,
      pullRequestsSupported: true,
      workflowsEnabled: false,
    });
    expect(coral.pier.lighthouseTone).toBe("coral");
    expect(coral.pier.statusTone).toBe("error");

    const slate = summarizeFarmBuildings({
      environments: [makeEnv(ENV_REMOTE, "offline")],
      threads: [],
      workflowSnapshotsByEnv: new Map(),
      scheduledTasksByEnv: new Map(),
      hostPressureByEnv: new Map(),
      providersByEnv: new Map(),
      mcpFailureCount: 0,
      desktopUpdateReady: false,
      providerUpdateCount: 0,
      portForwardCount: 0,
      pullRequestsSupported: true,
      workflowsEnabled: false,
    });
    expect(slate.pier.lighthouseTone).toBe("slate");
    expect(slate.pier.statusTone).toBe("normal");
  });

  it("maps Post Office PR/guest triage and Tool Shed host pressure culprits + low quota", () => {
    const culpritId = ThreadId.make("t-heavy");
    const prThread = makeThread("t-heavy", {
      pendingGuestMessageCount: 2,
      pullRequests: [
        {
          host: "github.com",
          repository: "org/repo",
          number: 7,
          url: "https://github.com/org/repo/pull/7",
          source: "created",
          snapshot: {
            state: "open",
            checksState: "failing",
            mergeability: "mergeable",
            reviewDecision: null,
          },
        } as never,
      ],
    });

    const severePressure: HostPressure = {
      memory: "severe",
      disk: "normal",
      cpu: "normal",
      io: "normal",
      heaviestAgents: [
        {
          agent: "claude",
          threadId: culpritId,
          memoryBytes: 4_000_000_000,
          cpuCores: 2,
        },
      ],
    } as unknown as HostPressure;

    const lowQuotaProvider = {
      instanceId: "claude-default",
      driver: "claude",
      enabled: true,
      status: "ready",
      usageLimits: {
        checkedAt: "2026-12-25T12:00:00.000Z",
        windows: [{ id: "session", kind: "session", label: "5h", usedPercent: 92 }],
      },
    } as unknown as ServerProvider;

    const signals = summarizeFarmBuildings({
      environments: [makeEnv(ENV_LOCAL, "connected")],
      threads: [prThread],
      workflowSnapshotsByEnv: new Map(),
      scheduledTasksByEnv: new Map(),
      hostPressureByEnv: new Map([[ENV_LOCAL, severePressure]]),
      providersByEnv: new Map([[ENV_LOCAL, [lowQuotaProvider]]]),
      mcpFailureCount: 1,
      desktopUpdateReady: true,
      providerUpdateCount: 1,
      portForwardCount: 0,
      pullRequestsSupported: true,
      workflowsEnabled: false,
    });

    expect(signals.postOffice.statusTone).toBe("error");
    expect(signals.postOffice.openPrCount).toBe(1);
    expect(signals.postOffice.failingPrCount).toBe(1);
    expect(signals.postOffice.pendingGuestCount).toBe(2);
    expect(signals.postOffice.count).toBe(3);

    expect(signals.toolShed.chimneyTone).toBe("severe");
    expect(signals.toolShed.statusTone).toBe("error");
    expect(signals.toolShed.hostPressureAlertCount).toBe(1);
    expect(signals.toolShed.lowQuotaCount).toBe(1);
    expect(signals.toolShed.mcpFailureCount).toBe(1);
    expect(signals.toolShed.updateCount).toBe(2);
    expect(signals.hotThreadKeys.has(scopedThreadKey(scopeThreadRef(ENV_LOCAL, culpritId)))).toBe(
      true,
    );
  });

  it("keeps plain elevated host pressure in chimneyTone without inflating Tool Shed badge count", () => {
    const elevatedOnly: HostPressure = {
      memory: "elevated",
      disk: "normal",
      cpu: "normal",
      io: "normal",
      heaviestAgents: [],
    } as unknown as HostPressure;

    const signals = summarizeFarmBuildings({
      environments: [makeEnv(ENV_LOCAL, "connected")],
      threads: [],
      workflowSnapshotsByEnv: new Map(),
      scheduledTasksByEnv: new Map(),
      hostPressureByEnv: new Map([[ENV_LOCAL, elevatedOnly]]),
      providersByEnv: new Map(),
      mcpFailureCount: 0,
      desktopUpdateReady: false,
      providerUpdateCount: 0,
      portForwardCount: 0,
      pullRequestsSupported: true,
      workflowsEnabled: true,
    });

    expect(signals.toolShed.chimneyTone).toBe("elevated");
    expect(signals.toolShed.hostPressureAlertCount).toBe(0);
    expect(signals.toolShed.count).toBe(0);
    expect(signals.toolShed.statusTone).toBe("normal");
  });
});
