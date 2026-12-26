import { useAtomValue } from "@effect/atom-react";
import {
  scopedProjectKey,
  scopedThreadKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  deriveLogicalProjectKeyFromSettings,
  derivePhysicalProjectKey,
  selectProjectGroupingSettings,
} from "@t3tools/client-runtime/state/project-grouping";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { assistantCitationsToPlainText } from "@t3tools/shared/assistantCitations";
import { replaceComposerContextReferences } from "@t3tools/shared/composerContextReferences";
import { composerFileLinksToPlainText } from "@t3tools/shared/composerInlineTokens";
import { Link, useNavigate } from "@tanstack/react-router";
import { T, msg, part, plural, useGT, useMessages } from "gt-react";
import {
  AlertCircleIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  CheckIcon,
  CheckSquareIcon,
  CircleHelpIcon,
  ClockIcon,
  FolderPlusIcon,
  LoaderCircleIcon,
  MapIcon,
  Maximize2Icon,
  MinusIcon,
  PlusIcon,
  RotateCwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SmartphoneIcon,
  SproutIcon,
  TagIcon,
  Undo2Icon,
  XIcon,
  ZoomInIcon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { useShallow } from "zustand/react/shallow";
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
import { SidebarInset, useSidebar } from "~/components/ui/sidebar";
import { toastManager } from "~/components/ui/toast";
import { useWorkflowEnvironmentIds } from "~/components/workflows/useWorkflowEnvironmentIds";
import {
  composerDraftHasUserContent,
  DraftId,
  useComposerDraftStore,
  useUnsentDraftKeys,
} from "~/composerDraftStore";
import {
  threadUndoLabel,
  undoLatestThreadAction,
  useThreadUndoNotice,
} from "~/hooks/showThreadUndoNotice";
import { useBroadcastModeEnabled } from "~/hooks/useBroadcastMode";
import { isElectron } from "~/env";
import { writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useNowMinute } from "~/hooks/useNowMinute";
import { useProjectPin } from "~/hooks/useProjectGroupUpdate";
import { useClientSettings } from "~/hooks/useSettings";
import { useStableCallback } from "~/hooks/useStableCallback";
import { setTheme } from "~/hooks/useTheme";
import { useThreadActionMenu } from "~/hooks/useThreadActionMenu";
import { discardComposerDraft } from "~/lib/discardComposerDraft";
import {
  isCapacitorNative,
  registerNativeBackHandler,
  requestNativeNotificationPermissionOnce,
  triggerNativeHaptic,
} from "~/lib/soutiiNativeMobile";
import { cn } from "~/lib/utils";
import { readLocalApi } from "~/localApi";
import { buildPhysicalToLogicalProjectKeyMap } from "~/sidebarProjectGrouping";
import { useDelegatedUnderParent, useProjects, useVisibleThreadShells } from "~/state/entities";
import {
  useEnvironments,
  usePrimaryEnvironmentId,
  usePullRequestsSupported,
} from "~/state/environments";
import { hasMcpFailuresAtom } from "~/state/presentation";
import { primaryServerKeybindingsAtom } from "~/state/server";
import { buildThreadRouteParams } from "~/threadRoutes";
import { useThreadSelectionStore } from "~/threadSelectionStore";
import { useUiStateStore } from "~/uiStateStore";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "~/workspaceTitlebar";
import { FarmBatchActionBar } from "./FarmBatchActionBar";
import { FarmBuildingPopover } from "./FarmBuildingPopover";
import { FarmFieldGuidePopover } from "./FarmFieldGuidePopover";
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
  type FarmDraftThreadInput,
  type FarmManorProjection,
  type FarmPlotItem,
  type FarmProjectPlot,
  type FarmSortMode,
  type FarmStatusFilter,
  type FarmThreadPlot,
} from "./farmProjection";
import type { FarmBuildingId } from "./farmSceneMeta";
import { detectFarmTransitions, type FarmTransitionEffect } from "./farmTransitions";
import { useFarmViewStore } from "./farmViewStore";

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
const SHORT_LANDSCAPE_QUERY = "(max-width: 1023px) and (max-height: 500px)";
const COARSE_POINTER_QUERY = "(pointer: coarse)";
const FARM_GUIDE_DISMISSED_KEY = "t3code:farm-guide-dismissed";

function readGuideDismissed(): boolean {
  try {
    return window.localStorage.getItem(FARM_GUIDE_DISMISSED_KEY) === "1";
  } catch {
    return true;
  }
}

function writeGuideDismissed(): void {
  try {
    window.localStorage.setItem(FARM_GUIDE_DISMISSED_KEY, "1");
  } catch {}
}

function subscribeMediaQuery(query: string): (callback: () => void) => () => void {
  return (callback: () => void) => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return () => {};
    }
    const mql = window.matchMedia(query);
    mql.addEventListener("change", callback);
    return () => mql.removeEventListener("change", callback);
  };
}

function getMediaQuerySnapshot(query: string): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(query).matches;
}

const subscribeMobilePortrait = subscribeMediaQuery(MOBILE_PORTRAIT_QUERY);
const subscribeShortLandscape = subscribeMediaQuery(SHORT_LANDSCAPE_QUERY);
const subscribeCoarsePointer = subscribeMediaQuery(COARSE_POINTER_QUERY);

