import { useGT } from "gt-react";
import { useEffect, useRef } from "react";
import { observeResize } from "~/lib/observeResize";
import {
  FARM_ASSET_URLS,
  FARM_HELPER_WALK_POINTS,
  FARM_LOGICAL_HEIGHT,
  FARM_LOGICAL_WIDTH,
  FARM_TREE_PITS,
  type FarmBedSpriteKey,
  type FarmBuildingId,
  type FarmCropSpriteKey,
  type FarmHelperSpriteKey,
  type FarmTreeSpecies,
} from "./farmSceneMeta";
import type { FarmBuildingTelemetry, FarmHelperActor, FarmPlotItem } from "./farmProjection";
import { drawFarmForegroundVfx, drawFarmWaterVfx, type FarmVfxPlotEmitter } from "./farmVfx";

export interface FarmCameraSnapshot {
  readonly viewLeft: number;
  readonly viewTop: number;
  readonly viewWidth: number;
  readonly viewHeight: number;
  readonly zoom: number;
}

export interface FarmCameraHandle {
  readonly fitAll: () => void;
  readonly zoomBy: (factor: number) => void;
  readonly panToLogical: (u: number, v: number, zoom?: number) => void;
}

interface FarmAssetBundle {
  master: HTMLImageElement | null;
  beds: Partial<Record<FarmBedSpriteKey, HTMLImageElement>>;
  crops: Partial<Record<FarmCropSpriteKey, HTMLImageElement>>;
  trees: Partial<Record<FarmTreeSpecies, HTMLImageElement>>;
  helpers: Partial<Record<FarmHelperSpriteKey, HTMLImageElement>>;
}

interface FarmCanvas25DProps {
  readonly plots: ReadonlyArray<FarmPlotItem>;
  readonly buildings: ReadonlyArray<FarmBuildingTelemetry>;
  readonly helpers: ReadonlyArray<FarmHelperActor>;
  readonly activeWorkCount: number;
  readonly selectedPlotKey: string | null;
  readonly hoveredBuildingId: FarmBuildingId | null;
  readonly buildingLabels: Readonly<Record<FarmBuildingId, string>>;
  readonly emptyPlotLabel: string;
  readonly cameraHandleRef: React.MutableRefObject<FarmCameraHandle | null>;
  readonly onSelectPlot: (plot: FarmPlotItem | null) => void;
  readonly onActivatePlot: (plot: FarmPlotItem) => void;
  readonly onSelectBuilding: (buildingId: FarmBuildingId) => void;
  readonly onHoverBuilding: (buildingId: FarmBuildingId | null) => void;
  readonly onCameraChange?: (snapshot: FarmCameraSnapshot) => void;
}

function loadImage(src: string, onLoad: (image: HTMLImageElement) => void): void {
  const image = new Image();
  image.decoding = "async";
  image.onload = () => onLoad(image);
  image.src = src;
}

function isInsideIsoDiamond(
  px: number,
  py: number,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
): boolean {
  const dx = Math.abs(px - cx) / halfW;
  const dy = Math.abs(py - cy) / halfH;
  return dx + dy <= 1;
}

function drawIsoDiamondOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfW: number,
  halfH: number,
  strokeStyle: string,
  fillStyle?: string,
): void {
  const x = Math.round(cx);
  const y = Math.round(cy);
  ctx.beginPath();
  ctx.moveTo(x, y - halfH);
  ctx.lineTo(x + halfW, y);
  ctx.lineTo(x, y + halfH);
  ctx.lineTo(x - halfW, y);
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawRetinaPill(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  text: string,
  options: {
    readonly bg: string;
    readonly fg: string;
    readonly border: string;
    readonly fontSize?: number;
    readonly bold?: boolean;
    readonly padX?: number;
    readonly height?: number;
  },
): void {
  const fontSize = options.fontSize ?? 11;
  const height = options.height ?? 20;
  const padX = options.padX ?? 7;
  ctx.font = `${options.bold ? "600" : "500"} ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const textWidth = Math.ceil(ctx.measureText(text).width);
  const boxW = textWidth + padX * 2;
  const x = Math.round(sx - boxW / 2);
  const y = Math.round(sy - height / 2);
  const radius = Math.min(height / 2, 7);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, height, radius);
  ctx.fillStyle = options.bg;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = options.border;
  ctx.stroke();
  ctx.fillStyle = options.fg;
  ctx.fillText(text, Math.round(sx), Math.round(sy + 0.5));
  ctx.restore();
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1))}…`;
}

function computePatrolPosition(
  offset: number,
  timeSec: number,
): {
  readonly u: number;
  readonly v: number;
  readonly facingLeft: boolean;
} {
  const pts = FARM_HELPER_WALK_POINTS;
  const total = pts.length;
  const raw = ((timeSec * 0.055 + offset) % 1) * total;
  const idx = Math.floor(raw) % total;
  const nextIdx = (idx + 1) % total;
  const frac = raw - Math.floor(raw);
  const a = pts[idx]!;
  const b = pts[nextIdx]!;
  return {
    u: a.u + (b.u - a.u) * frac,
    v: a.v + (b.v - a.v) * frac,
    facingLeft: b.u < a.u,
  };
}

export function FarmCanvas25D({
  plots,
  buildings,
  helpers,
  activeWorkCount,
  selectedPlotKey,
  hoveredBuildingId,
  buildingLabels,
  emptyPlotLabel,
  cameraHandleRef,
  onSelectPlot,
  onActivatePlot,
  onSelectBuilding,
  onHoverBuilding,
  onCameraChange,
}: FarmCanvas25DProps) {
  const gt = useGT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const propsRef = useRef({
    plots,
    buildings,
    helpers,
    activeWorkCount,
    selectedPlotKey,
    hoveredBuildingId,
    buildingLabels,
    emptyPlotLabel,
    onSelectPlot,
    onActivatePlot,
    onSelectBuilding,
    onHoverBuilding,
    onCameraChange,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps imperative requestAnimationFrame canvas loop synced with latest props
  useEffect(() => {
    propsRef.current = {
      plots,
      buildings,
      helpers,
      activeWorkCount,
      selectedPlotKey,
      hoveredBuildingId,
      buildingLabels,
      emptyPlotLabel,
      onSelectPlot,
      onActivatePlot,
      onSelectBuilding,
      onHoverBuilding,
      onCameraChange,
    };
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- manages 2D canvas RAF loop, pointer/wheel listeners, and ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const assets: FarmAssetBundle = {
      master: null,
      beds: {},
      crops: {},
      trees: {},
      helpers: {},
    };

    loadImage(FARM_ASSET_URLS.master, (img) => {
      assets.master = img;
    });
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.beds) as Array<
      [FarmBedSpriteKey, string]
    >) {
      loadImage(url, (img) => {
        assets.beds[key] = img;
      });
    }
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.crops) as Array<
      [FarmCropSpriteKey, string]
    >) {
      loadImage(url, (img) => {
        assets.crops[key] = img;
      });
    }
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.trees) as Array<
      [FarmTreeSpecies, string]
    >) {
      loadImage(url, (img) => {
        assets.trees[key] = img;
      });
    }
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.helpers) as Array<
      [FarmHelperSpriteKey, string]
    >) {
      loadImage(url, (img) => {
        assets.helpers[key] = img;
      });
    }

    const camera = {
      cx: FARM_LOGICAL_WIDTH / 2,
      cy: FARM_LOGICAL_HEIGHT / 2,
      zoom: 1.0,
      targetCx: FARM_LOGICAL_WIDTH / 2,
      targetCy: FARM_LOGICAL_HEIGHT / 2,
      targetZoom: 1.0,
      baseScale: 1.0,
      width: 1,
      height: 1,
      dpr: 1,
      initialized: false,
    };

    const pointer = {
      dragging: false,
      moved: false,
      downX: 0,
      downY: 0,
      lastX: 0,
      lastY: 0,
      hoveredPlotKey: null as string | null,
      hoveredBuilding: null as FarmBuildingId | null,
      lastClickTime: 0,
      lastClickPlotKey: null as string | null,
    };

    // Fit full 640x360 manor by default so all 4 buildings and all 30 plot slots stay visible.
    const computeBaseScale = (w: number, h: number) =>
      Math.min(w / FARM_LOGICAL_WIDTH, h / FARM_LOGICAL_HEIGHT);

    const clampCamera = () => {
      camera.targetZoom = Math.min(3.8, Math.max(0.88, camera.targetZoom));
      const scale = camera.baseScale * camera.targetZoom;
      const halfVisW = camera.width / (2 * scale);
      const halfVisH = camera.height / (2 * scale);
      const padX = 56;
      const padY = 48;
      const minX = Math.min(FARM_LOGICAL_WIDTH / 2, halfVisW - padX);
      const maxX = Math.max(FARM_LOGICAL_WIDTH / 2, FARM_LOGICAL_WIDTH - halfVisW + padX);
      const minY = Math.min(FARM_LOGICAL_HEIGHT / 2, halfVisH - padY);
      const maxY = Math.max(FARM_LOGICAL_HEIGHT / 2, FARM_LOGICAL_HEIGHT - halfVisH + padY);
      camera.targetCx = Math.min(maxX, Math.max(minX, camera.targetCx));
      camera.targetCy = Math.min(maxY, Math.max(minY, camera.targetCy));
    };

    const fitAll = () => {
      camera.targetCx = FARM_LOGICAL_WIDTH / 2;
      camera.targetCy = FARM_LOGICAL_HEIGHT / 2;
      camera.targetZoom = 1.0;
      clampCamera();
    };

    cameraHandleRef.current = {
      fitAll,
      zoomBy: (factor: number) => {
        camera.targetZoom *= factor;
        clampCamera();
      },
      panToLogical: (u: number, v: number, zoom?: number) => {
        camera.targetCx = u;
        camera.targetCy = v;
        if (zoom !== undefined) camera.targetZoom = zoom;
        clampCamera();
      },
    };

    const syncSize = (width: number, height: number) => {
      const nextW = Math.max(1, Math.round(width));
      const nextH = Math.max(1, Math.round(height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      camera.width = nextW;
      camera.height = nextH;
      camera.dpr = dpr;
      camera.baseScale = computeBaseScale(nextW, nextH);
      canvas.width = Math.round(nextW * dpr);
      canvas.height = Math.round(nextH * dpr);
      if (!camera.initialized) {
        camera.initialized = true;
        camera.cx = FARM_LOGICAL_WIDTH / 2;
        camera.cy = FARM_LOGICAL_HEIGHT / 2;
        camera.targetCx = camera.cx;
        camera.targetCy = camera.cy;
        camera.zoom = 1.0;
        camera.targetZoom = 1.0;
      }
      clampCamera();
    };

    const rect = container.getBoundingClientRect();
    syncSize(rect.width, rect.height);
    const stopResize = observeResize(container, ([entry]) => {
      if (!entry) return;
      syncSize(entry.contentRect.width, entry.contentRect.height);
    });

    const screenToLogical = (clientX: number, clientY: number) => {
      const bounds = canvas.getBoundingClientRect();
      const sx = clientX - bounds.left;
      const sy = clientY - bounds.top;
      const scale = camera.baseScale * camera.zoom;
      return {
        u: camera.cx + (sx - camera.width / 2) / scale,
        v: camera.cy + (sy - camera.height / 2) / scale,
      };
    };

    const logicalToScreen = (u: number, v: number, scale: number) => ({
      sx: camera.width / 2 + (u - camera.cx) * scale,
      sy: camera.height / 2 + (v - camera.cy) * scale,
    });

    const hitTest = (u: number, v: number) => {
      const current = propsRef.current;
      const sortedPlots = [...current.plots].sort((a, b) => b.anchor.v - a.anchor.v);
      for (const plot of sortedPlots) {
        if (isInsideIsoDiamond(u, v, plot.anchor.u, plot.anchor.v + 1, 22, 12)) {
          return { kind: "plot" as const, plot };
        }
      }
      for (const building of current.buildings) {
        if (
          Math.abs(u - building.u) <= building.hitRadiusX &&
          Math.abs(v - building.v) <= building.hitRadiusY
        ) {
          return { kind: "building" as const, building };
        }
      }
      return null;
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      canvas.setPointerCapture(event.pointerId);
      pointer.dragging = true;
      pointer.moved = false;
      pointer.downX = event.clientX;
      pointer.downY = event.clientY;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (pointer.dragging) {
        const dx = event.clientX - pointer.lastX;
        const dy = event.clientY - pointer.lastY;
        if (Math.hypot(event.clientX - pointer.downX, event.clientY - pointer.downY) > 4) {
          pointer.moved = true;
        }
        pointer.lastX = event.clientX;
        pointer.lastY = event.clientY;
        const scale = camera.baseScale * camera.zoom;
        camera.targetCx -= dx / scale;
        camera.targetCy -= dy / scale;
        clampCamera();
        canvas.style.cursor = "grabbing";
        return;
      }

      const { u, v } = screenToLogical(event.clientX, event.clientY);
      const hit = hitTest(u, v);
      const nextPlotKey = hit?.kind === "plot" ? hit.plot.key : null;
      const nextBuilding = hit?.kind === "building" ? hit.building.id : null;
      pointer.hoveredPlotKey = nextPlotKey;
      if (pointer.hoveredBuilding !== nextBuilding) {
        pointer.hoveredBuilding = nextBuilding;
        propsRef.current.onHoverBuilding(nextBuilding);
      }
      canvas.style.cursor = hit ? "pointer" : "grab";
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (!pointer.dragging) return;
      pointer.dragging = false;
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      if (pointer.moved) {
        canvas.style.cursor = "grab";
        return;
      }
      const { u, v } = screenToLogical(event.clientX, event.clientY);
      const hit = hitTest(u, v);
      if (!hit) {
        propsRef.current.onSelectPlot(null);
        return;
      }
      if (hit.kind === "building") {
        propsRef.current.onSelectBuilding(hit.building.id);
        return;
      }
      const now = performance.now();
      const isDouble =
        pointer.lastClickPlotKey === hit.plot.key && now - pointer.lastClickTime < 340;
      pointer.lastClickPlotKey = hit.plot.key;
      pointer.lastClickTime = now;
      if (isDouble || hit.plot.kind === "empty") {
        propsRef.current.onActivatePlot(hit.plot);
      } else {
        propsRef.current.onSelectPlot(hit.plot);
      }
    };

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const before = screenToLogical(event.clientX, event.clientY);
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      camera.targetZoom = Math.min(3.8, Math.max(0.88, camera.targetZoom * factor));
      const bounds = canvas.getBoundingClientRect();
      const sx = event.clientX - bounds.left;
      const sy = event.clientY - bounds.top;
      const nextScale = camera.baseScale * camera.targetZoom;
      camera.targetCx = before.u - (sx - camera.width / 2) / nextScale;
      camera.targetCy = before.v - (sy - camera.height / 2) / nextScale;
      clampCamera();
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("wheel", handleWheel, { passive: false });

    let lastCameraReport = 0;
    let rafId = 0;

    const renderFrame = (nowMs: number) => {
      const timeSec = nowMs * 0.001;
      const current = propsRef.current;

      camera.cx += (camera.targetCx - camera.cx) * 0.18;
      camera.cy += (camera.targetCy - camera.cy) * 0.18;
      camera.zoom += (camera.targetZoom - camera.zoom) * 0.18;

      const scale = camera.baseScale * camera.zoom;

      if (current.onCameraChange && nowMs - lastCameraReport > 80) {
        lastCameraReport = nowMs;
        const viewWidth = camera.width / scale;
        const viewHeight = camera.height / scale;
        current.onCameraChange({
          viewLeft: camera.cx - viewWidth / 2,
          viewTop: camera.cy - viewHeight / 2,
          viewWidth,
          viewHeight,
          zoom: camera.zoom,
        });
      }

      ctx.save();
      ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;

      // Seamless olive-sage meadow backdrop matching exact sampled Master_DP.png edge RGB (#7b813e)
      ctx.fillStyle = "#7b813e";
      ctx.fillRect(0, 0, camera.width, camera.height);

      ctx.save();
      ctx.translate(camera.width / 2, camera.height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-camera.cx, -camera.cy);

      // 1. Studio nb3 V6.2 2:1 isometric master world
      if (assets.master) {
        ctx.drawImage(assets.master, 0, 0, FARM_LOGICAL_WIDTH, FARM_LOGICAL_HEIGHT);
        // Softly feather top and bottom logical borders into the outer meadow canvas
        const topGrad = ctx.createLinearGradient(0, 0, 0, 18);
        topGrad.addColorStop(0, "rgba(123, 129, 62, 0.92)");
        topGrad.addColorStop(1, "rgba(123, 129, 62, 0)");
        ctx.fillStyle = topGrad;
        ctx.fillRect(0, 0, FARM_LOGICAL_WIDTH, 18);

        const botGrad = ctx.createLinearGradient(
          0,
          FARM_LOGICAL_HEIGHT - 18,
          0,
          FARM_LOGICAL_HEIGHT,
        );
        botGrad.addColorStop(0, "rgba(123, 129, 62, 0)");
        botGrad.addColorStop(1, "rgba(123, 129, 62, 0.92)");
        ctx.fillStyle = botGrad;
        ctx.fillRect(0, FARM_LOGICAL_HEIGHT - 18, FARM_LOGICAL_WIDTH, 18);
      }

      // 2. Canal & spillway water VFX
      drawFarmWaterVfx(ctx, timeSec);

      // 3. Build 2.5D Y-sorted draw queue: plots, CC0 helpers/pets, and 9 hand-pixeled trees
      const drawables: Array<{ readonly sortY: number; readonly draw: () => void }> = [];
      const vfxEmitters: FarmVfxPlotEmitter[] = [];

      const hoveredPlot =
        current.plots.find((p) => p.key === pointer.hoveredPlotKey) ??
        current.plots.find((p) => p.key === current.selectedPlotKey) ??
        null;

      for (const plot of current.plots) {
        const isHovered = plot.key === pointer.hoveredPlotKey;

        if (plot.kind !== "empty") {
          if (plot.stage === "working" || plot.stage === "ripe" || plot.stage === "attention") {
            vfxEmitters.push({
              u: plot.anchor.u,
              v: plot.anchor.v,
              kind: plot.stage,
              phase: (plot.slotIndex * 0.17) % 1,
            });
          }
        }

        drawables.push({
          sortY: plot.anchor.v,
          draw: () => {
            const bedImg = assets.beds[plot.bedSprite];
            const bedScale = 0.68;
            if (bedImg) {
              const bw = Math.round(bedImg.width * bedScale);
              const bh = Math.round(bedImg.height * bedScale);
              ctx.save();
              if (plot.kind === "empty") ctx.globalAlpha = isHovered ? 0.92 : 0.6;
              ctx.drawImage(
                bedImg,
                Math.round(plot.anchor.u - bw / 2),
                Math.round(plot.anchor.v - bh * 0.66),
                bw,
                bh,
              );
              ctx.restore();
            }

            if (plot.cropSprite) {
              const cropImg = assets.crops[plot.cropSprite];
              if (cropImg) {
                const cropScale = 0.66;
                const cw = Math.round(cropImg.width * cropScale);
                const ch = Math.round(cropImg.height * cropScale);
                const sway =
                  plot.stage === "working"
                    ? Math.round(Math.sin(timeSec * 3.8 + plot.slotIndex) * 0.8)
                    : plot.stage === "ripe"
                      ? Math.round(Math.sin(timeSec * 1.6 + plot.slotIndex * 0.9) * 0.5)
                      : 0;
                ctx.drawImage(
                  cropImg,
                  Math.round(plot.anchor.u - cw / 2 + sway),
                  Math.round(plot.anchor.v - ch * 0.88 - 2),
                  cw,
                  ch,
                );
              }
            }
          },
        });
      }

      // Authentic CC0 nb3 helpers & pets
      for (const helper of current.helpers) {
        let hx = helper.anchorU;
        let hy = helper.anchorV;
        let facingLeft = false;
        let hop = 0;

        if (helper.mode === "patrol") {
          const pos = computePatrolPosition(helper.patrolOffset, timeSec);
          hx = pos.u;
          hy = pos.v;
          facingLeft = pos.facingLeft;
          hop = Math.abs(Math.sin(timeSec * 5.2 + helper.patrolOffset * 10)) * 1.4;
        } else {
          hop = Math.abs(Math.sin(timeSec * 3.8 + helper.patrolOffset * 8)) * 1.0;
        }

        drawables.push({
          sortY: hy + 1,
          draw: () => {
            const img = assets.helpers[helper.sprite];
            if (!img) return;
            const targetH = helper.sprite.startsWith("pet_") ? 19 : 22;
            const targetW = Math.round((img.width / img.height) * targetH);
            const drawX = Math.round(hx);
            const drawY = Math.round(hy - hop);

            ctx.fillStyle = "rgba(30, 34, 24, 0.32)";
            ctx.fillRect(drawX - 5, Math.round(hy) - 1, 10, 3);

            ctx.save();
            ctx.translate(drawX, drawY);
            if (facingLeft) ctx.scale(-1, 1);
            ctx.drawImage(img, -Math.round(targetW / 2), -targetH + 2, targetW, targetH);
            ctx.restore();
          },
        });
      }

      // 9 Route-A hand-pixeled 2.5D trees anchored cleanly into empty stone tree pits
      for (const pit of FARM_TREE_PITS) {
        drawables.push({
          sortY: pit.v + 3,
          draw: () => {
            const treeImg = assets.trees[pit.species];
            if (!treeImg) return;
            const treeScale = pit.species === "pine" ? 0.72 : 0.7;
            const tw = Math.round(treeImg.width * treeScale);
            const th = Math.round(treeImg.height * treeScale);
            const nearHoveredPlot =
              hoveredPlot !== null &&
              Math.abs(hoveredPlot.anchor.u - pit.u) < 34 &&
              hoveredPlot.anchor.v < pit.v &&
              pit.v - hoveredPlot.anchor.v < 58;

            ctx.save();
            if (nearHoveredPlot) ctx.globalAlpha = 0.55;
            ctx.drawImage(treeImg, Math.round(pit.u - tw / 2), Math.round(pit.v - th + 6), tw, th);
            ctx.restore();
          },
        });
      }

      drawables.sort((a, b) => a.sortY - b.sortY);
      for (const item of drawables) {
        item.draw();
      }

      // 4. Unoccluded selection & hover diamond rings drawn above Y-sorted beds
      for (const plot of current.plots) {
        const isSelected = plot.key === current.selectedPlotKey;
        const isHovered = plot.key === pointer.hoveredPlotKey;
        if (isSelected) {
          drawIsoDiamondOutline(
            ctx,
            plot.anchor.u,
            plot.anchor.v + 1,
            21,
            10.5,
            "#fff9e8",
            "rgba(255, 249, 232, 0.14)",
          );
        } else if (isHovered) {
          drawIsoDiamondOutline(
            ctx,
            plot.anchor.u,
            plot.anchor.v + 1,
            20,
            10,
            "rgba(255, 249, 232, 0.85)",
          );
        }
      }

      // 5. Pixel-snapped atmosphere & plot-local VFX
      drawFarmForegroundVfx(ctx, timeSec, vfxEmitters, current.activeWorkCount);

      ctx.restore();

      ctx.imageSmoothingEnabled = true;

      // Building waypoint badges (subtle rounded dark-glass tags, brighter on hover)
      for (const building of current.buildings) {
        const isHovered =
          pointer.hoveredBuilding === building.id || current.hoveredBuildingId === building.id;
        const pos = logicalToScreen(building.u, building.v + building.badgeOffsetY, scale);
        if (
          pos.sx < 20 ||
          pos.sx > camera.width - 20 ||
          pos.sy < 52 ||
          pos.sy > camera.height - 52
        ) {
          continue;
        }
        const label = current.buildingLabels[building.id];
        const caption = building.count > 0 ? `${label} · ${building.count}` : label;
        const bg =
          building.statusTone === "error"
            ? "rgba(180, 48, 44, 0.92)"
            : building.statusTone === "warning"
              ? "rgba(182, 114, 28, 0.92)"
              : isHovered
                ? "rgba(22, 26, 25, 0.92)"
                : "rgba(24, 28, 27, 0.72)";
        drawRetinaPill(ctx, pos.sx, pos.sy, caption, {
          bg,
          fg: "#f7f6f2",
          border: isHovered ? "rgba(255, 255, 255, 0.45)" : "rgba(255, 255, 255, 0.14)",
          fontSize: 11,
          bold: isHovered,
          height: 21,
          padX: 8,
        });
      }

      // Plot status beacons and hover/selection captions
      for (const plot of current.plots) {
        const isSelected = plot.key === current.selectedPlotKey;
        const isHovered = plot.key === pointer.hoveredPlotKey;
        const topPos = logicalToScreen(plot.anchor.u, plot.anchor.v - 20, scale);

        if (plot.kind === "empty") {
          if (isHovered || current.plots.length <= 2) {
            drawRetinaPill(ctx, topPos.sx, topPos.sy, "+", {
              bg: "rgba(24, 28, 27, 0.85)",
              fg: "#f2f4ec",
              border: "rgba(255, 255, 255, 0.2)",
              fontSize: 12,
              bold: true,
              height: 18,
              padX: 6,
            });
          }
        } else if (plot.attentionCode !== null) {
          const bob = Math.sin(timeSec * 4.5 + plot.slotIndex) * 2.5;
          const symbol =
            plot.attentionCode === "approval"
              ? "!"
              : plot.attentionCode === "input"
                ? "?"
                : plot.attentionCode === "plan"
                  ? "Plan"
                  : "Error";
          const bg =
            plot.attentionCode === "error" ? "rgba(188, 56, 48, 0.96)" : "rgba(212, 118, 34, 0.96)";
          drawRetinaPill(ctx, topPos.sx, topPos.sy - 4 + bob, symbol, {
            bg,
            fg: "#fffaf0",
            border: "rgba(255, 255, 255, 0.35)",
            fontSize: 10,
            bold: true,
            height: 18,
            padX: 6,
          });
        } else if (plot.stage === "working") {
          const dots = Math.floor(timeSec * 3 + plot.slotIndex) % 3;
          const text =
            plot.runningSubagentCount > 0
              ? `+${plot.runningSubagentCount}`
              : dots === 0
                ? "•"
                : dots === 1
                  ? "••"
                  : "•••";
          drawRetinaPill(ctx, topPos.sx, topPos.sy - 2, text, {
            bg: "rgba(32, 92, 110, 0.92)",
            fg: "#eaf9fc",
            border: "rgba(180, 238, 248, 0.32)",
            fontSize: 10,
            bold: true,
            height: 18,
            padX: 6,
          });
        } else if (plot.hasPullRequest) {
          drawRetinaPill(ctx, topPos.sx, topPos.sy - 2, "PR", {
            bg: "rgba(44, 108, 68, 0.92)",
            fg: "#effcf2",
            border: "rgba(184, 244, 198, 0.3)",
            fontSize: 10,
            bold: true,
            height: 18,
            padX: 6,
          });
        } else if (plot.kind === "project" && plot.threadCount > 1) {
          drawRetinaPill(ctx, topPos.sx, topPos.sy - 2, `${plot.threadCount}`, {
            bg: "rgba(26, 30, 29, 0.84)",
            fg: "#f4f2ea",
            border: "rgba(255, 255, 255, 0.16)",
            fontSize: 10,
            bold: true,
            height: 18,
            padX: 6,
          });
        }

        if (isHovered || isSelected || camera.zoom >= 1.9) {
          const captionPos = logicalToScreen(plot.anchor.u, plot.anchor.v - 18, scale);
          const caption =
            plot.kind === "empty" ? current.emptyPlotLabel : truncateLabel(plot.label, 20);
          drawRetinaPill(
            ctx,
            captionPos.sx,
            captionPos.sy - (plot.attentionCode ? 20 : 2),
            caption,
            {
              bg: isSelected ? "rgba(18, 22, 21, 0.94)" : "rgba(24, 28, 27, 0.84)",
              fg: "#faf8f2",
              border: isSelected ? "rgba(255, 248, 224, 0.55)" : "rgba(255, 255, 255, 0.18)",
              fontSize: 11,
              bold: isSelected,
              height: 21,
              padX: 8,
            },
          );
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      stopResize();
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("wheel", handleWheel);
      cameraHandleRef.current = null;
    };
  }, [cameraHandleRef]);

  return (
    <div ref={containerRef} className="relative size-full overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        aria-label={gt`Interactive isometric manor overview of T3 workspaces`}
        className="block size-full touch-none"
      />
    </div>
  );
}
