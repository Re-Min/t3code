import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import {
  AlertCircleIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  CheckIcon,
  CompassIcon,
  FolderPlusIcon,
  GitBranchIcon,
  MapIcon,
  Maximize2Icon,
  MessageSquareIcon,
  MinusIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SettingsIcon,
  SproutIcon,
  WorkflowIcon,
  XIcon,
  ZoomInIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { openCommandPalette } from "~/commandPaletteBus";
import {
  ConnectionStatusDot,
  connectionPhaseDotClassName,
  connectionPhasePingClassName,
} from "~/components/ConnectionStatusDot";
import { PullRequestGlyph } from "~/components/pullRequest/pullRequestIcons";
import { readPullRequestListPreferences } from "~/components/pullRequest/pullRequestListPreferences";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { SidebarInset, SidebarTrigger } from "~/components/ui/sidebar";
import { useWorkflowEnvironmentIds } from "~/components/workflows/useWorkflowEnvironmentIds";
import { useNewThreadHandler } from "~/hooks/useHandleNewThread";
import { useThreadActions } from "~/hooks/useThreadActions";
import { useProjects, useVisibleThreadShells } from "~/state/entities";
import { useEnvironments, usePullRequestsSupported } from "~/state/environments";
import { hasMcpFailuresAtom } from "~/state/presentation";
import { buildThreadRouteParams } from "~/threadRoutes";
import { FarmCanvas25D, type FarmCameraHandle, type FarmCameraSnapshot } from "./FarmCanvas25D";
import { FarmMinimap } from "./FarmMinimap";
import {
  projectFarmManor,
  type FarmGranularity,
  type FarmPlotItem,
  type FarmPlotStage,
  type FarmProjectPlot,
  type FarmThreadPlot,
} from "./farmProjection";
import type { FarmBuildingId } from "./farmSceneMeta";

function stageBadgeVariant(
  stage: FarmPlotStage,
): "warning" | "error" | "info" | "success" | "secondary" {
  switch (stage) {
    case "attention":
      return "warning";
    case "wilted":
      return "error";
    case "working":
      return "info";
    case "ripe":
      return "success";
    case "sprout":
    case "settled":
      return "secondary";
  }
}

export function FarmManorPage() {
  const gt = useGT();
  const navigate = useNavigate();
  const projects = useProjects();
  const threads = useVisibleThreadShells();
  const { environments } = useEnvironments();
  const pullRequestsSupported = usePullRequestsSupported();
  const workflowEnvironmentIds = useWorkflowEnvironmentIds();
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const handleNewThread = useNewThreadHandler();
  const threadActions = useThreadActions();

  const [environmentFilter, setEnvironmentFilter] = useState<EnvironmentId | "all">("all");
  const [granularity, setGranularity] = useState<FarmGranularity>("auto");
  const [zoomedProjectKey, setZoomedProjectKey] = useState<string | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const [selectedPlotKey, setSelectedPlotKey] = useState<string | null>(null);
  const [hoveredBuildingId, setHoveredBuildingId] = useState<FarmBuildingId | null>(null);
  const [minimapPreference, setMinimapPreference] = useState<boolean | null>(null);
  const [cameraSnapshot, setCameraSnapshot] = useState<FarmCameraSnapshot | null>(null);

  const cameraHandleRef = useRef<FarmCameraHandle | null>(null);

  const projection = projectFarmManor({
    projects,
    threads,
    environments,
    environmentFilter,
    granularity,
    zoomedProjectKey,
    showSettled,
    pullRequestsSupported,
    workflowsEnabled: workflowEnvironmentIds.length > 0,
    hasMcpFailures,
  });

  const selectedPlot =
    selectedPlotKey !== null
      ? (projection.plots.find((plot) => plot.key === selectedPlotKey && plot.kind !== "empty") ??
        null)
      : null;

  const occupiedPlotCount = projection.plots.filter((plot) => plot.kind !== "empty").length;
  const showMinimap = minimapPreference !== null ? minimapPreference : occupiedPlotCount >= 12;

  const buildingLabels: Record<FarmBuildingId, string> = {
    watermill: gt`Workflows`,
    pier: gt`Environments`,
    "post-office": gt`Pull Requests`,
    "tool-shed": gt`Settings`,
  };

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- binds Escape and F window keyboard shortcuts while manor page is mounted
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "Escape") {
        if (selectedPlotKey !== null) {
          setSelectedPlotKey(null);
        } else if (zoomedProjectKey !== null) {
          setZoomedProjectKey(null);
          cameraHandleRef.current?.fitAll();
        }
      } else if ((event.key === "f" || event.key === "F") && !event.metaKey && !event.ctrlKey) {
        cameraHandleRef.current?.fitAll();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedPlotKey, zoomedProjectKey]);

  const openThreadPlot = (plot: FarmThreadPlot) => {
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(plot.environmentId, plot.threadId)),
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

  const handleSelectPlot = (plot: FarmPlotItem | null) => {
    if (!plot || plot.kind === "empty") {
      setSelectedPlotKey(null);
      return;
    }
    setSelectedPlotKey(plot.key);
  };

  const handleActivatePlot = (plot: FarmPlotItem) => {
    if (plot.kind === "empty") {
      handlePlantNew();
      return;
    }
    if (plot.kind === "thread") {
      openThreadPlot(plot);
      return;
    }
    setZoomedProjectKey(plot.key);
    setSelectedPlotKey(null);
    cameraHandleRef.current?.fitAll();
  };

  const handleSelectBuilding = (buildingId: FarmBuildingId) => {
    switch (buildingId) {
      case "post-office":
        void navigate({
          to: "/pull-requests",
          search: readPullRequestListPreferences(),
        });
        return;
      case "watermill":
        void navigate({ to: "/workflows" });
        return;
      case "pier":
        void navigate({ to: "/settings/connections" });
        return;
      case "tool-shed":
        void navigate({ to: "/settings" });
        return;
    }
  };

  const handleJumpToAttention = () => {
    if (!projection.firstAttentionPlotKey) return;
    const plot = projection.plots.find((item) => item.key === projection.firstAttentionPlotKey);
    if (!plot) return;
    setSelectedPlotKey(plot.key);
    cameraHandleRef.current?.panToLogical(plot.anchor.u, plot.anchor.v, 1.85);
  };

  const stageLabel = (stage: FarmPlotStage): string => {
    switch (stage) {
      case "attention":
        return gt`Needs you`;
      case "wilted":
        return gt`Failed`;
      case "working":
        return gt`Working`;
      case "ripe":
        return gt`Ready`;
      case "sprout":
        return gt`New`;
      case "settled":
        return gt`Settled`;
    }
  };

  return (
    <SidebarInset className="relative h-dvh overflow-hidden">
      <FarmCanvas25D
        plots={projection.plots}
        buildings={projection.buildings}
        helpers={projection.helpers}
        activeWorkCount={projection.telemetry.workingCount}
        selectedPlotKey={selectedPlot?.key ?? null}
        hoveredBuildingId={hoveredBuildingId}
        buildingLabels={buildingLabels}
        emptyPlotLabel={gt`New task`}
        cameraHandleRef={cameraHandleRef}
        onSelectPlot={handleSelectPlot}
        onActivatePlot={handleActivatePlot}
        onSelectBuilding={handleSelectBuilding}
        onHoverBuilding={setHoveredBuildingId}
        onCameraChange={setCameraSnapshot}
      />

      {/* Top floating T3 glass HUD */}
      <header className="pointer-events-none absolute inset-x-3 top-3 z-20 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto surface-glass flex flex-wrap items-center gap-1.5 rounded-full border border-border/60 px-2 py-1 shadow-sm">
          <div className="md:hidden">
            <SidebarTrigger variant="ghost" aria-label={gt`Toggle main sidebar`} />
          </div>

          {projection.zoomedProject ? (
            <Button
              size="xs-pill"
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
            <div className="flex items-center gap-1.5 px-2 text-xs font-medium text-foreground">
              <SproutIcon className="size-3.5 text-success" />
              <span>
                <T>Manor</T>
              </span>
            </div>
          )}

          {!projection.zoomedProject ? (
            <div className="flex items-center gap-0.5 border-l border-border/50 pl-1.5">
              {(["auto", "projects", "threads"] as const).map((mode) => (
                <Button
                  key={mode}
                  size="xs-pill"
                  variant={granularity === mode ? "secondary" : "ghost"}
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
            <div className="flex items-center gap-0.5 border-l border-border/50 pl-1.5">
              <Button
                size="xs-pill"
                variant={environmentFilter === "all" ? "secondary" : "ghost"}
                onClick={() => setEnvironmentFilter("all")}
              >
                <T>All</T>
              </Button>
              {environments.map((env) => (
                <Button
                  key={env.environmentId}
                  size="xs-pill"
                  variant={environmentFilter === env.environmentId ? "secondary" : "ghost"}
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

        <div className="pointer-events-auto surface-glass flex flex-wrap items-center gap-1.5 rounded-full border border-border/60 px-2 py-1 shadow-sm">
          {projection.telemetry.attentionCount + projection.telemetry.wiltedCount > 0 ? (
            <Button size="xs-pill" variant="warning-outline" onClick={handleJumpToAttention}>
              <AlertCircleIcon />
              <span>
                {projection.telemetry.attentionCount + projection.telemetry.wiltedCount}{" "}
                <T>needs you</T>
              </span>
            </Button>
          ) : null}

          {projection.telemetry.workingCount > 0 ? (
            <Badge size="default" variant="info">
              {projection.telemetry.workingCount} <T>working</T>
            </Badge>
          ) : null}

          {projection.telemetry.ripeCount > 0 ? (
            <Badge size="default" variant="success">
              {projection.telemetry.ripeCount} <T>ready</T>
            </Badge>
          ) : null}

          <SharedTooltipTrigger
            render={
              <Button
                size="xs-pill"
                variant={showSettled ? "secondary" : "ghost"}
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
                size="icon-xs-pill"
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
                size="icon-xs-pill"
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

          <Button size="xs-pill" variant="default" onClick={handlePlantNew}>
            <PlusIcon />
            <span>
              <T>New thread</T>
            </span>
          </Button>
        </div>
      </header>

      {/* Bottom-left camera, building portals, and adaptive minimap */}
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

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="surface-glass flex items-center gap-0.5 rounded-full border border-border/60 p-1 shadow-sm">
            <SharedTooltipTrigger
              render={
                <Button
                  size="icon-xs-pill"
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
                  size="icon-xs-pill"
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
                  size="icon-xs-pill"
                  variant="ghost"
                  aria-label={gt`Zoom out`}
                  onClick={() => cameraHandleRef.current?.zoomBy(0.8)}
                >
                  <MinusIcon />
                </Button>
              }
              label={gt`Zoom out`}
            />
            {occupiedPlotCount >= 4 ? (
              <SharedTooltipTrigger
                render={
                  <Button
                    size="icon-xs-pill"
                    variant={showMinimap ? "secondary" : "ghost"}
                    aria-label={gt`Toggle minimap`}
                    onClick={() => setMinimapPreference(!showMinimap)}
                  >
                    <MapIcon />
                  </Button>
                }
                label={showMinimap ? gt`Hide minimap` : gt`Show minimap`}
              />
            ) : null}
          </div>

          <div className="surface-glass hidden items-center gap-0.5 rounded-full border border-border/60 p-1 shadow-sm sm:flex">
            {projection.buildings.map((building) => {
              const Icon =
                building.id === "post-office"
                  ? PullRequestGlyph.pullRequest
                  : building.id === "watermill"
                    ? WorkflowIcon
                    : building.id === "pier"
                      ? CompassIcon
                      : SettingsIcon;
              return (
                <Button
                  key={building.id}
                  size="xs-pill"
                  variant={hoveredBuildingId === building.id ? "secondary" : "ghost"}
                  onMouseEnter={() => setHoveredBuildingId(building.id)}
                  onMouseLeave={() => setHoveredBuildingId(null)}
                  onClick={() => handleSelectBuilding(building.id)}
                >
                  <Icon />
                  <span>{buildingLabels[building.id]}</span>
                  {building.count > 0 ? (
                    <Badge size="sm" variant="secondary">
                      {building.count}
                    </Badge>
                  ) : null}
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom-right T3-native Plot Inspector Card */}
      {selectedPlot ? (
        <aside className="surface-glass absolute right-3 bottom-3 z-20 flex w-80 max-w-sm flex-col gap-3 rounded-xl border border-border/60 p-3.5 shadow-lg">
          {selectedPlot.kind === "thread" ? (
            <ThreadPlotInspector
              plot={selectedPlot}
              stageLabel={stageLabel(selectedPlot.stage)}
              onClose={() => setSelectedPlotKey(null)}
              onOpen={() => openThreadPlot(selectedPlot)}
              onToggleSettle={() => {
                const ref = scopeThreadRef(selectedPlot.environmentId, selectedPlot.threadId);
                if (selectedPlot.stage === "settled") {
                  void threadActions.unsettleThread(ref);
                } else {
                  void threadActions.settleThread(ref);
                }
              }}
              onTogglePin={() => {
                const ref = scopeThreadRef(selectedPlot.environmentId, selectedPlot.threadId);
                if (selectedPlot.isPinned) {
                  void threadActions.unpinThread(ref);
                } else {
                  void threadActions.pinThread(ref);
                }
              }}
              onArchive={() => {
                const ref = scopeThreadRef(selectedPlot.environmentId, selectedPlot.threadId);
                void threadActions.archiveThread(ref);
                setSelectedPlotKey(null);
              }}
            />
          ) : selectedPlot.kind === "project" ? (
            <ProjectPlotInspector
              plot={selectedPlot}
              stageLabel={stageLabel(selectedPlot.stage)}
              onClose={() => setSelectedPlotKey(null)}
              onZoomIn={() => {
                setZoomedProjectKey(selectedPlot.key);
                setSelectedPlotKey(null);
                cameraHandleRef.current?.fitAll();
              }}
              onNewThread={() => {
                void handleNewThread(
                  scopeProjectRef(selectedPlot.environmentId, selectedPlot.projectId),
                );
              }}
              onOpenThread={(threadId) => {
                void navigate({
                  to: "/$environmentId/$threadId",
                  params: buildThreadRouteParams(
                    scopeThreadRef(selectedPlot.environmentId, threadId),
                  ),
                });
              }}
            />
          ) : null}
        </aside>
      ) : null}
    </SidebarInset>
  );
}

function ThreadPlotInspector({
  plot,
  stageLabel,
  onClose,
  onOpen,
  onToggleSettle,
  onTogglePin,
  onArchive,
}: {
  readonly plot: FarmThreadPlot;
  readonly stageLabel: string;
  readonly onClose: () => void;
  readonly onOpen: () => void;
  readonly onToggleSettle: () => void;
  readonly onTogglePin: () => void;
  readonly onArchive: () => void;
}) {
  const gt = useGT();
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={stageBadgeVariant(plot.stage)}>
              {stageLabel}
            </Badge>
            {plot.isWorktree ? (
              <Badge size="sm" variant="outline">
                <GitBranchIcon />
                <T>Worktree</T>
              </Badge>
            ) : null}
            {plot.pullRequestCount > 0 ? (
              <Badge size="sm" variant="info">
                <PullRequestGlyph.pullRequest />
                {plot.pullRequestCount}
              </Badge>
            ) : null}
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">{plot.label}</h2>
          <p className="truncate text-xs text-muted-foreground">
            {plot.projectTitle}
            {plot.branch ? ` · ${plot.branch}` : ""}
            {plot.modelLabel ? ` · ${plot.modelLabel}` : ""}
          </p>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close inspector`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="default" className="flex-1" onClick={onOpen}>
          <MessageSquareIcon />
          <span>
            <T>Open thread</T>
          </span>
        </Button>

        <SharedTooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={plot.stage === "settled" ? gt`Reopen thread` : gt`Settle thread`}
              onClick={onToggleSettle}
            >
              {plot.stage === "settled" ? <RotateCcwIcon /> : <CheckIcon />}
            </Button>
          }
          label={plot.stage === "settled" ? gt`Reopen` : gt`Settle`}
        />

        <SharedTooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={plot.isPinned ? gt`Unpin thread` : gt`Pin thread`}
              onClick={onTogglePin}
            >
              {plot.isPinned ? <PinOffIcon /> : <PinIcon />}
            </Button>
          }
          label={plot.isPinned ? gt`Unpin` : gt`Pin`}
        />

        <SharedTooltipTrigger
          render={
            <Button
              size="icon-sm"
              variant="ghost-destructive"
              aria-label={gt`Archive thread`}
              onClick={onArchive}
            >
              <ArchiveIcon />
            </Button>
          }
          label={gt`Archive`}
        />
      </div>
    </>
  );
}

function ProjectPlotInspector({
  plot,
  stageLabel,
  onClose,
  onZoomIn,
  onNewThread,
  onOpenThread,
}: {
  readonly plot: FarmProjectPlot;
  readonly stageLabel: string;
  readonly onClose: () => void;
  readonly onZoomIn: () => void;
  readonly onNewThread: () => void;
  readonly onOpenThread: (threadId: FarmThreadPlot["threadId"]) => void;
}) {
  const gt = useGT();
  const previewThreads = plot.threads.slice(0, 4);
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge size="sm" variant={stageBadgeVariant(plot.stage)}>
              {stageLabel}
            </Badge>
            <Badge size="sm" variant="secondary">
              {plot.threadCount} <T>threads</T>
            </Badge>
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">{plot.label}</h2>
          <p className="truncate text-xs text-muted-foreground">{plot.workspaceRoot}</p>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close inspector`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      {previewThreads.length > 0 ? (
        <div className="flex flex-col gap-1 border-y border-border/50 py-2">
          {previewThreads.map((thread) => (
            <Button
              key={thread.id}
              size="xs"
              variant="ghost"
              className="w-full justify-between"
              onClick={() => onOpenThread(thread.id)}
            >
              <span className="truncate">{thread.title}</span>
              <MessageSquareIcon />
            </Button>
          ))}
        </div>
      ) : null}

      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="default" className="flex-1" onClick={onZoomIn}>
          <ZoomInIcon />
          <span>
            <T>Inspect plot</T>
          </span>
        </Button>
        <Button size="sm" variant="outline" onClick={onNewThread}>
          <PlusIcon />
          <span>
            <T>New thread</T>
          </span>
        </Button>
      </div>
    </>
  );
}
