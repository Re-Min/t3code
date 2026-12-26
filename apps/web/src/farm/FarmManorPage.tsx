import { useAtomValue } from "@effect/atom-react";
import {
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useNavigate } from "@tanstack/react-router";
import { T, msg, part, plural, useGT, useMessages } from "gt-react";
import {
  AlertCircleIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  ClockIcon,
  FolderPlusIcon,
  MapIcon,
  Maximize2Icon,
  MinusIcon,
  PlusIcon,
  RotateCwIcon,
  SearchIcon,
  SmartphoneIcon,
  SproutIcon,
  Undo2Icon,
  ZoomInIcon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { isCommandPaletteOpen, openCommandPalette } from "~/commandPaletteBus";
import {
  ConnectionStatusDot,
  connectionPhaseDotClassName,
  connectionPhasePingClassName,
} from "~/components/ConnectionStatusDot";
import { useSnoozeWakeClock } from "~/components/Sidebar.logic";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { SidebarInset } from "~/components/ui/sidebar";
import { useWorkflowEnvironmentIds } from "~/components/workflows/useWorkflowEnvironmentIds";
import { useUnsentDraftKeys } from "~/composerDraftStore";
import {
  threadUndoLabel,
  undoLatestThreadAction,
  useThreadUndoNotice,
} from "~/hooks/showThreadUndoNotice";
import { useBroadcastModeEnabled } from "~/hooks/useBroadcastMode";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useNowMinute } from "~/hooks/useNowMinute";
import { useStableCallback } from "~/hooks/useStableCallback";
import { setTheme } from "~/hooks/useTheme";
import { useThreadActionMenu } from "~/hooks/useThreadActionMenu";
import { cn } from "~/lib/utils";
import { useDelegatedUnderParent, useProjects, useVisibleThreadShells } from "~/state/entities";
import { useEnvironments, usePullRequestsSupported } from "~/state/environments";
import { hasMcpFailuresAtom } from "~/state/presentation";
import { primaryServerKeybindingsAtom } from "~/state/server";
import { buildThreadRouteParams } from "~/threadRoutes";
import { useThreadSelectionStore } from "~/threadSelectionStore";
import { useUiStateStore } from "~/uiStateStore";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "~/workspaceTitlebar";
import { FarmBatchActionBar } from "./FarmBatchActionBar";
import { FarmBuildingPopover } from "./FarmBuildingPopover";
import { useFarmBuildingTelemetry } from "./farmBuildingTelemetry";
import { FarmCanvas25D, type FarmCameraHandle, type FarmCameraSnapshot } from "./FarmCanvas25D";
import {
  useFarmLocalServerCountsByThreadKey,
  useFarmRunningTerminalCountsByThreadKey,
} from "./farmLiveTelemetry";
import { FarmMinimap } from "./FarmMinimap";
import { FarmPlotInspector } from "./FarmPlotInspector";
import {
  projectFarmManor,
  type FarmGranularity,
  type FarmManorProjection,
  type FarmPlotItem,
  type FarmThreadPlot,
} from "./farmProjection";
import type { FarmBuildingId } from "./farmSceneMeta";
import { detectFarmTransitions, type FarmTransitionEffect } from "./farmTransitions";

const UNDO_SUMMARY = {
  Settled: ({ count }: { count: number }) =>
    msg`${plural({ count }, { "=1": "Settled 1 thread", other: part`Settled ${{ count }} threads` })}`,
  Snoozed: ({ count }: { count: number }) =>
    msg`${plural({ count }, { "=1": "Snoozed 1 thread", other: part`Snoozed ${{ count }} threads` })}`,
  Unpinned: ({ count }: { count: number }) =>
    msg`${plural({ count }, { "=1": "Unpinned 1 thread", other: part`Unpinned ${{ count }} threads` })}`,
  Archived: ({ count }: { count: number }) =>
    msg`${plural({ count }, { "=1": "Archived 1 thread", other: part`Archived ${{ count }} threads` })}`,
  Discarded: ({ count }: { count: number }) =>
    msg`${plural({ count }, { "=1": "Discarded 1 draft", other: part`Discarded ${{ count }} drafts` })}`,
};