function subscribeDarkMode(callback: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getDarkModeSnapshot(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.classList.contains("dark");
}

function hasVisibleOverlay(): boolean {
  if (typeof document === "undefined") return false;
  const overlays = document.querySelectorAll<HTMLElement>(
    '[role="alertdialog"], [role="dialog"], [role="menu"], [data-context-menu="true"]',
  );
  for (const el of overlays) {
    if (el.hasAttribute("hidden") || el.closest('[data-slot="toast-viewport"]')) continue;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
      continue;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return true;
  }
  return false;
}

function parseUtcMinuteIso(iso: string): number {
  const normalized = /(?:Z|[+-]\d{2}:\d{2})$/.test(iso) ? iso : `${iso}Z`;
  return Date.parse(normalized);
}

function FarmUndoBar({ isCoarsePointer }: { readonly isCoarsePointer: boolean }) {
  const notice = useThreadUndoNotice((state) => state.notice);
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const m = useMessages();
  if (!notice) return null;
  return (
    <div className="pointer-events-auto farm-plaque flex w-fit items-center gap-2 rounded-md px-2.5 py-1 text-xs text-foreground">
      <span>{m(UNDO_SUMMARY[notice.action]({ count: notice.count }))}</span>
      <Button size="xs" variant="secondary" onClick={undoLatestThreadAction}>
        <Undo2Icon />
        <span>{isCoarsePointer ? <T>Undo</T> : threadUndoLabel(keybindings, m)}</span>
      </Button>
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
  const sidebar = useSidebar();
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const delegatedUnderParent = useDelegatedUnderParent();
  const unsentDraftKeys = useUnsentDraftKeys();
  const { draftThreadsByThreadKey, draftsByThreadKey } = useComposerDraftStore(
    useShallow((state) => ({
      draftThreadsByThreadKey: state.draftThreadsByThreadKey,
      draftsByThreadKey: state.draftsByThreadKey,
    })),
  );
  const localLastVisitedAtByThreadId = useUiStateStore((s) => s.threadLastVisitedAtById);
  const { environments, isReady: environmentsReady } = useEnvironments();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const projectGroupingSettings = useClientSettings(selectProjectGroupingSettings);
  const { canPinProjectGroup, toggleProjectGroupPin } = useProjectPin();
  const pullRequestsSupported = usePullRequestsSupported();
  const workflowEnvironmentIds = useWorkflowEnvironmentIds();
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const broadcastMode = useBroadcastModeEnabled();
  const nowMinuteIso = useNowMinute();
  const snoozeWakeClock = useSnoozeWakeClock(threads);
  const handleNewThread = useNewThreadHandler();
  const undoNotice = useThreadUndoNotice((state) => state.notice);

  const isMobilePortrait = useSyncExternalStore(
    subscribeMobilePortrait,
    () => getMediaQuerySnapshot(MOBILE_PORTRAIT_QUERY),
    () => false,
  );
  const isShortLandscape = useSyncExternalStore(
    subscribeShortLandscape,
    () => getMediaQuerySnapshot(SHORT_LANDSCAPE_QUERY),
    () => false,
  );
  const isCoarsePointer = useSyncExternalStore(
    subscribeCoarsePointer,
    () => getMediaQuerySnapshot(COARSE_POINTER_QUERY),
    () => false,
  );
  const isDarkMode = useSyncExternalStore(subscribeDarkMode, getDarkModeSnapshot, () => false);

  const selectedThreadKeys = useThreadSelectionStore((s) => s.selectedThreadKeys);
  const toggleThreadSelection = useThreadSelectionStore((s) => s.toggleThread);
  const rangeSelectTo = useThreadSelectionStore((s) => s.rangeSelectTo);
  const clearThreadSelection = useThreadSelectionStore((s) => s.clearSelection);

  const {
    environmentFilter,
    granularity,
    sortMode,
    zoomedProjectKey,
    showSnoozed,
    showSettled,
    showLabels,
    touchSelectMode,
    filterBarOpen,
    searchQuery,
    statusFilter,
    projectFilterKey,
    minimapPreference,
    selectedPlotKey,
    camera: savedCamera,
    setEnvironmentFilter,
    setGranularity,
    setSortMode,
    setZoomedProjectKey,
    setShowSnoozed,
    setShowSettled,
    setShowLabels,
    setTouchSelectMode,
    setFilterBarOpen,
    setSearchQuery,
    setStatusFilter,
    setProjectFilterKey,
    clearFilters,
    setMinimapPreference,
    setSelectedPlotKey,
    setCamera: setSavedCamera,
  } = useFarmViewStore(
    useShallow((s) => ({
      environmentFilter: s.environmentFilter,
      granularity: s.granularity,
      sortMode: s.sortMode,
      zoomedProjectKey: s.zoomedProjectKey,
      showSnoozed: s.showSnoozed,
      showSettled: s.showSettled,
      showLabels: s.showLabels,
      touchSelectMode: s.touchSelectMode,
      filterBarOpen: s.filterBarOpen,
      searchQuery: s.searchQuery,
      statusFilter: s.statusFilter,
      projectFilterKey: s.projectFilterKey,
      minimapPreference: s.minimapPreference,
      selectedPlotKey: s.selectedPlotKey,
      camera: s.camera,
      setEnvironmentFilter: s.setEnvironmentFilter,
      setGranularity: s.setGranularity,
      setSortMode: s.setSortMode,
      setZoomedProjectKey: s.setZoomedProjectKey,
      setShowSnoozed: s.setShowSnoozed,
      setShowSettled: s.setShowSettled,
      setShowLabels: s.setShowLabels,
      setTouchSelectMode: s.setTouchSelectMode,
      setFilterBarOpen: s.setFilterBarOpen,
      setSearchQuery: s.setSearchQuery,
      setStatusFilter: s.setStatusFilter,
      setProjectFilterKey: s.setProjectFilterKey,
      clearFilters: s.clearFilters,
      setMinimapPreference: s.setMinimapPreference,
      setSelectedPlotKey: s.setSelectedPlotKey,
      setCamera: s.setCamera,
    })),
  );

  const connectedEnvironmentIds = environments
    .filter((env) => env.connection.phase === "connected")
    .map((env) => env.environmentId);
  const localServerCountByThreadKey = useFarmLocalServerCountsByThreadKey(connectedEnvironmentIds);
  const runningTerminalCountByThreadKey =
    useFarmRunningTerminalCountsByThreadKey(connectedEnvironmentIds);

  const [activeBuildingId, setActiveBuildingId] = useState<FarmBuildingId | null>(null);
  const [fieldGuideOpen, setFieldGuideOpen] = useState(false);
  const [guideDismissed, setGuideDismissed] = useState(readGuideDismissed);
  const [selectedPreparingStages, setSelectedPreparingStages] = useState<number | null>(null);
  const latestCameraSnapshotRef = useRef<FarmCameraSnapshot | null>(null);
  const minimapCameraListenerRef = useRef<((snapshot: FarmCameraSnapshot) => void) | null>(null);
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

  const handleCameraSnapshot = useStableCallback((snapshot: FarmCameraSnapshot) => {
    latestCameraSnapshotRef.current = snapshot;
    minimapCameraListenerRef.current?.(snapshot);
  });

  const cameraHandleRef = useRef<FarmCameraHandle | null>(null);
  const filterInputRef = useRef<HTMLInputElement | null>(null);
  const attentionCursorRef = useRef<number>(-1);
  const workingCursorRef = useRef<number>(-1);
  const readyCursorRef = useRef<number>(-1);
  const didAutoCollapseShortLandscapeRef = useRef(false);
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

  // Collect typed unsent draft sessions so they project onto the courtyard alongside real threads.
  const draftThreads: FarmDraftThreadInput[] = [];
  for (const [draftKey, session] of Object.entries(draftThreadsByThreadKey)) {
    if (session.promotedTo != null) continue;
    const composer = draftsByThreadKey[draftKey];
    if (!composer || !composerDraftHasUserContent(composer)) continue;
    const promptPreview =
      assistantCitationsToPlainText(
        composerFileLinksToPlainText(
          replaceComposerContextReferences(composer.prompt, (occurrence) => occurrence.label),
        ),
      )
        .trim()
        .split("\n", 1)[0] ?? "";
    const attachmentCount =
      Math.max(composer.images.length, composer.persistedAttachments.length) +
      composer.files.length +
      composer.terminalContexts.length +
      composer.previewAnnotations.length +
      composer.reviewComments.length;
    draftThreads.push({
      draftId: draftKey,
      environmentId: session.environmentId,
      projectId: session.projectId,
      promptPreview,
      attachmentCount,
      branch: session.branch,
      createdAt: session.createdAt,
    });
  }

  const projection = projectFarmManor({
    projects,
    threads,
    draftThreads,
    environments,
    environmentFilter,
    granularity,
    sortMode,
    zoomedProjectKey,
    showSnoozed,
    showSettled,
    searchQuery,
    projectFilterKey,
    statusFilter,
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

  const transitionScopeKey = `${environmentFilter}|${granularity}|${sortMode}|${zoomedProjectKey ?? ""}|${showSnoozed ? 1 : 0}|${showSettled ? 1 : 0}`;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- diffs consecutive projections into short-lived canvas transition VFX bursts without mutating refs during render
  useEffect(() => {
    const previous = prevProjectionRef.current;
    prevProjectionRef.current = { scopeKey: transitionScopeKey, projection };
    if (background || !previous || previous.scopeKey !== transitionScopeKey) {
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
    if (isCapacitorNative()) {
      if (emitted.some((item) => item.kind === "wilt_puff")) {
        triggerNativeHaptic("error");
      } else if (
        emitted.some((item) => item.kind === "alert_pop" || item.kind === "guest_courier")
      ) {
        triggerNativeHaptic("warning");
      } else if (
        emitted.some((item) => item.kind === "crate_harvest" || item.kind === "harvest_burst")
      ) {
        triggerNativeHaptic("success");
      } else if (emitted.some((item) => item.kind === "sprout_plant")) {
        triggerNativeHaptic("medium");
      }
    }
  }, [background, projection, transitionScopeKey]);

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

  // Auto-collapse the desktop sidebar on short landscape phones (e.g. 844x390) so the manor fills the viewport.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- syncs desktop sidebar open state with compact landscape phone viewport once per breakpoint entry
  useEffect(() => {
    if (background) return;
    if (isShortLandscape && !sidebar.isMobile) {
      if (!didAutoCollapseShortLandscapeRef.current) {
        didAutoCollapseShortLandscapeRef.current = true;
        if (sidebar.open) {
          sidebar.setOpen(false);
        }
      }
    } else {
      didAutoCollapseShortLandscapeRef.current = false;
    }
  }, [background, isShortLandscape, sidebar]);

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
  const occupiedPlots = projection.plots.filter(
    (plot): plot is Exclude<FarmPlotItem, { readonly kind: "empty" }> => plot.kind !== "empty",
  );

  const selectedPlot =
    selectedPlotKey !== null
      ? (occupiedPlots.find((plot) => plot.key === selectedPlotKey) ?? null)
      : null;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- clears stale selection when the selected plot leaves the active filter/projection
  useEffect(() => {
    if (selectedPlotKey !== null && selectedPlot === null) {
      setSelectedPlotKey(null);
    }
  }, [selectedPlot, selectedPlotKey, setSelectedPlotKey]);

  const occupiedPlotCount = occupiedPlots.length;
  const showMinimap = minimapPreference !== null ? minimapPreference : occupiedPlotCount >= 12;

  const activeWorkCount =
    projection.telemetry.workingCount +
    projection.telemetry.preparingCount +
    projection.telemetry.waitingCount;
  const urgentCount = projection.attentionPlotKeys.length;
  const hasActiveFilter =
    searchQuery.trim().length > 0 || statusFilter !== "all" || projectFilterKey !== null;
  const desktopSidebarVisible = !sidebar.isMobile && sidebar.open;
  const showTopUndoBar =
    !background && !isMobilePortrait && !desktopSidebarVisible && undoNotice !== null;
  const showMobilePairBanner =
    !background &&
    !isMobilePortrait &&
    isCapacitorNative() &&
    environmentsReady &&
    environments.length === 0;
  const showWelcomeTip =
    !background &&
    !isMobilePortrait &&
    !isShortLandscape &&
    !guideDismissed &&
    !fieldGuideOpen &&
    selectedPlot === null &&
    activeBuildingId === null &&
    selectedBatchThreads.length === 0 &&
    !filterBarOpen &&
    !showTopUndoBar &&
    !showMobilePairBanner;
  const extraHudRows =
    (selectedBatchThreads.length > 0 ? 1 : 0) +
    (filterBarOpen ? 1 : 0) +
    (showTopUndoBar ? 1 : 0) +
    (showMobilePairBanner ? 1 : 0) +
    (showWelcomeTip ? 1 : 0);
  const drawerRowClass =
    extraHudRows >= 2 ? "farm-drawer-row3" : extraHudRows === 1 ? "farm-drawer-row2" : "";

  const dismissWelcomeTip = () => {
    setGuideDismissed(true);
    writeGuideDismissed();
  };

  const toggleFieldGuide = () => {
    setRenameRequest(null);
    dismissWelcomeTip();
    setFieldGuideOpen((prev) => {
      const next = !prev;
      if (next) {
        clearThreadSelection();
        setSelectedPlotKey(null);
        setActiveBuildingId(null);
      }
      return next;
    });
  };
  const toggleFieldGuideStable = useStableCallback(toggleFieldGuide);

  const buildingLabels: Record<FarmBuildingId, string> = {
    watermill: gt`Workflows`,
    pier: gt`Environments`,
    "post-office": gt`Pull Requests`,
    "tool-shed": gt`Settings`,
  };

  const jumpToKeyList = (
    keys: ReadonlyArray<string>,
    cursorRef: React.MutableRefObject<number>,
  ) => {
    if (keys.length === 0) return;
    const currentIndex = selectedPlotKey !== null ? keys.indexOf(selectedPlotKey) : -1;
    const nextIndex =
      currentIndex >= 0 ? (currentIndex + 1) % keys.length : (cursorRef.current + 1) % keys.length;
    cursorRef.current = nextIndex;
    const targetKey = keys[nextIndex];
    const plot = projection.plots.find((item) => item.key === targetKey);
    if (!plot) return;
    setRenameRequest(null);
    setFieldGuideOpen(false);
    setActiveBuildingId(null);
    setSelectedPlotKey(plot.key);
    cameraHandleRef.current?.panToLogical(plot.anchor.u, plot.anchor.v, 1.85);
  };

  const handleJumpToNextAttention = () =>
    jumpToKeyList(projection.attentionPlotKeys, attentionCursorRef);
  const handleJumpToNextWorking = () => jumpToKeyList(projection.workingPlotKeys, workingCursorRef);
  const handleJumpToNextReady = () => jumpToKeyList(projection.readyPlotKeys, readyCursorRef);

  const handleFocusPlotKey = (plotKey: string) => {
    const plot = occupiedPlots.find((item) => item.key === plotKey);
    if (!plot) return;
    setRenameRequest(null);
    setFieldGuideOpen(false);
    setActiveBuildingId(null);
    setSelectedPlotKey(plot.key);
    cameraHandleRef.current?.panToLogical(plot.anchor.u, plot.anchor.v, 1.85);
  };

  const openThreadRef = (ref: ScopedThreadRef) => {
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(ref),
    });
  };

  const openDraftById = (draftId: string) => {
    void navigate({
      to: "/draft/$draftId",
      params: { draftId: DraftId.make(draftId) },
    });
  };

  const handleDiscardDraftById = (draftId: string) => {
    discardComposerDraft(DraftId.make(draftId));
    if (selectedPlotKey === `draft:${draftId}`) {
      setSelectedPlotKey(null);
    }
  };

  const handlePlantNew = () => {
    setRenameRequest(null);
    setFieldGuideOpen(false);
    setSelectedPlotKey(null);
    setActiveBuildingId(null);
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

  const handleActivatePlot = (plot: FarmPlotItem) => {
    setRenameRequest(null);
    triggerNativeHaptic("light");
    if (plot.kind === "empty") {
      handlePlantNew();
      return;
    }
    if (plot.kind === "thread") {
      openThreadRef(scopeThreadRef(plot.environmentId, plot.threadId));
      return;
    }
    if (plot.kind === "draft") {
      openDraftById(plot.draftId);
      return;
    }
    setZoomedProjectKey(plot.key);
    setSelectedPlotKey(null);
    cameraHandleRef.current?.fitAll();
  };

  const handleJumpToNextAttentionStable = useStableCallback(handleJumpToNextAttention);
  const handleActivatePlotStable = useStableCallback(handleActivatePlot);
  const stepSelectedPlotStable = useStableCallback((delta: number) => {
    const steppablePlots =
      projection.matchedPlotKeys !== null
        ? occupiedPlots.filter((plot) => projection.matchedPlotKeys!.has(plot.key))
        : occupiedPlots;
    if (steppablePlots.length === 0) return;
    const currentIdx =
      selectedPlotKey !== null
        ? steppablePlots.findIndex((item) => item.key === selectedPlotKey)
        : -1;
    const nextIdx =
      currentIdx < 0
        ? delta >= 0
          ? 0
          : steppablePlots.length - 1
        : (currentIdx + delta + steppablePlots.length) % steppablePlots.length;
    const nextPlot = steppablePlots[nextIdx];
    if (!nextPlot) return;
    setRenameRequest(null);
    setFieldGuideOpen(false);
    setActiveBuildingId(null);
    setSelectedPlotKey(nextPlot.key);
    cameraHandleRef.current?.panToLogical(nextPlot.anchor.u, nextPlot.anchor.v);
  });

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

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- requests native mobile notification permission once after a computer is connected
  useEffect(() => {
    if (background || !isCapacitorNative() || environments.length === 0) return;
    void requestNativeNotificationPermissionOnce();
  }, [background, environments.length]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- binds Android hardware back button to dismiss Manor drawers/overlays before navigating back
  useEffect(() => {
    if (background || !isCapacitorNative()) return;
    return registerNativeBackHandler(() => {
      if (isCommandPaletteOpen() || hasVisibleOverlay()) {
        return false;
      }
      if (sidebar.openMobile) {
        sidebar.setOpenMobile(false);
        return true;
      }
      if (selectedThreadKeys.size > 0 || useThreadSelectionStore.getState().hasSelection()) {
        clearThreadSelection();
        return true;
      }
      if (fieldGuideOpen) {
        setFieldGuideOpen(false);
        return true;
      }
      if (activeBuildingId !== null) {
        setActiveBuildingId(null);
        return true;
      }
      if (selectedPlotKey !== null) {
        setRenameRequest(null);
        setSelectedPlotKey(null);
        return true;
      }
      if (filterBarOpen) {
        clearFilters();
        setFilterBarOpen(false);
        return true;
      }
      if (zoomedProjectKey !== null) {
        setZoomedProjectKey(null);
        cameraHandleRef.current?.fitAll();
        return true;
      }
      return false;
    });
  }, [
    activeBuildingId,
    background,
    clearFilters,
    clearThreadSelection,
    fieldGuideOpen,
    filterBarOpen,
    selectedPlotKey,
    selectedThreadKeys.size,
    setFilterBarOpen,
    setSelectedPlotKey,
    setZoomedProjectKey,
    sidebar,
    zoomedProjectKey,
  ]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- binds Escape, F, N, /, Arrow keys, and Enter while manor page is foreground
  useEffect(() => {
    if (background || isMobilePortrait) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (isCommandPaletteOpen() || hasVisibleOverlay()) {
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") {
        if (selectedThreadKeys.size > 0 || useThreadSelectionStore.getState().hasSelection()) {
          clearThreadSelection();
        } else if (fieldGuideOpen) {
          setFieldGuideOpen(false);
        } else if (activeBuildingId !== null) {
          setActiveBuildingId(null);
        } else if (selectedPlotKey !== null) {
          setRenameRequest(null);
          setSelectedPlotKey(null);
        } else if (filterBarOpen) {
          clearFilters();
          setFilterBarOpen(false);
        } else if (zoomedProjectKey !== null) {
          setZoomedProjectKey(null);
          cameraHandleRef.current?.fitAll();
        }
      } else if (event.key === "f" || event.key === "F") {
        cameraHandleRef.current?.fitAll();
      } else if (event.key === "n" || event.key === "N") {
        handleJumpToNextAttentionStable();
      } else if (event.key === "?") {
        event.preventDefault();
        toggleFieldGuideStable();
      } else if (event.key === "/") {
        event.preventDefault();
        setFilterBarOpen(true);
        window.requestAnimationFrame(() => filterInputRef.current?.focus());
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        stepSelectedPlotStable(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepSelectedPlotStable(-1);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        stepSelectedPlotStable(6);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        stepSelectedPlotStable(-6);
      } else if (event.key === "Enter" && selectedPlot !== null) {
        event.preventDefault();
        handleActivatePlotStable(selectedPlot);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activeBuildingId,
    background,
    clearFilters,
    clearThreadSelection,
    fieldGuideOpen,
    filterBarOpen,
    handleActivatePlotStable,
    handleJumpToNextAttentionStable,
    isMobilePortrait,
    selectedPlot,
    selectedPlotKey,
    selectedThreadKeys.size,
    setFilterBarOpen,
    setSelectedPlotKey,
    setZoomedProjectKey,
    stepSelectedPlotStable,
    toggleFieldGuideStable,
    zoomedProjectKey,
  ]);

  const handleSelectPlot = (
    plot: FarmPlotItem | null,
    modifiers?: {
      readonly metaKey: boolean;
      readonly ctrlKey: boolean;
      readonly shiftKey: boolean;
    },
  ) => {
    setRenameRequest(null);
    setFieldGuideOpen(false);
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
    triggerNativeHaptic("selection");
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

  const openProjectSettings = (plot: FarmProjectPlot) => {
    const logicalProjectKeyByPhysicalKey = buildPhysicalToLogicalProjectKeyMap({
      projects,
      settings: projectGroupingSettings,
      primaryEnvironmentId,
    });
    const projectKey =
      logicalProjectKeyByPhysicalKey.get(derivePhysicalProjectKey(plot.project)) ??
      deriveLogicalProjectKeyFromSettings(plot.project, projectGroupingSettings);
    void navigate({
      to: "/projects/$projectKey",
      params: { projectKey },
    });
  };

  const handleContextMenuPlot = (plot: FarmPlotItem, position: { x: number; y: number }) => {
    if (plot.kind === "thread") {
      const workspaceRoot =
        projectWorkspaceRootByKey.get(
          scopedProjectKey({ environmentId: plot.environmentId, projectId: plot.projectId }),
        ) ?? null;
      setContextMenuRequest({
        threadRef: scopeThreadRef(plot.environmentId, plot.threadId),
        projectCwd: plot.worktreePath ?? workspaceRoot,
        position,
      });
      return;
    }
    if (plot.kind === "project") {
      const api = readLocalApi();
      if (!api) return;
      const pinGroup = {
        memberProjects: [
          {
            environmentId: plot.environmentId,
            id: plot.projectId,
            environmentLabel: plot.environmentLabel,
          },
        ],
        pinned: plot.isPinned,
      };
      const canPin = canPinProjectGroup(pinGroup);
      void api.contextMenu
        .show(
          [
            { id: "inspect", label: gt`Inspect plot` },
            { id: "new-thread", label: gt`New thread` },
            { id: "copy-path", label: gt`Copy path` },
            ...(canPin
              ? [{ id: "toggle-pin", label: plot.isPinned ? gt`Unpin project` : gt`Pin project` }]
              : []),
            { id: "settings", label: gt`Project settings` },
          ],
          position,
        )
        .then((choice) => {
          if (choice === "inspect") {
            setZoomedProjectKey(plot.key);
            setSelectedPlotKey(null);
            cameraHandleRef.current?.fitAll();
          } else if (choice === "new-thread") {
            void handleNewThread(scopeProjectRef(plot.environmentId, plot.projectId));
          } else if (choice === "copy-path") {
            void writeTextToClipboard(plot.workspaceRoot).then((ok) => {
              if (ok) {
                toastManager.add({ type: "success", title: gt`Copied path` });
              }
            });
          } else if (choice === "toggle-pin" && canPin) {
            toggleProjectGroupPin(pinGroup);
          } else if (choice === "settings") {
            openProjectSettings(plot);
          }
        });
      return;
    }
    if (plot.kind === "draft") {
      const api = readLocalApi();
      if (!api) return;
      void api.contextMenu
        .show(
          [
            { id: "open-draft", label: gt`Continue draft` },
            { id: "discard-draft", label: gt`Discard draft`, destructive: true },
          ],
          position,
        )
        .then((choice) => {
          if (choice === "open-draft") {
            openDraftById(plot.draftId);
          } else if (choice === "discard-draft") {
            handleDiscardDraftById(plot.draftId);
          }
        });
    }
  };

  const handleStartRenameFromContextMenu = (threadRef: ScopedThreadRef) => {
    const key = scopedThreadKey(threadRef);
    setActiveBuildingId(null);
    setSelectedPlotKey(key);
    setRenameRequest({ threadKey: key, token: Date.now() });
  };

  const handleSelectBuilding = (buildingId: FarmBuildingId) => {
    setRenameRequest(null);
    setFieldGuideOpen(false);
    clearThreadSelection();
    setSelectedPlotKey(null);
    triggerNativeHaptic("selection");
    setActiveBuildingId((current) => (current === buildingId ? null : buildingId));
  };

  const handleSelectPlotStable = useStableCallback(handleSelectPlot);
  const handleContextMenuPlotStable = useStableCallback(handleContextMenuPlot);
  const handleSelectBuildingStable = useStableCallback(handleSelectBuilding);
  const handlePanToLogical = useStableCallback((u: number, v: number) => {
    cameraHandleRef.current?.panToLogical(u, v);
  });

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
        {...(background
          ? {}
          : {
              multiSelectedKeys: selectedThreadKeys,
              matchedPlotKeys: projection.matchedPlotKeys,
              transitions,
            })}
        selectedPreparingStages={selectedPreparingStages}
        buildingLabels={buildingLabels}
        emptyPlotLabel={gt`New task`}
        broadcastMode={broadcastMode}
        isDarkMode={isDarkMode}
        showLabels={showLabels}
        sortMode={sortMode}
        touchSelectMode={touchSelectMode}
        topSignboardFloorY={(isShortLandscape ? 74 : 66) + extraHudRows * 42}
        initialCamera={savedCamera}
        paused={background || isMobilePortrait}
        nowIso={nowIso}
        cameraHandleRef={cameraHandleRef}
        onSelectPlot={handleSelectPlotStable}
        onActivatePlot={handleActivatePlotStable}
        onContextMenuPlot={handleContextMenuPlotStable}
        onSelectBuilding={handleSelectBuildingStable}
        onCameraChange={handleCameraSnapshot}
        onCameraStateChange={setSavedCamera}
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
                  Soutii Manor is designed for landscape mode on phones. Rotate your device
                  horizontally to view the full courtyard.
                </T>
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                const latestThread = threads[0];
                if (latestThread) {
                  void navigate({
                    to: "/$environmentId/$threadId",
                    params: {
                      environmentId: latestThread.environmentId,
                      threadId: latestThread.id,
                    },
                  });
                  return;
                }
                sidebar.setOpenMobile(true);
              }}
            >
              <ArrowLeftIcon />
              <span>
                <T>Back to threads</T>
              </span>
            </Button>
          </div>
        </div>
      ) : null}

      {/* Top sculpted stone-and-parchment Manor HUD plaques + Row-2 filter/batch/undo strips */}
      <header
        data-farm-hud-header=""
        className={cn(
          "farm-hud-header pointer-events-none select-none absolute inset-x-0 z-30 flex flex-col gap-2",
          COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS,
        )}
      >
        <div
          className={cn(
            "farm-hud-bar flex flex-wrap items-center justify-between gap-2",
            isElectron && "pointer-events-auto drag-region",
          )}
        >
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
              <div className="flex items-center gap-1.5 px-1.5 text-xs font-semibold tracking-tight text-foreground lg:px-2">
                <SproutIcon className="size-3.5 text-success" />
                <span className="hidden lg:inline">
                  <T>Manor</T>
                </span>
              </div>
            )}

            {!projection.zoomedProject && (occupiedPlotCount > 0 || projects.length > 0) ? (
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
                {environments.map((env, envIndex) => {
                  const displayEnvLabel = broadcastMode
                    ? !env.relayManaged && envIndex === 0
                      ? gt`Local`
                      : gt`Host ${{ n: envIndex + 1 }}`
                    : env.label;
                  return (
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
                      <span className="max-w-24 truncate">{displayEnvLabel}</span>
                    </Button>
                  );
                })}
              </div>
            ) : null}
          </div>

          <div className="pointer-events-auto farm-plaque flex flex-wrap items-center gap-1 rounded-md px-1.5 py-1">
            {urgentCount > 0 ? (
              <SharedTooltipTrigger
                render={
                  <Button
                    size="xs"
                    variant="warning-outline"
                    aria-label={gt`${{ count: urgentCount }} needs you`}
                    onClick={handleJumpToNextAttention}
                  >
                    <AlertCircleIcon />
                    <span>
                      {urgentCount}
                      <span className="hidden lg:inline">
                        {" "}
                        <T>needs you</T>
                      </span>
                    </span>
                  </Button>
                }
                label={gt`Jump to next plot needing you (N)`}
                side="bottom"
              />
            ) : null}

            {activeWorkCount > 0 ? (
              <SharedTooltipTrigger
                render={
                  <Badge
                    size="control"
                    variant="info"
                    render={
                      <button
                        type="button"
                        aria-label={gt`${{ count: activeWorkCount }} working`}
                        onClick={handleJumpToNextWorking}
                      />
                    }
                  >
                    <LoaderCircleIcon className="size-3 lg:hidden" />
                    <span>
                      {activeWorkCount}
                      <span className="hidden lg:inline">
                        {" "}
                        <T>working</T>
                      </span>
                    </span>
                  </Badge>
                }
                label={gt`Jump to next active plot`}
                side="bottom"
              />
            ) : null}

            {projection.telemetry.ripeUnseenCount > 0 ? (
              <SharedTooltipTrigger
                render={
                  <Badge
                    size="control"
                    variant="success"
                    render={
                      <button
                        type="button"
                        aria-label={gt`${{ count: projection.telemetry.ripeUnseenCount }} ready`}
                        onClick={handleJumpToNextReady}
                      />
                    }
                  >
                    <CheckIcon className="size-3 lg:hidden" />
                    <span>
                      {projection.telemetry.ripeUnseenCount}
                      <span className="hidden lg:inline">
                        {" "}
                        <T>ready</T>
                      </span>
                    </span>
                  </Badge>
                }
                label={gt`Jump to next ready plot`}
                side="bottom"
              />
            ) : null}

            <SharedTooltipTrigger
              render={
                <Button
                  size="xs"
                  variant={showSnoozed ? "secondary" : "ghost"}
                  className={cn(
                    projection.telemetry.snoozedCount === 0 &&
                      !showSnoozed &&
                      "hidden lg:inline-flex",
                  )}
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
                  className={cn(
                    projection.telemetry.settledCount === 0 &&
                      !showSettled &&
                      "hidden lg:inline-flex",
                  )}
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
                  variant={filterBarOpen || hasActiveFilter ? "secondary" : "ghost"}
                  aria-label={gt`Filter and sort manor`}
                  aria-pressed={filterBarOpen}
                  onClick={() => {
                    const next = !filterBarOpen;
                    setFilterBarOpen(next);
                    if (next) {
                      window.requestAnimationFrame(() => filterInputRef.current?.focus());
                    }
                  }}
                >
                  <SlidersHorizontalIcon />
                </Button>
              }
              label={gt`Filter & sort manor (/)`}
              side="bottom"
            />

            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant={showLabels ? "secondary" : "ghost"}
                  aria-label={showLabels ? gt`Hide plot labels` : gt`Show plot labels`}
                  aria-pressed={showLabels}
                  onClick={() => setShowLabels((prev) => !prev)}
                >
                  <TagIcon />
                </Button>
              }
              label={showLabels ? gt`Hide plot labels` : gt`Show plot labels`}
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
              label={gt`Command palette`}
              side="bottom"
            />

            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant={fieldGuideOpen ? "secondary" : "ghost"}
                  aria-label={gt`Manor field guide`}
                  aria-pressed={fieldGuideOpen}
                  onClick={toggleFieldGuide}
                >
                  <CircleHelpIcon />
                </Button>
              }
              label={gt`Field guide & legend (?)`}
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
              <span className="hidden md:inline">
                <T>New thread</T>
              </span>
              <span className="md:hidden">
                <T>New</T>
              </span>
            </Button>
          </div>
        </div>

        {/* Row-2 In-Manor Filter, Status, Project & Sort bar */}
        {!background && !isMobilePortrait && filterBarOpen ? (
          <div
            data-farm-filter-bar=""
            className="pointer-events-auto farm-plaque flex flex-wrap items-center gap-1.5 rounded-md px-2 py-1 text-xs"
          >
            <div className="relative flex items-center">
              <SearchIcon className="pointer-events-none absolute left-2 size-3 text-muted-foreground" />
              <input
                ref={filterInputRef}
                type="text"
                value={searchQuery}
                aria-label={gt`Filter manor plots`}
                placeholder={gt`Filter plots…`}
                className="h-6 w-36 rounded-sm border border-input bg-background/80 pr-6 pl-6 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring sm:w-44"
                onChange={(event) => setSearchQuery(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    if (searchQuery.length > 0) {
                      setSearchQuery("");
                    } else {
                      event.currentTarget.blur();
                      setFilterBarOpen(false);
                    }
                  }
                }}
              />
              {searchQuery.length > 0 ? (
                <button
                  type="button"
                  aria-label={gt`Clear filter text`}
                  className="absolute right-1 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  onClick={() => setSearchQuery("")}
                >
                  <XIcon className="size-3" />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-0.5 border-l border-border/60 pl-1.5">
              {(
                [
                  ["all", gt`All`],
                  ["needs_you", gt`Needs you`],
                  ["working", gt`Working`],
                  ["ready", gt`Ready`],
                  ["pinned", gt`Pinned`],
                  ["draft", gt`Draft`],
                ] as ReadonlyArray<readonly [FarmStatusFilter, string]>
              ).map(([statusKey, label]) => (
                <Button
                  key={statusKey}
                  size="xs"
                  variant={statusFilter === statusKey ? "secondary" : "ghost"}
                  aria-pressed={statusFilter === statusKey}
                  onClick={() => setStatusFilter(statusKey)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {projects.length > 1 && !projection.zoomedProject ? (
              <div className="flex items-center border-l border-border/60 pl-1.5">
                <select
                  aria-label={gt`Filter by project`}
                  value={projectFilterKey ?? ""}
                  className="h-6 max-w-36 rounded-sm border border-input bg-background/80 px-1.5 text-xs text-foreground outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
                  onChange={(event) => setProjectFilterKey(event.currentTarget.value || null)}
                >
                  <option value="">{gt`All projects`}</option>
                  {projects.map((project) => {
                    const pKey = scopedProjectKey({
                      environmentId: project.environmentId,
                      projectId: project.id,
                    });
                    return (
                      <option key={pKey} value={pKey}>
                        {project.title}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : null}

            <div className="flex items-center gap-0.5 border-l border-border/60 pl-1.5">
              {(
                [
                  ["urgency", gt`Urgency`],
                  ["project", gt`By project`],
                  ["recent", gt`Recent`],
                ] as ReadonlyArray<readonly [FarmSortMode, string]>
              ).map(([mode, label]) => (
                <Button
                  key={mode}
                  size="xs"
                  variant={sortMode === mode ? "secondary" : "ghost"}
                  aria-pressed={sortMode === mode}
                  onClick={() => setSortMode(mode)}
                >
                  {label}
                </Button>
              ))}
            </div>

            {hasActiveFilter ? (
              <Button size="xs" variant="ghost" onClick={clearFilters}>
                <XIcon />
                <span>
                  <T>Reset</T>
                </span>
              </Button>
            ) : null}
          </div>
        ) : null}

        {!background && !isMobilePortrait ? (
          <FarmBatchActionBar
            selectedThreads={selectedBatchThreads}
            nowIso={nowIso}
            onClear={() => {
              clearThreadSelection();
              if (touchSelectMode) {
                setSelectedPlotKey(null);
              }
            }}
          />
        ) : null}

        {/* Docked Undo plaque only when desktop sidebar footer is hidden, avoiding overlap & duplication */}
        {showTopUndoBar ? (
          <div className="flex justify-center">
            <FarmUndoBar isCoarsePointer={isCoarsePointer} />
          </div>
        ) : null}

        {/* Compact Manor pairing prompt on native mobile shells before any computer is connected */}
        {showMobilePairBanner ? (
          <div className="flex justify-center">
            <div
              data-farm-mobile-pair-banner=""
              className="pointer-events-auto farm-plaque flex items-center gap-2 rounded-md px-2.5 py-1 text-xs text-foreground"
            >
              <SproutIcon className="size-3.5 shrink-0 text-success" />
              <span>
                <T>No computer connected</T>
              </span>
              <Button size="xs" variant="secondary" render={<Link to="/settings/connections" />}>
                <T>Add pairing link</T>
              </Button>
            </div>
          </div>
        ) : null}

        {/* Whisper-light dismissible first-visit welcome tip (never blocks canvas interaction) */}
        {showWelcomeTip ? (
          <div className="flex justify-center">
            <div
              data-farm-welcome-tip=""
              className="pointer-events-auto farm-plaque flex items-center gap-2 rounded-md px-2.5 py-1 text-xs text-foreground"
            >
              <SproutIcon className="size-3.5 shrink-0 text-success" />
              <span>
                <T>Each bed is a live thread or project.</T>
              </span>
              <Button size="xs" variant="secondary" onClick={toggleFieldGuide}>
                <CircleHelpIcon />
                <span>
                  <T>Field guide</T>
                </span>
              </Button>
              <Button
                size="icon-tiny"
                variant="ghost"
                aria-label={gt`Dismiss welcome tip`}
                onClick={dismissWelcomeTip}
              >
                <XIcon />
              </Button>
            </div>
          </div>
        ) : null}
      </header>

      {/* Bottom-left stone-framed minimap and compact camera strip (buildings live in-world) */}
      <div className="farm-bottom-left-dock pointer-events-none select-none absolute z-20 flex flex-col items-start gap-2">
        {showMinimap ? (
          <div className="pointer-events-auto">
            <FarmMinimap
              plots={projection.plots}
              buildings={projection.buildings}
              selectedPlotKey={selectedPlot?.key ?? null}
              matchedPlotKeys={projection.matchedPlotKeys}
              isDarkMode={isDarkMode}
              cameraSnapshotRef={latestCameraSnapshotRef}
              cameraListenerRef={minimapCameraListenerRef}
              onPanTo={handlePanToLogical}
            />
          </div>
        ) : null}

        <div className="farm-camera-strip pointer-events-auto farm-plaque flex items-center gap-0.5 rounded-md p-1">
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
          {isCoarsePointer ? (
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs"
                  variant={touchSelectMode ? "secondary" : "ghost"}
                  aria-label={gt`Toggle multi-select mode`}
                  aria-pressed={touchSelectMode}
                  onClick={() => setTouchSelectMode((prev) => !prev)}
                >
                  <CheckSquareIcon />
                </Button>
              }
              label={touchSelectMode ? gt`Done selecting` : gt`Select multiple plots`}
            />
          ) : null}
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

      {/* Bottom-right Field Guide, Manor Building Popover, or Plot Inspector */}
      {!background && !isMobilePortrait && fieldGuideOpen ? (
        <aside
          data-farm-field-guide=""
          className={cn(
            "farm-ledger farm-drawer farm-bottom-right-dock absolute z-20 flex max-w-sm flex-col gap-2.5 rounded-lg p-3.5",
            isShortLandscape ? "w-72" : "w-76 md:w-88",
            drawerRowClass,
          )}
        >
          <FarmFieldGuidePopover
            onClose={() => setFieldGuideOpen(false)}
            onSelectBuilding={handleSelectBuilding}
          />
        </aside>
      ) : !background && !isMobilePortrait && activeBuildingId !== null ? (
        <aside
          data-farm-building-popover={activeBuildingId}
          className={cn(
            "farm-ledger farm-drawer farm-bottom-right-dock absolute z-20 flex max-w-sm flex-col gap-2.5 rounded-lg p-3.5",
            isShortLandscape ? "w-72" : "w-76 md:w-88",
            drawerRowClass,
          )}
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
        <aside
          className={cn(
            "farm-ledger farm-drawer farm-bottom-right-dock absolute z-20 flex max-w-sm flex-col gap-2.5 rounded-lg p-3.5",
            isShortLandscape ? "w-72" : "w-72 md:w-84",
            drawerRowClass,
          )}
        >
          <FarmPlotInspector
            plot={selectedPlot}
            nowIso={nowIso}
            broadcastMode={broadcastMode}
            renameRequestToken={
              renameRequest?.threadKey === selectedPlot.key ? renameRequest.token : null
            }
            onConsumeRenameRequest={() => setRenameRequest(null)}
            onClose={() => {
              setRenameRequest(null);
              setSelectedPlotKey(null);
            }}
            onOpenThread={openThreadRef}
            onOpenDraft={openDraftById}
            onDiscardDraft={handleDiscardDraftById}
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
            onOpenProjectSettings={openProjectSettings}
            onPreparingStagesChange={setSelectedPreparingStages}
          />
        </aside>
      ) : null}
    </SidebarInset>
  );
}
