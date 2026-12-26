import { scopedProjectKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  resolveThreadWorkingStartedAt,
  type EnvironmentProject,
  type EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { adjacentGroupMembers } from "@t3tools/client-runtime/state/thread-groups";
import {
  effectiveSnoozed,
  isThreadWokeUnseen,
  threadWokeAt,
} from "@t3tools/client-runtime/state/thread-settled";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { isListedThreadLineage } from "@t3tools/contracts/orchestrationV2";
import type { ProjectIconColor } from "@t3tools/contracts/project";
import { deriveProjectIdentity } from "../projectIdentity";
import type { EnvironmentPresentation } from "../state/environments";
import type { FarmBuildingBadgeTone, FarmBuildingSignals } from "./farmBuildingTelemetry";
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
export type FarmSortMode = "urgency" | "project" | "recent";
export type FarmStatusFilter = "all" | "needs_you" | "working" | "ready" | "pinned" | "draft";

export interface FarmDraftThreadInput {
  readonly draftId: string;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId | null;
  readonly promptPreview: string;
  readonly attachmentCount: number;
  readonly branch: string | null;
  readonly createdAt: string;
}

/**
 * Canonical 17-state plot model built directly on T3's official 13-state
 * `resolveThreadListRowStatus` plus `plan`, `woke`, `ripe_unseen`, `sprout`, `snoozed`, `settled`.
 */
export type FarmPlotStage =
  | "approval"
  | "action"
  | "input"
  | "request"
  | "plan"
  | "failed"
  | "limited"
  | "offline"
  | "preparing"
  | "working"
  | "waiting"
  | "woke"
  | "ripe_unseen"
  | "ready"
  | "sprout"
  | "snoozed"
  | "settled";

export type FarmPlotPrHealth = "failing" | "conflicting" | "approved" | "pending" | "open" | null;

export interface ClassifiedThreadPlotState {
  readonly stage: FarmPlotStage;
  /** True when the latest run failed and the user already opened it (calm wilted crop, never ripe harvest). */
  readonly hasSeenFailure: boolean;
  readonly isSubagentRequest: boolean;
  readonly isUserOnlyRequest: boolean;
  readonly isStopRequested: boolean;
  readonly isWatchingPr: boolean;
  readonly isAutoResumingLimit: boolean;
  readonly hasUnseenCompletion: boolean;
  readonly wokeAt: string | null;
  readonly isWokeUnseen: boolean;
  readonly isSnoozed: boolean;
  readonly prHealth: FarmPlotPrHealth;
  readonly pullRequestCount: number;
  readonly workingStartedAt: string | null;
}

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
  readonly isWorktree: boolean;
  readonly isPinned: boolean;
  readonly isSnoozed: boolean;
  readonly snoozedUntil: string | null;
  readonly hasUnsentDraft: boolean;
  readonly projectColor: ProjectIconColor | null;
  readonly projectMonogram: string | null;
  readonly groupName: string | null;
  readonly groupColor: ProjectIconColor | null;
  readonly hasPullRequest: boolean;
  readonly pullRequestCount: number;
  readonly prHealth: FarmPlotPrHealth;
  readonly isWatchingPr: boolean;
  readonly isSubagentRequest: boolean;
  readonly isUserOnlyRequest: boolean;
  readonly isStopRequested: boolean;
  readonly pendingGuestMessageCount: number;
  readonly usageLimitResetAt: string | null;
  readonly isAutoResumingLimit: boolean;
  readonly runningSubagentCount: number;
  readonly localServerCount: number;
  readonly runningTerminalCount: number;
  readonly linkedIssueCount: number;
  readonly isHostPressureCulprit: boolean;
  readonly hasActiveHandoff: boolean;
  readonly workingStartedAt: string | null;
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
  readonly hasUnseenCompletion: boolean;
  readonly isWokeUnseen: boolean;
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
  readonly failedCount: number;
  readonly limitedCount: number;
  readonly ripeUnseenCount: number;
  readonly snoozedCount: number;
  readonly settledCount: number;
  readonly draftCount: number;
  readonly project: EnvironmentProject;
  readonly threads: ReadonlyArray<{
    readonly thread: EnvironmentThreadShell;
    readonly stage: FarmPlotStage;
  }>;
}

export interface FarmDraftPlot extends FarmPlotBase {
  readonly kind: "draft";
  readonly draftId: string;
  readonly environmentId: EnvironmentId;
  readonly projectId: ProjectId | null;
  readonly projectTitle: string;
  readonly branch: string | null;
  readonly promptPreview: string;
  readonly attachmentCount: number;
}

export interface FarmEmptyPlot extends FarmPlotBase {
  readonly kind: "empty";
  readonly projectId: ProjectId | null;
}

export type FarmPlotItem = FarmThreadPlot | FarmProjectPlot | FarmDraftPlot | FarmEmptyPlot;

export interface FarmBuildingTelemetry {
  readonly id: FarmBuildingId;
  readonly u: number;
  readonly v: number;
  readonly hitRadiusX: number;
  readonly hitRadiusY: number;
  readonly hitTop: number;
  readonly hitBottom: number;
  readonly badgeOffsetY: number;
  readonly count: number;
  readonly statusTone: FarmBuildingBadgeTone;
  readonly enabled: boolean;
}

export type FarmHelperMode =
  | "tending"
  | "preparing"
  | "waiting_user"
  | "watching"
  | "subagent"
  | "patrol";

export interface FarmHelperActor {
  readonly id: string;
  readonly sprite: FarmHelperSpriteKey;
  readonly mode: FarmHelperMode;
  readonly plotKey: string | null;
  readonly anchorU: number;
  readonly anchorV: number;
  readonly patrolOffset: number;
}

