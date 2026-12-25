import { useAtomValue } from "@effect/atom-react";
import { inferProjectTitleFromPath } from "@t3tools/client-runtime/state/projects";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import { ClientActivityClientId } from "@t3tools/contracts/background";
import { ProjectId, type EnvironmentId, type ThreadId } from "@t3tools/contracts/baseSchemas";
import * as DateTime from "effect/DateTime";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { appAtomRegistry } from "../boot/atomRegistry";
import { isDesktopEnvironment, pickLocalFolder } from "../boot/desktopBridge";
import { randomUUID } from "../boot/uuid";
import {
  environmentHostPressureAtom,
  environmentPresentations,
  environmentProjects,
  environmentServerConfigsAtom,
  environmentShellStatusesAtom,
  environmentThreadShells,
  projectEnvironment,
  reportClientActivityCommand,
  threadEnvironment,
  workflowNeedsYouCountAtom,
} from "../boot/state";
import { FarmCanvas, type FarmCameraSnapshot, type FarmCanvasHandle } from "../farm/FarmCanvas";
import { FarmMinimap, type FarmMinimapHandle } from "../farm/FarmMinimap";
import {
  buildFarmSceneModel,
  classifyThreadStage,
  isThreadSettled,
  type FarmBuildingNode,
  type FarmGranularityPreference,
  type FarmPlotNode,
  type FarmZoomLevel,
} from "../farm/farmProjection";
import { openInClassic } from "../ui/ClassicBridge";
import {
  PixelButton,
  PixelModal,
  PixelToastStack,
  type PixelToastItem,
} from "../ui/PixelPrimitives";
import { BottomDock } from "./BottomDock";
import { CommandPalette } from "./CommandPalette";
import { LeftFarmDrawer } from "./LeftFarmDrawer";
import { PlantModal } from "./PlantModal";
import { RightPlotDrawer, type RightDrawerTab } from "./RightPlotDrawer";
import { TopHud } from "./TopHud";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  if (target.classList.contains("t3-ghostty-input")) return true;
  return false;
}

