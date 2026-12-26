import { snoozeWakeLabel } from "@t3tools/client-runtime/state/thread-settled";
import type { ProjectIconColor } from "@t3tools/contracts/project";
import { useGT } from "gt-react";
import { memo, useEffect, useRef } from "react";
import { observeResize } from "~/lib/observeResize";
import { isMacPlatform } from "~/lib/utils";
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
import type { FarmChimneyTone, FarmLighthouseTone } from "./farmBuildingTelemetry";
import type {
  FarmBuildingTelemetry,
  FarmHelperActor,
  FarmPlotItem,
  FarmPlotPrHealth,
  FarmSortMode,
} from "./farmProjection";
import {
  drawFarmForegroundVfx,
  drawFarmTransitionVfx,
  drawFarmWaterVfx,
  type FarmVfxEmitterKind,
  type FarmVfxPlotEmitter,
} from "./farmVfx";
import type { FarmTransitionEffect } from "./farmTransitions";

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
  readonly watermillActivity?: number;
  readonly lighthouseTone?: FarmLighthouseTone;
  readonly chimneyTone?: FarmChimneyTone;
  readonly selectedPlotKey: string | null;
  readonly activeBuildingId?: FarmBuildingId | null;
  readonly multiSelectedKeys?: ReadonlySet<string>;
  readonly matchedPlotKeys?: ReadonlySet<string> | null;
  readonly transitions?: ReadonlyArray<FarmTransitionEffect>;
  readonly selectedPreparingStages?: number | null;
  readonly hoveredBuildingId?: FarmBuildingId | null;
  readonly buildingLabels: Readonly<Record<FarmBuildingId, string>>;
  readonly emptyPlotLabel: string;
  readonly broadcastMode: boolean;
  readonly isDarkMode?: boolean;
  readonly showLabels?: boolean;
  readonly sortMode?: FarmSortMode;
  readonly touchSelectMode?: boolean;
  readonly topSignboardFloorY?: number;
  readonly initialCamera?: {
    readonly cx: number;
    readonly cy: number;
    readonly zoom: number;
  } | null;
  readonly paused?: boolean;
  readonly nowIso: string;
  readonly cameraHandleRef: React.MutableRefObject<FarmCameraHandle | null>;
  readonly onSelectPlot: (
    plot: FarmPlotItem | null,
    modifiers?: {
      readonly metaKey: boolean;
      readonly ctrlKey: boolean;
      readonly shiftKey: boolean;
    },
  ) => void;
  readonly onActivatePlot: (plot: FarmPlotItem) => void;
  readonly onContextMenuPlot?: (plot: FarmPlotItem, position: { x: number; y: number }) => void;
  readonly onSelectBuilding: (buildingId: FarmBuildingId) => void;
  readonly onHoverBuilding?: (buildingId: FarmBuildingId | null) => void;
  readonly onCameraChange?: (snapshot: FarmCameraSnapshot) => void;
  readonly onCameraStateChange?: (camera: {
    readonly cx: number;
    readonly cy: number;
    readonly zoom: number;
  }) => void;
}

