import * as PIXI from "pixi.js";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

import type { FarmBuildingNode, FarmPlotNode, FarmSceneModel } from "./farmProjection";
import {
  createFarmSpriteAtlas,
  ISO_HALF_H,
  ISO_HALF_W,
  PLOT_TILE_H,
  type FarmSpriteAtlas,
} from "./pixelSprites";
import { PxFitCompass } from "../ui/PixelIcons";
import { PixelTooltip } from "../ui/PixelPrimitives";

export interface FarmViewportInsets {
  readonly left: number;
  readonly right: number;
}

export interface FarmCameraSnapshot {
  readonly viewLeft: number;
  readonly viewTop: number;
  readonly viewRight: number;
  readonly viewBottom: number;
  readonly worldMinX: number;
  readonly worldMaxX: number;
  readonly worldMinY: number;
  readonly worldMaxY: number;
  readonly plots: ReadonlyArray<{
    readonly key: string;
    readonly cx: number;
    readonly cy: number;
    readonly stage: FarmPlotNode["stage"];
    readonly title: string;
  }>;
  readonly buildings: ReadonlyArray<{
    readonly id: FarmBuildingNode["id"];
    readonly x: number;
    readonly y: number;
  }>;
}

export interface FarmCanvasHandle {
  readonly fitAllPlots: () => void;
  readonly panToWorld: (worldX: number, worldY: number, immediate?: boolean) => void;
}

export interface FarmCanvasProps {
  readonly scene: FarmSceneModel;
  readonly selectedPlotKey: string | null;
  readonly focusTarget?: { readonly key: string; readonly nonce: number } | null;
  readonly viewportInsets?: FarmViewportInsets;
  readonly onSelectPlot: (plot: FarmPlotNode) => void;
  readonly onDoubleClickPlot: (plot: FarmPlotNode) => void;
  readonly onClickBuilding: (building: FarmBuildingNode) => void;
  readonly onCameraSnapshot?: (snapshot: FarmCameraSnapshot) => void;
  readonly canvasRef?: Ref<FarmCanvasHandle>;
}

interface PlacedPlot {
  readonly plot: FarmPlotNode;
  readonly cx: number;
  readonly cy: number;
  readonly container: PIXI.Container;
  readonly cropSprite: PIXI.Sprite;
  readonly cropFrames: ReadonlyArray<PIXI.Texture>;
  readonly bubbleSprite: PIXI.Sprite | null;
  readonly halo: PIXI.Graphics | null;
  readonly sprinkler: PIXI.Sprite | null;
  readonly helpers: ReadonlyArray<PIXI.Sprite>;
}

interface AnimatedBuildingRefs {
  readonly building: FarmBuildingNode;
  readonly x: number;
  readonly y: number;
  readonly wheel: PIXI.Sprite | null;
  readonly beacon: PIXI.Graphics | null;
  readonly alertLamp: PIXI.Graphics | null;
}

interface FloatingParticle {
  readonly sprite: PIXI.Sprite;
  readonly kind: "sparkle" | "smoke";
  readonly baseX: number;
  readonly baseY: number;
  readonly phase: number;
  readonly period: number;
}

const ISO_STEP_X = ISO_HALF_W + 14;
const ISO_STEP_Y = ISO_HALF_H + 12;

