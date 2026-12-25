import { scopedProjectKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  threadRuntimeIsActive,
  type EnvironmentProject,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { EnvironmentPresentation } from "../state/environments";
import {
  FARM_BUILDINGS,
  FARM_HELPER_WALK_POINTS,
  resolvePlotSlotAnchor,
  type FarmBedSpriteKey,
  type FarmBuildingId,
  type FarmCropSpriteKey,
  type FarmHelperSpriteKey,
  type FarmPlotSlotAnchor,
} from "./farmSceneMeta";

export type FarmGranularity = "auto" | "projects" | "threads";
export type FarmPlotStage = "attention" | "working" | "wilted" | "ripe" | "sprout" | "settled";

export interface FarmPlotBase {
  readonly key: string;
  readonly slotIndex: number;
  readonly anchor: FarmPlotSlotAnchor;
  readonly label: string;
  readonly subtitle: string;
  readonly environmentId: EnvironmentId | null;
  readonly environmentLabel: string | null;
  readonly stage: FarmPlotStage;
  readonly bedSprite: FarmBedSpriteKey;
  readonly cropSprite: FarmCropSpriteKey | null;
  readonly attentionCode: "approval" | "input" | "plan" | "error" | null;
  readonly isWorktree: boolean;
  readonly isPinned: boolean;
  readonly isSnoozed: boolean;
  readonly hasPullRequest: boolean;
  readonly runningSubagentCount: number;
  readonly updatedAt: string | null;
}

export interface FarmThreadPlot extends FarmPlotBase {
  readonly kind: "thread";
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly threadId: ThreadId;
  readonly projectTitle: string;
  readonly branch: string | null;
  readonly worktreePath: string | null;
  readonly modelLabel: string | null;
  readonly pullRequestCount: number;
  readonly thread: EnvironmentThreadShell;
}

export interface FarmProjectPlot extends FarmPlotBase {
  readonly kind: "project";
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId;
  readonly workspaceRoot: string;
  readonly threadCount: number;
  readonly workingCount: number;
  readonly attentionCount: number;
  readonly ripeCount: number;
  readonly settledCount: number;
  readonly pullRequestCount: number;
  readonly project: EnvironmentProject;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
}

export interface FarmEmptyPlot extends FarmPlotBase {
  readonly kind: "empty";
  readonly projectId: ProjectId | null;
}

export type FarmPlotItem = FarmThreadPlot | FarmProjectPlot | FarmEmptyPlot;

export interface FarmBuildingTelemetry {
  readonly id: FarmBuildingId;
  readonly u: number;
  readonly v: number;
  readonly hitRadiusX: number;
  readonly hitRadiusY: number;
  readonly badgeOffsetY: number;
  readonly count: number;
  readonly statusTone: "normal" | "active" | "warning" | "error";
  readonly enabled: boolean;
}

export interface FarmHelperActor {
  readonly id: string;
  readonly sprite: FarmHelperSpriteKey;
  readonly mode: "tending" | "patrol";
  readonly plotKey: string | null;
  readonly anchorU: number;
  readonly anchorV: number;
  readonly patrolOffset: number;
}

export interface FarmManorTelemetry {
  readonly totalProjects: number;
  readonly totalThreads: number;
  readonly workingCount: number;
  readonly attentionCount: number;
  readonly wiltedCount: number;
  readonly ripeCount: number;
  readonly settledCount: number;
  readonly pullRequestCount: number;
  readonly workflowThreadCount: number;
  readonly connectedEnvironments: number;
  readonly totalEnvironments: number;
}

export interface FarmManorProjection {
  readonly resolvedMode: "projects" | "threads";
  readonly zoomedProject: EnvironmentProject | null;
  readonly plots: ReadonlyArray<FarmPlotItem>;
  readonly buildings: ReadonlyArray<FarmBuildingTelemetry>;
  readonly helpers: ReadonlyArray<FarmHelperActor>;
  readonly telemetry: FarmManorTelemetry;
  readonly firstAttentionPlotKey: string | null;
}

export interface ProjectFarmManorInput {
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly environments: ReadonlyArray<EnvironmentPresentation>;
  readonly environmentFilter: EnvironmentId | "all";
  readonly granularity: FarmGranularity;
  readonly zoomedProjectKey: string | null;
  readonly showSettled: boolean;
  readonly pullRequestsSupported: boolean;
  readonly workflowsEnabled: boolean;
  readonly hasMcpFailures: boolean;
}

const RIPE_CROPS: ReadonlyArray<FarmCropSpriteKey> = [
  "crop_ripe_sunflower",
  "crop_ripe_berries",
  "crop_ripe_pumpkin",
];

const HELPER_ROSTER: ReadonlyArray<FarmHelperSpriteKey> = [
  "helper_farmer_a",
  "pet_shiba",
  "helper_farmer_b",
  "pet_cat",
  "pet_piggy",
];

function deterministicHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickRipeCrop(seed: string): FarmCropSpriteKey {
  return RIPE_CROPS[deterministicHash(seed) % RIPE_CROPS.length] ?? "crop_ripe_sunflower";
}

function isThreadSettled(thread: EnvironmentThreadShell): boolean {
  if (thread.archivedAt !== null) return true;
  if (thread.settledOverride === "active") return false;
  if (thread.settledOverride === "settled") return true;
  return thread.settledAt !== null;
}

function countThreadPullRequests(thread: EnvironmentThreadShell): number {
  let count = thread.pullRequests.length;
  if (count === 0 && (thread.linkedPullRequest || thread.branchPullRequest)) {
    count = 1;
  }
  return count;
}

export function classifyThreadStage(thread: EnvironmentThreadShell): {
  readonly stage: FarmPlotStage;
  readonly attentionCode: "approval" | "input" | "plan" | "error" | null;
} {
  if (thread.hasPendingApprovals || thread.pendingSubagentRequest === "approval") {
    return { stage: "attention", attentionCode: "approval" };
  }
  if (
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest === "user_input" ||
    (thread.pendingGuestMessageCount ?? 0) > 0
  ) {
    return { stage: "attention", attentionCode: "input" };
  }
  if (thread.hasActionableProposedPlan) {
    return { stage: "attention", attentionCode: "plan" };
  }
  if (
    threadRuntimeIsActive(thread.runtime) ||
    thread.remoteWorking === true ||
    (thread.runningSubagentCount ?? 0) > 0
  ) {
    return { stage: "working", attentionCode: null };
  }
  if (
    thread.runtime?.status === "failed" ||
    thread.latestRun?.status === "failed" ||
    (thread.runtime?.lastError !== null && thread.runtime?.lastError !== undefined)
  ) {
    return { stage: "wilted", attentionCode: "error" };
  }
  if (isThreadSettled(thread)) {
    return { stage: "settled", attentionCode: null };
  }
  if (thread.latestRun !== null || thread.itemCount > 2) {
    return { stage: "ripe", attentionCode: null };
  }
  return { stage: "sprout", attentionCode: null };
}

function selectThreadSprites(
  thread: EnvironmentThreadShell,
  stage: FarmPlotStage,
): {
  readonly bedSprite: FarmBedSpriteKey;
  readonly cropSprite: FarmCropSpriteKey | null;
} {
  if (stage === "settled") {
    return { bedSprite: "bed_barn_crate", cropSprite: null };
  }
  const isSnoozed = thread.snoozedUntil !== null;
  let bedSprite: FarmBedSpriteKey;
  if (thread.worktreePath !== null) {
    bedSprite = "bed_worktree";
  } else if (thread.pinnedAt !== null || thread.hasActionableProposedPlan) {
    bedSprite = "bed_greenhouse";
  } else if (isSnoozed) {
    bedSprite = "bed_coldframe";
  } else if (stage === "working" || stage === "attention") {
    bedSprite = "bed_tilled_wet";
  } else {
    bedSprite = "bed_tilled_dry";
  }

  // Greenhouse and coldframe sprites already encapsulate enclosed foliage cleanly.
  if (bedSprite === "bed_greenhouse" || bedSprite === "bed_coldframe") {
    return { bedSprite, cropSprite: null };
  }

  switch (stage) {
    case "working":
      return { bedSprite, cropSprite: "crop_growing" };
    case "attention":
      return { bedSprite, cropSprite: "crop_growing" };
    case "wilted":
      return { bedSprite, cropSprite: "crop_wilted" };
    case "ripe":
      return { bedSprite, cropSprite: pickRipeCrop(thread.id) };
    case "sprout":
      return { bedSprite, cropSprite: "crop_sprout" };
  }
}

const STAGE_PRIORITY: Record<FarmPlotStage, number> = {
  attention: 0,
  wilted: 1,
  working: 2,
  ripe: 3,
  sprout: 4,
  settled: 5,
};

function compareByUrgencyThenRecency(
  a: { readonly stage: FarmPlotStage; readonly updatedAt: string | null; readonly key: string },
  b: { readonly stage: FarmPlotStage; readonly updatedAt: string | null; readonly key: string },
): number {
  const stageDiff = STAGE_PRIORITY[a.stage] - STAGE_PRIORITY[b.stage];
  if (stageDiff !== 0) return stageDiff;
  const aTime = a.updatedAt ?? "";
  const bTime = b.updatedAt ?? "";
  if (aTime !== bTime) return bTime.localeCompare(aTime);
  return a.key.localeCompare(b.key);
}

/**
 * Projects live T3 projects, threads, and environments onto the 2:1 isometric manor.
 * Zero decorative state: every plot, helper, and landmark reflects real T3 entities.
 */
export function projectFarmManor(input: ProjectFarmManorInput): FarmManorProjection {
  const envLabelById = new Map<EnvironmentId, string>();
  let connectedEnvironments = 0;
  let hasConnectionError = false;
  for (const env of input.environments) {
    envLabelById.set(env.environmentId, env.label);
    if (env.connection.phase === "connected") connectedEnvironments += 1;
    if (env.connection.phase === "error") hasConnectionError = true;
  }

  const filteredProjects = input.projects.filter(
    (project) =>
      project.archivedAt == null &&
      (input.environmentFilter === "all" || project.environmentId === input.environmentFilter),
  );

  const projectByKey = new Map<string, EnvironmentProject>();
  for (const project of filteredProjects) {
    projectByKey.set(
      scopedProjectKey({ environmentId: project.environmentId, projectId: project.id }),
      project,
    );
  }

  const filteredThreads = input.threads.filter(
    (thread) =>
      thread.deletedAt === null &&
      (input.environmentFilter === "all" || thread.environmentId === input.environmentFilter),
  );

  let workingCount = 0;
  let attentionCount = 0;
  let wiltedCount = 0;
  let ripeCount = 0;
  let settledCount = 0;
  let pullRequestCount = 0;
  let workflowThreadCount = 0;

  const classifiedThreads = filteredThreads.map((thread) => {
    const { stage, attentionCode } = classifyThreadStage(thread);
    const prCount = countThreadPullRequests(thread);
    pullRequestCount += prCount;
    if (thread.workflowRun !== null) workflowThreadCount += 1;
    if (stage === "working") workingCount += 1;
    else if (stage === "attention") attentionCount += 1;
    else if (stage === "wilted") wiltedCount += 1;
    else if (stage === "ripe") ripeCount += 1;
    else if (stage === "settled") settledCount += 1;
    return { thread, stage, attentionCode, prCount };
  });

  const zoomedProject =
    input.zoomedProjectKey !== null ? (projectByKey.get(input.zoomedProjectKey) ?? null) : null;

  const visibleThreads = classifiedThreads.filter((entry) => {
    if (!input.showSettled && entry.stage === "settled") return false;
    if (zoomedProject !== null) {
      return (
        entry.thread.environmentId === zoomedProject.environmentId &&
        entry.thread.projectId === zoomedProject.id
      );
    }
    return true;
  });

  const resolvedMode: "projects" | "threads" =
    zoomedProject !== null
      ? "threads"
      : input.granularity === "projects"
        ? "projects"
        : input.granularity === "threads"
          ? "threads"
          : visibleThreads.length <= 28 && filteredProjects.length <= 8
            ? "threads"
            : "projects";

  const plots: FarmPlotItem[] = [];

  if (resolvedMode === "threads") {
    const sorted = [...visibleThreads].sort((a, b) =>
      compareByUrgencyThenRecency(
        { stage: a.stage, updatedAt: a.thread.updatedAt, key: a.thread.id },
        { stage: b.stage, updatedAt: b.thread.updatedAt, key: b.thread.id },
      ),
    );
    sorted.forEach((entry, index) => {
      const { thread, stage, attentionCode, prCount } = entry;
      const pKey = scopedProjectKey({
        environmentId: thread.environmentId,
        projectId: thread.projectId,
      });
      const project = projectByKey.get(pKey);
      const { bedSprite, cropSprite } = selectThreadSprites(thread, stage);
      const tKey = scopedThreadKey({
        environmentId: thread.environmentId,
        threadId: thread.id,
      });
      plots.push({
        kind: "thread",
        key: tKey,
        slotIndex: index,
        anchor: resolvePlotSlotAnchor(index),
        label: thread.title,
        subtitle: project?.title ?? thread.branch ?? "",
        environmentId: thread.environmentId,
        environmentLabel: envLabelById.get(thread.environmentId) ?? null,
        projectId: thread.projectId,
        threadId: thread.id,
        projectTitle: project?.title ?? "",
        branch: thread.branch,
        worktreePath: thread.worktreePath,
        modelLabel: thread.modelSelection?.model ?? null,
        stage,
        bedSprite,
        cropSprite,
        attentionCode,
        isWorktree: thread.worktreePath !== null,
        isPinned: thread.pinnedAt !== null,
        isSnoozed: thread.snoozedUntil !== null,
        hasPullRequest: prCount > 0,
        pullRequestCount: prCount,
        runningSubagentCount: thread.runningSubagentCount ?? 0,
        updatedAt: thread.updatedAt,
        thread,
      });
    });
  } else {
    const threadsByProject = new Map<string, Array<(typeof classifiedThreads)[number]>>();
    for (const entry of classifiedThreads) {
      const pKey = scopedProjectKey({
        environmentId: entry.thread.environmentId,
        projectId: entry.thread.projectId,
      });
      const list = threadsByProject.get(pKey);
      if (list) list.push(entry);
      else threadsByProject.set(pKey, [entry]);
    }

    const projectEntries = filteredProjects.map((project) => {
      const pKey = scopedProjectKey({
        environmentId: project.environmentId,
        projectId: project.id,
      });
      const pThreads = threadsByProject.get(pKey) ?? [];
      let pWorking = 0;
      let pAttention = 0;
      let pWilted = 0;
      let pRipe = 0;
      let pSettled = 0;
      let pPrCount = 0;
      let hasWorktree = false;
      let hasPinned = false;
      let latestUpdatedAt: string | null = null;
      let topAttention: "approval" | "input" | "plan" | "error" | null = null;
      let runningSubagents = 0;

      for (const entry of pThreads) {
        pPrCount += entry.prCount;
        runningSubagents += entry.thread.runningSubagentCount ?? 0;
        if (entry.thread.worktreePath !== null) hasWorktree = true;
        if (entry.thread.pinnedAt !== null) hasPinned = true;
        if (latestUpdatedAt === null || entry.thread.updatedAt > latestUpdatedAt) {
          latestUpdatedAt = entry.thread.updatedAt;
        }
        if (entry.stage === "attention") {
          pAttention += 1;
          if (topAttention === null) topAttention = entry.attentionCode;
        } else if (entry.stage === "working") {
          pWorking += 1;
        } else if (entry.stage === "wilted") {
          pWilted += 1;
          if (topAttention === null) topAttention = "error";
        } else if (entry.stage === "ripe") {
          pRipe += 1;
        } else if (entry.stage === "settled") {
          pSettled += 1;
        }
      }

      const stage: FarmPlotStage =
        pAttention > 0
          ? "attention"
          : pWilted > 0
            ? "wilted"
            : pWorking > 0
              ? "working"
              : pRipe > 0
                ? "ripe"
                : pThreads.length > 0 && pSettled === pThreads.length
                  ? "settled"
                  : "sprout";

      let bedSprite: FarmBedSpriteKey = "bed_tilled_dry";
      let cropSprite: FarmCropSpriteKey | null = "crop_sprout";
      if (stage === "settled") {
        bedSprite = "bed_barn_crate";
        cropSprite = null;
      } else if (hasWorktree) {
        bedSprite = "bed_worktree";
        cropSprite =
          stage === "working" || stage === "attention"
            ? "crop_growing"
            : stage === "wilted"
              ? "crop_wilted"
              : stage === "ripe"
                ? pickRipeCrop(project.id)
                : "crop_sprout";
      } else if (hasPinned || project.pinnedAt != null) {
        bedSprite = "bed_greenhouse";
        cropSprite = null;
      } else {
        bedSprite =
          stage === "working" || stage === "attention" ? "bed_tilled_wet" : "bed_tilled_dry";
        cropSprite =
          stage === "working" || stage === "attention"
            ? "crop_growing"
            : stage === "wilted"
              ? "crop_wilted"
              : stage === "ripe"
                ? pickRipeCrop(project.id)
                : "crop_sprout";
      }

      return {
        pKey,
        project,
        pThreads,
        stage,
        bedSprite,
        cropSprite,
        topAttention,
        pWorking,
        pAttention,
        pRipe,
        pSettled,
        pPrCount,
        hasWorktree,
        hasPinned,
        runningSubagents,
        latestUpdatedAt,
      };
    });

    projectEntries.sort((a, b) =>
      compareByUrgencyThenRecency(
        { stage: a.stage, updatedAt: a.latestUpdatedAt, key: a.pKey },
        { stage: b.stage, updatedAt: b.latestUpdatedAt, key: b.pKey },
      ),
    );

    projectEntries.forEach((entry, index) => {
      plots.push({
        kind: "project",
        key: entry.pKey,
        slotIndex: index,
        anchor: resolvePlotSlotAnchor(index),
        label: entry.project.title,
        subtitle: entry.project.workspaceRoot,
        environmentId: entry.project.environmentId,
        environmentLabel: envLabelById.get(entry.project.environmentId) ?? null,
        projectId: entry.project.id,
        workspaceRoot: entry.project.workspaceRoot,
        stage: entry.stage,
        bedSprite: entry.bedSprite,
        cropSprite: entry.cropSprite,
        attentionCode: entry.topAttention,
        isWorktree: entry.hasWorktree,
        isPinned: entry.hasPinned || entry.project.pinnedAt != null,
        isSnoozed: false,
        hasPullRequest: entry.pPrCount > 0,
        pullRequestCount: entry.pPrCount,
        runningSubagentCount: entry.runningSubagents,
        threadCount: entry.pThreads.length,
        workingCount: entry.pWorking,
        attentionCount: entry.pAttention,
        ripeCount: entry.pRipe,
        settledCount: entry.pSettled,
        updatedAt: entry.latestUpdatedAt,
        project: entry.project,
        threads: entry.pThreads.map((item) => item.thread),
      });
    });
  }

  // Always offer one open soil slot inside the courtyard so users can plant directly on the map.
  const emptySlotIndex = plots.length;
  if (emptySlotIndex < 30) {
    plots.push({
      kind: "empty",
      key: `empty:${zoomedProject?.id ?? "manor"}:${emptySlotIndex}`,
      slotIndex: emptySlotIndex,
      anchor: resolvePlotSlotAnchor(emptySlotIndex),
      label: "",
      subtitle: "",
      environmentId: zoomedProject?.environmentId ?? null,
      environmentLabel: null,
      projectId: zoomedProject?.id ?? null,
      stage: "sprout",
      bedSprite: "bed_tilled_dry",
      cropSprite: null,
      attentionCode: null,
      isWorktree: false,
      isPinned: false,
      isSnoozed: false,
      hasPullRequest: false,
      runningSubagentCount: 0,
      updatedAt: null,
    });
  }

  const firstAttentionPlot =
    plots.find(
      (plot) => plot.kind !== "empty" && (plot.stage === "attention" || plot.stage === "wilted"),
    ) ?? null;

  // Assign CC0 helpers & pets: working/attention plots get a tending helper, plus 2 patrol pets.
  const activePlots = plots.filter(
    (plot) => plot.kind !== "empty" && (plot.stage === "working" || plot.stage === "attention"),
  );
  const helpers: FarmHelperActor[] = [];
  const maxTenders = Math.min(activePlots.length, 6);
  for (let i = 0; i < maxTenders; i += 1) {
    const plot = activePlots[i]!;
    helpers.push({
      id: `tender:${plot.key}`,
      sprite: HELPER_ROSTER[i % HELPER_ROSTER.length] ?? "helper_farmer_a",
      mode: "tending",
      plotKey: plot.key,
      anchorU: plot.anchor.u - 15,
      anchorV: plot.anchor.v + 5,
      patrolOffset: i * 0.23,
    });
  }
  const patrolCount = Math.max(2, Math.min(3, 5 - maxTenders));
  for (let i = 0; i < patrolCount; i += 1) {
    const wp = FARM_HELPER_WALK_POINTS[(i * 3) % FARM_HELPER_WALK_POINTS.length]!;
    helpers.push({
      id: `patrol:${i}`,
      sprite: HELPER_ROSTER[(maxTenders + i) % HELPER_ROSTER.length] ?? "pet_shiba",
      mode: "patrol",
      plotKey: null,
      anchorU: wp.u,
      anchorV: wp.v,
      patrolOffset: i / patrolCount,
    });
  }

  const buildings: FarmBuildingTelemetry[] = FARM_BUILDINGS.map((anchor) => {
    switch (anchor.id) {
      case "post-office":
        return {
          ...anchor,
          count: pullRequestCount,
          statusTone: pullRequestCount > 0 ? "active" : "normal",
          enabled: input.pullRequestsSupported,
        };
      case "watermill":
        return {
          ...anchor,
          count: workflowThreadCount,
          statusTone: workflowThreadCount > 0 ? "active" : "normal",
          enabled: input.workflowsEnabled,
        };
      case "pier":
        return {
          ...anchor,
          count: connectedEnvironments,
          statusTone: hasConnectionError
            ? "error"
            : connectedEnvironments < input.environments.length
              ? "warning"
              : "active",
          enabled: true,
        };
      case "tool-shed":
        return {
          ...anchor,
          count: input.hasMcpFailures ? 1 : 0,
          statusTone: input.hasMcpFailures ? "warning" : "normal",
          enabled: true,
        };
    }
  });

  return {
    resolvedMode,
    zoomedProject,
    plots,
    buildings,
    helpers,
    telemetry: {
      totalProjects: filteredProjects.length,
      totalThreads: filteredThreads.length,
      workingCount,
      attentionCount,
      wiltedCount,
      ripeCount,
      settledCount,
      pullRequestCount,
      workflowThreadCount,
      connectedEnvironments,
      totalEnvironments: input.environments.length,
    },
    firstAttentionPlotKey: firstAttentionPlot?.key ?? null,
  };
}