// Mirrors `hooks/useBroadcastMode.ts` sensitive pattern so Canvas 2D labels never leak
// credentials, emails, IPs, or amounts when Broadcast Mode is active.
const BROADCAST_SENSITIVE = new RegExp(
  [
    /[\w.+%-]{1,64}@[\w.-]+\.[a-z]{2,}/,
    /\b(?:\d{1,3}\.){3}\d{1,3}\b/,
    /(?:[\da-f]{0,4}:){3,7}[\da-f]{0,4}|[\da-f]{0,4}::[\da-f]{1,4}\b/,
    /\b(?:sk[-_]|gh[pousr]_|github_pat_|glpat-|xox[baprs]-|AIza|AKIA|npm_|hf_)[\w-]{8,}/,
    /\b(?:bearer\s+|[\w-]{0,64}(?:api[_-]?key|token|password|secret)\b["']?\s*[:=]\s*["']?)[\w.+/%=~-]{6,}/,
    /(?:US\$|[$€£])\s?\d[\d,.\u00a0\u202f]*|\b\d[\d,.\u00a0\u202f]{0,32}\s?(?:US\$|\$US\b|[$€£]|USD\b)/,
  ]
    .map((pattern) => pattern.source)
    .join("|"),
  "gi",
);

function sanitizeCanvasText(text: string, broadcastMode: boolean): string {
  if (!broadcastMode || !text) return text;
  return text.replace(BROADCAST_SENSITIVE, "••••");
}

function formatCompactResetCountdown(resetAt: string | null, nowIso: string): string | null {
  if (!resetAt) return null;
  const resetMs = Date.parse(resetAt);
  const nowMs = Date.parse(nowIso);
  if (!Number.isFinite(resetMs) || !Number.isFinite(nowMs)) return null;
  const diffMin = Math.ceil((resetMs - nowMs) / 60_000);
  if (diffMin <= 0) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  const hours = Math.ceil(diffMin / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.ceil(hours / 24)}d`;
}

const GROUP_COLOR_HEX: Record<ProjectIconColor, string> = {
  gray: "#9a9488",
  red: "#c45c54",
  orange: "#cf7d42",
  amber: "#cfa042",
  yellow: "#d6be56",
  lime: "#8ca84c",
  green: "#5c9456",
  emerald: "#4c9674",
  teal: "#488e8c",
  cyan: "#4c98ad",
  sky: "#5692bc",
  blue: "#567eb8",
  indigo: "#6c72b4",
  violet: "#886eb4",
  purple: "#9868ad",
  fuchsia: "#ad689c",
  pink: "#bd6e8c",
  rose: "#c46672",
};

function prHealthHex(health: Exclude<FarmPlotPrHealth, null>): string {
  switch (health) {
    case "failing":
      return "#c84840";
    case "conflicting":
      return "#d48032";
    case "approved":
      return "#5c9e54";
    case "pending":
      return "#589ec2";
    case "open":
      return "#86a8b8";
  }
}

function resolvePlotVfxKind(stage: FarmPlotItem["stage"]): FarmVfxEmitterKind | null {
  switch (stage) {
    case "approval":
    case "action":
    case "input":
    case "request":
    case "plan":
    case "failed":
    case "limited":
    case "preparing":
    case "working":
    case "waiting":
    case "woke":
    case "ripe_unseen":
      return stage;
    case "offline":
    case "ready":
    case "sprout":
    case "snoozed":
    case "settled":
      return null;
  }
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

function drawTerrariaText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fillStyle: string,
  outlineStyle: string,
  shadowStyle: string,
): void {
  const rx = Math.round(x);
  const ry = Math.round(y);
  // Crisp stepped pixel drop shadow (Terraria-style bottom-right relief)
  ctx.fillStyle = shadowStyle;
  ctx.fillText(text, rx + 1, ry + 2);
  ctx.fillText(text, rx, ry + 2);
  // Crisp 1px 4-way ink outline
  ctx.fillStyle = outlineStyle;
  ctx.fillText(text, rx - 1, ry);
  ctx.fillText(text, rx + 1, ry);
  ctx.fillText(text, rx, ry - 1);
  ctx.fillText(text, rx, ry + 1);
  // Crisp foreground face
  ctx.fillStyle = fillStyle;
  ctx.fillText(text, rx, ry);
}

interface SignboardRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface CachedSignboardSprite {
  readonly canvas: HTMLCanvasElement;
  readonly boxW: number;
  readonly height: number;
  readonly padX: number;
  readonly padTop: number;
  readonly logicalW: number;
  readonly logicalH: number;
}

const SIGNBOARD_SPRITE_CACHE_MAX = 256;
const SIGNBOARD_TEXT_WIDTH_CACHE_MAX = 512;

function createSignboardCache() {
  const sprites = new Map<string, CachedSignboardSprite>();
  const textWidths = new Map<string, number>();

  const measureTextCached = (ctx: CanvasRenderingContext2D, font: string, text: string): number => {
    const key = `${font}|${text}`;
    const hit = textWidths.get(key);
    if (hit !== undefined) return hit;
    ctx.font = font;
    const width = Math.ceil(ctx.measureText(text).width);
    if (textWidths.size >= SIGNBOARD_TEXT_WIDTH_CACHE_MAX) {
      const oldest = textWidths.keys().next().value;
      if (oldest !== undefined) textWidths.delete(oldest);
    }
    textWidths.set(key, width);
    return width;
  };

  const measure = (
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    text: string,
    options: { readonly count?: number; readonly compact?: boolean },
  ): SignboardRect => {
    const fontSize = options.compact ? 10 : 11;
    const height = options.compact ? 19 : 23;
    const padX = options.compact ? 6 : 9;
    const font = `600 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const labelWidth = measureTextCached(ctx, font, text);
    const countText =
      options.count !== undefined && options.count > 0 ? String(options.count) : null;
    const countWidth = countText ? measureTextCached(ctx, font, countText) + 10 : 0;
    const gap = countText ? 6 : 0;
    const width = padX * 2 + labelWidth + gap + countWidth;
    return {
      x: Math.round(sx - width / 2),
      y: Math.round(sy - height / 2),
      width,
      height,
    };
  };

  const getSprite = (
    ctx: CanvasRenderingContext2D,
    dpr: number,
    text: string,
    options: {
      readonly count?: number;
      readonly tone: "timber" | "warning" | "error" | "info" | "success";
      readonly active?: boolean;
      readonly pointer?: boolean;
      readonly compact?: boolean;
    },
  ): CachedSignboardSprite => {
    const key = `${dpr}|${text}|${options.count ?? ""}|${options.tone}|${options.active ? 1 : 0}|${options.pointer ? 1 : 0}|${options.compact ? 1 : 0}`;
    const cached = sprites.get(key);
    if (cached) {
      // Refresh LRU recency
      sprites.delete(key);
      sprites.set(key, cached);
      return cached;
    }

    const fontSize = options.compact ? 10 : 11;
    const height = options.compact ? 19 : 23;
    const padX = options.compact ? 6 : 9;
    const font = `600 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    const labelWidth = measureTextCached(ctx, font, text);
    const countText =
      options.count !== undefined && options.count > 0 ? String(options.count) : null;
    const countWidth = countText ? measureTextCached(ctx, font, countText) + 10 : 0;
    const gap = countText ? 6 : 0;
    const boxW = padX * 2 + labelWidth + gap + countWidth;

    const marginX = 2;
    const marginTop = 2;
    const marginBottom = options.pointer ? 6 : 3;
    const logicalW = boxW + marginX * 2;
    const logicalH = height + marginTop + marginBottom;

    const spriteCanvas = document.createElement("canvas");
    spriteCanvas.width = Math.max(1, Math.ceil(logicalW * dpr));
    spriteCanvas.height = Math.max(1, Math.ceil(logicalH * dpr));
    const sctx = spriteCanvas.getContext("2d");

    if (sctx) {
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sctx.font = font;
      sctx.textAlign = "left";
      sctx.textBaseline = "middle";

      const x = marginX;
      const y = marginTop;
      const sy = y + height / 2;
      const sx = x + boxW / 2;

      let fill = options.active ? "#4a3f38" : "#38322e";
      const fg = "#faf5e6";
      let bevel = "#241d22";
      let highlight = options.active ? "rgba(232, 206, 152, 0.42)" : "rgba(218, 206, 182, 0.22)";
      const outline = options.active ? "#c8a35c" : "#1c161b";
      const rivet = options.active ? "#e2c27a" : "#9c8b74";

      if (options.tone === "warning") {
        fill = "#b56a24";
        bevel = "#7a4212";
        highlight = "rgba(255, 228, 184, 0.35)";
      } else if (options.tone === "error") {
        fill = "#9e3b33";
        bevel = "#6b221d";
        highlight = "rgba(255, 208, 200, 0.32)";
      } else if (options.tone === "info") {
        fill = "#2d6172";
        bevel = "#1c404c";
        highlight = "rgba(194, 238, 248, 0.32)";
      } else if (options.tone === "success") {
        fill = "#426c40";
        bevel = "#2a4729";
        highlight = "rgba(208, 242, 202, 0.32)";
      }

      sctx.fillStyle = "rgba(24, 19, 22, 0.36)";
      sctx.beginPath();
      sctx.roundRect(x, y + 2, boxW, height, 4);
      sctx.fill();

      sctx.fillStyle = fill;
      sctx.beginPath();
      sctx.roundRect(x, y, boxW, height, 4);
      sctx.fill();

      sctx.fillStyle = bevel;
      sctx.fillRect(x + 2, y + height - 2, boxW - 4, 2);
      sctx.fillStyle = highlight;
      sctx.fillRect(x + 2, y + 1, boxW - 4, 1);

      if (!options.compact && options.tone === "timber") {
        sctx.fillStyle = rivet;
        sctx.fillRect(x + 3, y + 3, 1.5, 1.5);
        sctx.fillRect(x + boxW - 4.5, y + 3, 1.5, 1.5);
        sctx.fillRect(x + 3, y + height - 4.5, 1.5, 1.5);
        sctx.fillRect(x + boxW - 4.5, y + height - 4.5, 1.5, 1.5);
      }

      sctx.lineWidth = options.active ? 1.5 : 1;
      sctx.strokeStyle = outline;
      sctx.beginPath();
      sctx.roundRect(x + 0.5, y + 0.5, boxW - 1, height - 1, 4);
      sctx.stroke();

      if (options.pointer) {
        const px = Math.round(sx);
        const py = y + height - 1;
        sctx.fillStyle = fill;
        sctx.beginPath();
        sctx.moveTo(px - 3.5, py);
        sctx.lineTo(px + 3.5, py);
        sctx.lineTo(px, py + 4);
        sctx.closePath();
        sctx.fill();
        sctx.strokeStyle = outline;
        sctx.lineWidth = 1;
        sctx.beginPath();
        sctx.moveTo(px - 3.5, py + 0.5);
        sctx.lineTo(px, py + 4);
        sctx.lineTo(px + 3.5, py + 0.5);
        sctx.stroke();
      }

      const textX = x + padX;
      drawTerrariaText(sctx, text, textX, sy, fg, "#1a1419", "rgba(16, 12, 15, 0.85)");

      if (countText) {
        const pillX = textX + labelWidth + gap;
        const pillY = Math.round(sy - 7);
        sctx.fillStyle = options.tone === "timber" ? "#3b5873" : "rgba(24, 19, 22, 0.35)";
        sctx.beginPath();
        sctx.roundRect(pillX, pillY, countWidth, 14, 3);
        sctx.fill();
        sctx.strokeStyle = "#1c161b";
        sctx.lineWidth = 1;
        sctx.strokeRect(pillX + 0.5, pillY + 0.5, countWidth - 1, 13);
        sctx.textAlign = "center";
        sctx.font = `600 10px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        drawTerrariaText(
          sctx,
          countText,
          pillX + countWidth / 2,
          sy + 0.5,
          "#fbf7ec",
          "#1a1419",
          "rgba(16, 12, 15, 0.85)",
        );
      }
    }

    const sprite: CachedSignboardSprite = {
      canvas: spriteCanvas,
      boxW,
      height,
      padX: marginX,
      padTop: marginTop,
      logicalW,
      logicalH,
    };
    if (sprites.size >= SIGNBOARD_SPRITE_CACHE_MAX) {
      const oldest = sprites.keys().next().value;
      if (oldest !== undefined) sprites.delete(oldest);
    }
    sprites.set(key, sprite);
    return sprite;
  };

  const draw = (
    ctx: CanvasRenderingContext2D,
    dpr: number,
    sx: number,
    sy: number,
    text: string,
    options: {
      readonly count?: number;
      readonly tone: "timber" | "warning" | "error" | "info" | "success";
      readonly active?: boolean;
      readonly pointer?: boolean;
      readonly compact?: boolean;
    },
  ): SignboardRect => {
    const sprite = getSprite(ctx, dpr, text, options);
    const x = Math.round(sx - sprite.boxW / 2);
    const y = Math.round(sy - sprite.height / 2);
    ctx.drawImage(
      sprite.canvas,
      x - sprite.padX,
      y - sprite.padTop,
      sprite.logicalW,
      sprite.logicalH,
    );
    return { x, y, width: sprite.boxW, height: sprite.height };
  };

  return { measure, draw };
}

function createBakedMasterCanvas(master: HTMLImageElement, isNight: boolean): HTMLCanvasElement {
  const off = document.createElement("canvas");
  off.width = FARM_LOGICAL_WIDTH;
  off.height = FARM_LOGICAL_HEIGHT;
  const octx = off.getContext("2d");
  if (!octx) return off;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(master, 0, 0, FARM_LOGICAL_WIDTH, FARM_LOGICAL_HEIGHT);
  if (isNight) {
    octx.fillStyle = "rgba(14, 24, 38, 0.36)";
    octx.fillRect(0, 0, FARM_LOGICAL_WIDTH, FARM_LOGICAL_HEIGHT);
  }
  const edgeRgb = isNight ? "44, 52, 38" : "123, 129, 62";
  const topGrad = octx.createLinearGradient(0, 0, 0, 20);
  topGrad.addColorStop(0, `rgba(${edgeRgb}, 1)`);
  topGrad.addColorStop(1, `rgba(${edgeRgb}, 0)`);
  octx.fillStyle = topGrad;
  octx.fillRect(0, 0, FARM_LOGICAL_WIDTH, 20);

  const botGrad = octx.createLinearGradient(0, FARM_LOGICAL_HEIGHT - 20, 0, FARM_LOGICAL_HEIGHT);
  botGrad.addColorStop(0, `rgba(${edgeRgb}, 0)`);
  botGrad.addColorStop(1, `rgba(${edgeRgb}, 1)`);
  octx.fillStyle = botGrad;
  octx.fillRect(0, FARM_LOGICAL_HEIGHT - 20, FARM_LOGICAL_WIDTH, 20);

  const leftGrad = octx.createLinearGradient(0, 0, 22, 0);
  leftGrad.addColorStop(0, `rgba(${edgeRgb}, 1)`);
  leftGrad.addColorStop(1, `rgba(${edgeRgb}, 0)`);
  octx.fillStyle = leftGrad;
  octx.fillRect(0, 0, 22, FARM_LOGICAL_HEIGHT);

  const rightGrad = octx.createLinearGradient(FARM_LOGICAL_WIDTH - 22, 0, FARM_LOGICAL_WIDTH, 0);
  rightGrad.addColorStop(0, `rgba(${edgeRgb}, 0)`);
  rightGrad.addColorStop(1, `rgba(${edgeRgb}, 1)`);
  octx.fillStyle = rightGrad;
  octx.fillRect(FARM_LOGICAL_WIDTH - 22, 0, 22, FARM_LOGICAL_HEIGHT);
  return off;
}

