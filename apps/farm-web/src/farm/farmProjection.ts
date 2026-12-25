import type { EnvironmentPresentation } from "@t3tools/client-runtime/connection";
import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentShellStatus } from "@t3tools/client-runtime/state/shell";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import {
  hasUnseenCompletion,
  resolveThreadListRowStatus,
  resolveThreadRequest,
  type ThreadListStatus,
} from "@t3tools/client-runtime/state/thread-status";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { HostPressure } from "@t3tools/contracts/resourceTelemetry";

import { varietyForId, type CropVariety } from "./palette";

export type FarmGranularityPreference = "auto" | "projects" | "threads";
export type ResolvedFarmGranularity = "projects" | "threads";

export type FarmZoomLevel =
  | { readonly level: "manor" }
  | {
      readonly level: "plot";
      readonly environmentId: EnvironmentId;
      readonly projectId: ProjectId;
    };

export type FarmBedKind = "empty" | "tilled" | "worktree" | "greenhouse" | "coldframe" | "barn";

export type CropVisualStage =
  | "empty"
  | "queued"
  | "starting"
  | "working"
  | "waiting"
  | "approval"
  | "user_only"
  | "input"
  | "ripe"
  | "ready"
  | "settled"
  | "failed"
  | "limited";

export interface FarmPlotNode {
  readonly key: string;
  readonly kind: "project" | "thread" | "new-action";
  readonly environmentId: EnvironmentId | null;
  readonly projectId: ProjectId | null;
  readonly threadId: ThreadId | null;
  readonly title: string;
  readonly subtitle: string;
  readonly bedKind: FarmBedKind;
  readonly stage: CropVisualStage;
  readonly rawStatus: ThreadListStatus | "empty";
  readonly variety: CropVariety;
  readonly threadCount: number;
  readonly activeCount: number;
  readonly attentionCount: number;
  readonly subagentCount: number;
  readonly progressRatio: number | null;
  readonly branch: string | null;
  readonly isWorktree: boolean;
  readonly isPinned: boolean;
  readonly isSnoozed: boolean;
  readonly isSettled: boolean;
  readonly hasActiveRun: boolean;
  readonly isUserOnlyRequest: boolean;
  readonly hasPr: boolean;
  readonly hasProposedPlan: boolean;
  readonly usageLimitResetAt: string | null;
  readonly zone: "greenhouse" | "field" | "coldframe" | "barn";
  readonly gridCol: number;
  readonly gridRow: number;
}

export interface FarmBuildingNode {
  readonly id: "post-office" | "watermill" | "pier" | "tool-shed";
  readonly label: string;
  readonly badgeCount: number;
  readonly statusTone: "ok" | "warn" | "danger" | "muted";
  readonly visible: boolean;
  readonly active: boolean;
}

export interface FarmTelemetrySummary {
  readonly totalProjects: number;
  readonly totalThreads: number;
  readonly workingCount: number;
  readonly attentionCount: number;
  readonly ripeCount: number;
  readonly failedCount: number;
  readonly limitedCount: number;
  readonly settledCount: number;
  readonly connectedEnvs: number;
  readonly totalEnvs: number;
  readonly worstPressure: "none" | "elevated" | "severe";
}

export interface FarmSceneModel {
  readonly resolvedGranularity: ResolvedFarmGranularity;
  readonly zoom: FarmZoomLevel;
  readonly zoomedProjectTitle: string | null;
  readonly plots: ReadonlyArray<FarmPlotNode>;
  readonly buildings: ReadonlyArray<FarmBuildingNode>;
  readonly telemetry: FarmTelemetrySummary;
}

const STATUS_PRIORITY: Readonly<Record<CropVisualStage, number>> = {
  user_only: 100,
  approval: 95,
  input: 90,
  failed: 80,
  ripe: 70,
  limited: 65,
  working: 55,
  starting: 50,
  queued: 45,
  waiting: 40,
  ready: 20,
  settled: 10,
  empty: 0,
};