function hashTile(tx: number, ty: number): number {
  let h = (tx * 374761393 + ty * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return Math.abs((h ^ (h >>> 16)) % 4);
}

export function FarmCanvas(props: FarmCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<FarmSceneModel>(props.scene);
  const selectedKeyRef = useRef<string | null>(props.selectedPlotKey);
  const insetsRef = useRef<FarmViewportInsets>(props.viewportInsets ?? { left: 0, right: 0 });
  const callbacksRef = useRef({
    onSelectPlot: props.onSelectPlot,
    onDoubleClickPlot: props.onDoubleClickPlot,
    onClickBuilding: props.onClickBuilding,
    onCameraSnapshot: props.onCameraSnapshot,
  });

  const [hovered, setHovered] = useState<{
    readonly title: string;
    readonly subtitle: string;
    readonly badge: string | null;
    readonly x: number;
    readonly y: number;
  } | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(2);

  const rebuildRef = useRef<(() => void) | null>(null);
  const fitAllRef = useRef<((immediate?: boolean) => void) | null>(null);
  const flyToPlotRef = useRef<((key: string) => void) | null>(null);
  const panToWorldRef = useRef<((wx: number, wy: number, immediate?: boolean) => void) | null>(
    null,
  );
  const setCameraScaleRef = useRef<((scale: number) => void) | null>(null);

  useEffect(() => {
    insetsRef.current = props.viewportInsets ?? { left: 0, right: 0 };
    callbacksRef.current = {
      onSelectPlot: props.onSelectPlot,
      onDoubleClickPlot: props.onDoubleClickPlot,
      onClickBuilding: props.onClickBuilding,
      onCameraSnapshot: props.onCameraSnapshot,
    };
  }, [
    props.viewportInsets,
    props.onSelectPlot,
    props.onDoubleClickPlot,
    props.onClickBuilding,
    props.onCameraSnapshot,
  ]);
  const prevZoomKeyRef = useRef<string>("manor");

  useImperativeHandle(props.canvasRef, () => ({
    fitAllPlots: () => fitAllRef.current?.(false),
    panToWorld: (wx, wy, immediate) => panToWorldRef.current?.(wx, wy, immediate),
  }));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let app: PIXI.Application | null = null;
    let atlas: FarmSpriteAtlas | null = null;
    let placedPlots: Array<PlacedPlot> = [];
    let animatedBuildings: Array<AnimatedBuildingRefs> = [];
    let waterSprites: Array<PIXI.Sprite> = [];
    let fxParticles: Array<FloatingParticle> = [];
    let worldBounds = { minX: -160, maxX: 160, minY: -120, maxY: 120 };
    let hasInitialFit = false;

    const camera = {
      x: 0,
      y: -16,
      scale: 2,
      targetX: 0,
      targetY: -16,
      targetScale: 2,
      dragging: false,
      moved: false,
      lastX: 0,
      lastY: 0,
    };

    const worldContainer = new PIXI.Container();
    const staticTerrainLayer = new PIXI.Container();
    const waterAnimLayer = new PIXI.Container();
    const fenceBackLayer = new PIXI.Container();
    const shadowLayer = new PIXI.Container();
    shadowLayer.alpha = 0.32;
    shadowLayer.eventMode = "none";
    const buildingLayer = new PIXI.Container();
    const fieldLayer = new PIXI.Container();
    const fenceFrontLayer = new PIXI.Container();
    fenceFrontLayer.eventMode = "none";
    const fxLayer = new PIXI.Container();
    fxLayer.eventMode = "none";
    const labelLayer = new PIXI.Container();
    labelLayer.eventMode = "none";

    worldContainer.addChild(
      staticTerrainLayer,
      waterAnimLayer,
      fenceBackLayer,
      shadowLayer,
      buildingLayer,
      fieldLayer,
      fenceFrontLayer,
      fxLayer,
      labelLayer,
    );

    const emitCameraSnapshot = () => {
      if (!app) return;
      const cb = callbacksRef.current.onCameraSnapshot;
      if (!cb) return;
      const posX = app.screen.width / 2 + camera.x;
      const posY = app.screen.height / 2 + camera.y;
      cb({
        viewLeft: -posX / camera.scale,
        viewTop: -posY / camera.scale,
        viewRight: (app.screen.width - posX) / camera.scale,
        viewBottom: (app.screen.height - posY) / camera.scale,
        worldMinX: worldBounds.minX,
        worldMaxX: worldBounds.maxX,
        worldMinY: worldBounds.minY,
        worldMaxY: worldBounds.maxY,
        plots: placedPlots.map((pp) => ({
          key: pp.plot.key,
          cx: pp.cx,
          cy: pp.cy,
          stage: pp.plot.stage,
          title: pp.plot.title,
        })),
        buildings: animatedBuildings.map((b) => ({ id: b.building.id, x: b.x, y: b.y })),
      });
    };

    const applyCamera = () => {
      if (!app) return;
      worldContainer.scale.set(camera.scale);
      worldContainer.position.set(
        Math.round(app.screen.width / 2 + camera.x),
        Math.round(app.screen.height / 2 + camera.y),
      );
      emitCameraSnapshot();
    };

    const fitAllPlots = (immediate = false) => {
      if (!app) return;
      const insets = insetsRef.current;
      const availW = Math.max(260, app.screen.width - insets.left - insets.right - 64);
      const availH = Math.max(200, app.screen.height - 136);
      const spanW = Math.max(180, worldBounds.maxX - worldBounds.minX + 72);
      const spanH = Math.max(140, worldBounds.maxY - worldBounds.minY + 64);
      const rawScale = Math.min(availW / spanW, availH / spanH);
      const clampedScale = Math.max(0.75, Math.min(2.25, Math.round(rawScale * 4) / 4));
      const midWorldX = (worldBounds.minX + worldBounds.maxX) / 2;
      const midWorldY = (worldBounds.minY + worldBounds.maxY) / 2;
      const centerOffsetX = (insets.left - insets.right) / 2;

      camera.targetScale = clampedScale;
      camera.targetX = centerOffsetX - midWorldX * clampedScale;
      camera.targetY = -midWorldY * clampedScale;
      if (immediate) {
        camera.scale = camera.targetScale;
        camera.x = camera.targetX;
        camera.y = camera.targetY;
        applyCamera();
      }
      setZoomScale(clampedScale);
    };
    fitAllRef.current = fitAllPlots;

    const panToWorld = (worldX: number, worldY: number, immediate = false) => {
      const insets = insetsRef.current;
      const centerOffsetX = (insets.left - insets.right) / 2;
      camera.targetX = centerOffsetX - worldX * camera.targetScale;
      camera.targetY = -worldY * camera.targetScale;
      if (immediate) {
        camera.x = camera.targetX;
        camera.y = camera.targetY;
        applyCamera();
      }
    };
    panToWorldRef.current = panToWorld;

    const flyToPlot = (key: string) => {
      const target = placedPlots.find((p) => p.plot.key === key);
      if (!target) return;
      const desiredScale = Math.max(1.5, Math.min(2.25, camera.targetScale));
      const insets = insetsRef.current;
      const centerOffsetX = (insets.left - insets.right) / 2;
      camera.targetScale = desiredScale;
      camera.targetX = centerOffsetX - target.cx * desiredScale;
      camera.targetY = -target.cy * desiredScale;
      setZoomScale(desiredScale);
    };
    flyToPlotRef.current = flyToPlot;

    const setCameraScale = (next: number) => {
      const clamped = Math.max(0.75, Math.min(3, Math.round(next * 4) / 4));
      camera.targetScale = clamped;
      setZoomScale(clamped);
    };
    setCameraScaleRef.current = setCameraScale;

    let lastClickKey: string | null = null;
    let lastClickAt = 0;

    const makeSignpost = (rawText: string, tone: "wood" | "accent" = "wood") => {
      const labelText = rawText.length > 13 ? `${rawText.slice(0, 12)}…` : rawText;
      const wrap = new PIXI.Container();
      const txt = new PIXI.Text({
        text: labelText,
        resolution: 3,
        style: {
          fontFamily: '"ArkPixel12", ui-monospace, "PingFang SC", sans-serif',
          fontSize: 6.5,
          fill: tone === "accent" ? 0xffe89e : 0xfaf0d6,
        },
      });
      txt.anchor.set(0.5, 0.5);
      const padX = 3.5;
      const padY = 1.5;
      const w = Math.ceil(txt.width + padX * 2);
      const h = Math.ceil(txt.height + padY * 2);
      const bg = new PIXI.Graphics();
      bg.rect(-w / 2, -h / 2, w, h)
        .fill(tone === "accent" ? 0x3b2416 : 0x261710)
        .stroke({ color: tone === "accent" ? 0xe69c69 : 0x8a4836, width: 0.8 });
      bg.alpha = 0.92;
      wrap.addChild(bg, txt);
      return wrap;
    };

    const makeCountBadge = (count: number, bgHex: number, borderHex = 0x2e222f) => {
      const wrap = new PIXI.Container();
      const label = count > 99 ? "99+" : String(count);
      const txt = new PIXI.Text({
        text: label,
        resolution: 3,
        style: {
          fontFamily: '"ArkPixel12", ui-monospace, monospace',
          fontSize: 6.5,
          fill: 0xffffff,
        },
      });
      txt.anchor.set(0.5, 0.5);
      const w = Math.max(12, Math.ceil(txt.width + 5));
      const h = 10;
      const bg = new PIXI.Graphics();
      bg.rect(-w / 2, -h / 2, w, h)
        .fill(bgHex)
        .stroke({ color: borderHex, width: 1 });
      wrap.addChild(bg, txt);
      return wrap;
    };

    const rebuildScene = () => {
      if (!app || !atlas || disposed) return;
      const scene = sceneRef.current;
      const selKey = selectedKeyRef.current;

      staticTerrainLayer.cacheAsTexture(false);
      staticTerrainLayer.removeChildren();
      waterAnimLayer.removeChildren();
      fenceBackLayer.removeChildren();
      shadowLayer.removeChildren();
      buildingLayer.removeChildren();
      fieldLayer.removeChildren();
      fenceFrontLayer.removeChildren();
      fxLayer.removeChildren();
      labelLayer.removeChildren();

      placedPlots = [];
      animatedBuildings = [];
      waterSprites = [];
      fxParticles = [];

      // 1. Compute isometric coordinates & centered bounding box
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      const rawCoords = scene.plots.map((p) => {
        const ix = (p.gridCol - p.gridRow) * ISO_STEP_X;
        const iy = (p.gridCol + p.gridRow) * ISO_STEP_Y;
        minX = Math.min(minX, ix);
        maxX = Math.max(maxX, ix);
        minY = Math.min(minY, iy);
        maxY = Math.max(maxY, iy);
        return { p, ix, iy };
      });
      const offsetX = rawCoords.length > 0 ? -(minX + maxX) / 2 : 0;
      const offsetY = rawCoords.length > 0 ? -(minY + maxY) / 2 + 22 : 16;
      const fieldMinX = (rawCoords.length > 0 ? minX + offsetX : -40) - ISO_HALF_W;
      const fieldMaxX = (rawCoords.length > 0 ? maxX + offsetX : 40) + ISO_HALF_W;
      const fieldMinY = (rawCoords.length > 0 ? minY + offsetY : -20) - ISO_HALF_H;
      const fieldMaxY = (rawCoords.length > 0 ? maxY + offsetY : 20) + ISO_HALF_H + 14;

      const visibleBuildings = scene.buildings.filter((b) => b.visible);
      const bSpacing = 90;
      const bStartX = -((visibleBuildings.length - 1) * bSpacing) / 2;
      const bY = fieldMinY - 76;

      worldBounds = {
        minX: Math.min(fieldMinX - 24, bStartX - 54),
        maxX: Math.max(
          fieldMaxX + 24,
          bStartX + Math.max(0, visibleBuildings.length - 1) * bSpacing + 54,
        ),
        minY: bY - 46,
        maxY: fieldMaxY + 26,
      };

      // 2. Static Terrain Layer (multi-variant meadow + cobblestone manor plaza + plank footpath + pond bank)
      const tileSize = 64;
      const halfCols = 14;
      const halfRows = 10;
      for (let ty = -halfRows; ty <= halfRows; ty++) {
        for (let tx = -halfCols; tx <= halfCols; tx++) {
          const sp = new PIXI.Sprite(atlas.grassTiles[hashTile(tx, ty)]!);
          sp.position.set(tx * tileSize, ty * tileSize);
          staticTerrainLayer.addChild(sp);
        }
      }

      // Cobblestone courtyard connecting all visible Manor buildings
      const plazaW = Math.max(180, visibleBuildings.length * bSpacing + 28);
      const plazaX = Math.round(-plazaW / 2);
      const plazaY = Math.round(bY + 8);
      const plazaBorder = new PIXI.Graphics();
      plazaBorder
        .roundRect(plazaX - 3, plazaY - 3, plazaW + 6, 34, 4)
        .fill(0x4e5368)
        .stroke({ color: 0x33984b, width: 2 });
      staticTerrainLayer.addChild(plazaBorder);
      const plazaTiling = new PIXI.TilingSprite({
        texture: atlas.cobbleTile,
        width: plazaW,
        height: 28,
      });
      plazaTiling.position.set(plazaX, plazaY);
      staticTerrainLayer.addChild(plazaTiling);

      // Wooden plank entrance walkway leading down from plaza into the plot courtyard
      const walkH = Math.max(18, Math.round(fieldMinY - (plazaY + 26) + 8));
      const walkBorder = new PIXI.Graphics();
      walkBorder.rect(-15, plazaY + 24, 30, walkH).fill(0x391f21);
      staticTerrainLayer.addChild(walkBorder);
      const walkTiling = new PIXI.TilingSprite({
        texture: atlas.plankTile,
        width: 26,
        height: walkH - 2,
      });
      walkTiling.position.set(-13, plazaY + 25);
      staticTerrainLayer.addChild(walkTiling);

      // Cohesive beveled pond basin behind Pier & Watermill (no detached blue stickers!)
      const waterBuildingXs = visibleBuildings
        .map((b, idx) => ({ b, x: Math.round(bStartX + idx * bSpacing) }))
        .filter(({ b }) => b.id === "pier" || b.id === "watermill");
      if (waterBuildingXs.length > 0) {
        const pondLeft = Math.min(...waterBuildingXs.map((w) => w.x)) - 42;
        const pondRight = Math.max(...waterBuildingXs.map((w) => w.x)) + 42;
        const pondW = pondRight - pondLeft;
        const pondTop = Math.round(bY - 12);
        const pondH = 44;
        // Grass rim -> soil bank -> shallow rim
        const bank = new PIXI.Graphics();
        bank.roundRect(pondLeft - 4, pondTop - 4, pondW + 8, pondH + 8, 8).fill(0x33984b);
        bank.roundRect(pondLeft - 2, pondTop - 2, pondW + 4, pondH + 4, 6).fill(0x7b533c);
        staticTerrainLayer.addChild(bank);

        // Animated 3-frame water tiles inside pond basin
        const mask = new PIXI.Graphics();
        mask.roundRect(pondLeft, pondTop, pondW, pondH, 5).fill(0xffffff);
        const waterGroup = new PIXI.Container();
        waterGroup.mask = mask;
        waterAnimLayer.addChild(mask, waterGroup);
        const colsW = Math.ceil(pondW / 32) + 1;
        const rowsW = Math.ceil(pondH / 32) + 1;
        for (let r = 0; r < rowsW; r++) {
          for (let col = 0; col < colsW; col++) {
            const ws = new PIXI.Sprite(atlas.waterFrames[0]!);
            ws.position.set(pondLeft + col * 32, pondTop + r * 32);
            waterGroup.addChild(ws);
            waterSprites.push(ws);
          }
        }
      }

      // Freeze static meadow + plaza + walkway + pond bank into 1 single GPU draw call!
      staticTerrainLayer.cacheAsTexture(true);

      // 3. Isometric Wooden Perimeter Fence framing the Plot Courtyard
      const fencePadX = 18;
      const fencePadY = 12;
      const fLeft = Math.round(fieldMinX - fencePadX);
      const fRight = Math.round(fieldMaxX + fencePadX);
      const fTop = Math.round(fieldMinY - fencePadY);
      const fBottom = Math.round(fieldMaxY + fencePadY);

      const addPost = (target: PIXI.Container, x: number, y: number) => {
        const sp = new PIXI.Sprite(atlas!.fencePost);
        sp.anchor.set(0.5, 0.9);
        sp.position.set(Math.round(x), Math.round(y));
        target.addChild(sp);
      };
      const addHRail = (target: PIXI.Container, x1: number, x2: number, y: number) => {
        const w = Math.max(0, Math.round(x2 - x1));
        if (w <= 2) return;
        const rail = new PIXI.Graphics();
        rail
          .rect(Math.round(x1), Math.round(y - 11), w, 2)
          .fill(0xbf6f4a)
          .stroke({ color: 0x391f21, width: 0.7 });
        rail
          .rect(Math.round(x1), Math.round(y - 6), w, 2)
          .fill(0x8a4836)
          .stroke({ color: 0x391f21, width: 0.7 });
        target.addChild(rail);
      };
      const addVRail = (target: PIXI.Container, x: number, y1: number, y2: number) => {
        const h = Math.max(0, Math.round(y2 - y1));
        if (h <= 2) return;
        const rail = new PIXI.Graphics();
        rail
          .rect(Math.round(x - 1), Math.round(y1 - 8), 2, h)
          .fill(0x8a4836)
          .stroke({ color: 0x391f21, width: 0.7 });
        target.addChild(rail);
      };

      // Symmetrical North fence line flanking the center wooden walkway gate
      const gateHalf = 22;
      const drawNorthSegment = (xStart: number, xEnd: number) => {
        if (xEnd - xStart < 8) return;
        const span = xEnd - xStart;
        const segs = Math.max(1, Math.round(span / 28));
        for (let i = 0; i <= segs; i++) {
          const x = Math.round(xStart + (span * i) / segs);
          addPost(fenceBackLayer, x, fTop);
          if (i < segs) {
            const nx = Math.round(xStart + (span * (i + 1)) / segs);
            addHRail(fenceBackLayer, x + 2, nx - 2, fTop);
          }
        }
      };
      drawNorthSegment(fLeft, -gateHalf);
      drawNorthSegment(gateHalf, fRight);
      // West & East perimeter fence runs
      const sideYs: number[] = [];
      for (let y = fTop + 28; y <= fBottom - 16; y += 28) sideYs.push(y);
      sideYs.push(fBottom);
      let prevY = fTop;
      for (const y of sideYs) {
        addVRail(fenceBackLayer, fLeft, prevY, y);
        addVRail(fenceBackLayer, fRight, prevY, y);
        const target = y === fBottom ? fenceFrontLayer : fenceBackLayer;
        addPost(target, fLeft, y);
        addPost(target, fRight, y);
        prevY = y;
      }
      // Flanking south front corner rail segments (open wide center entry so bottom beds stay unobstructed)
      const southFlank = Math.min(36, Math.floor((fRight - fLeft) * 0.22));
      if (southFlank >= 18) {
        addPost(fenceFrontLayer, fLeft + southFlank, fBottom);
        addHRail(fenceFrontLayer, fLeft + 2, fLeft + southFlank - 2, fBottom);
        addPost(fenceFrontLayer, fRight - southFlank, fBottom);
        addHRail(fenceFrontLayer, fRight - southFlank + 2, fRight - 2, fBottom);
      }

      // Wooden Project Archway Signboard when zoomed into L2 Plot View (positioned cleanly at boardwalk gate)
      if (scene.zoom.level === "plot" && scene.zoomedProjectTitle) {
        const arch = makeSignpost(`地块：${scene.zoomedProjectTitle}`, "accent");
        arch.position.set(0, fTop - 2);
        labelLayer.addChild(arch);
      }

      // 4. Functional Manor Buildings (100% real T3 portals)
      visibleBuildings.forEach((building, idx) => {
        const bx = Math.round(bStartX + idx * bSpacing);
        const by = Math.round(bY);

        // Ground shadow inside unified shadowLayer (zero overlap darkening)
        if (building.id !== "pier") {
          const sh = new PIXI.Sprite(atlas!.shadowBuilding);
          sh.anchor.set(0.5, 0.5);
          sh.position.set(bx + 3, by + 24);
          shadowLayer.addChild(sh);
        }

        const bc = new PIXI.Container();
        bc.position.set(bx, by);
        bc.eventMode = "static";
        bc.cursor = "pointer";

        const spr = new PIXI.Sprite(atlas!.buildings[building.id]);
        spr.anchor.set(0.5, 0.5);
        bc.addChild(spr);

        let wheel: PIXI.Sprite | null = null;
        let beacon: PIXI.Graphics | null = null;
        let alertLamp: PIXI.Graphics | null = null;

        if (building.id === "post-office") {
          const flag = new PIXI.Sprite(
            building.active ? atlas!.postMailFlagUp : atlas!.postMailFlagDown,
          );
          flag.anchor.set(0.5, 1);
          flag.position.set(27, 25);
          bc.addChild(flag);
        } else if (building.id === "watermill") {
          wheel = new PIXI.Sprite(atlas!.waterWheel);
          wheel.anchor.set(0.5, 0.5);
          wheel.position.set(21, 12);
          bc.addChild(wheel);
        } else if (building.id === "pier") {
          beacon = new PIXI.Graphics();
          const bCol =
            building.statusTone === "danger"
              ? 0xe84855
              : building.statusTone === "warn"
                ? 0xf59e0b
                : 0x4ade80;
          beacon.rect(11, -18, 6, 7).fill(bCol).stroke({ color: 0x2e222f, width: 1 });
          bc.addChild(beacon);
        } else if (building.id === "tool-shed") {
          if (building.statusTone === "warn" || building.statusTone === "danger") {
            alertLamp = new PIXI.Graphics();
            const lCol = building.statusTone === "danger" ? 0xe84855 : 0xf59e0b;
            alertLamp.circle(0, -17, 4).fill(lCol).stroke({ color: 0x2e222f, width: 1 });
            bc.addChild(alertLamp);
          }
          // Subtle chimney smoke when any task is actively running on this farm
          if (scene.telemetry.workingCount > 0) {
            for (let s = 0; s < 3; s++) {
              const puff = new PIXI.Sprite(atlas!.smokeFrames[0]!);
              puff.anchor.set(0.5, 0.5);
              puff.position.set(bx + 16, by - 26);
              fxLayer.addChild(puff);
              fxParticles.push({
                sprite: puff,
                kind: "smoke",
                baseX: bx + 16,
                baseY: by - 26,
                phase: s * 0.9,
                period: 2.7,
              });
            }
          }
        }

        // Fixed crisp numeral badge on buildings (no more blank rectangles!)
        if (building.badgeCount > 0) {
          const badgeColor =
            building.statusTone === "danger"
              ? 0xc9463c
              : building.statusTone === "warn"
                ? 0xd97706
                : 0x2667a8;
          const badge = makeCountBadge(building.badgeCount, badgeColor);
          badge.position.set(26, -22);
          bc.addChild(badge);
        }

        const shortBuildingLabel =
          building.id === "post-office"
            ? "邮局 · PR"
            : building.id === "watermill"
              ? "水车 · 流程"
              : building.id === "pier"
                ? "渡口 · 连接"
                : "农具房 · 设置";
        const bSign = makeSignpost(shortBuildingLabel, "wood");
        bSign.position.set(0, 32);
        bc.addChild(bSign);

        bc.on("pointerover", (ev: PIXI.FederatedPointerEvent) => {
          setHovered({
            title: building.label,
            subtitle:
              building.badgeCount > 0
                ? `当前关联 ${building.badgeCount} 项 · 点击打开`
                : "点击进入对应 T3 功能模块",
            badge:
              building.statusTone === "warn"
                ? "需关注"
                : building.statusTone === "danger"
                  ? "高危/离线"
                  : null,
            x: ev.globalX,
            y: ev.globalY,
          });
        });
        bc.on("pointermove", (ev: PIXI.FederatedPointerEvent) => {
          setHovered((prev) => (prev ? { ...prev, x: ev.globalX, y: ev.globalY } : prev));
        });
        bc.on("pointerout", () => setHovered(null));
        bc.on("pointerup", () => {
          if (camera.moved) return;
          callbacksRef.current.onClickBuilding(building);
        });

        buildingLayer.addChild(bc);
        animatedBuildings.push({ building, x: bx, y: by, wheel, beacon, alertLamp });
      });

      // 5. Back-to-front painter sort for Isometric Plots
      rawCoords.sort((a, b) => a.p.gridCol + a.p.gridRow - (b.p.gridCol + b.p.gridRow));

      for (const { p, ix, iy } of rawCoords) {
        const cx = Math.round(ix + offsetX);
        const cy = Math.round(iy + offsetY);
        const container = new PIXI.Container();
        container.position.set(cx, cy);
        container.eventMode = "static";
        container.cursor = "pointer";
        container.hitArea = new PIXI.Polygon([
          0,
          -ISO_HALF_H,
          ISO_HALF_W,
          0,
          0,
          ISO_HALF_H + 8,
          -ISO_HALF_W,
          0,
        ]);

        // Wet vs dry raised soil bed (wet strictly for active working/starting runs!)
        const bedTexKey = `${p.bedKind}:${p.hasActiveRun ? "wet" : "dry"}` as const;
        const bed = new PIXI.Sprite(atlas.beds[bedTexKey]);
        bed.anchor.set(0.5, 18 / PLOT_TILE_H);
        container.addChild(bed);

        // Selection golden diamond highlight
        if (p.key === selKey) {
          const selGfx = new PIXI.Graphics();
          selGfx
            .poly([0, -ISO_HALF_H - 1, ISO_HALF_W + 1, 0, 0, ISO_HALF_H + 1, -ISO_HALF_W - 1, 0])
            .stroke({ color: 0xffe14a, width: 2 });
          container.addChild(selGfx);
        }

        // Crop contact AO shadow in unified shadowLayer
        if (p.stage !== "empty") {
          const csh = new PIXI.Sprite(atlas.shadowCrop);
          csh.anchor.set(0.5, 0.5);
          csh.position.set(cx + 2, cy + 2);
          shadowLayer.addChild(csh);
        }

        // Subtle warm additive halo ONLY for real ripe unseen completions
        let halo: PIXI.Graphics | null = null;
        if (p.stage === "ripe") {
          halo = new PIXI.Graphics();
          halo.circle(0, -10, 21).fill(0xffdf6b);
          halo.alpha = 0.28;
          halo.blendMode = "add";
          container.addChild(halo);
        }

        // 5-variety animated crop sprite
        const cropFrames =
          atlas.crops[`${p.stage}:${p.variety}`] ?? atlas.crops[`ready:${p.variety}`]!;
        const cropSprite = new PIXI.Sprite(cropFrames[0]!);
        cropSprite.anchor.set(0.5, 38 / 48);
        cropSprite.position.set(0, 3);
        container.addChild(cropSprite);

        // Animated watering sprinkler strictly when task is actively running
        let sprinkler: PIXI.Sprite | null = null;
        if (p.hasActiveRun && p.stage !== "empty") {
          sprinkler = new PIXI.Sprite(atlas.sprinklerFrames[0]!);
          sprinkler.anchor.set(0.5, 1);
          sprinkler.position.set(-15, 2);
          container.addChild(sprinkler);
        }

        // Real PR mail flag on bed corner (plot.hasPr)
        if (p.hasPr) {
          const prFlag = new PIXI.Sprite(atlas.plotPrFlag);
          prFlag.anchor.set(0.5, 1);
          prFlag.position.set(20, 1);
          container.addChild(prFlag);
        }

        // Real Proposed Plan blueprint scroll on bed corner (plot.hasProposedPlan)
        if (p.hasProposedPlan) {
          const scroll = new PIXI.Sprite(atlas.plotPlanScroll);
          scroll.anchor.set(0.5, 1);
          scroll.position.set(-20, 1);
          container.addChild(scroll);
        }

        // Real subagent helper sprites (2-frame animated) + overflow count badge if > 3
        const helpers: Array<PIXI.Sprite> = [];
        const helperCount = Math.min(3, p.subagentCount);
        const helperOffsets = [
          [-18, 0],
          [18, 0],
          [-10, 8],
        ] as const;
        for (let h = 0; h < helperCount; h++) {
          const hs = new PIXI.Sprite(atlas.helperFrames[0]!);
          hs.anchor.set(0.5, 1);
          hs.position.set(helperOffsets[h]![0], helperOffsets[h]![1]);
          container.addChild(hs);
          helpers.push(hs);
        }
        if (p.subagentCount > 3) {
          const overflow = makeCountBadge(p.subagentCount, 0x2e6535);
          overflow.position.set(-18, -16);
          container.addChild(overflow);
        }

        // Real goal tokenBudget progress bar (ONLY when server provides tokenBudget)
        if (p.progressRatio !== null && (p.stage === "working" || p.stage === "starting")) {
          const bar = new PIXI.Graphics();
          bar.rect(-13, 8, 26, 4).fill(0x2e222f);
          bar.rect(-12, 9, Math.max(2, Math.round(24 * p.progressRatio)), 2).fill(0xffd94a);
          container.addChild(bar);
        }

        // Fixed crisp numeral pill on multi-thread project plots!
        if (p.kind === "project" && p.threadCount > 1) {
          const countPill = makeCountBadge(p.threadCount, 0x3b2416, 0xe69c69);
          countPill.position.set(22, 10);
          container.addChild(countPill);
        }

        // Floating high-priority status bubble
        let bubbleSprite: PIXI.Sprite | null = null;
        if (
          p.stage === "approval" ||
          p.stage === "user_only" ||
          p.stage === "input" ||
          p.stage === "failed" ||
          p.stage === "limited" ||
          p.stage === "ripe"
        ) {
          bubbleSprite = new PIXI.Sprite(atlas.bubbles[p.stage]);
          bubbleSprite.anchor.set(0.5, 1);
          bubbleSprite.position.set(0, -24);
          container.addChild(bubbleSprite);
        }

        // Subtle golden harvest glints strictly on ripe unseen completions
        if (p.stage === "ripe") {
          for (let g = 0; g < 2; g++) {
            const sp = new PIXI.Sprite(atlas.sparkleFrames[0]!);
            sp.anchor.set(0.5, 0.5);
            const gx = cx + (g === 0 ? -9 : 10);
            const gy = cy - (g === 0 ? 15 : 10);
            sp.position.set(gx, gy);
            fxLayer.addChild(sp);
            fxParticles.push({
              sprite: sp,
              kind: "sparkle",
              baseX: gx,
              baseY: gy,
              phase: (p.gridCol * 0.5 + p.gridRow * 0.7 + g * 1.1) % 2.2,
              period: 2.2,
            });
          }
        }

        // Top-most wooden ground nameplate (never occluded by adjacent raised beds)
        const plotSign = makeSignpost(
          p.kind === "new-action" ? "+ 播种/开垦" : p.title,
          p.kind === "new-action" ? "accent" : "wood",
        );
        plotSign.position.set(cx, cy + ISO_HALF_H + 5);
        labelLayer.addChild(plotSign);

        container.on("pointerover", (ev: PIXI.FederatedPointerEvent) => {
          const badge =
            p.stage === "user_only"
              ? "需人工密钥/操作"
              : p.stage === "approval"
                ? "等待权限审批"
                : p.stage === "input"
                  ? "等待你的回答"
                  : p.stage === "failed"
                    ? "执行失败"
                    : p.stage === "limited"
                      ? "额度受限暂停"
                      : p.stage === "ripe"
                        ? "已完成 · 未读"
                        : p.stage === "working"
                          ? "运行中"
                          : null;
          const extras: string[] = [];
          if (p.hasPr) extras.push("含 PR");
          if (p.hasProposedPlan) extras.push("含提议计划");
          if (p.subagentCount > 0) extras.push(`${p.subagentCount} 子任务`);
          setHovered({
            title: p.title,
            subtitle: [
              p.kind === "project" ? `${p.subtitle} · 双击进地块` : p.subtitle,
              ...extras,
            ].join(" · "),
            badge,
            x: ev.globalX,
            y: ev.globalY,
          });
        });
        container.on("pointermove", (ev: PIXI.FederatedPointerEvent) => {
          setHovered((prev) => (prev ? { ...prev, x: ev.globalX, y: ev.globalY } : prev));
        });
        container.on("pointerout", () => setHovered(null));
        container.on("pointerup", () => {
          if (camera.moved) return;
          const now = Date.now();
          if (lastClickKey === p.key && now - lastClickAt < 340) {
            lastClickKey = null;
            callbacksRef.current.onDoubleClickPlot(p);
          } else {
            lastClickKey = p.key;
            lastClickAt = now;
            callbacksRef.current.onSelectPlot(p);
          }
        });

        fieldLayer.addChild(container);
        placedPlots.push({
          plot: p,
          cx,
          cy,
          container,
          cropSprite,
          cropFrames,
          bubbleSprite,
          halo,
          sprinkler,
          helpers,
        });
      }

      const zoomKey =
        scene.zoom.level === "plot"
          ? `plot:${scene.zoom.environmentId}:${scene.zoom.projectId}`
          : "manor";
      if (!hasInitialFit || prevZoomKeyRef.current !== zoomKey) {
        hasInitialFit = true;
        prevZoomKeyRef.current = zoomKey;
        fitAllPlots(true);
      } else {
        applyCamera();
      }
    };

    rebuildRef.current = rebuildScene;

    const initApp = async () => {
      const nextApp = new PIXI.Application();
      await nextApp.init({
        resizeTo: host,
        backgroundColor: 0x3b7d4f,
        antialias: false,
        roundPixels: true,
        resolution: Math.min(window.devicePixelRatio || 1, 2),
        autoDensity: true,
      });
      if (disposed) {
        nextApp.destroy(true, { children: true });
        return;
      }
      app = nextApp;
      nextApp.canvas.classList.add("pixel-canvas", "block", "h-full", "w-full");
      host.innerHTML = "";
      host.appendChild(nextApp.canvas);

      atlas = createFarmSpriteAtlas();
      nextApp.stage.addChild(worldContainer);
      nextApp.stage.eventMode = "static";
      nextApp.stage.hitArea = nextApp.screen;

      // Drag-to-pan
      nextApp.stage.on("pointerdown", (e: PIXI.FederatedPointerEvent) => {
        camera.dragging = true;
        camera.moved = false;
        camera.lastX = e.globalX;
        camera.lastY = e.globalY;
      });
      nextApp.stage.on("pointermove", (e: PIXI.FederatedPointerEvent) => {
        if (!camera.dragging) return;
        const dx = e.globalX - camera.lastX;
        const dy = e.globalY - camera.lastY;
        if (Math.abs(dx) + Math.abs(dy) > 3) camera.moved = true;
        camera.x += dx;
        camera.y += dy;
        camera.targetX = camera.x;
        camera.targetY = camera.y;
        camera.lastX = e.globalX;
        camera.lastY = e.globalY;
        applyCamera();
      });
      const endDrag = () => {
        camera.dragging = false;
      };
      nextApp.stage.on("pointerup", endDrag);
      nextApp.stage.on("pointerupoutside", endDrag);

      // Smooth cursor-anchored zoom & trackpad pan
      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        if (e.ctrlKey || e.metaKey) {
          const rect = nextApp.canvas.getBoundingClientRect();
          const mx = e.clientX - rect.left;
          const my = e.clientY - rect.top;
          const factor = e.deltaY < 0 ? 1.14 : 0.88;
          const nextScale = Math.max(0.75, Math.min(3, camera.targetScale * factor));
          // Keep world point under cursor stationary while zooming
          const worldX = (mx - nextApp.screen.width / 2 - camera.targetX) / camera.targetScale;
          const worldY = (my - nextApp.screen.height / 2 - camera.targetY) / camera.targetScale;
          camera.targetScale = nextScale;
          camera.targetX = mx - nextApp.screen.width / 2 - worldX * nextScale;
          camera.targetY = my - nextApp.screen.height / 2 - worldY * nextScale;
          setZoomScale(Math.round(nextScale * 100) / 100);
        } else {
          camera.targetX -= e.deltaX;
          camera.targetY -= e.deltaY;
        }
      };
      nextApp.canvas.addEventListener("wheel", onWheel, { passive: false });

      // 60fps animation & damped camera loop
      let t = 0;
      nextApp.ticker.add((ticker) => {
        const dt = ticker.deltaMS / 1000;
        t += dt;

        // Smooth camera damping (snaps cleanly to integer pixels once settled)
        const dx = camera.targetX - camera.x;
        const dy = camera.targetY - camera.y;
        const ds = camera.targetScale - camera.scale;
        if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25 || Math.abs(ds) > 0.002) {
          const alpha = 1 - Math.exp(-12 * dt);
          camera.x += dx * alpha;
          camera.y += dy * alpha;
          camera.scale += ds * alpha;
          applyCamera();
        } else if (dx !== 0 || dy !== 0 || ds !== 0) {
          camera.x = camera.targetX;
          camera.y = camera.targetY;
          camera.scale = camera.targetScale;
          applyCamera();
        }

        // Animated 3-frame pond water shimmer
        if (atlas && waterSprites.length > 0) {
          const wFrame = Math.floor(t * 2.5) % atlas.waterFrames.length;
          const wTex = atlas.waterFrames[wFrame]!;
          for (const ws of waterSprites) {
            if (ws.texture !== wTex) ws.texture = wTex;
          }
        }

        // Animated building indicators (strictly from real T3 state)
        for (const ab of animatedBuildings) {
          if (ab.wheel && ab.building.active) {
            ab.wheel.rotation = (t * 1.1) % (Math.PI * 2);
          }
          if (ab.beacon && ab.building.statusTone !== "ok") {
            ab.beacon.alpha = 0.55 + Math.sin(t * 5) * 0.4;
          }
          if (ab.alertLamp) {
            ab.alertLamp.alpha = 0.5 + Math.sin(t * 6) * 0.45;
          }
        }

        // Staggered diagonal meadow breeze across 30+ plots + active sprinklers & bubbles
        const spFrame = atlas ? Math.floor(t * 5) % atlas.sprinklerFrames.length : 0;
        const hFrame = atlas ? Math.floor(t * 3.5) % atlas.helperFrames.length : 0;
        for (const item of placedPlots) {
          const st = item.plot.stage;
          if (
            item.cropFrames.length === 3 &&
            st !== "empty" &&
            st !== "queued" &&
            st !== "settled" &&
            st !== "failed"
          ) {
            const wavePhase = (item.plot.gridCol * 0.42 + item.plot.gridRow * 0.28) % 4;
            const speed = item.plot.hasActiveRun ? 4.2 : 2.2;
            const rawStep = Math.floor((t * speed + wavePhase) % 4);
            // 0 -> center, 1 -> +1px, 2 -> center, 3 -> -1px
            const frameIdx = rawStep === 1 ? 1 : rawStep === 3 ? 2 : 0;
            const nextTex = item.cropFrames[frameIdx]!;
            if (item.cropSprite.texture !== nextTex) {
              item.cropSprite.texture = nextTex;
            }
          }
          if (item.sprinkler && atlas) {
            item.sprinkler.texture = atlas.sprinklerFrames[spFrame]!;
          }
          if (item.halo) {
            item.halo.alpha = 0.2 + Math.sin(t * 3.2 + item.cx * 0.05) * 0.12;
          }
          if (item.bubbleSprite) {
            const urgent = st === "user_only" || st === "approval";
            item.bubbleSprite.y = Math.round(
              -24 + Math.sin(t * (urgent ? 5.2 : 3.0) + item.cx * 0.04) * (urgent ? 2.5 : 1.5),
            );
          }
          if (atlas && item.helpers.length > 0) {
            const hTex = atlas.helperFrames[hFrame]!;
            for (const hs of item.helpers) {
              if (hs.texture !== hTex) hs.texture = hTex;
            }
          }
        }

        // Ripe sparkles & active chimney smoke puffs
        if (atlas) {
          for (const pt of fxParticles) {
            const local = ((t + pt.phase) % pt.period) / pt.period;
            if (pt.kind === "sparkle") {
              if (local < 0.28) {
                const fi = Math.min(2, Math.floor((local / 0.28) * 3));
                pt.sprite.visible = true;
                pt.sprite.texture = atlas.sparkleFrames[fi]!;
                pt.sprite.alpha = 1 - local / 0.34;
              } else {
                pt.sprite.visible = false;
              }
            } else {
              // Rising chimney smoke puff
              const fi = Math.min(2, Math.floor(local * 3));
              pt.sprite.visible = true;
              pt.sprite.texture = atlas.smokeFrames[fi]!;
              pt.sprite.position.set(
                Math.round(pt.baseX + local * 10),
                Math.round(pt.baseY - local * 20),
              );
              pt.sprite.alpha = (1 - local) * 0.72;
            }
          }
        }
      });

      const ro = new ResizeObserver(() => {
        if (!app || disposed) return;
        app.stage.hitArea = app.screen;
        applyCamera();
      });
      ro.observe(host);

      rebuildScene();

      return () => {
        ro.disconnect();
        nextApp.canvas.removeEventListener("wheel", onWheel);
      };
    };

    let cleanupDom: (() => void) | undefined;
    void initApp().then((fn) => {
      cleanupDom = fn;
    });

    return () => {
      disposed = true;
      cleanupDom?.();
      app?.destroy(true, { children: true });
      app = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current = props.scene;
    selectedKeyRef.current = props.selectedPlotKey;
    rebuildRef.current?.();
  }, [props.scene, props.selectedPlotKey]);

  useEffect(() => {
    if (props.focusTarget) {
      flyToPlotRef.current?.(props.focusTarget.key);
    }
  }, [props.focusTarget]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div ref={hostRef} className="h-full w-full" />

      {/* Pixel Hover Signpost Tooltip */}
      {hovered && (
        <div
          className="px-frame-wood-dark pointer-events-none fixed z-40 max-w-xs px-2.5 py-1.5 text-xs"
          style={{
            left: Math.min(hovered.x + 16, window.innerWidth - 260),
            top: Math.max(12, hovered.y - 44),
          }}
        >
          <div className="font-pixel flex items-center gap-1.5 text-[12px] text-[#ffe89e]">
            <span className="truncate">{hovered.title}</span>
            {hovered.badge && (
              <span className="bg-[#e84855] px-1 py-0.5 text-[10px] text-white">
                {hovered.badge}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-[#f3e6cc] opacity-90">{hovered.subtitle}</div>
        </div>
      )}

      {/* Bottom-Right Pixel Camera Controls (+, Zoom%, -, Fit [F]) */}
      <div className="px-frame-wood-dark pointer-events-auto absolute bottom-16 right-3 z-20 flex flex-col items-center gap-1 p-1">
        <PixelTooltip label="放大视角" position="top">
          <button
            type="button"
            onClick={() => setCameraScaleRef.current?.(zoomScale + 0.5)}
            className="font-pixel h-6 w-9 bg-[#7d4a30] text-[12px] text-[#fff6df] hover:bg-[#9a5c3c]"
            aria-label="放大画布"
          >
            +
          </button>
        </PixelTooltip>
        <PixelTooltip label="重置为 200% 原生像素比" position="top">
          <button
            type="button"
            onClick={() => setCameraScaleRef.current?.(2)}
            className="font-pixel h-6 w-9 bg-[#3a241a] text-[10px] text-[#ffe89e] hover:bg-[#4e3123]"
          >
            {Math.round(zoomScale * 100)}%
          </button>
        </PixelTooltip>
        <PixelTooltip label="缩小视角" position="top">
          <button
            type="button"
            onClick={() => setCameraScaleRef.current?.(zoomScale - 0.5)}
            className="font-pixel h-6 w-9 bg-[#7d4a30] text-[12px] text-[#fff6df] hover:bg-[#9a5c3c]"
            aria-label="缩小画布"
          >
            -
          </button>
        </PixelTooltip>
        <div className="my-0.5 h-[1px] w-7 bg-[#5d2c28]" />
        <PixelTooltip label="全局自适应视野" shortcut="F" position="top">
          <button
            type="button"
            onClick={() => fitAllRef.current?.(false)}
            className="font-pixel flex h-6 w-9 items-center justify-center bg-[#4e9e42] text-white hover:brightness-110"
            aria-label="适应全部地块"
          >
            <PxFitCompass size={13} />
          </button>
        </PixelTooltip>
      </div>
    </div>
  );
}