function createGlowSprite(innerColor: string): HTMLCanvasElement {
  const size = 64;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const octx = off.getContext("2d");
  if (!octx) return off;
  const half = size / 2;
  const grad = octx.createRadialGradient(half, half, 1, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, "rgba(255, 196, 104, 0)");
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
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

/** Draws corner pixel markers (project color stake, pin, PR health, draft, group peg, dev-server lantern). */
function drawPlotGroundMarkers(
  ctx: CanvasRenderingContext2D,
  plot: FarmPlotItem,
  timeSec: number,
): void {
  if (plot.kind === "empty") return;
  const ux = Math.round(plot.anchor.u);
  const uy = Math.round(plot.anchor.v);

  // Project color pennant stake on front-left rim for instant project identity at 1.0x zoom
  if (plot.projectColor !== null) {
    const fx = ux - 16;
    const fy = uy - 1;
    ctx.fillStyle = "#241d22";
    ctx.fillRect(fx, fy - 5, 2, 8);
    ctx.fillStyle = "#6e4e34";
    ctx.fillRect(fx, fy - 1, 1, 4);
    ctx.fillStyle = "#241d22";
    ctx.fillRect(fx + 1, fy - 6, 6, 5);
    ctx.fillStyle = GROUP_COLOR_HEX[plot.projectColor];
    ctx.fillRect(fx + 2, fy - 5, 4, 3);
  }

  if (plot.isPinned) {
    const px = ux - 13;
    const py = uy - 10;
    ctx.fillStyle = "#241d22";
    ctx.fillRect(px, py, 4, 5);
    ctx.fillStyle = "#e0b85c";
    ctx.fillRect(px + 1, py + 1, 2, 2);
    ctx.fillStyle = "#946f2c";
    ctx.fillRect(px + 1, py + 3, 2, 1);
  }

  if (plot.prHealth !== null) {
    const px = ux + 10;
    const py = uy - 9;
    ctx.fillStyle = "#241d22";
    ctx.fillRect(px, py, 5, 5);
    ctx.fillStyle = prHealthHex(plot.prHealth);
    ctx.fillRect(px + 1, py + 1, 3, 3);
  }

  if (plot.localServerCount > 0) {
    const lx = ux - 11;
    const ly = uy + 2;
    const glow = 0.55 + 0.35 * Math.sin(timeSec * 2.6 + plot.slotIndex);
    ctx.fillStyle = `rgba(246, 212, 110, ${(0.28 * glow).toFixed(3)})`;
    ctx.fillRect(lx - 1, ly - 1, 5, 5);
    ctx.fillStyle = "#241d22";
    ctx.fillRect(lx, ly, 3, 5);
    ctx.fillStyle = "#f6d46e";
    ctx.fillRect(lx + 1, ly + 1, 1, 2);
    ctx.fillStyle = "#7a5538";
    ctx.fillRect(lx + 1, ly + 3, 1, 1);
  }

  if (plot.hasUnsentDraft || plot.kind === "draft") {
    const px = ux + 9;
    const py = uy;
    ctx.fillStyle = "#241d22";
    ctx.fillRect(px, py, 7, 6);
    ctx.fillStyle = "#f6eed8";
    ctx.fillRect(px + 1, py + 1, 5, 4);
    ctx.fillStyle = "#c97d32";
    ctx.fillRect(px + 2, py + 2, 3, 1);
    ctx.fillStyle = "#8a7860";
    ctx.fillRect(px + 2, py + 4, 2, 1);
  }

  if (plot.groupColor !== null) {
    const px = ux - 3;
    const py = uy + 8;
    ctx.fillStyle = "#241d22";
    ctx.fillRect(px, py, 7, 3);
    ctx.fillStyle = GROUP_COLOR_HEX[plot.groupColor];
    ctx.fillRect(px + 1, py + 1, 5, 1);
  }

  if (plot.isHostPressureCulprit) {
    const hx = ux + 12;
    const hy = uy + 2;
    const pulse = 0.55 + 0.45 * Math.sin(timeSec * 4.5 + plot.slotIndex);
    ctx.fillStyle = `rgba(238, 114, 86, ${(0.4 * pulse).toFixed(3)})`;
    ctx.fillRect(hx - 1, hy - 1, 5, 5);
    ctx.fillStyle = "#241d22";
    ctx.fillRect(hx, hy, 3, 3);
    ctx.fillStyle = "#f2945e";
    ctx.fillRect(hx + 1, hy + 1, 1, 1);
  }

  if (plot.hasActiveHandoff) {
    const mx = ux;
    const my = uy - 12;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 4.2 + plot.slotIndex);
    ctx.fillStyle = `rgba(118, 200, 232, ${(0.5 + 0.45 * pulse).toFixed(3)})`;
    ctx.fillRect(mx - 2, my, 5, 1);
    ctx.fillRect(mx, my - 2, 1, 5);
  }
}

interface FarmBeaconLabels {
  readonly action: string;
  readonly key: string;
  readonly guest: string;
  readonly plan: string;
  readonly error: string;
  readonly limit: string;
  readonly offline: string;
  readonly stop: string;
  readonly prWait: string;
  readonly wait: string;
  readonly woke: string;
}

function resolvePlotOverheadBeacon(
  plot: FarmPlotItem,
  timeSec: number,
  nowIso: string,
  labels: FarmBeaconLabels,
): {
  readonly text: string;
  readonly count?: number;
  readonly tone: "timber" | "warning" | "error" | "info" | "success";
  readonly bob: number;
  readonly pointer?: boolean;
} | null {
  if (plot.kind === "empty") return null;

  const urgentBob = Math.sin(timeSec * 4.4 + plot.slotIndex) * 2.2;

  switch (plot.stage) {
    case "approval":
      return {
        text: plot.isSubagentRequest ? "!+" : "!",
        tone: "warning",
        bob: urgentBob,
        pointer: true,
      };
    case "action":
      return {
        text: labels.action,
        tone: "warning",
        bob: urgentBob,
        pointer: true,
      };
    case "input":
      return {
        text: plot.isUserOnlyRequest ? labels.key : "?",
        tone: "info",
        bob: urgentBob,
        pointer: true,
      };
    case "request":
      return {
        text: labels.guest,
        count: plot.pendingGuestMessageCount,
        tone: "warning",
        bob: urgentBob,
        pointer: true,
      };
    case "plan":
      return {
        text: labels.plan,
        tone: "success",
        bob: 0,
        pointer: true,
      };
    case "failed":
      return {
        text: labels.error,
        tone: "error",
        bob: 0,
        pointer: true,
      };
    case "limited": {
      const countdown = formatCompactResetCountdown(plot.usageLimitResetAt, nowIso);
      const prefix = plot.isAutoResumingLimit ? "↻" : "";
      return {
        text: countdown ? `${prefix}${countdown}` : labels.limit,
        tone: "warning",
        bob: 0,
        pointer: true,
      };
    }
    case "offline":
      return {
        text: labels.offline,
        tone: "timber",
        bob: 0,
      };
    case "preparing":
      // Rendered directly in logical space as the crisp 6-segment progress bar.
      return null;
    case "working": {
      if (plot.isStopRequested) {
        return { text: labels.stop, tone: "warning", bob: 0 };
      }
      if (plot.runningSubagentCount > 0) {
        return { text: `+${plot.runningSubagentCount}`, tone: "info", bob: 0 };
      }
      const dots = Math.floor(timeSec * 3 + plot.slotIndex) % 3;
      return {
        text: dots === 0 ? "•" : dots === 1 ? "••" : "•••",
        tone: "info",
        bob: 0,
      };
    }
    case "waiting":
      return {
        text: plot.isWatchingPr ? labels.prWait : labels.wait,
        tone: "timber",
        bob: 0,
      };
    case "woke":
      return {
        text: labels.woke,
        tone: "warning",
        bob: 0,
        pointer: true,
      };
    case "ripe_unseen":
    case "ready":
    case "sprout":
    case "snoozed":
    case "settled":
      if (plot.kind === "project" && plot.threadCount > 1) {
        return {
          text: `${plot.threadCount}`,
          tone: "timber",
          bob: 0,
        };
      }
      return null;
  }
}