export interface FarmManorTelemetry {
  readonly totalProjects: number;
  readonly totalThreads: number;
  readonly attentionCount: number;
  readonly failedCount: number;
  readonly limitedCount: number;
  readonly preparingCount: number;
  readonly workingCount: number;
  readonly waitingCount: number;
  readonly wokeCount: number;
  readonly ripeUnseenCount: number;
  readonly readyCount: number;
  readonly snoozedCount: number;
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
  readonly attentionPlotKeys: ReadonlyArray<string>;
  readonly workingPlotKeys: ReadonlyArray<string>;
  readonly readyPlotKeys: ReadonlyArray<string>;
  readonly matchedPlotKeys: ReadonlySet<string> | null;
  readonly firstAttentionPlotKey: string | null;
}

export interface ProjectFarmManorInput {
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly draftThreads?: ReadonlyArray<FarmDraftThreadInput>;
  readonly environments: ReadonlyArray<EnvironmentPresentation>;
  readonly environmentFilter: EnvironmentId | "all";
  readonly granularity: FarmGranularity;
  readonly sortMode?: FarmSortMode;
  readonly zoomedProjectKey: string | null;
  readonly showSettled: boolean;
  readonly showSnoozed?: boolean;
  readonly searchQuery?: string;
  readonly projectFilterKey?: string | null;
  readonly statusFilter?: FarmStatusFilter;
  readonly delegatedUnderParent?: ReadonlySet<string>;
  readonly unsentDraftKeys?: ReadonlySet<string>;
  readonly localServerCountByThreadKey?: ReadonlyMap<string, number>;
  readonly runningTerminalCountByThreadKey?: ReadonlyMap<string, number>;
  readonly localLastVisitedAtByThreadId?: Readonly<Record<string, string>>;
  readonly now?: string;
  readonly pullRequestsSupported: boolean;
  readonly workflowsEnabled: boolean;
  readonly hasMcpFailures: boolean;
  readonly buildingSignals?: FarmBuildingSignals;
}

const RIPE_CROPS: ReadonlyArray<FarmCropSpriteKey> = [
  "crop_ripe_sunflower",
  "crop_ripe_berries",
  "crop_ripe_pumpkin",
];

const FARMER_SPRITES: ReadonlyArray<FarmHelperSpriteKey> = ["helper_farmer_a", "helper_farmer_b"];
const PET_SPRITES: ReadonlyArray<FarmHelperSpriteKey> = ["pet_shiba", "pet_cat", "pet_piggy"];

const STAGE_PRIORITY: Record<FarmPlotStage, number> = {
  approval: 0,
  action: 1,
  input: 2,
  request: 3,
  plan: 4,
  failed: 5,
  limited: 6,
  offline: 7,
  preparing: 8,
  working: 9,
  waiting: 10,
  woke: 11,
  ripe_unseen: 12,
  ready: 13,
  sprout: 14,
  snoozed: 15,
  settled: 16,
};

const PR_HEALTH_PRIORITY: Record<Exclude<FarmPlotPrHealth, null>, number> = {
  failing: 0,
  conflicting: 1,
  pending: 2,
  open: 3,
  approved: 4,
};

export function isPlotNeedsYouStage(stage: FarmPlotStage): boolean {
  return (
    stage === "approval" ||
    stage === "action" ||
    stage === "input" ||
    stage === "request" ||
    stage === "plan" ||
    stage === "failed" ||
    stage === "limited"
  );
}

export function isPlotBlockingInterruptStage(stage: FarmPlotStage): boolean {
  return stage === "approval" || stage === "action" || stage === "input" || stage === "request";
}

export function isPlotActiveWorkStage(stage: FarmPlotStage): boolean {
  return stage === "preparing" || stage === "working" || stage === "waiting";
}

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

function resolveThreadPullRequestSummary(thread: EnvironmentThreadShell): {
  readonly count: number;
  readonly prHealth: FarmPlotPrHealth;
  readonly isWatchingPr: boolean;
} {
  const visibleLinks = thread.pullRequests.filter((link) => link.source !== "stack-dismissed");
  let count = visibleLinks.length;
  let isWatchingPr = false;
  let bestHealth: Exclude<FarmPlotPrHealth, null> | null = null;

  const consider = (candidate: Exclude<FarmPlotPrHealth, null>) => {
    if (bestHealth === null || PR_HEALTH_PRIORITY[candidate] < PR_HEALTH_PRIORITY[bestHealth]) {
      bestHealth = candidate;
    }
  };

  for (const link of visibleLinks) {
    if (link.watch !== undefined) isWatchingPr = true;
    const snap = link.snapshot;
    if (!snap || snap.state !== "open") continue;
    if (snap.checksState === "failing") {
      consider("failing");
    } else if (snap.mergeability === "conflicting" || snap.rebaseRequired === true) {
      consider("conflicting");
    } else if (snap.checksState === "pending" || snap.reviewDecision === "changes-requested") {
      consider("pending");
    } else if (snap.reviewDecision === "approved") {
      consider("approved");
    } else {
      consider("open");
    }
  }

  if (count === 0) {
    const legacy = thread.linkedPullRequest ?? thread.branchPullRequest ?? null;
    if (legacy) {
      count = 1;
      bestHealth = "open";
    }
  }

  return { count, prHealth: bestHealth, isWatchingPr };
}

function resolveGroupColor(thread: EnvironmentThreadShell): ProjectIconColor | null {
  const icon = thread.group?.icon;
  if (!icon || icon.kind === "emoji") return null;
  return icon.color ?? null;
}

/**
 * Classifies a T3 thread using T3's official 13-state `resolveThreadListRowStatus`
 * plus Snooze/Wake, Unseen Completion, Proposed Plan, and Settled rules.
 */