export function classifyThreadStage(shell: EnvironmentThreadShell): {
  readonly stage: CropVisualStage;
  readonly rawStatus: ThreadListStatus;
  readonly isUserOnly: boolean;
} {
  const rawStatus = resolveThreadListRowStatus(shell);
  const req = resolveThreadRequest(shell);
  const pendingReq = shell.source.pendingRuntimeRequest;
  const isUserOnly = pendingReq?.userOnly === true || req === "action";

  if (isUserOnly) {
    return { stage: "user_only", rawStatus, isUserOnly: true };
  }
  if (rawStatus === "approval") {
    return { stage: "approval", rawStatus, isUserOnly: false };
  }
  if (rawStatus === "input" || rawStatus === "request") {
    return { stage: "input", rawStatus, isUserOnly: false };
  }
  if (rawStatus === "failed") {
    return { stage: "failed", rawStatus, isUserOnly: false };
  }
  if (rawStatus === "limited") {
    return { stage: "limited", rawStatus, isUserOnly: false };
  }
  if (rawStatus === "ready" && hasUnseenCompletion(shell)) {
    return { stage: "ripe", rawStatus, isUserOnly: false };
  }
  if (rawStatus === "preparing") {
    return { stage: "queued", rawStatus, isUserOnly: false };
  }
  if (rawStatus === "working") {
    const runStatus = shell.runtime?.status;
    if (runStatus === "queued") return { stage: "queued", rawStatus, isUserOnly: false };
    if (runStatus === "starting") return { stage: "starting", rawStatus, isUserOnly: false };
    return { stage: "working", rawStatus, isUserOnly: false };
  }
  if (isThreadSettled(shell)) {
    return { stage: "settled", rawStatus, isUserOnly: false };
  }
  if (rawStatus === "waiting") {
    return { stage: "waiting", rawStatus, isUserOnly: false };
  }
  return { stage: "ready", rawStatus, isUserOnly: false };
}

export function isThreadSettled(shell: EnvironmentThreadShell): boolean {
  if (shell.source.settledOverride === "active") return false;
  if (shell.source.settledOverride === "settled") return true;
  return shell.source.settledAt !== null;
}

export function computeThreadProgress(shell: EnvironmentThreadShell): number | null {
  const goal = shell.source.goal;
  if (goal && goal.tokenBudget && goal.tokensUsed !== undefined && goal.tokenBudget > 0) {
    return Math.max(0.05, Math.min(1, goal.tokensUsed / goal.tokenBudget));
  }
  return null;
}

function resolveZone(
  shell: EnvironmentThreadShell,
  nowIso: string,
): "greenhouse" | "field" | "coldframe" | "barn" {
  if (shell.source.pinnedAt !== undefined && shell.source.pinnedAt !== null) {
    return "greenhouse";
  }
  if (effectiveSnoozed(shell, { now: nowIso })) {
    return "coldframe";
  }
  if (isThreadSettled(shell)) {
    return "barn";
  }
  return "field";
}

function bedKindForThread(
  shell: EnvironmentThreadShell,
  zone: "greenhouse" | "field" | "coldframe" | "barn",
): FarmBedKind {
  if (zone === "greenhouse") return "greenhouse";
  if (zone === "coldframe") return "coldframe";
  if (zone === "barn") return "barn";
  return shell.worktreePath !== null ? "worktree" : "tilled";
}

function worstPressureLevel(
  pressureMap: ReadonlyMap<EnvironmentId, HostPressure>,
): "none" | "elevated" | "severe" {
  let worst: "none" | "elevated" | "severe" = "none";
  for (const pressure of pressureMap.values()) {
    const levels = [pressure.memory, pressure.cpu, pressure.io, pressure.disk];
    for (const lv of levels) {
      if (lv === "severe") return "severe";
      if (lv === "elevated") worst = "elevated";
    }
  }
  return worst;
}