export const FarmCanvas25D = memo(function FarmCanvas25D({
  plots,
  buildings,
  helpers,
  activeWorkCount,
  watermillActivity,
  lighthouseTone,
  chimneyTone,
  selectedPlotKey,
  activeBuildingId,
  multiSelectedKeys,
  matchedPlotKeys,
  transitions,
  selectedPreparingStages,
  hoveredBuildingId = null,
  buildingLabels,
  emptyPlotLabel,
  broadcastMode,
  isDarkMode = false,
  showLabels = false,
  sortMode = "urgency",
  touchSelectMode = false,
  topSignboardFloorY = 66,
  initialCamera = null,
  paused = false,
  nowIso,
  cameraHandleRef,
  onSelectPlot,
  onActivatePlot,
  onContextMenuPlot,
  onSelectBuilding,
  onHoverBuilding,
  onCameraChange,
  onCameraStateChange,
}: FarmCanvas25DProps) {
  const gt = useGT();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scheduleFrameRef = useRef<((force?: boolean) => void) | null>(null);

  const beaconLabels: FarmBeaconLabels = {
    action: gt`Act`,
    key: gt`Key`,
    guest: gt`Guest`,
    plan: gt`Plan`,
    error: gt`Err`,
    limit: gt`Limit`,
    offline: gt`Off`,
    stop: gt`Stop`,
    prWait: gt`PR…`,
    wait: gt`Wait`,
    woke: gt`Woke`,
  };

  const propsRef = useRef({
    plots,
    buildings,
    helpers,
    activeWorkCount,
    watermillActivity,
    lighthouseTone,
    chimneyTone,
    selectedPlotKey,
    activeBuildingId,
    multiSelectedKeys,
    matchedPlotKeys,
    transitions,
    selectedPreparingStages,
    hoveredBuildingId,
    buildingLabels,
    beaconLabels,
    emptyPlotLabel,
    broadcastMode,
    isDarkMode,
    showLabels,
    sortMode,
    touchSelectMode,
    topSignboardFloorY,
    initialCamera,
    paused,
    nowIso,
    onSelectPlot,
    onActivatePlot,
    onContextMenuPlot,
    onSelectBuilding,
    onHoverBuilding,
    onCameraChange,
    onCameraStateChange,
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- keeps imperative requestAnimationFrame canvas loop synced with latest props
  useEffect(() => {
    propsRef.current = {
      plots,
      buildings,
      helpers,
      activeWorkCount,
      watermillActivity,
      lighthouseTone,
      chimneyTone,
      selectedPlotKey,
      activeBuildingId,
      multiSelectedKeys,
      matchedPlotKeys,
      transitions,
      selectedPreparingStages,
      hoveredBuildingId,
      buildingLabels,
      beaconLabels,
      emptyPlotLabel,
      broadcastMode,
      isDarkMode,
      showLabels,
      sortMode,
      touchSelectMode,
      topSignboardFloorY,
      initialCamera,
      paused,
      nowIso,
      onSelectPlot,
      onActivatePlot,
      onContextMenuPlot,
      onSelectBuilding,
      onHoverBuilding,
      onCameraChange,
      onCameraStateChange,
    };
    scheduleFrameRef.current?.(true);
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- manages 2D canvas RAF loop, pointer/wheel/contextmenu listeners, and ResizeObserver
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const signboardCache = createSignboardCache();
    const glowAmber = createGlowSprite("rgba(255, 208, 120, 0.28)");
    const glowMint = createGlowSprite("rgba(154, 232, 210, 0.24)");
    const glowCyan = createGlowSprite("rgba(130, 212, 232, 0.22)");
    let bakedMasterDay: HTMLCanvasElement | null = null;
    let bakedMasterNight: HTMLCanvasElement | null = null;

    const assets: FarmAssetBundle = {
      master: null,
      beds: {},
      crops: {},
      trees: {},
      helpers: {},
    };

    let lastCameraReport = 0;
    let lastReportedCamera: FarmCameraSnapshot | null = null;
    let lastPersistedCamera: { cx: number; cy: number; zoom: number } | null = null;
    let renderedBuildingSignboards: Array<{
      readonly building: FarmBuildingTelemetry;
      readonly rect: SignboardRect;
    }> = [];
    let cachedPlotsRef: ReadonlyArray<FarmPlotItem> | null = null;
    let cachedHitPlots: FarmPlotItem[] = [];
    let cachedCanvasBounds: { left: number; top: number } | null = null;
    let emptyActivateTimer: number | null = null;
    let pendingEmptyPlotKey: string | null = null;
    let rafId = 0;
    let forceRedraw = true;
    let lastDrawMs = 0;
    let lastStepMs = 0;
    let renderFrameRef: ((nowMs: number) => void) | null = null;
    const scheduleFrame = (force = false) => {
      if (force) forceRedraw = true;
      if (document.hidden || propsRef.current.paused) return;
      if (rafId !== 0 || !renderFrameRef) return;
      rafId = window.requestAnimationFrame(renderFrameRef);
    };

    const clearPendingEmptyActivation = () => {
      if (emptyActivateTimer !== null) {
        window.clearTimeout(emptyActivateTimer);
        emptyActivateTimer = null;
      }
      pendingEmptyPlotKey = null;
    };

    const loadImageAndRefresh = (src: string, onLoad: (image: HTMLImageElement) => void) => {
      loadImage(src, (img) => {
        onLoad(img);
        scheduleFrame(true);
      });
    };

    loadImageAndRefresh(FARM_ASSET_URLS.master, (img) => {
      assets.master = img;
      bakedMasterDay = createBakedMasterCanvas(img, false);
      bakedMasterNight = createBakedMasterCanvas(img, true);
    });
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.beds) as Array<
      [FarmBedSpriteKey, string]
    >) {
      loadImageAndRefresh(url, (img) => {
        assets.beds[key] = img;
      });
    }
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.crops) as Array<
      [FarmCropSpriteKey, string]
    >) {
      loadImageAndRefresh(url, (img) => {
        assets.crops[key] = img;
      });
    }
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.trees) as Array<
      [FarmTreeSpecies, string]
    >) {
      loadImageAndRefresh(url, (img) => {
        assets.trees[key] = img;
      });
    }
    for (const [key, url] of Object.entries(FARM_ASSET_URLS.helpers) as Array<
      [FarmHelperSpriteKey, string]
    >) {
      loadImageAndRefresh(url, (img) => {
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

    const computeBaseScale = (w: number, h: number) =>
      Math.min(w / FARM_LOGICAL_WIDTH, h / FARM_LOGICAL_HEIGHT);

    const clampCamera = () => {
      camera.targetZoom = Math.min(3.8, Math.max(0.88, camera.targetZoom));
      const scale = camera.baseScale * camera.targetZoom;
      const halfVisW = camera.width / (2 * scale);
      const halfVisH = camera.height / (2 * scale);
      const padX = 56;
      const padY = 48;
      // Allow panning slightly further south when 30+ plots overflow onto the outer meadow terrace.
      const extraSouth =
        propsRef.current.plots.length > 30
          ? Math.min(110, Math.ceil((propsRef.current.plots.length - 30) / 6) * 28)
          : 0;
      const minX = Math.min(FARM_LOGICAL_WIDTH / 2, halfVisW - padX);
      const maxX = Math.max(FARM_LOGICAL_WIDTH / 2, FARM_LOGICAL_WIDTH - halfVisW + padX);
      const minY = Math.min(FARM_LOGICAL_HEIGHT / 2, halfVisH - padY);
      const maxY = Math.max(
        FARM_LOGICAL_HEIGHT / 2,
        FARM_LOGICAL_HEIGHT + extraSouth - halfVisH + padY,
      );
      camera.targetCx = Math.min(maxX, Math.max(minX, camera.targetCx));
      camera.targetCy = Math.min(maxY, Math.max(minY, camera.targetCy));
      scheduleFrame(true);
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
      const b = canvas.getBoundingClientRect();
      cachedCanvasBounds = { left: b.left, top: b.top };
      if (!camera.initialized) {
        camera.initialized = true;
        const saved = propsRef.current.initialCamera;
        camera.cx = saved ? saved.cx : FARM_LOGICAL_WIDTH / 2;
        camera.cy = saved ? saved.cy : FARM_LOGICAL_HEIGHT / 2;
        camera.zoom = saved ? saved.zoom : 1.0;
        camera.targetCx = camera.cx;
        camera.targetCy = camera.cy;
        camera.targetZoom = camera.zoom;
      }
      clampCamera();
    };

    const rect = container.getBoundingClientRect();
    syncSize(rect.width, rect.height);
    const stopResize = observeResize(container, ([entry]) => {
      if (!entry) return;
      syncSize(entry.contentRect.width, entry.contentRect.height);
      scheduleFrame(true);
    });

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        lastStepMs = 0;
        scheduleFrame(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const screenPointFromClient = (clientX: number, clientY: number) => {
      const bounds = cachedCanvasBounds ?? canvas.getBoundingClientRect();
      return {
        sx: clientX - bounds.left,
        sy: clientY - bounds.top,
      };
    };

    const logicalToScreen = (u: number, v: number, scale: number) => ({
      sx: camera.width / 2 + (u - camera.cx) * scale,
      sy: camera.height / 2 + (v - camera.cy) * scale,
    });

    const hitTestClient = (clientX: number, clientY: number) => {
      const current = propsRef.current;
      const { sx, sy } = screenPointFromClient(clientX, clientY);
      // Floating building signboards sit above world geometry, so test them first.
      for (let i = renderedBuildingSignboards.length - 1; i >= 0; i -= 1) {
        const entry = renderedBuildingSignboards[i]!;
        const { rect } = entry;
        if (
          sx >= rect.x - 3 &&
          sx <= rect.x + rect.width + 3 &&
          sy >= rect.y - 3 &&
          sy <= rect.y + rect.height + 5
        ) {
          return { kind: "building" as const, building: entry.building };
        }
      }
      const scale = camera.baseScale * camera.zoom;
      const u = camera.cx + (sx - camera.width / 2) / scale;
      const v = camera.cy + (sy - camera.height / 2) / scale;
      if (cachedPlotsRef !== current.plots) {
        cachedPlotsRef = current.plots;
        cachedHitPlots = [...current.plots].sort((a, b) => b.anchor.v - a.anchor.v);
      }
      for (const plot of cachedHitPlots) {
        if (isInsideIsoDiamond(u, v, plot.anchor.u, plot.anchor.v + 1, 22, 12)) {
          return { kind: "plot" as const, plot };
        }
      }
      for (const building of current.buildings) {
        if (
          Math.abs(u - building.u) <= building.hitRadiusX &&
          v >= building.v - building.hitTop &&
          v <= building.v + building.hitBottom
        ) {
          return { kind: "building" as const, building };
        }
      }
      return null;
    };

    const isMac = isMacPlatform(navigator.platform);
    const activeTouches = new Map<number, { x: number; y: number }>();
    let pinchLastDist = 0;
    let pinchLastMidX = 0;
    let pinchLastMidY = 0;
    let pinchActive = false;

    const resetDoubleClick = () => {
      pointer.lastClickPlotKey = null;
      pointer.lastClickTime = 0;
    };

    const cancelDrag = (pointerId?: number) => {
      if (pointerId !== undefined) {
        activeTouches.delete(pointerId);
        if (activeTouches.size < 2) {
          pinchActive = false;
          pinchLastDist = 0;
        }
      } else {
        activeTouches.clear();
        pinchActive = false;
        pinchLastDist = 0;
      }
      if (!pointer.dragging) {
        scheduleFrame();
        return;
      }
      pointer.dragging = false;
      pointer.moved = false;
      resetDoubleClick();
      if (pointerId !== undefined && canvas.hasPointerCapture(pointerId)) {
        canvas.releasePointerCapture(pointerId);
      }
      canvas.style.cursor = "grab";
      scheduleFrame();
    };

    const handlePointerDown = (event: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      cachedCanvasBounds = { left: b.left, top: b.top };
      if (event.pointerType === "touch") {
        activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        pointer.hoveredPlotKey = null;
        if (pointer.hoveredBuilding !== null) {
          pointer.hoveredBuilding = null;
          propsRef.current.onHoverBuilding?.(null);
        }
        if (activeTouches.size === 2) {
          clearPendingEmptyActivation();
          try {
            canvas.setPointerCapture(event.pointerId);
          } catch {}
          const [a, b] = [...activeTouches.values()];
          if (a && b) {
            pinchActive = true;
            pinchLastDist = Math.hypot(b.x - a.x, b.y - a.y);
            pinchLastMidX = (a.x + b.x) / 2;
            pinchLastMidY = (a.y + b.y) / 2;
            pointer.dragging = false;
            pointer.moved = true;
            resetDoubleClick();
            scheduleFrame(true);
            return;
          }
        }
      }
      // On macOS, Ctrl+LeftClick triggers contextmenu rather than drag or multi-select.
      if (event.button !== 0 || (isMac && event.ctrlKey)) return;
      // Prevent Shift+Click range selection from highlighting browser text across the HUD.
      if (event.shiftKey || event.metaKey || event.ctrlKey) {
        event.preventDefault();
      }
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {}
      pointer.dragging = true;
      pointer.moved = false;
      pointer.downX = event.clientX;
      pointer.downY = event.clientY;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" && activeTouches.has(event.pointerId)) {
        activeTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pinchActive && activeTouches.size === 2) {
          const [a, b] = [...activeTouches.values()];
          if (a && b) {
            const dist = Math.hypot(b.x - a.x, b.y - a.y);
            const midX = (a.x + b.x) / 2;
            const midY = (a.y + b.y) / 2;
            if (pinchLastDist > 8 && dist > 8) {
              const { sx, sy } = screenPointFromClient(midX, midY);
              const prevScale = camera.baseScale * camera.targetZoom;
              const beforeU = camera.targetCx + (sx - camera.width / 2) / prevScale;
              const beforeV = camera.targetCy + (sy - camera.height / 2) / prevScale;
              camera.targetZoom = Math.min(
                3.8,
                Math.max(0.88, camera.targetZoom * (dist / pinchLastDist)),
              );
              const nextScale = camera.baseScale * camera.targetZoom;
              camera.targetCx =
                beforeU - (sx - camera.width / 2) / nextScale - (midX - pinchLastMidX) / nextScale;
              camera.targetCy =
                beforeV - (sy - camera.height / 2) / nextScale - (midY - pinchLastMidY) / nextScale;
              clampCamera();
              camera.cx = camera.targetCx;
              camera.cy = camera.targetCy;
              camera.zoom = camera.targetZoom;
            }
            pinchLastDist = dist;
            pinchLastMidX = midX;
            pinchLastMidY = midY;
          }
          return;
        }
      }

      if (pointer.dragging) {
        if (event.pointerType !== "touch" && event.buttons === 0) {
          cancelDrag(event.pointerId);
          return;
        }
        const dx = event.clientX - pointer.lastX;
        const dy = event.clientY - pointer.lastY;
        if (Math.hypot(event.clientX - pointer.downX, event.clientY - pointer.downY) > 4) {
          pointer.moved = true;
          clearPendingEmptyActivation();
        }
        pointer.lastX = event.clientX;
        pointer.lastY = event.clientY;
        if (pointer.moved) {
          const scale = camera.baseScale * camera.zoom;
          camera.targetCx -= dx / scale;
          camera.targetCy -= dy / scale;
          clampCamera();
          // Lock 1:1 to cursor during active drag so panning never trails or feels sticky.
          camera.cx = camera.targetCx;
          camera.cy = camera.targetCy;
          canvas.style.cursor = "grabbing";
        }
        return;
      }

      // Never leave sticky hover rings/nameplates behind on touch screens.
      if (event.pointerType === "touch") return;

      const hit = hitTestClient(event.clientX, event.clientY);
      const nextPlotKey = hit?.kind === "plot" ? hit.plot.key : null;
      const nextBuilding = hit?.kind === "building" ? hit.building.id : null;
      const hoverChanged =
        pointer.hoveredPlotKey !== nextPlotKey || pointer.hoveredBuilding !== nextBuilding;
      pointer.hoveredPlotKey = nextPlotKey;
      if (pointer.hoveredBuilding !== nextBuilding) {
        pointer.hoveredBuilding = nextBuilding;
        propsRef.current.onHoverBuilding?.(nextBuilding);
      }
      canvas.style.cursor = hit ? "pointer" : "grab";
      if (hoverChanged) scheduleFrame(true);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        activeTouches.delete(event.pointerId);
        pointer.hoveredPlotKey = null;
        if (pointer.hoveredBuilding !== null) {
          pointer.hoveredBuilding = null;
          propsRef.current.onHoverBuilding?.(null);
        }
        if (pinchActive) {
          if (activeTouches.size === 0) {
            pinchActive = false;
            pinchLastDist = 0;
          }
          return;
        }
      }
      if (!pointer.dragging) return;
      const wasMoved = pointer.moved;
      pointer.dragging = false;
      pointer.moved = false;
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
      const hit = hitTestClient(event.clientX, event.clientY);
      canvas.style.cursor = event.pointerType === "touch" ? "grab" : hit ? "pointer" : "grab";
      if (wasMoved) {
        resetDoubleClick();
        scheduleFrame(true);
        return;
      }
      if (!hit) {
        clearPendingEmptyActivation();
        resetDoubleClick();
        propsRef.current.onSelectPlot(null);
        return;
      }
      if (hit.kind === "building") {
        clearPendingEmptyActivation();
        resetDoubleClick();
        propsRef.current.onSelectBuilding(hit.building.id);
        return;
      }
      const touchMulti = propsRef.current.touchSelectMode === true && hit.plot.kind === "thread";
      const toggleModifier = touchMulti || (isMac ? event.metaKey : event.ctrlKey || event.metaKey);
      const hasMultiModifier = toggleModifier || event.shiftKey;
      const now = performance.now();
      const isDouble =
        !hasMultiModifier &&
        pointer.lastClickPlotKey === hit.plot.key &&
        now - pointer.lastClickTime < 340;
      pointer.lastClickPlotKey = hit.plot.key;
      pointer.lastClickTime = now;

      if (!hasMultiModifier && hit.plot.kind === "empty") {
        // Coalesce single & double clicks on the empty '+' plot so the 2nd click of a double-click
        // never accidentally clicks through into the newly opened Add Project dialog underneath.
        const emptyPlot = hit.plot;
        if (isDouble && pendingEmptyPlotKey === emptyPlot.key) {
          clearPendingEmptyActivation();
          resetDoubleClick();
          propsRef.current.onActivatePlot(emptyPlot);
        } else {
          clearPendingEmptyActivation();
          pendingEmptyPlotKey = emptyPlot.key;
          emptyActivateTimer = window.setTimeout(() => {
            clearPendingEmptyActivation();
            resetDoubleClick();
            propsRef.current.onActivatePlot(emptyPlot);
          }, 190);
        }
        return;
      }

      clearPendingEmptyActivation();
      if (isDouble) {
        resetDoubleClick();
        propsRef.current.onActivatePlot(hit.plot);
      } else {
        propsRef.current.onSelectPlot(hit.plot, {
          metaKey: toggleModifier,
          ctrlKey: !isMac && event.ctrlKey,
          shiftKey: event.shiftKey,
        });
      }
    };

    const handlePointerCancel = (event: PointerEvent) => {
      cancelDrag(event.pointerId);
    };

    const handlePointerLeave = () => {
      if (pointer.dragging || pinchActive) return;
      const hadHover = pointer.hoveredPlotKey !== null || pointer.hoveredBuilding !== null;
      pointer.hoveredPlotKey = null;
      if (pointer.hoveredBuilding !== null) {
        pointer.hoveredBuilding = null;
        propsRef.current.onHoverBuilding?.(null);
      }
      canvas.style.cursor = "grab";
      if (hadHover) scheduleFrame(true);
    };

    const handleLostPointerCapture = () => {
      cancelDrag();
    };

    const handleContextMenu = (event: MouseEvent) => {
      clearPendingEmptyActivation();
      const hit = hitTestClient(event.clientX, event.clientY);
      if (hit?.kind !== "plot" || hit.plot.kind === "empty") return;
      event.preventDefault();
      resetDoubleClick();
      if (!propsRef.current.multiSelectedKeys?.has(hit.plot.key)) {
        propsRef.current.onSelectPlot(hit.plot);
      }
      propsRef.current.onContextMenuPlot?.(hit.plot, { x: event.clientX, y: event.clientY });
    };

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rawDelta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * 320
            : event.deltaY;
      const clampedDelta = Math.max(-120, Math.min(120, rawDelta));
      if (clampedDelta === 0) return;
      const { sx, sy } = screenPointFromClient(event.clientX, event.clientY);
      // Continuous exponential zoom scaled to real deltaY so Mac trackpads never slam zoom bounds.
      const prevTargetScale = camera.baseScale * camera.targetZoom;
      const beforeU = camera.targetCx + (sx - camera.width / 2) / prevTargetScale;
      const beforeV = camera.targetCy + (sy - camera.height / 2) / prevTargetScale;
      const factor = Math.exp(-clampedDelta * (event.ctrlKey ? 0.0085 : 0.0022));
      camera.targetZoom = Math.min(3.8, Math.max(0.88, camera.targetZoom * factor));
      const nextScale = camera.baseScale * camera.targetZoom;
      camera.targetCx = beforeU - (sx - camera.width / 2) / nextScale;
      camera.targetCy = beforeV - (sy - camera.height / 2) / nextScale;
      clampCamera();
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerup", handlePointerUp);
    canvas.addEventListener("pointercancel", handlePointerCancel);
    canvas.addEventListener("pointerleave", handlePointerLeave);
    canvas.addEventListener("lostpointercapture", handleLostPointerCapture);
    canvas.addEventListener("contextmenu", handleContextMenu);
    canvas.addEventListener("wheel", handleWheel, { passive: false });

    const renderFrame = (nowMs: number) => {
      rafId = 0;
      const current = propsRef.current;
      if (document.hidden || current.paused) return;

      const dCxRaw = camera.targetCx - camera.cx;
      const dCyRaw = camera.targetCy - camera.cy;
      const dZoomRaw = camera.targetZoom - camera.zoom;
      const cameraWillAnimate =
        Math.abs(dCxRaw) >= 0.01 || Math.abs(dCyRaw) >= 0.01 || Math.abs(dZoomRaw) >= 0.0005;
      const hasTransitions = (current.transitions?.length ?? 0) > 0;
      const hasPointerActivity = pointer.dragging || pinchActive;
      const needsFastCadence = cameraWillAnimate || hasPointerActivity || hasTransitions;

      // Smart cadence: 60fps max during pan/zoom/transitions, crisp 20fps pixel-art cadence when idle.
      const minFrameIntervalMs = needsFastCadence ? 15 : 48;
      if (!forceRedraw && nowMs - lastDrawMs < minFrameIntervalMs) {
        scheduleFrame(false);
        return;
      }

      const dt = lastStepMs > 0 ? Math.min(0.05, (nowMs - lastStepMs) * 0.001) : 1 / 60;
      lastStepMs = nowMs;
      lastDrawMs = nowMs;
      forceRedraw = false;
      const timeSec = nowMs * 0.001;

      // Drop stale hover key immediately when a plot leaves the courtyard (e.g. after Settle).
      if (
        pointer.hoveredPlotKey !== null &&
        !current.plots.some((plot) => plot.key === pointer.hoveredPlotKey)
      ) {
        pointer.hoveredPlotKey = null;
        canvas.style.cursor = pointer.dragging ? "grabbing" : "grab";
      }

      const smoothAlpha = 1 - Math.exp(-14 * dt);
      camera.cx = Math.abs(dCxRaw) < 0.01 ? camera.targetCx : camera.cx + dCxRaw * smoothAlpha;
      camera.cy = Math.abs(dCyRaw) < 0.01 ? camera.targetCy : camera.cy + dCyRaw * smoothAlpha;
      camera.zoom =
        Math.abs(dZoomRaw) < 0.0005 ? camera.targetZoom : camera.zoom + dZoomRaw * smoothAlpha;

      const cameraAnimating =
        Math.abs(camera.targetCx - camera.cx) >= 0.01 ||
        Math.abs(camera.targetCy - camera.cy) >= 0.01 ||
        Math.abs(camera.targetZoom - camera.zoom) >= 0.0005;

      const scale = camera.baseScale * camera.zoom;

      if (current.onCameraChange && (nowMs - lastCameraReport > 50 || !cameraAnimating)) {
        const viewWidth = camera.width / scale;
        const viewHeight = camera.height / scale;
        const nextSnapshot: FarmCameraSnapshot = {
          viewLeft: camera.cx - viewWidth / 2,
          viewTop: camera.cy - viewHeight / 2,
          viewWidth,
          viewHeight,
          zoom: camera.zoom,
        };
        const changed =
          lastReportedCamera === null ||
          Math.abs(nextSnapshot.viewLeft - lastReportedCamera.viewLeft) > 0.05 ||
          Math.abs(nextSnapshot.viewTop - lastReportedCamera.viewTop) > 0.05 ||
          Math.abs(nextSnapshot.viewWidth - lastReportedCamera.viewWidth) > 0.05 ||
          Math.abs(nextSnapshot.viewHeight - lastReportedCamera.viewHeight) > 0.05 ||
          Math.abs(nextSnapshot.zoom - lastReportedCamera.zoom) > 0.001;
        if (changed) {
          lastCameraReport = nowMs;
          lastReportedCamera = nextSnapshot;
          current.onCameraChange(nextSnapshot);
        }
      }

      // Persist camera target only once pan/zoom settles so dragging never triggers store updates.
      if (current.onCameraStateChange && !cameraAnimating && !hasPointerActivity) {
        const nextPersisted = {
          cx: camera.targetCx,
          cy: camera.targetCy,
          zoom: camera.targetZoom,
        };
        if (
          lastPersistedCamera === null ||
          Math.abs(nextPersisted.cx - lastPersistedCamera.cx) > 0.05 ||
          Math.abs(nextPersisted.cy - lastPersistedCamera.cy) > 0.05 ||
          Math.abs(nextPersisted.zoom - lastPersistedCamera.zoom) > 0.001
        ) {
          lastPersistedCamera = nextPersisted;
          current.onCameraStateChange(nextPersisted);
        }
      }

      ctx.save();
      ctx.setTransform(camera.dpr, 0, 0, camera.dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;

      const isNight = current.isDarkMode === true;
      // Seamless olive-sage meadow (Light) or deep evening pine meadow (Dark) backdrop
      ctx.fillStyle = isNight ? "#2c3426" : "#7b813e";
      ctx.fillRect(0, 0, camera.width, camera.height);

      ctx.save();
      ctx.translate(camera.width / 2, camera.height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-camera.cx, -camera.cy);

      // 1. Pre-baked studio nb3 V6.2 2:1 isometric master world (0 per-frame gradient allocations)
      const bakedMaster = isNight ? bakedMasterNight : bakedMasterDay;
      if (bakedMaster) {
        ctx.drawImage(bakedMaster, 0, 0, FARM_LOGICAL_WIDTH, FARM_LOGICAL_HEIGHT);
      } else if (assets.master) {
        ctx.drawImage(assets.master, 0, 0, FARM_LOGICAL_WIDTH, FARM_LOGICAL_HEIGHT);
      }

      // 2. Canal, spillway, and 4-tone Pier lighthouse VFX
      drawFarmWaterVfx(ctx, timeSec, {
        ...(current.lighthouseTone ? { lighthouseTone: current.lighthouseTone } : {}),
        ...(current.watermillActivity !== undefined
          ? { watermillActivity: current.watermillActivity }
          : {}),
      });

      // 2b. Subtle project-zone ground framing when sorting By Project across 2+ projects
      if (current.sortMode === "project") {
        const distinctProjectColors = new Set<string>();
        for (const plot of current.plots) {
          if (plot.kind !== "empty" && plot.projectColor) {
            distinctProjectColors.add(`${plot.environmentId ?? ""}:${plot.projectId ?? ""}`);
          }
        }
        if (distinctProjectColors.size >= 2) {
          for (const plot of current.plots) {
            if (plot.kind === "empty" || !plot.projectColor) continue;
            const isDimmed =
              current.matchedPlotKeys != null && !current.matchedPlotKeys.has(plot.key);
            const hex = GROUP_COLOR_HEX[plot.projectColor];
            const ux = Math.round(plot.anchor.u);
            const uy = Math.round(plot.anchor.v + 2);
            ctx.save();
            ctx.globalAlpha = isDimmed ? 0.05 : isNight ? 0.16 : 0.13;
            ctx.fillStyle = hex;
            ctx.beginPath();
            ctx.moveTo(ux, uy - 12);
            ctx.lineTo(ux + 24, uy);
            ctx.lineTo(ux, uy + 12);
            ctx.lineTo(ux - 24, uy);
            ctx.closePath();
            ctx.fill();
            ctx.globalAlpha = isDimmed ? 0.12 : isNight ? 0.36 : 0.32;
            ctx.strokeStyle = hex;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 3. Build 2.5D Y-sorted draw queue: plots, CC0 helpers/pets, and 9 hand-pixeled trees
      const drawables: Array<{ readonly sortY: number; readonly draw: () => void }> = [];
      const vfxEmitters: FarmVfxPlotEmitter[] = [];

      const hoveredPlot =
        current.plots.find((p) => p.key === pointer.hoveredPlotKey) ??
        current.plots.find((p) => p.key === current.selectedPlotKey) ??
        null;

      for (const plot of current.plots) {
        const isHovered = plot.key === pointer.hoveredPlotKey;
        const isSelected = plot.key === current.selectedPlotKey;
        const isMultiSelected = current.multiSelectedKeys?.has(plot.key) === true;
        const isFilterDimmed =
          current.matchedPlotKeys != null &&
          plot.kind !== "empty" &&
          !current.matchedPlotKeys.has(plot.key);

        if (plot.kind !== "empty" && !isFilterDimmed) {
          const vfxKind = resolvePlotVfxKind(plot.stage);
          if (vfxKind !== null) {
            vfxEmitters.push({
              u: plot.anchor.u,
              v: plot.anchor.v,
              kind: vfxKind,
              phase: (plot.slotIndex * 0.17) % 1,
              progressStages:
                vfxKind === "preparing" && isSelected
                  ? (current.selectedPreparingStages ?? null)
                  : null,
            });
          }
        }

        drawables.push({
          sortY: plot.anchor.v,
          draw: () => {
            const bedImg = assets.beds[plot.bedSprite];
            const bedScale = 0.68;
            const baseAlpha = plot.stage === "offline" ? 0.72 : 1;
            const plotAlpha = isFilterDimmed ? 0.28 : baseAlpha;

            // Draw selection/multi-selection base diamond UNDER tall sprites (greenhouses) so glass stays crisp.
            if (isMultiSelected) {
              drawIsoDiamondOutline(
                ctx,
                plot.anchor.u,
                plot.anchor.v + 1,
                23,
                11.5,
                "#9ec6e4",
                "rgba(98, 156, 204, 0.28)",
              );
              drawIsoDiamondOutline(ctx, plot.anchor.u, plot.anchor.v + 1, 21, 10.5, "#fff9e8");
            } else if (isSelected) {
              drawIsoDiamondOutline(
                ctx,
                plot.anchor.u,
                plot.anchor.v + 1,
                22,
                11,
                "#fff9e8",
                "rgba(255, 249, 232, 0.18)",
              );
            } else if (isHovered) {
              drawIsoDiamondOutline(
                ctx,
                plot.anchor.u,
                plot.anchor.v + 1,
                21,
                10.5,
                "rgba(255, 249, 232, 0.85)",
              );
            }

            if (bedImg) {
              const bw = Math.round(bedImg.width * bedScale);
              const bh = Math.round(bedImg.height * bedScale);
              ctx.save();
              ctx.globalAlpha = plot.kind === "empty" ? (isHovered ? 0.92 : 0.6) : plotAlpha;
              ctx.drawImage(
                bedImg,
                Math.round(plot.anchor.u - bw / 2),
                Math.round(plot.anchor.v - bh * 0.66),
                bw,
                bh,
              );
              ctx.restore();
            }

            if (plot.kind === "empty") {
              const stakeX = Math.round(plot.anchor.u + 13);
              const stakeY = Math.round(plot.anchor.v - 8);
              ctx.fillStyle = "#241d22";
              ctx.fillRect(stakeX - 1, stakeY + 3, 4, 8);
              ctx.fillStyle = "#7a5538";
              ctx.fillRect(stakeX, stakeY + 4, 2, 6);
              ctx.fillStyle = "#241d22";
              ctx.fillRect(stakeX - 4, stakeY - 3, 10, 7);
              ctx.fillStyle = isHovered ? "#f4ecd6" : "#dfd5bc";
              ctx.fillRect(stakeX - 3, stakeY - 2, 8, 5);
              ctx.fillStyle = "#4b6944";
              ctx.fillRect(stakeX, stakeY - 1, 2, 3);
              ctx.fillRect(stakeX - 1, stakeY, 4, 1);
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
                    : plot.stage === "preparing"
                      ? Math.round(Math.sin(timeSec * 5.0 + plot.slotIndex) * 0.5)
                      : plot.stage === "ripe_unseen"
                        ? Math.round(Math.sin(timeSec * 1.6 + plot.slotIndex * 0.9) * 0.5)
                        : 0;
                const hoverLift = isHovered && plot.kind !== "empty" ? 1 : 0;
                ctx.save();
                ctx.globalAlpha = plotAlpha;
                ctx.drawImage(
                  cropImg,
                  Math.round(plot.anchor.u - cw / 2 + sway),
                  Math.round(plot.anchor.v - ch * 0.88 - 2 - hoverLift),
                  cw,
                  ch,
                );
                ctx.restore();
              }
            }

            ctx.save();
            ctx.globalAlpha = plotAlpha;
            drawPlotGroundMarkers(ctx, plot, timeSec);
            ctx.restore();
          },
        });
      }

      // Authentic CC0 nb3 helpers & pets with distinct real-state postures
      for (const helper of current.helpers) {
        let hx = helper.anchorU;
        let hy = helper.anchorV;
        let facingLeft = false;
        let hop = 0;

        switch (helper.mode) {
          case "patrol": {
            const pos = computePatrolPosition(helper.patrolOffset, timeSec);
            hx = pos.u;
            hy = pos.v;
            facingLeft = pos.facingLeft;
            hop = Math.abs(Math.sin(timeSec * 5.2 + helper.patrolOffset * 10)) * 1.4;
            break;
          }
          case "tending":
            hop = Math.abs(Math.sin(timeSec * 3.8 + helper.patrolOffset * 8)) * 1.0;
            break;
          case "preparing":
            hop = Math.abs(Math.sin(timeSec * 5.2 + helper.patrolOffset * 8)) * 1.2;
            break;
          case "subagent":
            facingLeft = true;
            hop = Math.abs(Math.sin(timeSec * 4.4 + helper.patrolOffset * 9)) * 1.1;
            break;
          case "waiting_user":
            // Stationary posture looking toward user/bed so blocked plots feel visibly paused.
            hop = 0;
            break;
          case "watching":
            facingLeft = true;
            hop = 0;
            break;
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

      // 4. Subtle front-edge selection brackets (keeps tall greenhouses clean while remaining readable)
      for (const plot of current.plots) {
        const isMultiSelected = current.multiSelectedKeys?.has(plot.key) === true;
        const isSelected = plot.key === current.selectedPlotKey;
        if (!isMultiSelected && !isSelected) continue;
        const x = Math.round(plot.anchor.u);
        const y = Math.round(plot.anchor.v + 1);
        ctx.strokeStyle = isMultiSelected ? "#9ec6e4" : "#fff9e8";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(x - 21, y);
        ctx.lineTo(x, y + 10.5);
        ctx.lineTo(x + 21, y);
        ctx.stroke();
      }

      // 4b. Dark Mode cozy evening atmosphere: pre-baked glow sprites (0 per-frame radial gradients)
      if (isNight) {
        const drawGlow = (gx: number, gy: number, r: number, sprite: HTMLCanvasElement) => {
          ctx.drawImage(sprite, gx - r, gy - r, r * 2, r * 2);
        };
        const pulse = 0.92 + 0.08 * Math.sin(timeSec * 2.1);
        drawGlow(324, 68, 34 * pulse, glowAmber);
        drawGlow(428, 116, 36 * pulse, glowAmber);
        drawGlow(516, 160, 34 * pulse, glowAmber);
        drawGlow(96, 146, 28 * pulse, glowMint);
        for (const plot of current.plots) {
          if (plot.kind === "empty") continue;
          if (plot.bedSprite === "bed_greenhouse" || plot.localServerCount > 0) {
            drawGlow(plot.anchor.u, plot.anchor.v - 4, 22, glowAmber);
          } else if (plot.stage === "working" || plot.stage === "preparing") {
            drawGlow(plot.anchor.u, plot.anchor.v - 2, 18, glowCyan);
          }
        }
      }

      // 5. Pixel-snapped atmosphere, plot-local VFX & one-shot transition effects
      drawFarmForegroundVfx(
        ctx,
        timeSec,
        vfxEmitters,
        current.activeWorkCount,
        current.chimneyTone ?? "normal",
      );
      if (current.transitions && current.transitions.length > 0) {
        drawFarmTransitionVfx(ctx, Date.now(), current.transitions);
      }

      ctx.restore();

      ctx.imageSmoothingEnabled = true;

      // Diegetic stone & parchment hanging signboards anchored above the 4 Manor landmarks
      const topFloor = current.topSignboardFloorY ?? 66;
      const nextSignboards: Array<{
        readonly building: FarmBuildingTelemetry;
        readonly rect: SignboardRect;
      }> = [];
      const placedSignboards: Array<{
        readonly building: FarmBuildingTelemetry;
        readonly sx: number;
        sy: number;
        readonly width: number;
        readonly height: number;
        readonly isActive: boolean;
      }> = [];

      for (const building of current.buildings) {
        const isBuildingActive = current.activeBuildingId === building.id;
        const isHovered =
          pointer.hoveredBuilding === building.id || current.hoveredBuildingId === building.id;
        const bodyPos = logicalToScreen(building.u, building.v, scale);
        const bottomPos = logicalToScreen(building.u, building.v + building.hitBottom, scale);
        const pos = logicalToScreen(building.u, building.v + building.badgeOffsetY, scale);
        // Stay visible whenever the building's body or ground floor remains onscreen.
        const bodyVisible =
          bodyPos.sx > -28 &&
          bodyPos.sx < camera.width + 28 &&
          bottomPos.sy > 52 &&
          bodyPos.sy < camera.height + 28;
        if (!bodyVisible) continue;

        const label = current.buildingLabels[building.id];
        const measured = signboardCache.measure(ctx, pos.sx, pos.sy, label, {
          count: building.count,
        });
        const clampedSx = Math.min(
          camera.width - measured.width / 2 - 10,
          Math.max(measured.width / 2 + 10, pos.sx),
        );
        const clampedSy = Math.min(camera.height - 44, Math.max(topFloor, pos.sy));
        placedSignboards.push({
          building,
          sx: clampedSx,
          sy: clampedSy - (isHovered || isBuildingActive ? 2 : 0),
          width: measured.width,
          height: measured.height,
          isActive: isHovered || isBuildingActive,
        });
      }

      // Nudge any overlapping building signboards cleanly apart on compact screens.
      placedSignboards.sort((a, b) => a.sx - b.sx);
      for (let i = 1; i < placedSignboards.length; i += 1) {
        const prev = placedSignboards[i - 1]!;
        const curr = placedSignboards[i]!;
        const overlapX = (prev.width + curr.width) / 2 + 6 - Math.abs(curr.sx - prev.sx);
        const overlapY = (prev.height + curr.height) / 2 + 4 - Math.abs(curr.sy - prev.sy);
        if (overlapX > 0 && overlapY > 0) {
          curr.sy = Math.min(camera.height - 44, prev.sy + prev.height + 6);
        }
      }

      for (const item of placedSignboards) {
        const { building } = item;
        const tone =
          building.statusTone === "error"
            ? "error"
            : building.statusTone === "warning"
              ? "warning"
              : building.statusTone === "success" && building.id === "post-office"
                ? "success"
                : "timber";
        const rect = signboardCache.draw(
          ctx,
          camera.dpr,
          item.sx,
          item.sy,
          current.buildingLabels[building.id],
          {
            count: building.count,
            tone,
            active: item.isActive,
            pointer: true,
          },
        );
        nextSignboards.push({ building, rect });
      }
      renderedBuildingSignboards = nextSignboards;

      // Seed collision list with building signboards AND drawn plot beacons so plot captions never collide.
      const drawnNameplates: SignboardRect[] = renderedBuildingSignboards.map((s) => s.rect);
      const captionCandidates: Array<{
        readonly plot: FarmPlotItem;
        readonly sx: number;
        readonly sy: number;
        readonly text: string;
        readonly active: boolean;
        readonly compact: boolean;
        readonly priority: number;
      }> = [];

      for (const plot of current.plots) {
        const isSelected = plot.key === current.selectedPlotKey;
        const isHovered = plot.key === pointer.hoveredPlotKey;
        const isFilterDimmed =
          current.matchedPlotKeys != null &&
          plot.kind !== "empty" &&
          !current.matchedPlotKeys.has(plot.key);
        const topPos = logicalToScreen(plot.anchor.u, plot.anchor.v - 20, scale);
        const beacon = isFilterDimmed
          ? null
          : resolvePlotOverheadBeacon(plot, timeSec, current.nowIso, current.beaconLabels);

        if (beacon !== null) {
          const beaconRect = signboardCache.draw(
            ctx,
            camera.dpr,
            topPos.sx,
            topPos.sy - 3 + beacon.bob,
            beacon.text,
            {
              ...(beacon.count !== undefined ? { count: beacon.count } : {}),
              tone: beacon.tone,
              compact: true,
              ...(beacon.pointer ? { pointer: true } : {}),
            },
          );
          drawnNameplates.push(beaconRect);
        }

        const wantCaption =
          isHovered ||
          isSelected ||
          (!isFilterDimmed &&
            plot.kind !== "empty" &&
            (camera.zoom >= 1.9 || current.showLabels === true));
        if (wantCaption) {
          let rawCaption =
            plot.kind === "empty"
              ? current.emptyPlotLabel
              : sanitizeCanvasText(plot.label, current.broadcastMode);
          const compactMode =
            !isHovered && !isSelected && current.showLabels === true && camera.zoom < 1.9;
          if (plot.kind !== "empty" && plot.stage === "snoozed" && plot.snoozedUntil) {
            const wake = snoozeWakeLabel(plot.snoozedUntil, { now: current.nowIso });
            rawCaption = `${truncateLabel(rawCaption, compactMode ? 10 : 14)} · ${wake}`;
          } else {
            rawCaption = truncateLabel(rawCaption, compactMode ? 13 : 20);
          }
          // Anchor directly from topPos.sy with 31px vertical clearance when a beacon is present (0 overlap).
          const sy = topPos.sy - (beacon !== null ? 31 : 3);
          const priority = isHovered
            ? 0
            : isSelected
              ? 1
              : plot.stage === "approval" ||
                  plot.stage === "action" ||
                  plot.stage === "input" ||
                  plot.stage === "request" ||
                  plot.stage === "failed" ||
                  plot.stage === "limited"
                ? 2
                : plot.stage === "working" ||
                    plot.stage === "preparing" ||
                    plot.stage === "waiting" ||
                    plot.stage === "plan" ||
                    plot.stage === "woke"
                  ? 3
                  : plot.stage === "ripe_unseen" || plot.isPinned
                    ? 4
                    : 5;
          captionCandidates.push({
            plot,
            sx: topPos.sx,
            sy,
            text: rawCaption,
            active: isSelected || isHovered,
            compact: compactMode,
            priority,
          });
        }
      }

      captionCandidates.sort(
        (a, b) => a.priority - b.priority || a.plot.slotIndex - b.plot.slotIndex,
      );
      for (const cand of captionCandidates) {
        if (cand.sy < topFloor - 6 || cand.sy > camera.height - 32) {
          if (!cand.active) continue;
        }
        let drawSy = cand.active
          ? Math.max(topFloor + 2, Math.min(camera.height - 28, cand.sy))
          : cand.sy;
        const measured = signboardCache.measure(ctx, cand.sx, drawSy, cand.text, {
          compact: cand.compact,
        });
        const overlapsRect = (r: SignboardRect) =>
          measured.x < r.x + r.width + 4 &&
          measured.x + measured.width + 4 > r.x &&
          measured.y < r.y + r.height + 3 &&
          measured.y + measured.height + 3 > r.y;

        if (cand.active) {
          // If an active nameplate overlaps a clamped building signboard above it, nudge cleanly below it.
          const blockingSignboard = renderedBuildingSignboards.find((s) => overlapsRect(s.rect));
          if (blockingSignboard) {
            drawSy = Math.min(
              camera.height - 28,
              blockingSignboard.rect.y + blockingSignboard.rect.height + measured.height + 4,
            );
          }
        } else if (drawnNameplates.some(overlapsRect)) {
          continue;
        }
        const rect = signboardCache.draw(ctx, camera.dpr, cand.sx, drawSy, cand.text, {
          tone: "timber",
          active: cand.active,
          compact: cand.compact,
          pointer: true,
        });
        drawnNameplates.push(rect);
      }

      ctx.restore();

      const hasActiveVfx =
        current.activeWorkCount > 0 ||
        (current.watermillActivity ?? 0) > 0 ||
        hasTransitions ||
        vfxEmitters.length > 0;
      if (
        !document.hidden &&
        !current.paused &&
        (cameraAnimating || hasActiveVfx || hasPointerActivity)
      ) {
        scheduleFrame(false);
      }
    };

    renderFrameRef = renderFrame;
    scheduleFrameRef.current = scheduleFrame;
    scheduleFrame(true);

    return () => {
      clearPendingEmptyActivation();
      renderFrameRef = null;
      scheduleFrameRef.current = null;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopResize();
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerup", handlePointerUp);
      canvas.removeEventListener("pointercancel", handlePointerCancel);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("lostpointercapture", handleLostPointerCapture);
      canvas.removeEventListener("contextmenu", handleContextMenu);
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
      {/* Static GPU-composited vignette overlay (replaces 5M-pixel per-frame canvas radial gradient). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isDarkMode
            ? "radial-gradient(ellipse 72% 72% at 50% 50%, rgba(20, 24, 28, 0) 52%, rgba(12, 18, 22, 0.34) 100%)"
            : "radial-gradient(ellipse 72% 72% at 50% 50%, rgba(20, 24, 28, 0) 52%, rgba(36, 29, 34, 0.14) 100%)",
        }}
      />
    </div>
  );
});