export function FarmApp() {
  const projects = useAtomValue(environmentProjects.projectsAtom);
  // Use quietThreadShellsAtom so 60fps streaming token ticks never rebuild the PixiJS scene
  const threads = useAtomValue(environmentThreadShells.quietThreadShellsAtom);
  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const shellStatusByEnv = useAtomValue(environmentShellStatusesAtom);
  const hostPressureByEnv = useAtomValue(environmentHostPressureAtom);
  const serverConfigs = useAtomValue(environmentServerConfigsAtom);
  const workflowNeedsYouCount = useAtomValue(workflowNeedsYouCountAtom);
  const clientIdRef = useRef(ClientActivityClientId.make(`farm-${randomUUID()}`));
  const [nowIso, setNowIso] = useState(() => new Date().toISOString());

  useEffect(() => {
    const id = window.setInterval(() => setNowIso(new Date().toISOString()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const canvasRef = useRef<FarmCanvasHandle | null>(null);
  const minimapRef = useRef<FarmMinimapHandle | null>(null);

  const [filterEnvironmentId, setFilterEnvironmentId] = useState<EnvironmentId | null>(null);
  const [granularityPreference, setGranularityPreference] =
    useState<FarmGranularityPreference>("auto");
  const [zoom, setZoom] = useState<FarmZoomLevel>({ level: "manor" });

  // Pull-out drawers (main viewport stays 100% pure farm canvas until user pulls drawers out)
  const [leftDrawerOpen, setLeftDrawerOpen] = useState(false);
  const [bottomDockExpanded, setBottomDockExpanded] = useState(true);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightDrawerTab>("chat");
  const [focusMode, setFocusMode] = useState(false);

  const [selectedThread, setSelectedThread] = useState<{
    readonly environmentId: EnvironmentId;
    readonly threadId: ThreadId;
  } | null>(null);
  const [rawSelectedPlotKey, setRawSelectedPlotKey] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    readonly key: string;
    readonly nonce: number;
  } | null>(null);

  const [plantModalState, setPlantModalState] = useState<{
    readonly open: boolean;
    readonly envId: EnvironmentId | null;
    readonly projectId: ProjectId | null;
  }>({ open: false, envId: null, projectId: null });
  const [addProjectOpen, setAddProjectOpen] = useState(false);
  const [newProjectPath, setNewProjectPath] = useState("");
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);

  const [toasts, setToasts] = useState<ReadonlyArray<PixelToastItem>>([]);

  const pushToast = useCallback((toast: Omit<PixelToastItem, "id">, durationMs = 5_000) => {
    const id = `toast-${randomUUID()}`;
    setToasts((prev) => [...prev.slice(-2), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((cur) => cur.filter((t) => t.id !== id));
    }, durationMs);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((cur) => cur.filter((t) => t.id !== id));
  }, []);

  // Keep server activity lease alive every 75s so hostPressure / provider-status stay live
  useEffect(() => {
    const clientKind = isDesktopEnvironment() ? ("desktop-renderer" as const) : ("web" as const);
    const sendLease = () => {
      const visible = document.visibilityState === "visible";
      const focused = document.hasFocus();
      for (const [envId, pres] of presentations.entries()) {
        if (pres.connection.phase !== "connected") continue;
        void runAtomCommand(appAtomRegistry, reportClientActivityCommand, {
          environmentId: envId,
          input: {
            environmentId: envId,
            clientId: clientIdRef.current,
            clientKind,
            visible,
            focused,
            recentlyInteracted: visible,
            appState: visible ? "active" : "background",
            scopes: [{ type: "server-config" }, { type: "provider-status" }],
            ttlMs: 120_000,
            observedAt: DateTime.nowUnsafe(),
          },
        });
      }
    };
    sendLease();
    const timer = window.setInterval(sendLease, 75_000);
    return () => window.clearInterval(timer);
  }, [presentations]);

  // Global keyboard shortcuts (Cmd+K, Cmd+B, F fit-all, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setLeftDrawerOpen((v) => !v);
      } else if (
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        e.key.toLowerCase() === "f" &&
        !commandPaletteOpen &&
        !plantModalState.open &&
        !addProjectOpen &&
        !focusMode &&
        !isEditableElement(e.target)
      ) {
        e.preventDefault();
        canvasRef.current?.fitAllPlots();
      } else if (e.key === "Escape") {
        if (commandPaletteOpen) setCommandPaletteOpen(false);
        else if (plantModalState.open) setPlantModalState((s) => ({ ...s, open: false }));
        else if (addProjectOpen) setAddProjectOpen(false);
        else if (focusMode) setFocusMode(false);
        else if (rightDrawerOpen) setRightDrawerOpen(false);
        else if (zoom.level === "plot") setZoom({ level: "manor" });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    commandPaletteOpen,
    plantModalState.open,
    addProjectOpen,
    focusMode,
    rightDrawerOpen,
    zoom.level,
  ]);

  const workflowsEnabled = useMemo(() => {
    for (const cfg of serverConfigs.values()) {
      if (cfg.settings.workflowsEnabled) return true;
    }
    return false;
  }, [serverConfigs]);

  const scene = useMemo(
    () =>
      buildFarmSceneModel({
        projects,
        threads,
        presentations,
        shellStatusByEnv,
        hostPressureByEnv,
        workflowNeedsYouCount,
        workflowsEnabled,
        filterEnvironmentId,
        granularityPreference,
        zoom,
        nowIso,
      }),
    [
      projects,
      threads,
      presentations,
      shellStatusByEnv,
      hostPressureByEnv,
      workflowNeedsYouCount,
      workflowsEnabled,
      filterEnvironmentId,
      granularityPreference,
      zoom,
      nowIso,
    ],
  );

  const selectedShell = useMemo(() => {
    if (!selectedThread) return null;
    return (
      threads.find(
        (t) => t.environmentId === selectedThread.environmentId && t.id === selectedThread.threadId,
      ) ?? null
    );
  }, [threads, selectedThread]);

  const selectedProject = useMemo(() => {
    if (!selectedShell) return null;
    return (
      projects.find(
        (p) => p.environmentId === selectedShell.environmentId && p.id === selectedShell.projectId,
      ) ?? null
    );
  }, [projects, selectedShell]);

  // Resolve real plot key cleanly across both "projects" and "threads" granularities
  const effectiveSelectedPlotKey = useMemo(() => {
    if (rawSelectedPlotKey && scene.plots.some((p) => p.key === rawSelectedPlotKey)) {
      return rawSelectedPlotKey;
    }
    if (!selectedShell) return rawSelectedPlotKey;
    const threadKey = `thread:${selectedShell.environmentId}:${selectedShell.id}`;
    if (scene.plots.some((p) => p.key === threadKey)) return threadKey;
    const projectKey = `project:${selectedShell.environmentId}:${selectedShell.projectId}`;
    if (scene.plots.some((p) => p.key === projectKey)) return projectKey;
    return rawSelectedPlotKey;
  }, [rawSelectedPlotKey, selectedShell, scene.plots]);

  const viewportInsets = useMemo(
    () => ({
      left: leftDrawerOpen ? 298 : 0,
      right: rightDrawerOpen && !focusMode ? 612 : 0,
    }),
    [leftDrawerOpen, rightDrawerOpen, focusMode],
  );

  const resolvePlotKeyForThread = useCallback(
    (envId: EnvironmentId, threadId: ThreadId): string => {
      const threadPlotKey = `thread:${envId}:${threadId}`;
      if (scene.plots.some((p) => p.key === threadPlotKey)) return threadPlotKey;
      const found = threads.find((t) => t.environmentId === envId && t.id === threadId);
      if (found) {
        const projKey = `project:${found.environmentId}:${found.projectId}`;
        if (scene.plots.some((p) => p.key === projKey)) return projKey;
      }
      return threadPlotKey;
    },
    [scene.plots, threads],
  );

  const openThreadDrawer = (
    envId: EnvironmentId,
    threadId: ThreadId,
    tab: RightDrawerTab = "chat",
    shouldFly = true,
  ) => {
    const plotKey = resolvePlotKeyForThread(envId, threadId);
    setSelectedThread({ environmentId: envId, threadId });
    setRawSelectedPlotKey(plotKey);
    setRightTab(tab);
    setRightDrawerOpen(true);
    if (shouldFly) {
      setFocusTarget({ key: plotKey, nonce: Date.now() });
    }
  };

  const handleSelectPlot = (plot: FarmPlotNode) => {
    setRawSelectedPlotKey(plot.key);
    if (plot.kind === "new-action") {
      setPlantModalState({
        open: true,
        envId: plot.environmentId,
        projectId: plot.projectId,
      });
      return;
    }
    if (plot.kind === "thread" && plot.environmentId && plot.threadId) {
      openThreadDrawer(plot.environmentId, plot.threadId, "chat", true);
      return;
    }
    if (plot.kind === "project" && plot.environmentId && plot.projectId) {
      if (plot.threadId) {
        openThreadDrawer(plot.environmentId, plot.threadId, "chat", true);
      } else {
        setPlantModalState({
          open: true,
          envId: plot.environmentId,
          projectId: plot.projectId,
        });
      }
    }
  };

  const handleDoubleClickPlot = (plot: FarmPlotNode) => {
    if (plot.kind === "project" && plot.environmentId && plot.projectId) {
      setZoom({ level: "plot", environmentId: plot.environmentId, projectId: plot.projectId });
      setRightDrawerOpen(false);
    } else {
      handleSelectPlot(plot);
    }
  };

  const handleClickBuilding = (building: FarmBuildingNode) => {
    switch (building.id) {
      case "post-office":
        openInClassic({ kind: "pull-requests" });
        break;
      case "watermill":
        openInClassic({ kind: "workflows" });
        break;
      case "pier":
        openInClassic({ kind: "settings", section: "connections" });
        break;
      case "tool-shed":
        openInClassic({ kind: "settings", section: "general" });
        break;
    }
  };

  const handleJumpAttention = () => {
    const urgent = threads.find((t) => {
      const { stage } = classifyThreadStage(t);
      return stage === "user_only" || stage === "approval" || stage === "input";
    });
    if (urgent) {
      openThreadDrawer(urgent.environmentId, urgent.id, "chat", true);
    } else {
      const ripe = threads.find((t) => classifyThreadStage(t).stage === "ripe");
      if (ripe) {
        openThreadDrawer(ripe.environmentId, ripe.id, "chat", true);
      } else {
        setLeftDrawerOpen(true);
      }
    }
  };

  const handleSettleWithUndo = (envId: EnvironmentId, threadId: ThreadId) => {
    const found = threads.find((t) => t.environmentId === envId && t.id === threadId);
    void runAtomCommand(appAtomRegistry, threadEnvironment.settle, {
      environmentId: envId,
      input: { threadId },
    });
    pushToast({
      message: `已收获「${found?.title || "任务"}」入仓 (Settled)`,
      tone: "amber",
      actionLabel: "撤销",
      onAction: () => {
        void runAtomCommand(appAtomRegistry, threadEnvironment.unsettle, {
          environmentId: envId,
          input: { threadId, reason: "user" },
        });
      },
    });
  };

  const handleAddProjectFolder = async () => {
    const envId =
      filterEnvironmentId ?? projects[0]?.environmentId ?? [...presentations.keys()][0] ?? null;
    if (!envId) return;
    const picked = await pickLocalFolder();
    if (picked) {
      const title = inferProjectTitleFromPath(picked);
      const res = await runAtomCommand(appAtomRegistry, projectEnvironment.create, {
        environmentId: envId,
        input: {
          projectId: ProjectId.make(randomUUID()),
          title,
          workspaceRoot: picked,
        },
      });
      if (res._tag === "Success") {
        pushToast({ message: `已开垦新地块「${title}」`, tone: "green" }, 3500);
      }
      return;
    }
    setAddProjectOpen(true);
  };

  const handleEnsureScratch = async () => {
    const envId =
      filterEnvironmentId ?? projects[0]?.environmentId ?? [...presentations.keys()][0] ?? null;
    if (!envId) return;
    const res = await runAtomCommand(appAtomRegistry, projectEnvironment.openScratch, {
      environmentId: envId,
      input: {},
    });
    if (res._tag === "Success") {
      setPlantModalState({
        open: true,
        envId,
        projectId: res.value.id,
      });
    }
  };

  const handleCameraSnapshot = useCallback((snapshot: FarmCameraSnapshot) => {
    minimapRef.current?.draw(snapshot);
  }, []);

  const canSettleSelected = selectedShell !== null && !isThreadSettled(selectedShell);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#2b1a14]">
      {/* Main full-screen viewport: Pure Isometric Pixel Farm Canvas */}
      <FarmCanvas
        canvasRef={canvasRef}
        scene={scene}
        selectedPlotKey={effectiveSelectedPlotKey}
        focusTarget={focusTarget}
        viewportInsets={viewportInsets}
        onSelectPlot={handleSelectPlot}
        onDoubleClickPlot={handleDoubleClickPlot}
        onClickBuilding={handleClickBuilding}
        onCameraSnapshot={handleCameraSnapshot}
      />

      {/* Spatial Minimap for 12-30+ plot navigation (zero 60fps React churn) */}
      {!focusMode && (
        <FarmMinimap
          minimapRef={minimapRef}
          plotCount={scene.plots.length}
          selectedPlotKey={effectiveSelectedPlotKey}
          leftOffsetPx={leftDrawerOpen ? 298 : 0}
          onPanToWorld={(wx, wy) => canvasRef.current?.panToWorld(wx, wy, true)}
        />
      )}

      {/* Minimal Top Real Telemetry HUD */}
      <TopHud
        scene={scene}
        presentations={presentations}
        shellStatusByEnv={shellStatusByEnv}
        filterEnvironmentId={filterEnvironmentId}
        onChangeFilterEnvironment={setFilterEnvironmentId}
        granularityPreference={granularityPreference}
        onChangeGranularity={setGranularityPreference}
        zoom={zoom}
        onExitPlotZoom={() => setZoom({ level: "manor" })}
        leftDrawerOpen={leftDrawerOpen}
        onToggleLeftDrawer={() => setLeftDrawerOpen((v) => !v)}
        onJumpAttention={handleJumpAttention}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      {/* Pull-out Left Farm Navigation Drawer */}
      <LeftFarmDrawer
        open={leftDrawerOpen}
        nowIso={nowIso}
        onClose={() => setLeftDrawerOpen(false)}
        projects={projects}
        threads={threads}
        selectedThreadKey={
          selectedThread ? `${selectedThread.environmentId}:${selectedThread.threadId}` : null
        }
        onSelectThread={(envId, tid) => openThreadDrawer(envId, tid, "chat", true)}
        onZoomProject={(envId, pid) => {
          setZoom({ level: "plot", environmentId: envId, projectId: pid });
          setLeftDrawerOpen(false);
        }}
        onOpenPlantModal={(envId, pid) =>
          setPlantModalState({
            open: true,
            envId: envId ?? filterEnvironmentId ?? [...presentations.keys()][0] ?? null,
            projectId: pid ?? null,
          })
        }
        onAddProjectFolder={() => void handleAddProjectFolder()}
        onEnsureScratch={() => void handleEnsureScratch()}
      />

      {/* Pull-out Right Professional T3 Plot Workbench Drawer */}
      <RightPlotDrawer
        open={rightDrawerOpen}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((v) => !v)}
        onClose={() => {
          setFocusMode(false);
          setRightDrawerOpen(false);
        }}
        activeTab={rightTab}
        onChangeTab={setRightTab}
        environmentId={selectedThread?.environmentId ?? null}
        threadId={selectedThread?.threadId ?? null}
        shell={selectedShell}
        project={selectedProject}
        onSettleWithUndo={handleSettleWithUndo}
        onSelectThread={(envId, tid) => openThreadDrawer(envId, tid, "chat", true)}
      />

      {/* Pull-out Bottom Action Dock */}
      {!focusMode && (
        <BottomDock
          expanded={bottomDockExpanded}
          onToggleExpanded={() => setBottomDockExpanded((v) => !v)}
          telemetry={scene.telemetry}
          canSettleSelected={canSettleSelected}
          hasSelectedThread={selectedThread !== null}
          workflowsEnabled={workflowsEnabled}
          onOpenPlant={() =>
            setPlantModalState({
              open: true,
              envId:
                zoom.level === "plot"
                  ? zoom.environmentId
                  : (filterEnvironmentId ?? [...presentations.keys()][0] ?? null),
              projectId: zoom.level === "plot" ? zoom.projectId : null,
            })
          }
          onJumpAttention={handleJumpAttention}
          onSettleSelected={() => {
            if (selectedThread) {
              handleSettleWithUndo(selectedThread.environmentId, selectedThread.threadId);
            }
          }}
          onOpenTerminalTab={() => {
            if (selectedThread) {
              setRightTab("terminal");
              setRightDrawerOpen(true);
            }
          }}
        />
      )}

      {/* Unified Pixel Toast Stack (incl. 5-second Undo Harvest) */}
      <PixelToastStack toasts={toasts} onDismiss={dismissToast} />

      {/* Modals */}
      <PlantModal
        open={plantModalState.open}
        onClose={() => setPlantModalState((s) => ({ ...s, open: false }))}
        projects={projects}
        defaultEnvironmentId={plantModalState.envId}
        defaultProjectId={plantModalState.projectId}
        onPlanted={(envId, tid) => openThreadDrawer(envId, tid, "chat", true)}
      />

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        projects={projects}
        threads={threads}
        onSelectThread={(envId, tid) => openThreadDrawer(envId, tid, "chat", true)}
        onZoomProject={(envId, pid) =>
          setZoom({ level: "plot", environmentId: envId, projectId: pid })
        }
        onOpenPlant={() =>
          setPlantModalState({
            open: true,
            envId: filterEnvironmentId ?? [...presentations.keys()][0] ?? null,
            projectId: null,
          })
        }
        onToggleFocus={() => setFocusMode((v) => !v)}
      />

      {addProjectOpen && (
        <PixelModal title="添加项目目录" onClose={() => setAddProjectOpen(false)}>
          <div className="space-y-3">
            <p className="text-xs text-[#5c3e2c]">
              输入宿主机上的绝对文件夹路径（支持普通文件夹或 Git 仓库）。
            </p>
            <input
              type="text"
              value={newProjectPath}
              onChange={(e) => setNewProjectPath(e.target.value)}
              placeholder="/Users/you/projects/my-folder"
              className="px-frame-inset select-text-ok w-full px-2.5 py-1.5 font-code text-xs"
            />
            <div className="flex justify-end gap-2">
              <PixelButton onClick={() => setAddProjectOpen(false)}>取消</PixelButton>
              <PixelButton
                variant="green"
                disabled={!newProjectPath.trim()}
                onClick={async () => {
                  const envId =
                    filterEnvironmentId ??
                    projects[0]?.environmentId ??
                    [...presentations.keys()][0];
                  if (!envId) return;
                  const workspaceRoot = newProjectPath.trim();
                  const title = inferProjectTitleFromPath(workspaceRoot);
                  const res = await runAtomCommand(appAtomRegistry, projectEnvironment.create, {
                    environmentId: envId,
                    input: {
                      projectId: ProjectId.make(randomUUID()),
                      title,
                      workspaceRoot,
                    },
                  });
                  if (res._tag === "Success") {
                    pushToast({ message: `已开垦新地块「${title}」`, tone: "green" }, 3500);
                  }
                  setNewProjectPath("");
                  setAddProjectOpen(false);
                }}
              >
                添加地块
              </PixelButton>
            </div>
          </div>
        </PixelModal>
      )}
    </div>
  );
}