export function classifyThreadPlotState(
  thread: EnvironmentThreadShell,
  options?: {
    readonly now?: string;
    readonly localLastVisitedAt?: string | null;
  },
): ClassifiedThreadPlotState {
  const now = options?.now ?? new Date().toISOString();
  const effectiveLastVisitedAt =
    thread.lastVisitedAt !== undefined
      ? thread.lastVisitedAt
      : (options?.localLastVisitedAt ?? null);
  const statusInput = { ...thread, lastVisitedAt: effectiveLastVisitedAt };

  const settled = isThreadSettled(thread);
  const snoozed = !settled && effectiveSnoozed(thread, { now });
  const wokeAt = settled ? null : threadWokeAt(thread, { now });
  const wokeUnseen = isThreadWokeUnseen({
    wokeAt,
    settled,
    lastVisitedAt: effectiveLastVisitedAt,
    latestRunCompletedAt: thread.latestRun?.completedAt ?? null,
  });
  const unseenComplete = hasUnseenCompletion(statusInput);
  const prSummary = resolveThreadPullRequestSummary(thread);
  const isSubagentRequest = thread.pendingSubagentRequest != null;
  const isUserOnlyRequest = thread.source?.pendingRuntimeRequest?.userOnly === true;
  const isStopRequested = thread.source?.latestRunStopRequested === true;
  const isAutoResumingLimit = thread.limitRecovery?.autoResume === true;
  const workingStartedAt = resolveThreadWorkingStartedAt({
    latestRun: thread.latestRun,
    runtime: thread.runtime,
  });

  let stage: FarmPlotStage;
  if (snoozed) {
    stage = "snoozed";
  } else if (settled) {
    stage = "settled";
  } else {
    const rowStatus = resolveThreadListRowStatus(statusInput);
    switch (rowStatus) {
      case "approval":
        stage = "approval";
        break;
      case "action":
        stage = "action";
        break;
      case "input":
        stage = "input";
        break;
      case "request":
        stage = "request";
        break;
      case "failed":
        stage = "failed";
        break;
      case "limited":
        stage = "limited";
        break;
      case "connecting":
      case "reconnecting":
      case "offline":
        stage = "offline";
        break;
      case "preparing":
        stage = "preparing";
        break;
      case "working":
        stage = "working";
        break;
      case "waiting":
        stage = "waiting";
        break;
      case "ready":
        if (thread.hasActionableProposedPlan) {
          stage = "plan";
        } else if (wokeUnseen) {
          stage = "woke";
        } else if (unseenComplete) {
          stage = "ripe_unseen";
        } else if (thread.latestRun !== null || thread.itemCount > 2) {
          stage = "ready";
        } else {
          stage = "sprout";
        }
        break;
    }
  }

  const hasSeenFailure =
    !settled &&
    !snoozed &&
    stage === "ready" &&
    (thread.runtime?.status === "failed" || thread.latestRun?.status === "failed");

  return {
    stage,
    hasSeenFailure,
    isSubagentRequest,
    isUserOnlyRequest,
    isStopRequested,
    isWatchingPr: prSummary.isWatchingPr,
    isAutoResumingLimit,
    hasUnseenCompletion: unseenComplete,
    wokeAt,
    isWokeUnseen: wokeUnseen,
    isSnoozed: snoozed,
    prHealth: prSummary.prHealth,
    pullRequestCount: prSummary.count,
    workingStartedAt,
  };
}

function selectPlotSprites(input: {
  readonly seed: string;
  readonly stage: FarmPlotStage;
  readonly hasSeenFailure?: boolean;
  readonly isWorktree: boolean;
  readonly isPinned: boolean;
}): {
  readonly bedSprite: FarmBedSpriteKey;
  readonly cropSprite: FarmCropSpriteKey | null;
} {
  const { seed, stage, hasSeenFailure = false, isWorktree, isPinned } = input;

  if (stage === "settled") {
    return { bedSprite: "bed_barn_crate", cropSprite: null };
  }
  if (stage === "snoozed") {
    return { bedSprite: "bed_coldframe", cropSprite: null };
  }

  // Never bury an unseen failure inside a closed greenhouse — let the wilted crop stay unmistakable.
  let bedSprite: FarmBedSpriteKey;
  if (isWorktree) {
    bedSprite = "bed_worktree";
  } else if (stage === "failed" || hasSeenFailure) {
    bedSprite = "bed_tilled_dry";
  } else if (stage === "plan" || isPinned) {
    bedSprite = "bed_greenhouse";
  } else if (
    stage === "working" ||
    stage === "preparing" ||
    stage === "waiting" ||
    stage === "approval" ||
    stage === "action" ||
    stage === "input" ||
    stage === "request"
  ) {
    bedSprite = "bed_tilled_wet";
  } else {
    bedSprite = "bed_tilled_dry";
  }

  if (bedSprite === "bed_greenhouse") {
    return { bedSprite, cropSprite: null };
  }

  if (hasSeenFailure) {
    return { bedSprite, cropSprite: "crop_wilted" };
  }

  switch (stage) {
    case "sprout":
    case "preparing":
      return { bedSprite, cropSprite: "crop_sprout" };
    case "approval":
    case "action":
    case "input":
    case "request":
    case "plan":
    case "limited":
    case "offline":
    case "working":
    case "waiting":
      return { bedSprite, cropSprite: "crop_growing" };
    case "failed":
      return { bedSprite, cropSprite: "crop_wilted" };
    case "woke":
    case "ripe_unseen":
    case "ready":
      return { bedSprite, cropSprite: pickRipeCrop(seed) };
  }
}