const MOBILE_PORTRAIT_QUERY = "(max-width: 639px) and (orientation: portrait)";

function subscribeMobilePortrait(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(MOBILE_PORTRAIT_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getMobilePortraitSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(MOBILE_PORTRAIT_QUERY).matches;
}

function parseUtcMinuteIso(iso: string): number {
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/.test(iso) ? iso : `${iso}Z`;
  return Date.parse(normalized);
}

function FarmUndoBar({ hasInspector }: { readonly hasInspector: boolean }) {
  const notice = useThreadUndoNotice((state) => state.notice);
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const m = useMessages();
  if (!notice) return null;
  return (
    <div
      className={cn(
        "pointer-events-none absolute bottom-3 left-36 z-20 flex justify-center px-2 transition-all",
        hasInspector ? "right-3 lg:right-92" : "right-3",
      )}
    >
      <div className="pointer-events-auto farm-plaque flex items-center gap-2 rounded-md px-2.5 py-1 text-xs text-foreground">
        <span>{m(UNDO_SUMMARY[notice.action]({ count: notice.count }))}</span>
        <Button size="xs" variant="secondary" onClick={undoLatestThreadAction}>
          <Undo2Icon />
          <span>{threadUndoLabel(keybindings, m)}</span>
        </Button>
      </div>
    </div>
  );
}

function FarmContextMenuBridge({
  request,
  onStartRename,
  onHandled,
}: {
  readonly request: {
    readonly threadRef: ScopedThreadRef;
    readonly projectCwd: string | null;
    readonly position: { x: number; y: number };
  } | null;
  readonly onStartRename: (threadRef: ScopedThreadRef) => void;
  readonly onHandled: () => void;
}) {
  const targetRef = request?.threadRef ?? null;
  const menu = useThreadActionMenu({
    threadRef: targetRef,
    projectCwd: request?.projectCwd ?? null,
    onStartRename: targetRef ? () => onStartRename(targetRef) : undefined,
    canShareWithGuest: true,
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- dispatches T3's native context menu once right-clicked threadRef binds to useThreadActionMenu
  useEffect(() => {
    if (!request) return;
    menu.openMenu(request.position);
    onHandled();
  }, [menu, onHandled, request]);

  return null;
}

export function FarmManorPage({ background = false }: { readonly background?: boolean } = {}) {
  const gt = useGT();
  const navigate = useNavigate();
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const unsentDraftKeys = useUnsentDraftKeys();
  const localLastVisitedAtByThreadId = useUiStateStore((s) => s.threadLastVisitedAtById);
  const { environments } = useEnvironments();
  const pullRequestsSupported = usePullRequestsSupported();
  const workflowEnvironmentIds = useWorkflowEnvironmentIds();
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const broadcastMode = useBroadcastModeEnabled();
  const nowMinuteIso = useNowMinute();
  const snoozeWakeClock = useSnoozeWakeClock(threads);
  const handleNewThread = useNewThreadHandler();
  const isMobilePortrait = useSyncExternalStore(
    subscribeMobilePortrait,
    getMobilePortraitSnapshot,
    () => false,
  );
  const selectedThreadKeys = useThreadSelectionStore((s) => s.selectedThreadKeys);
  const toggleThreadSelection = useThreadSelectionStore((s) => s.toggleThread);
  const rangeSelectTo = useThreadSelectionStore((s) => s.rangeSelectTo);
  const clearThreadSelection = useThreadSelectionStore((s) => s.clearSelection);

  const connectedEnvironmentIds = environments
    .filter((env) => env.connection.phase === "connected")
    .map((env) => env.environmentId);
  const localServerCountByThreadKey = useFarmLocalServerCountsByThreadKey(connectedEnvironmentIds);
  const runningTerminalCountByThreadKey =
    useFarmRunningTerminalCountsByThreadKey(connectedEnvironmentIds);

  const [environmentFilter, setEnvironmentFilter] = useState<EnvironmentId | "all">("all");
  const [granularity, setGranularity] = useState<FarmGranularity>("auto");
  const [zoomedProjectKey, setZoomedProjectKey] = useState<string | null>(null);
  const [showSnoozed, setShowSnoozed] = useState(false);
  const [showSettled, setShowSettled] = useState(false);
  const [selectedPlotKey, setSelectedPlotKey] = useState<string | null>(null);
  const [activeBuildingId, setActiveBuildingId] = useState<FarmBuildingId | null>(null);
  const [selectedPreparingStages, setSelectedPreparingStages] = useState<number | null>(null);
  const [hoveredBuildingId, setHoveredBuildingId] = useState<FarmBuildingId | null>(null);
  const [minimapPreference, setMinimapPreference] = useState<boolean | null>(null);
  const [cameraSnapshot, setCameraSnapshot] = useState<FarmCameraSnapshot | null>(null);
  const [transitions, setTransitions] = useState<ReadonlyArray<FarmTransitionEffect>>([]);
  const [renameRequest, setRenameRequest] = useState<{
    readonly threadKey: string;
    readonly token: number;
  } | null>(null);
  const [contextMenuRequest, setContextMenuRequest] = useState<{
    readonly threadRef: ScopedThreadRef;
    readonly projectCwd: string | null;
    readonly position: { x: number; y: number };
  } | null>(null);

  const cameraHandleRef = useRef<FarmCameraHandle | null>(null);
  const attentionCursorRef = useRef<number>(-1);
  const prevProjectionRef = useRef<{
    readonly scopeKey: string;
    readonly projection: FarmManorProjection;
  } | null>(null);

  const nowMs = Math.max(parseUtcMinuteIso(nowMinuteIso), snoozeWakeClock);
  const nowIso = Number.isFinite(nowMs) ? new Date(nowMs).toISOString() : nowMinuteIso;

  const buildingTelemetry = useFarmBuildingTelemetry({
    environments,
    threads,
    workflowEnvironmentIds,
    pullRequestsSupported,
  });

  const projection = projectFarmManor({
    projects,
    threads,
    environments,
    environmentFilter,
    granularity,
    zoomedProjectKey,
    showSnoozed,
    showSettled,
    delegatedUnderParent,
    unsentDraftKeys,
    localLastVisitedAtByThreadId,
    localServerCountByThreadKey,
    runningTerminalCountByThreadKey,
    now: nowIso,
    pullRequestsSupported,
    workflowsEnabled: workflowEnvironmentIds.length > 0,
    hasMcpFailures,
    buildingSignals: buildingTelemetry.signals,
  });

  const transitionScopeKey = `${environmentFilter}|${granularity}|${zoomedProjectKey ?? ""}|${showSnoozed ? 1 : 0}|${showSettled ? 1 : 0}`;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- diffs consecutive projections into short-lived canvas transition VFX bursts without mutating refs during render
  useEffect(() => {
    const previous = prevProjectionRef.current;
    prevProjectionRef.current = { scopeKey: transitionScopeKey, projection };
    if (!previous || previous.scopeKey !== transitionScopeKey) {
      return;
    }
    const effectNowMs = Date.now();
    const emitted = detectFarmTransitions(previous.projection, projection, {
      nowMs: effectNowMs,
      visible: document.visibilityState === "visible",
    });
    if (emitted.length === 0) return;
    setTransitions((current) => [
      ...current.filter((item) => item.startedAtMs + item.durationMs > effectNowMs),
      ...emitted,
    ]);
  }, [projection, transitionScopeKey]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- prunes expired transition VFX bursts once their animations complete
  useEffect(() => {
    if (transitions.length === 0) return;
    let latestEndMs = 0;
    for (const item of transitions) {
      latestEndMs = Math.max(latestEndMs, item.startedAtMs + item.durationMs);
    }
    const delayMs = Math.max(32, latestEndMs - Date.now() + 40);
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setTransitions((current) =>
        current.filter((item) => item.startedAtMs + item.durationMs > now),
      );
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [transitions]);

  const projectWorkspaceRootByKey = new Map<string, string>();
  for (const project of projects) {
    projectWorkspaceRootByKey.set(
      scopedProjectKey({ environmentId: project.environmentId, projectId: project.id }),
      project.workspaceRoot,
    );
  }
  const threadByKey = new Map<string, EnvironmentThreadShell>();
  for (const thread of threads) {
    threadByKey.set(scopedThreadKey(scopeThreadRef(thread.environmentId, thread.id)), thread);
  }
  const selectedBatchThreads: EnvironmentThreadShell[] = [];
  for (const key of selectedThreadKeys) {
    const thread = threadByKey.get(key);
    if (thread) selectedBatchThreads.push(thread);
  }
  const orderedThreadPlotKeys = projection.plots
    .filter((plot): plot is FarmThreadPlot => plot.kind === "thread")
    .map((plot) => plot.key);

  const selectedPlot =
    selectedPlotKey !== null
      ? (projection.plots.find(
          (plot): plot is Exclude<FarmPlotItem, { readonly kind: "empty" }> =>
            plot.key === selectedPlotKey && plot.kind !== "empty",
        ) ?? null)
      : null;

  if (selectedPlotKey !== null && selectedPlot === null) {
    setSelectedPlotKey(null);
  }

  const occupiedPlotCount = projection.plots.filter((plot) => plot.kind !== "empty").length;
  const showMinimap = minimapPreference !== null ? minimapPreference : occupiedPlotCount >= 12;

  const activeWorkCount =
    projection.telemetry.workingCount +
    projection.telemetry.preparingCount +
    projection.telemetry.waitingCount;
  const urgentCount = projection.attentionPlotKeys.length;

  const buildingLabels: Record<FarmBuildingId, string> = {
    watermill: gt`Workflows`,
    pier: gt`Environments`,
    "post-office": gt`Pull Requests`,
    "tool-shed": gt`Settings`,
  };

  const handleJumpToNextAttention = () => {
    const keys = projection.attentionPlotKeys;
    if (keys.length === 0) return;
    const currentIndex = selectedPlotKey !== null ? keys.indexOf(selectedPlotKey) : -1;
    const nextIndex =
      currentIndex >= 0
        ? (currentIndex + 1) % keys.length
        : (attentionCursorRef.current + 1) % keys.length;
    attentionCursorRef.current = nextIndex;
    const targetKey = keys[nextIndex];
    const plot = projection.plots.find((item) => item.key === targetKey);
    if (!plot) return;
    setActiveBuildingId(null);
    setSelectedPlotKey(plot.key);
    cameraHandleRef.current?.panToLogical(plot.anchor.u, plot.anchor.v, 1.85);
  };

  const handleFocusPlotKey = (plotKey: string) => {
    const plot = projection.plots.find((item) => item.key === plotKey && item.kind !== "empty");
    if (!plot) return;
    setActiveBuildingId(null);
    setSelectedPlotKey(plot.key);
    cameraHandleRef.current?.panToLogical(plot.anchor.u, plot.anchor.v, 1.85);
  };

  const handleJumpToNextAttentionStable = useStableCallback(handleJumpToNextAttention);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- adopts Manor theme before first paint on clean sessions and marks /farm plaque typography active
  useLayoutEffect(() => {
    document.documentElement.dataset.farmManor = "true";
    try {
      if (!background && window.localStorage.getItem("t3code:theme") === null) {
        setTheme("manor");
      }
    } catch {}
    return () => {
      delete document.documentElement.dataset.farmManor;
    };
  }, [background]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- opportunistically requests landscape orientation lock on mobile touch devices where supported (PWA/fullscreen)
  useEffect(() => {
    if (background || !isMobilePortrait) return;
    const orientation = window.screen?.orientation as
      | (ScreenOrientation & { lock?: (mode: string) => Promise<void> })
      | undefined;
    if (typeof orientation?.lock === "function") {
      void orientation.lock("landscape").catch(() => {});
    }
  }, [background, isMobilePortrait]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- binds Escape, F (fit), and N (next attention) keyboard shortcuts while manor page is foreground
  useEffect(() => {
    if (background || isMobilePortrait) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (
        isCommandPaletteOpen() ||
        document.querySelector(
          '[role="alertdialog"], [role="dialog"], [role="menu"], [data-context-menu="true"]',
        ) !== null
      ) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") {
        if (selectedThreadKeys.size > 0 || useThreadSelectionStore.getState().hasSelection()) {
          clearThreadSelection();
        } else if (activeBuildingId !== null) {
          setActiveBuildingId(null);
        } else if (selectedPlotKey !== null) {
          setSelectedPlotKey(null);
        } else if (zoomedProjectKey !== null) {
          setZoomedProjectKey(null);
          cameraHandleRef.current?.fitAll();
        }
      } else if (event.key === "f" || event.key === "F") {
        cameraHandleRef.current?.fitAll();
      } else if (event.key === "n" || event.key === "N") {
        handleJumpToNextAttentionStable();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeBuildingId,
    background,
    clearThreadSelection,
    handleJumpToNextAttentionStable,
    isMobilePortrait,
    selectedPlotKey,
    selectedThreadKeys.size,
    zoomedProjectKey,
  ]);

  const openThreadRef = (ref: ScopedThreadRef) => {
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(ref),
    });
  };

  const handlePlantNew = () => {
    if (projection.zoomedProject) {
      void handleNewThread(
        scopeProjectRef(projection.zoomedProject.environmentId, projection.zoomedProject.id),
      );
      return;
    }
    if (projects.length === 0) {
      openCommandPalette({ open: "add-project" });
      return;
    }
    openCommandPalette({ open: "new-thread-in" });
  };

  const handleSelectPlot = (
    plot: FarmPlotItem | null,
    modifiers?: {
      readonly metaKey: boolean;
      readonly ctrlKey: boolean;
      readonly shiftKey: boolean;
    },
  ) => {
    const isToggle = Boolean(modifiers?.metaKey || modifiers?.ctrlKey);
    const isRange = Boolean(modifiers?.shiftKey);
    if (!plot || plot.kind === "empty") {
      if (!isToggle && !isRange) {
        clearThreadSelection();
        setSelectedPlotKey(null);
        setActiveBuildingId(null);
      }
      return;
    }
    setActiveBuildingId(null);
    const anchorKey = selectedPlot?.kind === "thread" ? selectedPlot.key : null;
    if (plot.kind === "thread" && isToggle) {
      toggleThreadSelection(plot.key, anchorKey);
      const nextSelected = useThreadSelectionStore.getState().selectedThreadKeys;
      if (nextSelected.has(plot.key)) {
        setSelectedPlotKey(plot.key);
      } else {
        const remaining = [...nextSelected].at(-1) ?? null;
        setSelectedPlotKey(remaining);
      }
      return;
    }
    if (plot.kind === "thread" && isRange) {
      rangeSelectTo(plot.key, orderedThreadPlotKeys, anchorKey);
      setSelectedPlotKey(plot.key);
      return;
    }
    clearThreadSelection();
    setSelectedPlotKey(plot.key);
  };

  const handleActivatePlot = (plot: FarmPlotItem) => {
    if (plot.kind === "empty") {
      handlePlantNew();
      return;
    }
    if (plot.kind === "thread") {
      openThreadRef(scopeThreadRef(plot.environmentId, plot.threadId));
      return;
    }
    setZoomedProjectKey(plot.key);
    setSelectedPlotKey(null);
    cameraHandleRef.current?.fitAll();
  };

  const handleContextMenuPlot = (plot: FarmPlotItem, position: { x: number; y: number }) => {
    if (plot.kind !== "thread") return;
    const workspaceRoot =
      projectWorkspaceRootByKey.get(
        scopedProjectKey({ environmentId: plot.environmentId, projectId: plot.projectId }),
      ) ?? null;
    setContextMenuRequest({
      threadRef: scopeThreadRef(plot.environmentId, plot.threadId),
      projectCwd: plot.worktreePath ?? workspaceRoot,
      position,
    });
  };

  const handleStartRenameFromContextMenu = (threadRef: ScopedThreadRef) => {
    const key = scopedThreadKey(threadRef);
    setActiveBuildingId(null);
    setSelectedPlotKey(key);
    setRenameRequest({ threadKey: key, token: Date.now() });
  };

  const handleSelectBuilding = (buildingId: FarmBuildingId) => {
    setSelectedPlotKey(null);
    setActiveBuildingId((current) => (current === buildingId ? null : buildingId));
  };

  return (
    <SidebarInset className="relative h-dvh overflow-hidden" inert={background || undefined}>
      {!background ? (
        <FarmContextMenuBridge
          request={contextMenuRequest}
          onStartRename={handleStartRenameFromContextMenu}
          onHandled={() => setContextMenuRequest(null)}
        />
      ) : null}

      <FarmCanvas25D
        plots={projection.plots}
        buildings={projection.buildings}
        helpers={projection.helpers}
        activeWorkCount={activeWorkCount}
        watermillActivity={
          activeWorkCount + buildingTelemetry.signals.watermill.activeAutomationCount
        }
        lighthouseTone={buildingTelemetry.signals.pier.lighthouseTone}
        chimneyTone={buildingTelemetry.signals.toolShed.chimneyTone}
        selectedPlotKey={background ? null : (selectedPlot?.key ?? null)}
        activeBuildingId={background ? null : activeBuildingId}
        {...(background ? {} : { multiSelectedKeys: selectedThreadKeys, transitions })}
        selectedPreparingStages={selectedPreparingStages}
        hoveredBuildingId={background ? null : hoveredBuildingId}
        buildingLabels={buildingLabels}
        emptyPlotLabel={gt`New task`}
        broadcastMode={broadcastMode}
        paused={background || isMobilePortrait}
        nowIso={nowIso}
        cameraHandleRef={cameraHandleRef}
        onSelectPlot={handleSelectPlot}
        onActivatePlot={handleActivatePlot}
        onContextMenuPlot={handleContextMenuPlot}
        onSelectBuilding={handleSelectBuilding}
        onHoverBuilding={setHoveredBuildingId}
        onCameraChange={setCameraSnapshot}
      />

      {/* Landscape-only guard on narrow portrait phones */}
      {!background && isMobilePortrait ? (
        <div
          data-farm-landscape-gate=""
          className="absolute inset-0 z-40 flex items-center justify-center bg-background/75 p-6 backdrop-blur-md"
        >
          <div className="farm-ledger flex max-w-xs flex-col items-center gap-3 rounded-lg p-5 text-center">
            <div className="flex items-center gap-1.5 text-primary">
              <SmartphoneIcon className="size-7 -rotate-90" />
              <RotateCwIcon className="size-4 text-muted-foreground" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-foreground">
                <T>Rotate to landscape</T>
              </h2>
              <p className="text-xs text-muted-foreground">
                <T>
                  Farm Manor is designed for landscape mode on phones. Rotate your device
                  horizontally to view the full courtyard.
                </T>
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={() => void navigate({ to: "/" })}>
              <ArrowLeftIcon />
              <span>
                <T>Back to threads</T>
              </span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Top sculpted stone-and-parchment Manor HUD plaques + Row-2 batch toolbar */}
      <header
        className={cn(
          "pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-col gap-2",
          COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS,
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="pointer-events-auto farm-plaque flex flex-wrap items-center gap-1 rounded-md px-1.5 py-1">
            {projection.zoomedProject ? (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => {
                  setZoomedProjectKey(null);
                  setSelectedPlotKey(null);
                  cameraHandleRef.current?.fitAll();
                }}
              >
                <ArrowLeftIcon />
                <span>{projection.zoomedProject.title}</span>
              </Button>
            ) : (
              <div className="flex items-center gap-1.5 px-2 text-xs font-semibold tracking-tight text-foreground">
                <SproutIcon className="size-3.5 text-success" />
                <span>
                  <T>Manor</T>
                </span>
              </div>
            )}

            {!projection.zoomedProject ? (
              <div className="flex items-center gap-0.5 border-l border-border/70 pl-1.5">
                {(["auto", "projects", "threads"] as const).map((mode) => (
                  <Button
                    key={mode}
                    size="xs"
                    variant={granularity === mode ? "secondary" : "ghost"}
                    aria-pressed={granularity === mode}
                    onClick={() => {
                      setGranularity(mode);
                      setSelectedPlotKey(null);
                    }}
                  >
                    {mode === "auto" ? (
                      <T>Auto</T>
                    ) : mode === "projects" ? (
                      <T>Projects</T>
                    ) : (
                      <T>Threads</T>
                    )}
                  </Button>
                ))}
              </div>
            ) : null}

            {environments.length > 1 ? (
              <div className="flex items-center gap-0.5 border-l border-border/70 pl-1.5">
                <Button
                  size="xs"
                  variant={environmentFilter === "all" ? "secondary" : "ghost"}
                  aria-pressed={environmentFilter === "all"}
                  onClick={() => setEnvironmentFilter("all")}
                >
                  <T>All</T>
                </Button>
                {environments.map((env) => (
                  <Button
                    key={env.environmentId}
                    size="xs"
                    variant={environmentFilter === env.environmentId ? "secondary" : "ghost"}
                    aria-pressed={environmentFilter === env.environmentId}
                    onClick={() => setEnvironmentFilter(env.environmentId)}
                  >
                    <ConnectionStatusDot
                      dotClassName={connectionPhaseDotClassName(env.connection.phase)}
                      pingClassName={connectionPhasePingClassName(env.connection.phase)}
                    />
                    <span className="max-w-24 truncate">{env.label}</span>
                  </Button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="pointer-events-auto farm-plaque flex flex-wrap items-center gap-1 rounded-md px-1.5 py-1">
            {urgentCount > 0 ? (
              <SharedTooltipTrigger
                render={
                  <Button size="xs" variant="warning-outline" onClick={handleJumpToNextAttention}>
                    <AlertCircleIcon />
                    <span>
                      {urgentCount} <T>needs you</T>
                    </span>
                  </Button>
                }
                label={gt`Jump to next plot needing you (N)`}
                side="bottom"
              />
            ) : null}

            {activeWorkCount > 0 ? (
              <Badge size="default" variant="info">
                {activeWorkCount} <T>working</T>
              </Badge>
            ) : null}

            {projection.telemetry.ripeUnseenCount > 0 ? (
              <Badge size="default" variant="success">
                {projection.telemetry.ripeUnseenCount} <T>ready</T>
              </Badge>
            ) : null}

            <SharedTooltipTrigger
              render={
                <Button
                  size="xs"
                  variant={showSnoozed ? "secondary" : "ghost"}
                  aria-label={showSnoozed ? gt`Hide snoozed threads` : gt`Show snoozed threads`}
                  aria-pressed={showSnoozed}
                  onClick={() => setShowSnoozed((prev) => !prev)}
                >
                  <ClockIcon />
                  <span>{projection.telemetry.snoozedCount}</span>
                </Button>
              }
              label={showSnoozed ? gt`Hide snoozed threads` : gt`Show snoozed threads`}
              side="bottom"
            />

            <SharedTooltipTrigger
              render={
                <Button
                  size="xs"
                  variant={showSettled ? "secondary" : "ghost"}
                  aria-label={showSettled ? gt`Hide settled threads` : gt`Show settled threads`}
                  aria-pressed={showSettled}
                  onClick={() => setShowSettled((prev) => !prev)}
                >
                  <ArchiveIcon />
                  <span>{projection.telemetry.settledCount}</span>
                </Button>
              }
              label={showSettled ? gt`Hide settled threads` : gt`Show settled threads`}
              side="bottom"
            />

            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={gt`Search threads and commands`}
                  onClick={() => openCommandPalette()}
                >
                  <SearchIcon />
                </Button>
              }
              label={gt`Search`}
              side="bottom"
            />

            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={gt`Add project`}
                  onClick={() => openCommandPalette({ open: "add-project" })}
                >
                  <FolderPlusIcon />
                </Button>
              }
              label={gt`Add project`}
              side="bottom"
            />

            <Button size="xs" variant="default" onClick={handlePlantNew}>
              <PlusIcon />
              <span>
                <T>New thread</T>
              </span>
            </Button>
          </div>
        </div>

        {!background && !isMobilePortrait ? (
          <FarmBatchActionBar
            selectedThreads={selectedBatchThreads}
            nowIso={nowIso}
            onClear={clearThreadSelection}
          />
        ) : null}
      </header>

      {/* Bottom-center 5-second undo plaque aligned clear of camera strip & inspector */}
      {!background && !isMobilePortrait ? (
        <FarmUndoBar hasInspector={selectedPlot !== null || activeBuildingId !== null} />
      ) : null}

      {/* Bottom-left stone-framed minimap and compact camera strip (buildings live in-world) */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex flex-col items-start gap-2">
        {showMinimap ? (
          <div className="pointer-events-auto">
            <FarmMinimap
              plots={projection.plots}
              buildings={projection.buildings}
              selectedPlotKey={selectedPlot?.key ?? null}
              camera={cameraSnapshot}
              onPanTo={(u, v) => cameraHandleRef.current?.panToLogical(u, v)}
            />
          </div>
        ) : null}

        <div className="pointer-events-auto farm-plaque flex items-center gap-0.5 rounded-md p-1">
          <SharedTooltipTrigger
            render={
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={gt`Fit entire manor`}
                onClick={() => cameraHandleRef.current?.fitAll()}
              >
                <Maximize2Icon />
              </Button>
            }
            label={gt`Fit view (F)`}
          />
          <SharedTooltipTrigger
            render={
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={gt`Zoom in`}
                onClick={() => cameraHandleRef.current?.zoomBy(1.25)}
              >
                <ZoomInIcon />
              </Button>
            }
            label={gt`Zoom in`}
          />
          <SharedTooltipTrigger
            render={
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={gt`Zoom out`}
                onClick={() => cameraHandleRef.current?.zoomBy(0.8)}
              >
                <MinusIcon />
              </Button>
            }
            label={gt`Zoom out`}
          />
          {occupiedPlotCount >= 4 || showMinimap ? (
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant={showMinimap ? "secondary" : "ghost"}
                  aria-label={gt`Toggle minimap`}
                  aria-pressed={showMinimap}
                  onClick={() => setMinimapPreference(!showMinimap)}
                >
                  <MapIcon />
                </Button>
              }
              label={showMinimap ? gt`Hide minimap` : gt`Show minimap`}
            />
          ) : null}
        </div>
      </div>

      {/* Bottom-right Plan A Manor Building Popover or Botanical Field Ledger Plot Inspector */}
      {!background && !isMobilePortrait && activeBuildingId !== null ? (
        <aside
          data-farm-building-popover={activeBuildingId}
          className="farm-ledger farm-drawer absolute right-3 bottom-3 z-20 flex w-76 max-w-sm flex-col gap-2.5 rounded-lg p-3.5 sm:w-88"
        >
          <FarmBuildingPopover
            key={activeBuildingId}
            buildingId={activeBuildingId}
            signals={buildingTelemetry.signals}
            environments={environments}
            environmentFilter={environmentFilter}
            threads={threads}
            workflowSnapshotsByEnv={buildingTelemetry.workflowSnapshotsByEnv}
            scheduledTasksByEnv={buildingTelemetry.scheduledTasksByEnv}
            hostPressureByEnv={buildingTelemetry.hostPressureByEnv}
            providersByEnv={buildingTelemetry.providersByEnv}
            mcpFailures={buildingTelemetry.mcpFailures}
            desktopUpdate={buildingTelemetry.desktopUpdate}
            providerUpdateCandidates={buildingTelemetry.providerUpdateCandidates}
            portForwards={buildingTelemetry.portForwards}
            pullRequestsSupported={pullRequestsSupported}
            broadcastMode={broadcastMode}
            nowIso={nowIso}
            onClose={() => setActiveBuildingId(null)}
            onOpenThread={openThreadRef}
            onFocusPlotKey={handleFocusPlotKey}
            onSetEnvironmentFilter={setEnvironmentFilter}
          />
        </aside>
      ) : !background && !isMobilePortrait && selectedPlot ? (
        <aside className="farm-ledger farm-drawer absolute right-3 bottom-3 z-20 flex w-72 max-w-sm flex-col gap-2.5 rounded-lg p-3.5 sm:w-84">
          <FarmPlotInspector
            plot={selectedPlot}
            nowIso={nowIso}
            renameRequestToken={
              renameRequest?.threadKey === selectedPlot.key ? renameRequest.token : null
            }
            onClose={() => setSelectedPlotKey(null)}
            onOpenThread={openThreadRef}
            onZoomProject={(projectKey) => {
              setZoomedProjectKey(projectKey);
              setSelectedPlotKey(null);
              cameraHandleRef.current?.fitAll();
            }}
            onNewThreadInProject={(projectPlot) => {
              void handleNewThread(
                scopeProjectRef(projectPlot.environmentId, projectPlot.projectId),
              );
            }}
            onPreparingStagesChange={setSelectedPreparingStages}
          />
        </aside>
      ) : null}
    </SidebarInset>
  );
}