export function buildFarmSceneModel(input: {
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly presentations: ReadonlyMap<EnvironmentId, EnvironmentPresentation>;
  readonly shellStatusByEnv: ReadonlyMap<EnvironmentId, EnvironmentShellStatus>;
  readonly hostPressureByEnv: ReadonlyMap<EnvironmentId, HostPressure>;
  readonly workflowNeedsYouCount: number;
  readonly workflowsEnabled: boolean;
  readonly filterEnvironmentId: EnvironmentId | null;
  readonly granularityPreference: FarmGranularityPreference;
  readonly zoom: FarmZoomLevel;
  readonly nowIso: string;
}): FarmSceneModel {
  const visibleProjects = input.projects.filter(
    (p) =>
      (input.filterEnvironmentId === null || p.environmentId === input.filterEnvironmentId) &&
      p.archivedAt == null,
  );
  const visibleThreads = input.threads.filter(
    (t) =>
      (input.filterEnvironmentId === null || t.environmentId === input.filterEnvironmentId) &&
      t.source.archivedAt === null &&
      t.source.deletedAt === null &&
      t.source.lineage.relationshipToParent !== "subagent",
  );

  // Telemetry across visible scope (100% real T3 metrics)
  let workingCount = 0;
  let attentionCount = input.workflowNeedsYouCount;
  let ripeCount = 0;
  let failedCount = 0;
  let limitedCount = 0;
  let settledCount = 0;
  let prCount = 0;

  for (const t of visibleThreads) {
    const { stage } = classifyThreadStage(t);
    if (stage === "working" || stage === "starting" || stage === "queued") workingCount++;
    if (stage === "approval" || stage === "user_only" || stage === "input") attentionCount++;
    if (stage === "ripe") ripeCount++;
    if (stage === "failed") failedCount++;
    if (stage === "limited") limitedCount++;
    if (isThreadSettled(t)) settledCount++;
    if ((t.pullRequests?.length ?? 0) > 0 || t.source.linkedPullRequest != null) prCount++;
  }

  let connectedEnvs = 0;
  for (const pres of input.presentations.values()) {
    if (pres.connection.phase === "connected") connectedEnvs++;
  }

  const telemetry: FarmTelemetrySummary = {
    totalProjects: visibleProjects.length,
    totalThreads: visibleThreads.length,
    workingCount,
    attentionCount,
    ripeCount,
    failedCount,
    limitedCount,
    settledCount,
    connectedEnvs,
    totalEnvs: input.presentations.size,
    worstPressure: worstPressureLevel(input.hostPressureByEnv),
  };

  // Auto-granularity rule: >=4 active projects -> Project Plots; <=3 projects & >=6 active threads -> Thread Plots
  const activeThreads = visibleThreads.filter((t) => !isThreadSettled(t));
  let resolvedGranularity: ResolvedFarmGranularity;
  if (input.granularityPreference !== "auto") {
    resolvedGranularity = input.granularityPreference;
  } else if (visibleProjects.length >= 4) {
    resolvedGranularity = "projects";
  } else if (activeThreads.length >= 6 || visibleProjects.length <= 1) {
    resolvedGranularity = "threads";
  } else {
    resolvedGranularity = "projects";
  }

  const plots: Array<FarmPlotNode> = [];
  let zoomedProjectTitle: string | null = null;

  if (input.zoom.level === "plot") {
    const zEnv = input.zoom.environmentId;
    const zProj = input.zoom.projectId;
    const proj = visibleProjects.find((p) => p.environmentId === zEnv && p.id === zProj);
    zoomedProjectTitle = proj?.title ?? "项目地块";
    const projThreads = visibleThreads.filter(
      (t) => t.environmentId === zEnv && t.projectId === zProj,
    );
    const zoneOrder: Record<FarmPlotNode["zone"], number> = {
      greenhouse: 0,
      field: 1,
      coldframe: 2,
      barn: 3,
    };
    const sorted = [...projThreads].sort((a, b) => {
      const za = resolveZone(a, input.nowIso);
      const zb = resolveZone(b, input.nowIso);
      if (zoneOrder[za] !== zoneOrder[zb]) return zoneOrder[za] - zoneOrder[zb];
      const sa = classifyThreadStage(a).stage;
      const sb = classifyThreadStage(b).stage;
      return STATUS_PRIORITY[sb] - STATUS_PRIORITY[sa];
    });
    const cols = Math.max(2, Math.min(6, Math.ceil(Math.sqrt(sorted.length + 1))));
    sorted.forEach((t, idx) => {
      const zone = resolveZone(t, input.nowIso);
      const { stage, rawStatus, isUserOnly } = classifyThreadStage(t);
      const snoozed = zone === "coldframe";
      const settled = zone === "barn";
      plots.push({
        key: `thread:${t.environmentId}:${t.id}`,
        kind: "thread",
        environmentId: t.environmentId,
        projectId: t.projectId,
        threadId: t.id,
        title: t.title || "未命名任务",
        subtitle: t.branch ?? (t.worktreePath ? "独立 Worktree" : "项目根目录"),
        bedKind: bedKindForThread(t, zone),
        stage,
        rawStatus,
        variety: varietyForId(t.id),
        threadCount: 1,
        activeCount: stage === "working" || stage === "starting" || stage === "queued" ? 1 : 0,
        attentionCount: stage === "approval" || stage === "user_only" || stage === "input" ? 1 : 0,
        subagentCount: t.source.runningSubagentCount ?? 0,
        progressRatio: computeThreadProgress(t),
        branch: t.branch,
        isWorktree: t.worktreePath !== null,
        isPinned: zone === "greenhouse",
        isSnoozed: snoozed,
        isSettled: settled,
        hasActiveRun: stage === "working" || stage === "starting" || stage === "queued",
        isUserOnlyRequest: isUserOnly,
        hasPr: (t.pullRequests?.length ?? 0) > 0 || t.source.linkedPullRequest != null,
        hasProposedPlan: t.source.hasActionableProposedPlan,
        usageLimitResetAt: t.source.usageLimitResetAt ?? null,
        zone,
        gridCol: idx % cols,
        gridRow: Math.floor(idx / cols),
      });
    });
    const addIdx = sorted.length;
    plots.push({
      key: `new-thread:${zEnv}:${zProj}`,
      kind: "new-action",
      environmentId: zEnv,
      projectId: zProj,
      threadId: null,
      title: "在此项目播种新任务",
      subtitle: zoomedProjectTitle ?? "",
      bedKind: "empty",
      stage: "empty",
      rawStatus: "empty",
      variety: "tomato",
      threadCount: 0,
      activeCount: 0,
      attentionCount: 0,
      subagentCount: 0,
      progressRatio: null,
      branch: null,
      isWorktree: false,
      isPinned: false,
      isSnoozed: false,
      isSettled: false,
      hasActiveRun: false,
      isUserOnlyRequest: false,
      hasPr: false,
      hasProposedPlan: false,
      usageLimitResetAt: null,
      zone: "field",
      gridCol: addIdx % cols,
      gridRow: Math.floor(addIdx / cols),
    });
  } else if (resolvedGranularity === "projects") {
    // L1 Manor: 1 Plot = 1 Project (scales smoothly to 30+ projects)
    const threadsByProject = new Map<string, Array<EnvironmentThreadShell>>();
    for (const t of visibleThreads) {
      const k = `${t.environmentId}:${t.projectId}`;
      const arr = threadsByProject.get(k);
      if (arr) arr.push(t);
      else threadsByProject.set(k, [t]);
    }

    const projectNodes = visibleProjects.map((p) => {
      const k = `${p.environmentId}:${p.id}`;
      const list = threadsByProject.get(k) ?? [];
      let topStage: CropVisualStage = "empty";
      let topRaw: ThreadListStatus | "empty" = "empty";
      let topThread: EnvironmentThreadShell | null = null;
      let projActive = 0;
      let projAttention = 0;
      let projSubagents = 0;
      let hasWorktree = false;
      let hasPr = false;
      let hasPlan = false;
      let isUserOnly = false;
      let resetAt: string | null = null;

      for (const t of list) {
        const { stage, rawStatus, isUserOnly: uo } = classifyThreadStage(t);
        if (stage === "working" || stage === "starting" || stage === "queued") projActive++;
        if (stage === "approval" || stage === "user_only" || stage === "input") projAttention++;
        projSubagents += t.source.runningSubagentCount ?? 0;
        if (t.worktreePath !== null) hasWorktree = true;
        if ((t.pullRequests?.length ?? 0) > 0 || t.source.linkedPullRequest != null) hasPr = true;
        if (t.source.hasActionableProposedPlan) hasPlan = true;
        if (uo) isUserOnly = true;
        if (t.source.usageLimitResetAt && !resetAt) resetAt = t.source.usageLimitResetAt;

        if (STATUS_PRIORITY[stage] > STATUS_PRIORITY[topStage] || topThread === null) {
          topStage = stage;
          topRaw = rawStatus;
          topThread = t;
        }
      }

      const isPinned = p.pinnedAt != null;
      const allSettled = list.length > 0 && list.every((t) => isThreadSettled(t));
      const zone: FarmPlotNode["zone"] = isPinned ? "greenhouse" : allSettled ? "barn" : "field";
      const bedKind: FarmBedKind =
        list.length === 0
          ? "empty"
          : isPinned
            ? "greenhouse"
            : allSettled
              ? "barn"
              : hasWorktree
                ? "worktree"
                : "tilled";

      return {
        key: `project:${k}`,
        kind: "project" as const,
        environmentId: p.environmentId,
        projectId: p.id,
        threadId: topThread?.id ?? null,
        title: p.title,
        subtitle:
          list.length === 0
            ? "空地 · 点击播种"
            : `${list.length} 株任务${projAttention > 0 ? ` · ${projAttention} 待处理` : projActive > 0 ? ` · ${projActive} 生长中` : ""}`,
        bedKind,
        stage: list.length === 0 ? "empty" : topStage,
        rawStatus: list.length === 0 ? "empty" : topRaw,
        variety: varietyForId(p.id),
        threadCount: list.length,
        activeCount: projActive,
        attentionCount: projAttention,
        subagentCount: projSubagents,
        progressRatio: topThread ? computeThreadProgress(topThread) : null,
        branch: topThread?.branch ?? null,
        isWorktree: hasWorktree,
        isPinned,
        isSnoozed: false,
        isSettled: allSettled,
        hasActiveRun: projActive > 0,
        isUserOnlyRequest: isUserOnly,
        hasPr,
        hasProposedPlan: hasPlan,
        usageLimitResetAt: resetAt,
        zone,
        gridCol: 0,
        gridRow: 0,
      };
    });

    projectNodes.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (STATUS_PRIORITY[b.stage] !== STATUS_PRIORITY[a.stage]) {
        return STATUS_PRIORITY[b.stage] - STATUS_PRIORITY[a.stage];
      }
      return b.threadCount - a.threadCount;
    });

    const cols = Math.max(2, Math.min(6, Math.ceil(Math.sqrt(projectNodes.length + 1))));
    projectNodes.forEach((node, idx) => {
      plots.push({
        ...node,
        gridCol: idx % cols,
        gridRow: Math.floor(idx / cols),
      });
    });

    const addIdx = projectNodes.length;
    const primaryEnvId =
      input.filterEnvironmentId ??
      visibleProjects[0]?.environmentId ??
      [...input.presentations.keys()][0] ??
      null;
    plots.push({
      key: "new-project-or-task",
      kind: "new-action",
      environmentId: primaryEnvId,
      projectId: null,
      threadId: null,
      title: "开垦新地块 / 播种任务",
      subtitle: "选择文件夹或免 Git 临时田",
      bedKind: "empty",
      stage: "empty",
      rawStatus: "empty",
      variety: "sunflower",
      threadCount: 0,
      activeCount: 0,
      attentionCount: 0,
      subagentCount: 0,
      progressRatio: null,
      branch: null,
      isWorktree: false,
      isPinned: false,
      isSnoozed: false,
      isSettled: false,
      hasActiveRun: false,
      isUserOnlyRequest: false,
      hasPr: false,
      hasProposedPlan: false,
      usageLimitResetAt: null,
      zone: "field",
      gridCol: addIdx % cols,
      gridRow: Math.floor(addIdx / cols),
    });
  } else {
    // L1 Manor in Threads granularity: 1 Plot = 1 Thread
    const projectTitleByKey = new Map(
      visibleProjects.map((p) => [`${p.environmentId}:${p.id}`, p.title]),
    );
    const sorted = [...visibleThreads].sort((a, b) => {
      const za = resolveZone(a, input.nowIso);
      const zb = resolveZone(b, input.nowIso);
      const rank: Record<FarmPlotNode["zone"], number> = {
        greenhouse: 0,
        field: 1,
        coldframe: 2,
        barn: 3,
      };
      if (rank[za] !== rank[zb]) return rank[za] - rank[zb];
      return (
        STATUS_PRIORITY[classifyThreadStage(b).stage] -
        STATUS_PRIORITY[classifyThreadStage(a).stage]
      );
    });
    const cols = Math.max(2, Math.min(6, Math.ceil(Math.sqrt(sorted.length + 1))));
    sorted.forEach((t, idx) => {
      const zone = resolveZone(t, input.nowIso);
      const { stage, rawStatus, isUserOnly } = classifyThreadStage(t);
      const pTitle = projectTitleByKey.get(`${t.environmentId}:${t.projectId}`) ?? "";
      plots.push({
        key: `thread:${t.environmentId}:${t.id}`,
        kind: "thread",
        environmentId: t.environmentId,
        projectId: t.projectId,
        threadId: t.id,
        title: t.title || "未命名任务",
        subtitle: [pTitle, t.branch].filter(Boolean).join(" · ") || "项目根目录",
        bedKind: bedKindForThread(t, zone),
        stage,
        rawStatus,
        variety: varietyForId(t.id),
        threadCount: 1,
        activeCount: stage === "working" || stage === "starting" || stage === "queued" ? 1 : 0,
        attentionCount: stage === "approval" || stage === "user_only" || stage === "input" ? 1 : 0,
        subagentCount: t.source.runningSubagentCount ?? 0,
        progressRatio: computeThreadProgress(t),
        branch: t.branch,
        isWorktree: t.worktreePath !== null,
        isPinned: zone === "greenhouse",
        isSnoozed: zone === "coldframe",
        isSettled: zone === "barn",
        hasActiveRun: stage === "working" || stage === "starting" || stage === "queued",
        isUserOnlyRequest: isUserOnly,
        hasPr: (t.pullRequests?.length ?? 0) > 0 || t.source.linkedPullRequest != null,
        hasProposedPlan: t.source.hasActionableProposedPlan,
        usageLimitResetAt: t.source.usageLimitResetAt ?? null,
        zone,
        gridCol: idx % cols,
        gridRow: Math.floor(idx / cols),
      });
    });
    const addIdx = sorted.length;
    const defaultProj = visibleProjects[0] ?? null;
    plots.push({
      key: "new-thread-root",
      kind: "new-action",
      environmentId:
        defaultProj?.environmentId ??
        input.filterEnvironmentId ??
        [...input.presentations.keys()][0] ??
        null,
      projectId: defaultProj?.id ?? null,
      threadId: null,
      title: "播种新任务",
      subtitle: defaultProj ? defaultProj.title : "临时实验田",
      bedKind: "empty",
      stage: "empty",
      rawStatus: "empty",
      variety: "tomato",
      threadCount: 0,
      activeCount: 0,
      attentionCount: 0,
      subagentCount: 0,
      progressRatio: null,
      branch: null,
      isWorktree: false,
      isPinned: false,
      isSnoozed: false,
      isSettled: false,
      hasActiveRun: false,
      isUserOnlyRequest: false,
      hasPr: false,
      hasProposedPlan: false,
      usageLimitResetAt: null,
      zone: "field",
      gridCol: addIdx % cols,
      gridRow: Math.floor(addIdx / cols),
    });
  }

  // Functional Manor Buildings — 100% capability-gated, ZERO fake decor
  const hasDisconnectedEnv = [...input.presentations.values()].some(
    (p) => p.connection.phase !== "connected" && p.serverConfig?.environment.alwaysOn !== false,
  );
  const buildings: Array<FarmBuildingNode> = [
    {
      id: "post-office",
      label: "邮局 · PR & Issues",
      badgeCount: prCount,
      statusTone: prCount > 0 ? "ok" : "muted",
      visible: visibleProjects.length > 0,
      active: prCount > 0,
    },
    {
      id: "watermill",
      label: "水车 · Workflows & 定时",
      badgeCount: input.workflowNeedsYouCount,
      statusTone: input.workflowNeedsYouCount > 0 ? "warn" : "ok",
      visible: input.workflowsEnabled || input.workflowNeedsYouCount > 0,
      active: input.workflowsEnabled,
    },
    {
      id: "pier",
      label: "渡口 · 多机连接",
      badgeCount: input.presentations.size,
      statusTone: hasDisconnectedEnv ? "warn" : connectedEnvs > 0 ? "ok" : "danger",
      visible: true,
      active: connectedEnvs > 0,
    },
    {
      id: "tool-shed",
      label: "农具房 · 全部设置",
      badgeCount: 0,
      statusTone:
        telemetry.worstPressure === "severe"
          ? "danger"
          : telemetry.worstPressure === "elevated"
            ? "warn"
            : "ok",
      visible: true,
      active: telemetry.worstPressure !== "none",
    },
  ];

  // Keep shellStatusByEnv typed cleanly for future per-island sync overlays
  void input.shellStatusByEnv;

  return {
    resolvedGranularity,
    zoom: input.zoom,
    zoomedProjectTitle,
    plots,
    buildings,
    telemetry,
  };
}