function resolveProjectVisualIdentity(project: EnvironmentProject | undefined): {
  readonly color: ProjectIconColor | null;
  readonly monogram: string | null;
} {
  if (!project) return { color: null, monogram: null };
  const derived = deriveProjectIdentity(project.title);
  const icon = project.projectIcon;
  if (icon?.kind === "monogram") {
    return { color: icon.color ?? derived.color, monogram: icon.text || derived.monogram };
  }
  if (icon?.kind === "lucide") {
    return { color: icon.color ?? derived.color, monogram: derived.monogram };
  }
  return { color: derived.color, monogram: derived.monogram };
}

function comparePlotUrgency(
  a: {
    readonly stage: FarmPlotStage;
    readonly isPinned: boolean;
    readonly updatedAt: string | null;
    readonly key: string;
  },
  b: {
    readonly stage: FarmPlotStage;
    readonly isPinned: boolean;
    readonly updatedAt: string | null;
    readonly key: string;
  },
): number {
  const stageDiff = STAGE_PRIORITY[a.stage] - STAGE_PRIORITY[b.stage];
  if (stageDiff !== 0) return stageDiff;
  if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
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
  const now = input.now ?? new Date().toISOString();
  const showSnoozed = input.showSnoozed === true;
  const delegatedUnderParent = input.delegatedUnderParent ?? new Set<string>();
  const unsentDraftKeys = input.unsentDraftKeys ?? new Set<string>();
  const localServerCountByThreadKey =
    input.localServerCountByThreadKey ?? new Map<string, number>();
  const runningTerminalCountByThreadKey =
    input.runningTerminalCountByThreadKey ?? new Map<string, number>();
  const hotThreadKeys = input.buildingSignals?.hotThreadKeys ?? new Set<string>();
  const handoffThreadKeys = input.buildingSignals?.handoffThreadKeys ?? new Set<string>();
  const localLastVisited = input.localLastVisitedAtByThreadId;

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

  // Match T3 sidebar's exact listing filter so subagents, side chats, archived rows,
  // and delegated child threads never duplicate as standalone courtyard beds.
  const listedThreads = input.threads.filter((thread) => {
    if (thread.deletedAt !== null || thread.archivedAt !== null) return false;
    if (input.environmentFilter !== "all" && thread.environmentId !== input.environmentFilter) {
      return false;
    }
    if (!isListedThreadLineage(thread.lineage)) return false;
    const tKey = scopedThreadKey({ environmentId: thread.environmentId, threadId: thread.id });
    if (delegatedUnderParent.has(tKey)) return false;
    return true;
  });

  let attentionCount = 0;
  let failedCount = 0;
  let limitedCount = 0;
  let preparingCount = 0;
  let workingCount = 0;
  let waitingCount = 0;
  let wokeCount = 0;
  let ripeUnseenCount = 0;
  let readyCount = 0;
  let snoozedCount = 0;
  let settledCount = 0;
  let pullRequestCount = 0;
  let workflowThreadCount = 0;

  const classifiedThreads = listedThreads.map((thread) => {
    const tKey = scopedThreadKey({
      environmentId: thread.environmentId,
      threadId: thread.id,
    });
    const classified = classifyThreadPlotState(thread, {
      now,
      localLastVisitedAt: localLastVisited?.[tKey] ?? localLastVisited?.[thread.id] ?? null,
    });
    pullRequestCount += classified.pullRequestCount;
    if (thread.workflowRun !== null) workflowThreadCount += 1;

    switch (classified.stage) {
      case "approval":
      case "action":
      case "input":
      case "request":
      case "plan":
        attentionCount += 1;
        break;
      case "failed":
        failedCount += 1;
        break;
      case "limited":
        limitedCount += 1;
        break;
      case "preparing":
        preparingCount += 1;
        break;
      case "working":
        workingCount += 1;
        break;
      case "waiting":
        waitingCount += 1;
        break;
      case "woke":
        wokeCount += 1;
        break;
      case "ripe_unseen":
        ripeUnseenCount += 1;
        break;
      case "ready":
        readyCount += 1;
        break;
      case "snoozed":
        snoozedCount += 1;
        break;
      case "settled":
        settledCount += 1;
        break;
      case "offline":
      case "sprout":
        break;
    }

    return { thread, classified, group: thread.group ?? null };
  });

  const zoomedProject =
    input.zoomedProjectKey !== null ? (projectByKey.get(input.zoomedProjectKey) ?? null) : null;

  const visibleThreads = classifiedThreads.filter((entry) => {
    if (!input.showSettled && entry.classified.stage === "settled") return false;
    if (!showSnoozed && entry.classified.stage === "snoozed") return false;
    if (zoomedProject !== null) {
      return (
        entry.thread.environmentId === zoomedProject.environmentId &&
        entry.thread.projectId === zoomedProject.id
      );
    }
    return true;
  });

  const visibleDrafts = (input.draftThreads ?? []).filter((draft) => {
    if (input.environmentFilter !== "all" && draft.environmentId !== input.environmentFilter) {
      return false;
    }
    if (zoomedProject !== null) {
      return (
        draft.environmentId === zoomedProject.environmentId && draft.projectId === zoomedProject.id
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
          : visibleThreads.length + visibleDrafts.length <= 28 && filteredProjects.length <= 8
            ? "threads"
            : "projects";

  const sortMode: FarmSortMode = input.sortMode ?? "urgency";
  const plots: FarmPlotItem[] = [];

  if (resolvedMode === "threads") {
    const sortedThreads = [...visibleThreads].sort((a, b) => {
      if (sortMode === "recent") {
        const cmp = (b.thread.updatedAt ?? "").localeCompare(a.thread.updatedAt ?? "");
        return cmp !== 0 ? cmp : a.thread.id.localeCompare(b.thread.id);
      }
      if (sortMode === "project") {
        const pA = projectByKey.get(
          scopedProjectKey({
            environmentId: a.thread.environmentId,
            projectId: a.thread.projectId,
          }),
        );
        const pB = projectByKey.get(
          scopedProjectKey({
            environmentId: b.thread.environmentId,
            projectId: b.thread.projectId,
          }),
        );
        const pinA = pA?.pinnedAt != null ? 0 : 1;
        const pinB = pB?.pinnedAt != null ? 0 : 1;
        if (pinA !== pinB) return pinA - pinB;
        const titleCmp = (pA?.title ?? "").localeCompare(pB?.title ?? "");
        if (titleCmp !== 0) return titleCmp;
      }
      return comparePlotUrgency(
        {
          stage: a.classified.stage,
          isPinned: a.thread.pinnedAt !== null,
          updatedAt: a.thread.updatedAt,
          key: a.thread.id,
        },
        {
          stage: b.classified.stage,
          isPinned: b.thread.pinnedAt !== null,
          updatedAt: b.thread.updatedAt,
          key: b.thread.id,
        },
      );
    });
    // Keep threads sharing a ThreadGroup contiguous right inside the courtyard grid in urgency mode.
    const ordered = sortMode === "urgency" ? adjacentGroupMembers(sortedThreads) : sortedThreads;

    ordered.forEach((entry, index) => {
      const { thread, classified } = entry;
      const pKey = scopedProjectKey({
        environmentId: thread.environmentId,
        projectId: thread.projectId,
      });
      const project = projectByKey.get(pKey);
      const identity = resolveProjectVisualIdentity(project);
      const tKey = scopedThreadKey({
        environmentId: thread.environmentId,
        threadId: thread.id,
      });
      const isWorktree = thread.worktreePath !== null;
      const isPinned = thread.pinnedAt !== null;
      const { bedSprite, cropSprite } = selectPlotSprites({
        seed: thread.id,
        stage: classified.stage,
        hasSeenFailure: classified.hasSeenFailure,
        isWorktree,
        isPinned,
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
        stage: classified.stage,
        bedSprite,
        cropSprite,
        isWorktree,
        isPinned,
        isSnoozed: classified.isSnoozed,
        snoozedUntil: thread.snoozedUntil,
        hasUnsentDraft: unsentDraftKeys.has(tKey),
        projectColor: identity.color,
        projectMonogram: identity.monogram,
        groupName: thread.group?.name ?? null,
        groupColor: resolveGroupColor(thread),
        hasPullRequest: classified.pullRequestCount > 0,
        pullRequestCount: classified.pullRequestCount,
        prHealth: classified.prHealth,
        isWatchingPr: classified.isWatchingPr,
        isSubagentRequest: classified.isSubagentRequest,
        isUserOnlyRequest: classified.isUserOnlyRequest,
        isStopRequested: classified.isStopRequested,
        pendingGuestMessageCount: thread.pendingGuestMessageCount ?? 0,
        usageLimitResetAt:
          thread.runtime?.usageLimitResetAt ?? thread.limitRecovery?.resetAt ?? null,
        isAutoResumingLimit: classified.isAutoResumingLimit,
        runningSubagentCount: thread.runningSubagentCount ?? 0,
        localServerCount: localServerCountByThreadKey.get(tKey) ?? 0,
        runningTerminalCount: runningTerminalCountByThreadKey.get(tKey) ?? 0,
        linkedIssueCount: thread.issues?.length ?? 0,
        isHostPressureCulprit: hotThreadKeys.has(tKey),
        hasActiveHandoff: handoffThreadKeys.has(tKey),
        workingStartedAt: classified.workingStartedAt,
        hasUnseenCompletion: classified.hasUnseenCompletion,
        isWokeUnseen: classified.isWokeUnseen,
        updatedAt: thread.updatedAt,
        thread,
      });
    });

    // Project typed unsent new-thread drafts so Sidebar and Manor stay in full parity.
    visibleDrafts.forEach((draft) => {
      const slotIndex = plots.length;
      const pKey =
        draft.projectId !== null
          ? scopedProjectKey({ environmentId: draft.environmentId, projectId: draft.projectId })
          : null;
      const project = pKey ? projectByKey.get(pKey) : undefined;
      const identity = resolveProjectVisualIdentity(project);
      plots.push({
        kind: "draft",
        key: `draft:${draft.draftId}`,
        draftId: draft.draftId,
        slotIndex,
        anchor: resolvePlotSlotAnchor(slotIndex),
        label: draft.promptPreview || project?.title || "",
        subtitle: project?.title ?? "",
        environmentId: draft.environmentId,
        environmentLabel: envLabelById.get(draft.environmentId) ?? null,
        projectId: draft.projectId,
        projectTitle: project?.title ?? "",
        branch: draft.branch,
        promptPreview: draft.promptPreview,
        attachmentCount: draft.attachmentCount,
        stage: "sprout",
        bedSprite: "bed_tilled_wet",
        cropSprite: "crop_sprout",
        isWorktree: false,
        isPinned: false,
        isSnoozed: false,
        snoozedUntil: null,
        hasUnsentDraft: true,
        projectColor: identity.color,
        projectMonogram: identity.monogram,
        groupName: null,
        groupColor: null,
        hasPullRequest: false,
        pullRequestCount: 0,
        prHealth: null,
        isWatchingPr: false,
        isSubagentRequest: false,
        isUserOnlyRequest: false,
        isStopRequested: false,
        pendingGuestMessageCount: 0,
        usageLimitResetAt: null,
        isAutoResumingLimit: false,
        runningSubagentCount: 0,
        localServerCount: 0,
        runningTerminalCount: 0,
        linkedIssueCount: 0,
        isHostPressureCulprit: false,
        hasActiveHandoff: false,
        workingStartedAt: null,
        updatedAt: draft.createdAt,
      });
    });
  } else {
    // Respect Show Snoozed / Show Settled toggles in Projects mode just like Threads mode.
    const threadsByProject = new Map<string, Array<(typeof visibleThreads)[number]>>();
    for (const entry of visibleThreads) {
      const pKey = scopedProjectKey({
        environmentId: entry.thread.environmentId,
        projectId: entry.thread.projectId,
      });
      const list = threadsByProject.get(pKey);
      if (list) list.push(entry);
      else threadsByProject.set(pKey, [entry]);
    }
    const draftsByProject = new Map<string, number>();
    for (const draft of visibleDrafts) {
      if (draft.projectId === null) continue;
      const pKey = scopedProjectKey({
        environmentId: draft.environmentId,
        projectId: draft.projectId,
      });
      draftsByProject.set(pKey, (draftsByProject.get(pKey) ?? 0) + 1);
    }

    const visibleProjects = filteredProjects.filter((project) => {
      if (!project.isScratch) return true;
      const pKey = scopedProjectKey({
        environmentId: project.environmentId,
        projectId: project.id,
      });
      return (threadsByProject.get(pKey)?.length ?? 0) > 0 || (draftsByProject.get(pKey) ?? 0) > 0;
    });

    const projectEntries = visibleProjects.map((project) => {
      const pKey = scopedProjectKey({
        environmentId: project.environmentId,
        projectId: project.id,
      });
      const rawThreads = threadsByProject.get(pKey) ?? [];
      const draftCount = draftsByProject.get(pKey) ?? 0;
      const identity = resolveProjectVisualIdentity(project);
      const sortedThreads = [...rawThreads].sort((a, b) =>
        comparePlotUrgency(
          {
            stage: a.classified.stage,
            isPinned: a.thread.pinnedAt !== null,
            updatedAt: a.thread.updatedAt,
            key: a.thread.id,
          },
          {
            stage: b.classified.stage,
            isPinned: b.thread.pinnedAt !== null,
            updatedAt: b.thread.updatedAt,
            key: b.thread.id,
          },
        ),
      );

      let pWorking = 0;
      let pAttention = 0;
      let pFailed = 0;
      let pLimited = 0;
      let pRipeUnseen = 0;
      let pSnoozed = 0;
      let pSettled = 0;
      let pPrCount = 0;
      let pGuestCount = 0;
      let pSubagents = 0;
      let pLocalServers = 0;
      let pRunningTerminals = 0;
      let pLinkedIssues = 0;
      let hasHotCulprit = false;
      let hasActiveHandoff = false;
      let hasWorktree = false;
      let hasPinned = project.pinnedAt != null;
      let hasDraft = draftCount > 0;
      let isWatchingPr = false;
      let isSubagentRequest = false;
      let isUserOnlyRequest = false;
      let isStopRequested = false;
      let prHealth: FarmPlotPrHealth = null;
      let latestUpdatedAt: string | null = null;
      let earliestWorkingStart: string | null = null;

      for (const entry of sortedThreads) {
        const { thread, classified } = entry;
        const tKey = scopedThreadKey({ environmentId: thread.environmentId, threadId: thread.id });
        pPrCount += classified.pullRequestCount;
        pGuestCount += thread.pendingGuestMessageCount ?? 0;
        pSubagents += thread.runningSubagentCount ?? 0;
        pLocalServers += localServerCountByThreadKey.get(tKey) ?? 0;
        pRunningTerminals += runningTerminalCountByThreadKey.get(tKey) ?? 0;
        pLinkedIssues += thread.issues?.length ?? 0;
        if (hotThreadKeys.has(tKey)) hasHotCulprit = true;
        if (handoffThreadKeys.has(tKey)) hasActiveHandoff = true;
        if (thread.worktreePath !== null) hasWorktree = true;
        if (thread.pinnedAt !== null) hasPinned = true;
        if (unsentDraftKeys.has(tKey)) hasDraft = true;
        if (classified.isWatchingPr) isWatchingPr = true;
        if (classified.isSubagentRequest) isSubagentRequest = true;
        if (classified.isUserOnlyRequest) isUserOnlyRequest = true;
        if (classified.isStopRequested) isStopRequested = true;
        if (
          classified.prHealth !== null &&
          (prHealth === null ||
            PR_HEALTH_PRIORITY[classified.prHealth] < PR_HEALTH_PRIORITY[prHealth])
        ) {
          prHealth = classified.prHealth;
        }
        if (latestUpdatedAt === null || thread.updatedAt > latestUpdatedAt) {
          latestUpdatedAt = thread.updatedAt;
        }
        if (
          classified.workingStartedAt !== null &&
          (earliestWorkingStart === null || classified.workingStartedAt < earliestWorkingStart)
        ) {
          earliestWorkingStart = classified.workingStartedAt;
        }

        switch (classified.stage) {
          case "approval":
          case "action":
          case "input":
          case "request":
          case "plan":
            pAttention += 1;
            break;
          case "failed":
            pFailed += 1;
            break;
          case "limited":
            pLimited += 1;
            break;
          case "preparing":
          case "working":
          case "waiting":
            pWorking += 1;
            break;
          case "ripe_unseen":
            pRipeUnseen += 1;
            break;
          case "snoozed":
            pSnoozed += 1;
            break;
          case "settled":
            pSettled += 1;
            break;
          default:
            break;
        }
      }

      const stage: FarmPlotStage = sortedThreads[0]?.classified.stage ?? "sprout";
      const isEmptyRepo = sortedThreads.length === 0 && draftCount === 0;
      const baseSprites = selectPlotSprites({
        seed: project.id,
        stage,
        isWorktree: hasWorktree,
        isPinned: hasPinned,
      });
      // Distinct bare tilled soil for 0-thread projects so empty repos stand apart visually.
      const bedSprite = isEmptyRepo && !hasPinned ? "bed_tilled_dry" : baseSprites.bedSprite;
      const cropSprite = isEmptyRepo ? null : baseSprites.cropSprite;

      return {
        pKey,
        project,
        identity,
        sortedThreads,
        draftCount,
        stage,
        bedSprite,
        cropSprite,
        pWorking,
        pAttention,
        pFailed,
        pLimited,
        pRipeUnseen,
        pSnoozed,
        pSettled,
        pPrCount,
        pGuestCount,
        pSubagents,
        pLocalServers,
        pRunningTerminals,
        pLinkedIssues,
        hasHotCulprit,
        hasActiveHandoff,
        hasWorktree,
        hasPinned,
        hasDraft,
        isWatchingPr,
        isSubagentRequest,
        isUserOnlyRequest,
        isStopRequested,
        prHealth,
        latestUpdatedAt,
        earliestWorkingStart,
      };
    });

    projectEntries.sort((a, b) => {
      if (sortMode === "project") {
        const pinDiff = (a.hasPinned ? 0 : 1) - (b.hasPinned ? 0 : 1);
        return pinDiff !== 0 ? pinDiff : a.project.title.localeCompare(b.project.title);
      }
      if (sortMode === "recent") {
        const cmp = (b.latestUpdatedAt ?? "").localeCompare(a.latestUpdatedAt ?? "");
        return cmp !== 0 ? cmp : a.project.title.localeCompare(b.project.title);
      }
      return comparePlotUrgency(
        { stage: a.stage, isPinned: a.hasPinned, updatedAt: a.latestUpdatedAt, key: a.pKey },
        { stage: b.stage, isPinned: b.hasPinned, updatedAt: b.latestUpdatedAt, key: b.pKey },
      );
    });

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
        isWorktree: entry.hasWorktree,
        isPinned: entry.hasPinned,
        isSnoozed: entry.stage === "snoozed",
        snoozedUntil: null,
        hasUnsentDraft: entry.hasDraft,
        projectColor: entry.identity.color,
        projectMonogram: entry.identity.monogram,
        groupName: null,
        groupColor: null,
        hasPullRequest: entry.pPrCount > 0,
        pullRequestCount: entry.pPrCount,
        prHealth: entry.prHealth,
        isWatchingPr: entry.isWatchingPr,
        isSubagentRequest: entry.isSubagentRequest,
        isUserOnlyRequest: entry.isUserOnlyRequest,
        isStopRequested: entry.isStopRequested,
        pendingGuestMessageCount: entry.pGuestCount,
        usageLimitResetAt: null,
        isAutoResumingLimit: false,
        runningSubagentCount: entry.pSubagents,
        localServerCount: entry.pLocalServers,
        runningTerminalCount: entry.pRunningTerminals,
        linkedIssueCount: entry.pLinkedIssues,
        isHostPressureCulprit: entry.hasHotCulprit,
        hasActiveHandoff: entry.hasActiveHandoff,
        workingStartedAt: entry.earliestWorkingStart,
        threadCount: entry.sortedThreads.length,
        workingCount: entry.pWorking,
        attentionCount: entry.pAttention,
        failedCount: entry.pFailed,
        limitedCount: entry.pLimited,
        ripeUnseenCount: entry.pRipeUnseen,
        snoozedCount: entry.pSnoozed,
        settledCount: entry.pSettled,
        draftCount: entry.draftCount,
        updatedAt: entry.latestUpdatedAt,
        project: entry.project,
        threads: entry.sortedThreads.map((item) => ({
          thread: item.thread,
          stage: item.classified.stage,
        })),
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
      isWorktree: false,
      isPinned: false,
      isSnoozed: false,
      snoozedUntil: null,
      hasUnsentDraft: false,
      projectColor: null,
      projectMonogram: null,
      groupName: null,
      groupColor: null,
      hasPullRequest: false,
      pullRequestCount: 0,
      prHealth: null,
      isWatchingPr: false,
      isSubagentRequest: false,
      isUserOnlyRequest: false,
      isStopRequested: false,
      pendingGuestMessageCount: 0,
      usageLimitResetAt: null,
      isAutoResumingLimit: false,
      runningSubagentCount: 0,
      localServerCount: 0,
      runningTerminalCount: 0,
      linkedIssueCount: 0,
      isHostPressureCulprit: false,
      hasActiveHandoff: false,
      workingStartedAt: null,
      updatedAt: null,
    });
  }

  const attentionPlotKeys = plots
    .filter((plot) => plot.kind !== "empty" && isPlotNeedsYouStage(plot.stage))
    .map((plot) => plot.key);
  const workingPlotKeys = plots
    .filter((plot) => plot.kind !== "empty" && isPlotActiveWorkStage(plot.stage))
    .map((plot) => plot.key);
  const readyPlotKeys = plots
    .filter(
      (plot) =>
        plot.kind !== "empty" &&
        (plot.stage === "ripe_unseen" || plot.stage === "woke" || plot.stage === "ready"),
    )
    .map((plot) => plot.key);

  const normalizedQuery = (input.searchQuery ?? "").trim().toLocaleLowerCase("en-US");
  const statusFilter: FarmStatusFilter = input.statusFilter ?? "all";
  const projectFilterKey = input.projectFilterKey ?? null;
  const hasActiveFilter =
    normalizedQuery.length > 0 || statusFilter !== "all" || projectFilterKey !== null;

  let matchedPlotKeys: ReadonlySet<string> | null = null;
  if (hasActiveFilter) {
    const matched = new Set<string>();
    for (const plot of plots) {
      if (plot.kind === "empty") continue;
      if (projectFilterKey !== null) {
        const plotProjectKey =
          plot.projectId !== null && plot.environmentId !== null
            ? scopedProjectKey({ environmentId: plot.environmentId, projectId: plot.projectId })
            : null;
        if (plotProjectKey !== projectFilterKey) continue;
      }
      if (statusFilter === "needs_you" && !isPlotNeedsYouStage(plot.stage)) continue;
      if (statusFilter === "working" && !isPlotActiveWorkStage(plot.stage)) continue;
      if (
        statusFilter === "ready" &&
        plot.stage !== "ripe_unseen" &&
        plot.stage !== "woke" &&
        plot.stage !== "ready"
      ) {
        continue;
      }
      if (statusFilter === "pinned" && !plot.isPinned) continue;
      if (statusFilter === "draft" && !plot.hasUnsentDraft && plot.kind !== "draft") continue;
      if (normalizedQuery.length > 0) {
        const haystack = [
          plot.label,
          plot.subtitle,
          plot.kind === "thread" ? (plot.branch ?? "") : "",
          plot.kind === "thread" ? (plot.modelLabel ?? "") : "",
          plot.groupName ?? "",
          plot.projectMonogram ?? "",
        ]
          .join(" ")
          .toLocaleLowerCase("en-US");
        if (!haystack.includes(normalizedQuery)) continue;
      }
      matched.add(plot.key);
    }
    matchedPlotKeys = matched;
  }

  // Assign CC0 helpers 1:1 with real execution state (tending, preparing, waiting_user, subagents, watching).
  const helpers: FarmHelperActor[] = [];
  let assignedPrimaryPlots = 0;

  for (const plot of plots) {
    if (plot.kind === "empty") continue;
    if (assignedPrimaryPlots >= 8) break;

    if (plot.stage === "working" || plot.stage === "preparing") {
      helpers.push({
        id: `farmer:${plot.key}`,
        sprite: FARMER_SPRITES[assignedPrimaryPlots % FARMER_SPRITES.length] ?? "helper_farmer_a",
        mode: plot.stage === "preparing" ? "preparing" : "tending",
        plotKey: plot.key,
        anchorU: plot.anchor.u - 15,
        anchorV: plot.anchor.v + 5,
        patrolOffset: assignedPrimaryPlots * 0.21,
      });
      assignedPrimaryPlots += 1;

      const subagentPets = Math.min(plot.runningSubagentCount, 2);
      for (let s = 0; s < subagentPets; s += 1) {
        helpers.push({
          id: `subagent:${plot.key}:${s}`,
          sprite: PET_SPRITES[(assignedPrimaryPlots + s) % PET_SPRITES.length] ?? "pet_shiba",
          mode: "subagent",
          plotKey: plot.key,
          anchorU: plot.anchor.u + (s === 0 ? 15 : -8),
          anchorV: plot.anchor.v + (s === 0 ? 4 : 10),
          patrolOffset: (assignedPrimaryPlots + s) * 0.31,
        });
      }
    } else if (isPlotBlockingInterruptStage(plot.stage)) {
      helpers.push({
        id: `wait-user:${plot.key}`,
        sprite: FARMER_SPRITES[assignedPrimaryPlots % FARMER_SPRITES.length] ?? "helper_farmer_b",
        mode: "waiting_user",
        plotKey: plot.key,
        anchorU: plot.anchor.u - 15,
        anchorV: plot.anchor.v + 5,
        patrolOffset: assignedPrimaryPlots * 0.19,
      });
      assignedPrimaryPlots += 1;
    } else if (plot.stage === "waiting") {
      helpers.push({
        id: `watching:${plot.key}`,
        sprite: PET_SPRITES[assignedPrimaryPlots % PET_SPRITES.length] ?? "pet_cat",
        mode: "watching",
        plotKey: plot.key,
        anchorU: plot.anchor.u + 14,
        anchorV: plot.anchor.v + 5,
        patrolOffset: assignedPrimaryPlots * 0.27,
      });
      assignedPrimaryPlots += 1;
    }
  }

  const patrolCount = Math.max(1, Math.min(2, 6 - helpers.length));
  for (let i = 0; i < patrolCount; i += 1) {
    const wp = FARM_HELPER_WALK_POINTS[(i * 4) % FARM_HELPER_WALK_POINTS.length]!;
    helpers.push({
      id: `patrol:${i}`,
      sprite: PET_SPRITES[(assignedPrimaryPlots + i) % PET_SPRITES.length] ?? "pet_shiba",
      mode: "patrol",
      plotKey: null,
      anchorU: wp.u,
      anchorV: wp.v,
      patrolOffset: i / patrolCount,
    });
  }

  const signals = input.buildingSignals;
  const buildings: FarmBuildingTelemetry[] = FARM_BUILDINGS.map((anchor) => {
    switch (anchor.id) {
      case "post-office":
        return signals
          ? { ...anchor, ...signals.postOffice }
          : {
              ...anchor,
              count: pullRequestCount,
              statusTone: pullRequestCount > 0 ? "active" : "normal",
              enabled: input.pullRequestsSupported,
            };
      case "watermill":
        return signals
          ? { ...anchor, ...signals.watermill }
          : {
              ...anchor,
              count: workflowThreadCount,
              statusTone: workflowThreadCount > 0 ? "active" : "normal",
              enabled: input.workflowsEnabled,
            };
      case "pier":
        return signals
          ? { ...anchor, ...signals.pier }
          : {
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
        return signals
          ? { ...anchor, ...signals.toolShed }
          : {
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
      totalThreads: listedThreads.length,
      attentionCount,
      failedCount,
      limitedCount,
      preparingCount,
      workingCount,
      waitingCount,
      wokeCount,
      ripeUnseenCount,
      readyCount,
      snoozedCount,
      settledCount,
      pullRequestCount,
      workflowThreadCount,
      connectedEnvironments,
      totalEnvironments: input.environments.length,
    },
    attentionPlotKeys,
    workingPlotKeys,
    readyPlotKeys,
    matchedPlotKeys,
    firstAttentionPlotKey: attentionPlotKeys[0] ?? null,
  };
}
