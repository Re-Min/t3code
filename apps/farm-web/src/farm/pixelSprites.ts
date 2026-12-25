import * as PIXI from "pixi.js";

import type { CropVisualStage, FarmBedKind, FarmBuildingNode } from "./farmProjection";
import { CROP_VARIETIES, FARM_PALETTE, type CropVariety } from "./palette";

export const PLOT_TILE_W = 64;
export const PLOT_TILE_H = 46;
export const ISO_HALF_W = 32;
export const ISO_HALF_H = 16;

type BedTextureKey = `${FarmBedKind}:${"dry" | "wet"}`;
type CropTextureKey = `${CropVisualStage}:${CropVariety}`;

export interface FarmSpriteAtlas {
  readonly grassTiles: ReadonlyArray<PIXI.Texture>;
  readonly cobbleTile: PIXI.Texture;
  readonly plankTile: PIXI.Texture;
  readonly waterFrames: ReadonlyArray<PIXI.Texture>;
  readonly fencePost: PIXI.Texture;
  readonly fenceRailNE: PIXI.Texture;
  readonly fenceRailNW: PIXI.Texture;
  readonly beds: Record<BedTextureKey, PIXI.Texture>;
  readonly crops: Record<CropTextureKey, ReadonlyArray<PIXI.Texture>>;
  readonly bubbles: Record<
    "approval" | "user_only" | "input" | "failed" | "limited" | "ripe",
    PIXI.Texture
  >;
  readonly buildings: Record<FarmBuildingNode["id"], PIXI.Texture>;
  readonly waterWheel: PIXI.Texture;
  readonly postMailFlagUp: PIXI.Texture;
  readonly postMailFlagDown: PIXI.Texture;
  readonly sprinklerFrames: ReadonlyArray<PIXI.Texture>;
  readonly plotPrFlag: PIXI.Texture;
  readonly plotPlanScroll: PIXI.Texture;
  readonly helperFrames: ReadonlyArray<PIXI.Texture>;
  readonly sparkleFrames: ReadonlyArray<PIXI.Texture>;
  readonly smokeFrames: ReadonlyArray<PIXI.Texture>;
  readonly shadowCrop: PIXI.Texture;
  readonly shadowBuilding: PIXI.Texture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function toNearestTexture(canvas: HTMLCanvasElement): PIXI.Texture {
  const tex = PIXI.Texture.from(canvas);
  tex.source.scaleMode = "nearest";
  return tex;
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  w = 1,
  h = 1,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function renderMeadowVariant(variant: number): PIXI.Texture {
  const W = 64;
  const H = 64;
  const [c, ctx] = makeCanvas(W, H);
  const rnd = mulberry32(4109 + variant * 7919);

  // Low-contrast soft meadow base (Fields of Mistria / Littlewood calm ground)
  px(ctx, 0, 0, FARM_PALETTE.grassMid, W, H);

  // Subtle organic sunlit grass pools (2x2 & 4x2 clusters, no noisy 1px static)
  for (let i = 0; i < 38; i++) {
    const gx = Math.floor(rnd() * (W - 4));
    const gy = Math.floor(rnd() * (H - 3));
    const col = i % 3 === 0 ? FARM_PALETTE.grassWarm : FARM_PALETTE.grassLight;
    px(ctx, gx, gy, col, 3, 2);
  }
  for (let i = 0; i < 18; i++) {
    const gx = Math.floor(rnd() * (W - 3));
    const gy = Math.floor(rnd() * (H - 2));
    px(ctx, gx, gy, FARM_PALETTE.cloverDark, 2, 1);
  }

  // Soft 3-blade grass tufts
  const tuftCount = variant === 0 ? 4 : variant === 1 ? 6 : 5;
  for (let i = 0; i < tuftCount; i++) {
    const tx = 4 + Math.floor(rnd() * (W - 10));
    const ty = 4 + Math.floor(rnd() * (H - 8));
    px(ctx, tx, ty + 1, FARM_PALETTE.grassShadow, 3, 1);
    px(ctx, tx, ty, FARM_PALETTE.grassLight, 1, 1);
    px(ctx, tx + 2, ty - 1, FARM_PALETTE.grassHighlight, 1, 2);
  }

  // Sparse cozy wildflowers only on variants 2 & 3
  if (variant === 2 || variant === 3) {
    const flowerCount = variant === 2 ? 2 : 1;
    for (let i = 0; i < flowerCount; i++) {
      const fx = 8 + Math.floor(rnd() * (W - 16));
      const fy = 8 + Math.floor(rnd() * (H - 16));
      const petal = i % 2 === 0 ? FARM_PALETTE.cloverFlower : FARM_PALETTE.cloverPink;
      px(ctx, fx, fy + 2, FARM_PALETTE.grassShadow, 3, 1);
      px(ctx, fx + 1, fy, petal, 1, 1);
      px(ctx, fx, fy + 1, petal, 3, 1);
      px(ctx, fx + 1, fy + 1, FARM_PALETTE.sunflowerHi, 1, 1);
    }
  }

  return toNearestTexture(c);
}

function renderCobbleTile(): PIXI.Texture {
  const [c, ctx] = makeCanvas(32, 32);
  px(ctx, 0, 0, FARM_PALETTE.cobbleDark, 32, 32);
  // Staggered warm-cool rounded stepping stones
  const stones = [
    [1, 1, 13, 6],
    [16, 1, 14, 6],
    [0, 9, 9, 6],
    [11, 9, 13, 6],
    [26, 9, 6, 6],
    [2, 17, 12, 6],
    [16, 17, 14, 6],
    [0, 25, 11, 6],
    [13, 25, 12, 6],
    [27, 25, 5, 6],
  ] as const;
  for (const [x, y, w, h] of stones) {
    px(ctx, x, y, FARM_PALETTE.cobbleMid, w, h);
    px(ctx, x + 1, y, FARM_PALETTE.cobbleLight, Math.max(1, w - 2), 2);
    px(ctx, x + 1, y + 1, FARM_PALETTE.cobbleHi, Math.max(1, Math.min(4, w - 3)), 1);
    px(ctx, x, y + h - 1, FARM_PALETTE.cobbleDark, w, 1);
  }
  return toNearestTexture(c);
}

function renderPlankTile(): PIXI.Texture {
  const [c, ctx] = makeCanvas(32, 32);
  px(ctx, 0, 0, FARM_PALETTE.plankMid, 32, 32);
  for (let y = 0; y < 32; y += 8) {
    px(ctx, 0, y, FARM_PALETTE.plankHi, 32, 1);
    px(ctx, 0, y + 7, FARM_PALETTE.plankDark, 32, 1);
    const join = ((y * 3 + 10) % 24) + 4;
    px(ctx, join, y + 1, FARM_PALETTE.plankDark, 1, 6);
    px(ctx, join - 2, y + 3, FARM_PALETTE.woodDeep, 1, 1);
    px(ctx, join + 2, y + 3, FARM_PALETTE.woodDeep, 1, 1);
  }
  return toNearestTexture(c);
}

function renderWaterFrame(frame: number): PIXI.Texture {
  const [c, ctx] = makeCanvas(32, 32);
  px(ctx, 0, 0, FARM_PALETTE.waterMid, 32, 32);
  // Subtle deeper water band & shimmer waves shifting horizontally across 3 frames
  const shift = frame * 4;
  for (let row = 0; row < 4; row++) {
    const wy = 4 + row * 8;
    const wx = (row * 9 + shift) % 24;
    px(ctx, wx, wy, FARM_PALETTE.waterShallow, 8, 2);
    px(ctx, (wx + 2) % 28, wy, FARM_PALETTE.waterLight, 4, 1);
    if ((row + frame) % 2 === 0) {
      px(ctx, (wx + 3) % 29, wy, FARM_PALETTE.waterFoam, 2, 1);
    }
    px(ctx, (wx + 12) % 26, wy + 3, FARM_PALETTE.waterDeep, 6, 1);
  }
  return toNearestTexture(c);
}

function renderFenceSprites(): {
  post: PIXI.Texture;
  railNE: PIXI.Texture;
  railNW: PIXI.Texture;
} {
  // Single cedar post (10x18)
  const [pc, pctx] = makeCanvas(10, 18);
  px(pctx, 2, 14, FARM_PALETTE.woodOutline, 6, 2);
  px(pctx, 3, 2, FARM_PALETTE.woodOutline, 4, 13);
  px(pctx, 3, 3, FARM_PALETTE.woodLeft, 2, 11);
  px(pctx, 5, 3, FARM_PALETTE.woodRight, 2, 11);
  px(pctx, 3, 2, FARM_PALETTE.woodHi, 4, 2); // sunlit cap

  // NE rail segment (2:1 slope, 32x20)
  const [nec, nectx] = makeCanvas(32, 20);
  for (let i = 0; i < 28; i++) {
    const x = 2 + i;
    const y = Math.round(14 - i * 0.5);
    px(nectx, x, y - 6, FARM_PALETTE.woodHi, 1, 1);
    px(nectx, x, y - 5, FARM_PALETTE.woodLeft, 1, 2);
    px(nectx, x, y - 3, FARM_PALETTE.woodDark, 1, 1);
    px(nectx, x, y - 1, FARM_PALETTE.woodHi, 1, 1);
    px(nectx, x, y, FARM_PALETTE.woodLeft, 1, 2);
    px(nectx, x, y + 2, FARM_PALETTE.woodDark, 1, 1);
  }

  // NW rail segment (2:1 slope mirrored, 32x20)
  const [nwc, nwctx] = makeCanvas(32, 20);
  for (let i = 0; i < 28; i++) {
    const x = 2 + i;
    const y = Math.round(2 + i * 0.5);
    px(nwctx, x, y, FARM_PALETTE.woodLight, 1, 1);
    px(nwctx, x, y + 1, FARM_PALETTE.woodRight, 1, 2);
    px(nwctx, x, y + 3, FARM_PALETTE.woodDeep, 1, 1);
    px(nwctx, x, y + 5, FARM_PALETTE.woodLight, 1, 1);
    px(nwctx, x, y + 6, FARM_PALETTE.woodRight, 1, 2);
    px(nwctx, x, y + 8, FARM_PALETTE.woodDeep, 1, 1);
  }

  return {
    post: toNearestTexture(pc),
    railNE: toNearestTexture(nec),
    railNW: toNearestTexture(nwc),
  };
}

// Raised 2:1 isometric soil bed (64x46) with 9px front extrusion and dry/wet soil ramp.
function renderRaisedBed(kind: FarmBedKind, wet: boolean): PIXI.Texture {
  const [c, ctx] = makeCanvas(PLOT_TILE_W, PLOT_TILE_H);
  const cx = ISO_HALF_W;
  const cy = 18;
  const hw = 30;
  const hh = 15;
  const wallH = 9;
  const rnd = mulberry32(kind.charCodeAt(0) * 193 + (wet ? 97 : 11));

  const inDia = (x: number, y: number, rX: number, rY: number) =>
    Math.abs(x - cx + 0.5) / rX + Math.abs(y - cy + 0.5) / rY <= 1;

  // 1. Soft AO ground skirt along bottom V-edge
  for (let x = cx - hw; x < cx + hw; x++) {
    const d = Math.abs(x - cx + 0.5) / hw;
    const yb = Math.round(cy + (1 - d) * hh) + wallH;
    px(ctx, x, yb, "rgba(26,25,50,0.34)", 1, 3);
  }

  const rimUpLeft =
    kind === "greenhouse"
      ? FARM_PALETTE.glassHi
      : kind === "coldframe"
        ? FARM_PALETTE.frostHi
        : FARM_PALETTE.woodHi;
  const rimUpRight =
    kind === "greenhouse"
      ? FARM_PALETTE.glassLight
      : kind === "coldframe"
        ? FARM_PALETTE.frostMid
        : FARM_PALETTE.woodLight;

  // 2. Front extruded bevel walls (warm sunlit left, cool shadowed right)
  for (let x = cx - hw; x < cx + hw; x++) {
    const d = Math.abs(x - cx + 0.5) / hw;
    const yt = Math.round(cy + (1 - d) * hh);
    const isLeft = x < cx;
    for (let k = 0; k < wallH; k++) {
      let col: string;
      if (k === wallH - 1 || x === cx - hw || x === cx + hw - 1) {
        col = FARM_PALETTE.woodOutline;
      } else if (kind === "greenhouse") {
        col =
          k === 0
            ? FARM_PALETTE.glassLight
            : isLeft
              ? FARM_PALETTE.glassMid
              : FARM_PALETTE.glassDark;
      } else if (kind === "coldframe") {
        col =
          k === 0 ? FARM_PALETTE.frostHi : isLeft ? FARM_PALETTE.glassMid : FARM_PALETTE.glassDark;
      } else if (k === 0) {
        col = isLeft ? FARM_PALETTE.woodLight : FARM_PALETTE.woodRight;
      } else if (k === 4) {
        col = isLeft ? FARM_PALETTE.woodDark : FARM_PALETTE.woodDeep; // horizontal timber seam
      } else {
        col = isLeft ? FARM_PALETTE.woodLeft : FARM_PALETTE.woodDark;
      }
      px(ctx, x, yt + k, col);
    }
  }

  // 3. Top beveled rim + furrowed soil surface (dry vs wet!)
  const soilRamp =
    kind === "empty"
      ? [
          FARM_PALETTE.soilHi,
          FARM_PALETTE.soilLight,
          FARM_PALETTE.soilMid,
          FARM_PALETTE.soilMid,
          FARM_PALETTE.soilDark,
          FARM_PALETTE.soilDeep,
        ]
      : wet
        ? [
            FARM_PALETTE.soilWetLight,
            FARM_PALETTE.soilWetMid,
            FARM_PALETTE.soilWetMid,
            FARM_PALETTE.soilWetDark,
            FARM_PALETTE.soilWetDeep,
            FARM_PALETTE.soilWetOutline,
          ]
        : [
            FARM_PALETTE.soilHi,
            FARM_PALETTE.soilLight,
            FARM_PALETTE.soilMid,
            FARM_PALETTE.soilMid,
            FARM_PALETTE.soilDark,
            FARM_PALETTE.soilDeep,
          ];

  for (let y = 0; y < PLOT_TILE_H; y++) {
    for (let x = 0; x < PLOT_TILE_W; x++) {
      if (!inDia(x, y, hw, hh)) continue;
      if (!inDia(x, y, hw - 4, hh - 2)) {
        const up = y < cy;
        const left = x < cx;
        let col: string = up
          ? left
            ? rimUpLeft
            : rimUpRight
          : left
            ? FARM_PALETTE.woodLeft
            : FARM_PALETTE.woodDark;
        // Selective outline: warm highlight top-left, dark outline bottom-right
        if (!inDia(x, y, hw - 1, hh - 0.5)) {
          col = up && left ? rimUpLeft : up ? FARM_PALETTE.woodDark : FARM_PALETTE.woodOutline;
        }
        px(ctx, x, y, col);
        continue;
      }

      if (kind === "barn") {
        const plank = (x + y) % 5 === 0 ? FARM_PALETTE.plankDark : FARM_PALETTE.plankMid;
        px(ctx, x, y, plank);
        continue;
      }

      // Isometric 2:1 furrowed soil
      const v = Math.round(y - (x - cx) * 0.5);
      const ph = (((v - cy) % 6) + 600) % 6;
      let col: string = soilRamp[ph]!;
      const r = rnd();
      if (wet && ph === 0 && r < 0.08) {
        col = FARM_PALETTE.soilWetSheen; // crisp cool specular wet sheen!
      } else if (!wet && r < 0.04) {
        col = FARM_PALETTE.soilHi;
      } else if (r < 0.07) {
        col = wet ? FARM_PALETTE.soilWetOutline : FARM_PALETTE.soilDeep;
      }
      // Subtle inner bevel shadow under top-back wooden rim
      const edgeDist = Math.abs(x - cx + 0.5) / (hw - 4) + Math.abs(y - cy + 0.5) / (hh - 2);
      if (y < cy && edgeDist > 0.85) {
        col = wet ? FARM_PALETTE.soilWetOutline : FARM_PALETTE.soilOutline;
      }
      px(ctx, x, y, col);
    }
  }

  // 4. Bed-kind real architectural signifiers
  if (kind === "worktree") {
    // 4 cedar corner fence stakes with iron brackets (isolated Git worktree fence)
    const posts = [
      [cx - hw + 3, cy - 10],
      [cx + hw - 6, cy - 10],
      [cx - 2, cy - hh - 7],
      [cx - 2, cy + hh - 6],
    ] as const;
    for (const [bx, by] of posts) {
      px(ctx, bx, by, FARM_PALETTE.woodOutline, 4, 11);
      px(ctx, bx + 1, by + 1, FARM_PALETTE.woodLight, 1, 9);
      px(ctx, bx + 2, by + 1, FARM_PALETTE.woodDark, 1, 9);
      px(ctx, bx, by, FARM_PALETTE.woodHi, 4, 2);
      px(ctx, bx, by + 4, FARM_PALETTE.cobbleLight, 4, 1); // iron band
    }
  } else if (kind === "greenhouse") {
    // Arched sunlit glass mullions (Pinned)
    px(ctx, cx - 12, cy - 10, FARM_PALETTE.glassHi, 1, 16);
    px(ctx, cx + 11, cy - 10, FARM_PALETTE.glassLight, 1, 16);
    px(ctx, cx - 12, cy - 10, FARM_PALETTE.glassHi, 24, 1);
  } else if (kind === "coldframe") {
    // Translucent frost glass sheen (Snoozed)
    for (let i = -14; i <= 12; i += 6) {
      px(ctx, cx + i, cy - 3, FARM_PALETTE.frostHi, 3, 1);
      px(ctx, cx + i + 1, cy - 2, FARM_PALETTE.frostMid, 3, 1);
    }
  }

  return toNearestTexture(c);
}

interface VarietyRamp {
  readonly outline: string;
  readonly dark: string;
  readonly mid: string;
  readonly hi: string;
  readonly spec: string;
}

function rampForVariety(variety: CropVariety): VarietyRamp {
  switch (variety) {
    case "tomato":
      return {
        outline: FARM_PALETTE.tomatoOutline,
        dark: FARM_PALETTE.tomatoDark,
        mid: FARM_PALETTE.tomatoMid,
        hi: FARM_PALETTE.tomatoHi,
        spec: FARM_PALETTE.tomatoSpec,
      };
    case "pumpkin":
      return {
        outline: FARM_PALETTE.pumpkinOutline,
        dark: FARM_PALETTE.pumpkinDark,
        mid: FARM_PALETTE.pumpkinMid,
        hi: FARM_PALETTE.pumpkinHi,
        spec: FARM_PALETTE.pumpkinSpec,
      };
    case "sunflower":
      return {
        outline: FARM_PALETTE.sunflowerOutline,
        dark: FARM_PALETTE.sunflowerDark,
        mid: FARM_PALETTE.sunflowerMid,
        hi: FARM_PALETTE.sunflowerHi,
        spec: FARM_PALETTE.sunflowerSpec,
      };
    case "strawberry":
      return {
        outline: FARM_PALETTE.strawberryOutline,
        dark: FARM_PALETTE.strawberryDark,
        mid: FARM_PALETTE.strawberryMid,
        hi: FARM_PALETTE.strawberryHi,
        spec: FARM_PALETTE.strawberrySpec,
      };
    case "corn":
      return {
        outline: FARM_PALETTE.cornOutline,
        dark: FARM_PALETTE.cornDark,
        mid: FARM_PALETTE.cornMid,
        hi: FARM_PALETTE.cornHi,
        spec: FARM_PALETTE.cornSpec,
      };
  }
}

/**
 * Multi-layer 16-bit crop sprite (44x48, root anchored at (22, 38)).
 * `sway`: -1 | 0 | 1 shifts ONLY the upper canopy so roots remain pixel-locked to soil!
 */
function renderCropSprite(
  stage: CropVisualStage,
  variety: CropVariety,
  sway: -1 | 0 | 1,
): PIXI.Texture {
  const [c, ctx] = makeCanvas(44, 48);
  const cx = 22;
  const baseY = 38;
  const vr = rampForVariety(variety);

  const drawFoliageCluster = (x: number, y: number, w: number, h: number, wilted = false) => {
    const out = wilted ? FARM_PALETTE.wiltOutline : FARM_PALETTE.leafOutline;
    const deep = wilted ? FARM_PALETTE.wiltDark : FARM_PALETTE.leafDeep;
    const mid = wilted ? FARM_PALETTE.wiltMid : FARM_PALETTE.leafMid;
    const light = wilted ? FARM_PALETTE.wiltLight : FARM_PALETTE.leafLight;
    const hi = wilted ? FARM_PALETTE.wiltLight : FARM_PALETTE.leafHi;
    // Selective outline: bottom & right dark, top-left sunlit
    px(ctx, x, y + h, out, w, 1);
    px(ctx, x + w, y + 1, out, 1, h - 1);
    px(ctx, x - 1, y + 2, deep, 1, h - 2);
    px(ctx, x, y, mid, w, h);
    px(ctx, x, y, light, Math.max(2, Math.floor(w * 0.65)), Math.max(2, Math.floor(h * 0.5)));
    px(ctx, x + 1, y, hi, Math.max(1, Math.floor(w * 0.35)), 1);
    px(
      ctx,
      x + Math.floor(w * 0.35),
      y + Math.floor(h * 0.6),
      deep,
      Math.ceil(w * 0.65),
      Math.ceil(h * 0.4),
    );
  };

  const drawFruit = (x: number, y: number, r: number) => {
    const d = r * 2;
    px(ctx, x - r, y - r + 1, vr.outline, d, d);
    px(ctx, x - r + 1, y - r, vr.mid, d - 2, d - 1);
    px(ctx, x - r, y - r + 1, vr.mid, d, d - 2);
    px(ctx, x - r + 1, y + r - 2, vr.dark, d - 2, 1);
    px(ctx, x - r + 1, y - r + 1, vr.hi, Math.max(1, r - 1), Math.max(1, r - 1));
    px(ctx, x - r + 1, y - r + 1, vr.spec, 1, 1);
  };

  if (stage === "empty") {
    // Crisp wooden "+" planting marker
    px(ctx, cx - 2, baseY - 12, FARM_PALETTE.woodOutline, 4, 12);
    px(ctx, cx - 6, baseY - 8, FARM_PALETTE.woodOutline, 12, 4);
    px(ctx, cx - 1, baseY - 11, FARM_PALETTE.woodHi, 2, 10);
    px(ctx, cx - 5, baseY - 7, FARM_PALETTE.woodHi, 10, 2);
    return toNearestTexture(c);
  }

  if (stage === "queued") {
    // Seed mounds + wooden stake
    for (const [sx, sy] of [
      [-8, -2],
      [0, -4],
      [7, -1],
      [-2, 1],
    ] as const) {
      px(ctx, cx + sx - 1, baseY + sy, FARM_PALETTE.soilOutline, 4, 3);
      px(ctx, cx + sx, baseY + sy, FARM_PALETTE.soilHi, 2, 2);
    }
    px(ctx, cx - 12, baseY - 10, FARM_PALETTE.woodOutline, 4, 10);
    px(ctx, cx - 11, baseY - 9, FARM_PALETTE.woodHi, 2, 8);
    return toNearestTexture(c);
  }

  if (stage === "starting") {
    // Twin bright cotyledon sprout
    px(ctx, cx - 1, baseY - 7, FARM_PALETTE.leafOutline, 2, 7);
    px(ctx, cx - 1, baseY - 6, FARM_PALETTE.leafMid, 2, 5);
    drawFoliageCluster(cx - 7 + sway, baseY - 12, 6, 4);
    drawFoliageCluster(cx + 1 + sway, baseY - 13, 6, 4);
    return toNearestTexture(c);
  }

  if (stage === "settled") {
    // Chunky 2.5D wooden harvest crate overflowing with variety-colored produce!
    px(ctx, cx - 12, baseY - 16, FARM_PALETTE.woodOutline, 24, 16);
    px(ctx, cx - 11, baseY - 15, FARM_PALETTE.woodLeft, 22, 14);
    px(ctx, cx - 11, baseY - 15, FARM_PALETTE.woodHi, 22, 2);
    px(ctx, cx - 11, baseY - 10, FARM_PALETTE.woodDark, 22, 1);
    px(ctx, cx - 11, baseY - 5, FARM_PALETTE.woodDark, 22, 1);
    px(ctx, cx - 10, baseY - 14, FARM_PALETTE.woodDark, 2, 12);
    px(ctx, cx + 8, baseY - 14, FARM_PALETTE.woodDark, 2, 12);
    // Overflowing harvest produce
    drawFruit(cx - 5, baseY - 17, 3);
    drawFruit(cx + 1, baseY - 19, 3);
    drawFruit(cx + 6, baseY - 17, 3);
    px(ctx, cx - 8, baseY - 18, FARM_PALETTE.leafLight, 3, 2);
    px(ctx, cx + 5, baseY - 20, FARM_PALETTE.leafHi, 3, 2);
    return toNearestTexture(c);
  }

  if (stage === "failed") {
    // Drooping desaturated ochre-olive wilted plant
    px(ctx, cx - 1, baseY - 14, FARM_PALETTE.wiltOutline, 3, 14);
    drawFoliageCluster(cx - 12, baseY - 13, 10, 6, true);
    drawFoliageCluster(cx + 2, baseY - 12, 10, 6, true);
    drawFoliageCluster(cx - 7, baseY - 19, 13, 6, true);
    return toNearestTexture(c);
  }

  const isMature = stage === "ripe" || stage === "ready";
  const isBudding =
    stage === "working" ||
    stage === "waiting" ||
    stage === "approval" ||
    stage === "user_only" ||
    stage === "input" ||
    stage === "limited";

  // Variety-distinctive silhouettes from working onward!
  if (variety === "sunflower") {
    const h = isMature ? 28 : 20;
    px(ctx, cx - 2, baseY - h, FARM_PALETTE.leafOutline, 4, h);
    px(ctx, cx - 1, baseY - h + 1, FARM_PALETTE.leafMid, 2, h - 1);
    drawFoliageCluster(cx - 11 + sway, baseY - 14, 9, 6);
    drawFoliageCluster(cx + 2 + sway, baseY - 16, 9, 6);
    if (isMature) {
      const fx = cx + sway;
      const fy = baseY - h - 2;
      px(ctx, fx - 8, fy - 7, vr.outline, 16, 14);
      px(ctx, fx - 7, fy - 6, vr.mid, 14, 12);
      px(ctx, fx - 6, fy - 6, vr.hi, 9, 5);
      px(ctx, fx - 4, fy - 5, vr.spec, 3, 2);
      px(ctx, fx - 4, fy - 3, FARM_PALETTE.woodDeep, 8, 6);
      px(ctx, fx - 3, fy - 2, FARM_PALETTE.woodLeft, 4, 3);
    } else if (isBudding) {
      drawFruit(cx + sway, baseY - h - 1, 3);
    }
  } else if (variety === "corn") {
    const h = isMature ? 29 : 21;
    px(ctx, cx - 2, baseY - h, FARM_PALETTE.leafOutline, 4, h);
    px(ctx, cx - 1, baseY - h + 1, FARM_PALETTE.leafLight, 2, h - 1);
    // Long sweeping corn leaves
    drawFoliageCluster(cx - 13 + sway, baseY - 16, 11, 5);
    drawFoliageCluster(cx + 2 + sway, baseY - 18, 11, 5);
    drawFoliageCluster(cx - 9 + sway, baseY - 25, 8, 5);
    if (isMature) {
      // Twin golden corn cobs + tassel
      px(ctx, cx - 1 + sway, baseY - h - 5, vr.hi, 3, 5);
      px(ctx, cx - 6 + sway, baseY - 20, vr.outline, 5, 10);
      px(ctx, cx - 5 + sway, baseY - 19, vr.mid, 3, 8);
      px(ctx, cx - 5 + sway, baseY - 19, vr.spec, 1, 4);
      px(ctx, cx + 2 + sway, baseY - 22, vr.outline, 5, 10);
      px(ctx, cx + 3 + sway, baseY - 21, vr.mid, 3, 8);
      px(ctx, cx + 3 + sway, baseY - 21, vr.hi, 1, 4);
    } else if (isBudding) {
      px(ctx, cx - 1 + sway, baseY - h - 3, vr.hi, 2, 3);
    }
  } else if (variety === "pumpkin") {
    // Low sprawling lush vine canopy + big ribbed heirloom pumpkin
    drawFoliageCluster(cx - 15 + sway, baseY - 12, 13, 8);
    drawFoliageCluster(cx + 2 + sway, baseY - 11, 13, 8);
    drawFoliageCluster(cx - 8 + sway, baseY - 18, 16, 8);
    if (isMature) {
      px(ctx, cx - 8, baseY - 13, vr.outline, 16, 12);
      px(ctx, cx - 7, baseY - 12, vr.mid, 14, 10);
      px(ctx, cx - 6, baseY - 12, vr.hi, 7, 5);
      px(ctx, cx - 5, baseY - 11, vr.spec, 2, 2);
      px(ctx, cx - 2, baseY - 12, vr.dark, 1, 10);
      px(ctx, cx + 3, baseY - 12, vr.dark, 1, 10);
      px(ctx, cx - 1, baseY - 16, FARM_PALETTE.leafDeep, 3, 4);
    } else if (isBudding) {
      drawFruit(cx, baseY - 11, 3);
    }
  } else if (variety === "strawberry") {
    // Plump rounded berry bush with ruby hanging berries & white blossoms
    drawFoliageCluster(cx - 12 + sway, baseY - 15, 24, 11);
    drawFoliageCluster(cx - 9 + sway, baseY - 22, 18, 9);
    if (isMature) {
      drawFruit(cx - 7 + sway, baseY - 12, 3);
      drawFruit(cx + 1 + sway, baseY - 15, 3);
      drawFruit(cx + 7 + sway, baseY - 11, 3);
      px(ctx, cx - 3 + sway, baseY - 20, FARM_PALETTE.cloverFlower, 2, 2);
    } else if (isBudding) {
      px(ctx, cx - 6 + sway, baseY - 15, FARM_PALETTE.cloverFlower, 3, 3);
      px(ctx, cx + 4 + sway, baseY - 18, FARM_PALETTE.cloverFlower, 3, 3);
    }
  } else {
    // Trellised heirloom tomato vine
    px(ctx, cx - 1, baseY - 27, FARM_PALETTE.woodOutline, 3, 27);
    px(ctx, cx, baseY - 26, FARM_PALETTE.woodLight, 1, 25);
    drawFoliageCluster(cx - 12 + sway, baseY - 17, 24, 11);
    drawFoliageCluster(cx - 9 + sway, baseY - 25, 18, 10);
    if (isMature) {
      drawFruit(cx - 7 + sway, baseY - 15, 3);
      drawFruit(cx + 5 + sway, baseY - 14, 3);
      drawFruit(cx - 1 + sway, baseY - 22, 3);
    } else if (isBudding) {
      px(ctx, cx - 6 + sway, baseY - 16, FARM_PALETTE.sunflowerHi, 2, 2);
      px(ctx, cx + 5 + sway, baseY - 20, FARM_PALETTE.sunflowerHi, 2, 2);
    }
  }

  if (stage === "limited") {
    // Cool translucent frost dome over paused quota-limited crop
    px(ctx, cx - 11, baseY - 24, FARM_PALETTE.frostHi, 22, 1);
    px(ctx, cx - 12, baseY - 23, "rgba(178,216,240,0.34)", 24, 19);
    px(ctx, cx - 9, baseY - 21, FARM_PALETTE.frostHi, 4, 2);
  }

  return toNearestTexture(c);
}

function renderStatusBubble(
  kind: "approval" | "user_only" | "input" | "failed" | "limited" | "ripe",
): PIXI.Texture {
  const [c, ctx] = makeCanvas(22, 22);
  const bg =
    kind === "user_only"
      ? FARM_PALETTE.alertRed
      : kind === "approval"
        ? FARM_PALETTE.alertAmber
        : kind === "input"
          ? FARM_PALETTE.alertBlue
          : kind === "failed"
            ? FARM_PALETTE.alertRedDark
            : kind === "limited"
              ? FARM_PALETTE.glassDark
              : FARM_PALETTE.sunflowerHi;
  const fg = kind === "ripe" ? FARM_PALETTE.woodOutline : "#ffffff";

  // Pixel speech bubble frame + tail
  px(ctx, 2, 1, FARM_PALETTE.woodOutline, 18, 15);
  px(ctx, 1, 2, FARM_PALETTE.woodOutline, 20, 13);
  px(ctx, 3, 2, bg, 16, 13);
  px(ctx, 2, 3, bg, 18, 11);
  px(ctx, 3, 2, "rgba(255,255,255,0.28)", 16, 1);
  px(ctx, 9, 16, FARM_PALETTE.woodOutline, 4, 2);
  px(ctx, 10, 16, bg, 2, 1);
  px(ctx, 10, 18, FARM_PALETTE.woodOutline, 2, 2);

  if (kind === "approval" || kind === "failed") {
    px(ctx, 10, 4, fg, 2, 6);
    px(ctx, 10, 11, fg, 2, 2);
  } else if (kind === "user_only") {
    px(ctx, 8, 4, fg, 6, 2);
    px(ctx, 8, 5, fg, 1, 3);
    px(ctx, 13, 5, fg, 1, 3);
    px(ctx, 7, 8, fg, 8, 5);
    px(ctx, 10, 10, bg, 2, 2);
  } else if (kind === "input") {
    px(ctx, 8, 4, fg, 6, 2);
    px(ctx, 12, 6, fg, 2, 2);
    px(ctx, 10, 8, fg, 2, 2);
    px(ctx, 10, 11, fg, 2, 2);
  } else if (kind === "limited") {
    px(ctx, 8, 4, fg, 6, 1);
    px(ctx, 9, 5, fg, 4, 2);
    px(ctx, 10, 7, fg, 2, 2);
    px(ctx, 9, 9, fg, 4, 2);
    px(ctx, 8, 11, fg, 6, 1);
  } else {
    // Ripe golden star
    px(ctx, 10, 3, fg, 2, 10);
    px(ctx, 6, 7, fg, 10, 2);
    px(ctx, 8, 5, fg, 6, 6);
  }

  return toNearestTexture(c);
}

/** Upgraded 72x64 architectural Manor Buildings with eaves, roof shingles, stone bases, and warm lit windows. */
function renderBuilding(id: FarmBuildingNode["id"]): PIXI.Texture {
  const [c, ctx] = makeCanvas(72, 64);

  if (id === "post-office") {
    // Stone foundation + warm plaster walls + slate-blue shingled roof
    px(ctx, 10, 52, FARM_PALETTE.cobbleDark, 52, 6);
    px(ctx, 11, 52, FARM_PALETTE.cobbleLight, 50, 2);
    px(ctx, 12, 26, FARM_PALETTE.woodOutline, 48, 27);
    px(ctx, 13, 27, FARM_PALETTE.wallPlasterMid, 46, 25);
    px(ctx, 13, 27, FARM_PALETTE.wallPlasterHi, 22, 25);
    px(ctx, 13, 27, FARM_PALETTE.wallPlasterDark, 46, 4); // deep eave cast shadow
    // Slate-blue pitched shingled roof
    for (let row = 0; row < 18; row++) {
      const inset = Math.max(0, 17 - row);
      const y = 9 + row;
      const w = 64 - inset * 2;
      px(ctx, 4 + inset, y, FARM_PALETTE.roofBlueOutline, w, 1);
      if (row > 0 && row < 17) {
        const shade =
          row % 4 === 0
            ? FARM_PALETTE.roofBlueDark
            : row % 4 === 1
              ? FARM_PALETTE.roofBlueLight
              : FARM_PALETTE.roofBlueMid;
        px(ctx, 5 + inset, y, shade, w - 2, 1);
      }
    }
    px(ctx, 20, 9, FARM_PALETTE.roofBlueHi, 32, 2); // ridge beam
    // Oak door + twin lit windows
    px(ctx, 30, 37, FARM_PALETTE.woodOutline, 12, 15);
    px(ctx, 31, 38, FARM_PALETTE.woodLeft, 10, 14);
    px(ctx, 38, 44, FARM_PALETTE.woodNail, 2, 2);
    for (const wx of [17, 46]) {
      px(ctx, wx, 34, FARM_PALETTE.woodOutline, 9, 9);
      px(ctx, wx + 1, 35, FARM_PALETTE.lanternHi, 7, 7);
      px(ctx, wx + 1, 35, FARM_PALETTE.lanternCore, 3, 3);
      px(ctx, wx + 4, 35, FARM_PALETTE.woodDark, 1, 7);
      px(ctx, wx + 1, 38, FARM_PALETTE.woodDark, 7, 1);
    }
  } else if (id === "watermill") {
    // Timber & stone millhouse (water wheel is animated as separate rotating child sprite!)
    px(ctx, 10, 48, FARM_PALETTE.cobbleDark, 42, 9);
    px(ctx, 11, 49, FARM_PALETTE.cobbleMid, 40, 7);
    px(ctx, 12, 24, FARM_PALETTE.woodOutline, 38, 26);
    px(ctx, 13, 25, FARM_PALETTE.woodLeft, 36, 24);
    for (let y = 29; y < 48; y += 4) {
      px(ctx, 13, y, FARM_PALETTE.woodDark, 36, 1);
    }
    px(ctx, 13, 25, FARM_PALETTE.woodDeep, 36, 3); // eave cast shadow
    for (let row = 0; row < 16; row++) {
      const inset = Math.max(0, 15 - row);
      const y = 10 + row;
      const w = 50 - inset * 2;
      px(ctx, 6 + inset, y, FARM_PALETTE.roofBlueOutline, w, 1);
      if (row > 0 && row < 15) {
        px(
          ctx,
          7 + inset,
          y,
          row % 4 === 0 ? FARM_PALETTE.roofBlueDark : FARM_PALETTE.roofBlueMid,
          w - 2,
          1,
        );
      }
    }
    px(ctx, 20, 10, FARM_PALETTE.roofBlueHi, 22, 2);
    // Warm lit window
    px(ctx, 24, 32, FARM_PALETTE.woodOutline, 10, 10);
    px(ctx, 25, 33, FARM_PALETTE.lanternHi, 8, 8);
    px(ctx, 25, 33, FARM_PALETTE.lanternCore, 4, 4);
    px(ctx, 29, 33, FARM_PALETTE.woodDark, 1, 8);
    px(ctx, 25, 37, FARM_PALETTE.woodDark, 8, 1);
    px(ctx, 24, 42, FARM_PALETTE.lanternSpill, 10, 2);
  } else if (id === "pier") {
    // Weathered wooden harbor jetty with mooring bollards + lantern post
    px(ctx, 10, 32, FARM_PALETTE.woodOutline, 52, 16);
    px(ctx, 11, 33, FARM_PALETTE.plankMid, 50, 14);
    for (let x = 16; x < 60; x += 6) {
      px(ctx, x, 33, FARM_PALETTE.plankDark, 1, 14);
      px(ctx, x + 1, 33, FARM_PALETTE.plankHi, 1, 13);
    }
    // Pilings extending into pond water below
    for (const bx of [14, 34, 54]) {
      px(ctx, bx, 46, FARM_PALETTE.woodOutline, 5, 13);
      px(ctx, bx + 1, 47, FARM_PALETTE.woodLeft, 2, 11);
      px(ctx, bx + 3, 47, FARM_PALETTE.woodDark, 1, 11);
      px(ctx, bx - 1, 56, FARM_PALETTE.waterFoam, 7, 1); // water foam ring around piling!
    }
    // Tall timber lantern mast on right pier post
    px(ctx, 51, 12, FARM_PALETTE.woodOutline, 4, 24);
    px(ctx, 52, 13, FARM_PALETTE.woodHi, 2, 22);
    px(ctx, 43, 14, FARM_PALETTE.woodOutline, 12, 3);
    px(ctx, 44, 15, FARM_PALETTE.woodLight, 10, 1);
  } else {
    // Tool Shed (terracotta shingled roof + timber planks + stone chimney + lit window)
    px(ctx, 48, 8, FARM_PALETTE.cobbleOutline, 9, 17);
    px(ctx, 49, 9, FARM_PALETTE.cobbleMid, 7, 15);
    px(ctx, 49, 9, FARM_PALETTE.cobbleHi, 3, 14);
    px(ctx, 50, 8, FARM_PALETTE.woodOutline, 5, 2); // flue hollow

    px(ctx, 10, 52, FARM_PALETTE.cobbleDark, 52, 6);
    px(ctx, 11, 52, FARM_PALETTE.cobbleMid, 50, 2);
    px(ctx, 12, 26, FARM_PALETTE.woodOutline, 48, 27);
    px(ctx, 13, 27, FARM_PALETTE.woodLeft, 46, 25);
    px(ctx, 36, 27, FARM_PALETTE.woodRight, 23, 25);
    for (let y = 31; y < 51; y += 4) {
      px(ctx, 13, y, FARM_PALETTE.woodDark, 46, 1);
    }
    px(ctx, 13, 27, FARM_PALETTE.woodDeep, 46, 4); // deep eave shadow

    // Terracotta shingled roof
    for (let row = 0; row < 18; row++) {
      const inset = Math.max(0, 17 - row);
      const y = 9 + row;
      const w = 64 - inset * 2;
      px(ctx, 4 + inset, y, FARM_PALETTE.roofRedOutline, w, 1);
      if (row > 0 && row < 17) {
        const shade =
          row % 4 === 0
            ? FARM_PALETTE.roofRedDark
            : row % 4 === 1
              ? FARM_PALETTE.roofRedLight
              : FARM_PALETTE.roofRedMid;
        px(ctx, 5 + inset, y, shade, w - 2, 1);
      }
    }
    px(ctx, 20, 9, FARM_PALETTE.roofRedHi, 32, 2);

    // Double workshop door + warm glowing lantern window
    px(ctx, 32, 36, FARM_PALETTE.woodOutline, 14, 16);
    px(ctx, 33, 37, FARM_PALETTE.woodDark, 12, 15);
    px(ctx, 38, 37, FARM_PALETTE.woodOutline, 2, 15);
    px(ctx, 36, 44, FARM_PALETTE.woodNail, 1, 2);
    px(ctx, 41, 44, FARM_PALETTE.woodNail, 1, 2);

    px(ctx, 17, 34, FARM_PALETTE.woodOutline, 10, 10);
    px(ctx, 18, 35, FARM_PALETTE.lanternHi, 8, 8);
    px(ctx, 18, 35, FARM_PALETTE.lanternCore, 4, 4);
    px(ctx, 22, 35, FARM_PALETTE.woodDark, 1, 8);
    px(ctx, 18, 39, FARM_PALETTE.woodDark, 8, 1);
    px(ctx, 17, 44, FARM_PALETTE.lanternSpill, 10, 2); // warm sill light spill
  }

  return toNearestTexture(c);
}

function renderWaterWheel(): PIXI.Texture {
  const [c, ctx] = makeCanvas(24, 24);
  const cx = 12;
  const cy = 12;
  // Wooden rim
  for (let a = 0; a < 32; a++) {
    const rad = (a / 32) * Math.PI * 2;
    const x = Math.round(cx + Math.cos(rad) * 9);
    const y = Math.round(cy + Math.sin(rad) * 9);
    px(ctx, x - 1, y - 1, FARM_PALETTE.woodOutline, 3, 3);
    px(ctx, x, y, FARM_PALETTE.woodLight, 2, 2);
  }
  // Cross spokes + paddles
  px(ctx, cx - 1, 1, FARM_PALETTE.woodHi, 2, 22);
  px(ctx, 1, cy - 1, FARM_PALETTE.woodHi, 22, 2);
  px(ctx, cx - 2, cy - 2, FARM_PALETTE.woodOutline, 4, 4);
  px(ctx, cx - 1, cy - 1, FARM_PALETTE.woodNail, 2, 2);
  return toNearestTexture(c);
}

function renderPostMailFlag(raised: boolean): PIXI.Texture {
  const [c, ctx] = makeCanvas(12, 16);
  // Small mailbox post on corner of post office
  px(ctx, 2, 8, FARM_PALETTE.woodOutline, 3, 8);
  px(ctx, 3, 9, FARM_PALETTE.woodLight, 1, 6);
  px(ctx, 1, 6, FARM_PALETTE.roofBlueOutline, 7, 4);
  px(ctx, 2, 7, FARM_PALETTE.roofBlueLight, 5, 2);
  if (raised) {
    px(ctx, 6, 1, FARM_PALETTE.roofRedOutline, 2, 7);
    px(ctx, 6, 1, FARM_PALETTE.alertRed, 5, 4);
    px(ctx, 7, 2, FARM_PALETTE.tomatoHi, 3, 1);
  } else {
    px(ctx, 6, 7, FARM_PALETTE.cobbleLight, 4, 2);
  }
  return toNearestTexture(c);
}

function renderSprinklerFrame(frame: number): PIXI.Texture {
  const [c, ctx] = makeCanvas(24, 18);
  const cx = 12;
  // Tiny brass nozzle on left edge of wet bed
  px(ctx, cx - 1, 11, FARM_PALETTE.woodOutline, 3, 6);
  px(ctx, cx, 11, FARM_PALETTE.woodNail, 1, 5);
  px(ctx, cx - 2, 10, FARM_PALETTE.cobbleHi, 5, 2);
  // Crisp pixel water droplet arc (2 frames)
  const pts: ReadonlyArray<readonly [number, number]> =
    frame === 0
      ? [
          [cx - 5, 7],
          [cx - 8, 9],
          [cx + 4, 7],
          [cx + 7, 9],
          [cx, 5],
        ]
      : [
          [cx - 3, 5],
          [cx - 7, 7],
          [cx - 10, 11],
          [cx + 3, 5],
          [cx + 6, 7],
          [cx + 9, 11],
        ];
  for (const [dx, dy] of pts) {
    px(ctx, dx, dy, FARM_PALETTE.waterLight, 2, 1);
    px(ctx, dx, dy, FARM_PALETTE.waterFoam, 1, 1);
  }
  return toNearestTexture(c);
}

function renderPlotPrFlag(): PIXI.Texture {
  const [c, ctx] = makeCanvas(12, 14);
  px(ctx, 2, 2, FARM_PALETTE.woodOutline, 2, 12);
  px(ctx, 3, 3, FARM_PALETTE.woodHi, 1, 10);
  px(ctx, 4, 2, FARM_PALETTE.roofBlueOutline, 7, 6);
  px(ctx, 4, 3, FARM_PALETTE.alertBlue, 6, 4);
  px(ctx, 5, 4, "#ffffff", 4, 1);
  return toNearestTexture(c);
}

function renderPlotPlanScroll(): PIXI.Texture {
  const [c, ctx] = makeCanvas(12, 12);
  px(ctx, 2, 1, FARM_PALETTE.roofBlueOutline, 8, 10);
  px(ctx, 3, 2, FARM_PALETTE.glassHi, 6, 8);
  px(ctx, 4, 4, FARM_PALETTE.alertBlue, 4, 1);
  px(ctx, 4, 6, FARM_PALETTE.alertBlue, 3, 1);
  px(ctx, 4, 8, FARM_PALETTE.alertBlue, 4, 1);
  return toNearestTexture(c);
}

function renderHelperFrame(frame: number): PIXI.Texture {
  const [c, ctx] = makeCanvas(14, 18);
  const dy = frame === 1 ? -1 : 0;
  // Straw hat + cozy green tunic helper
  px(ctx, 3, 3 + dy, FARM_PALETTE.sunflowerOutline, 8, 3);
  px(ctx, 4, 2 + dy, FARM_PALETTE.sunflowerHi, 6, 3);
  px(ctx, 4, 6 + dy, FARM_PALETTE.woodOutline, 6, 4);
  px(ctx, 5, 6 + dy, "#ffdcc0", 4, 3);
  px(ctx, 5, 7 + dy, FARM_PALETTE.woodOutline, 1, 1);
  px(ctx, 8, 7 + dy, FARM_PALETTE.woodOutline, 1, 1);
  px(ctx, 3, 10 + dy, FARM_PALETTE.leafOutline, 8, 5);
  px(ctx, 4, 10 + dy, FARM_PALETTE.leafMid, 6, 4);
  px(ctx, 4, 15, FARM_PALETTE.woodOutline, 2, 2);
  px(ctx, 8, 15, FARM_PALETTE.woodOutline, 2, 2);
  return toNearestTexture(c);
}

function renderSparkleFrame(frame: number): PIXI.Texture {
  const [c, ctx] = makeCanvas(7, 7);
  if (frame === 0) {
    px(ctx, 3, 3, FARM_PALETTE.sunflowerSpec, 1, 1);
  } else if (frame === 1) {
    px(ctx, 3, 1, FARM_PALETTE.sunflowerHi, 1, 5);
    px(ctx, 1, 3, FARM_PALETTE.sunflowerHi, 5, 1);
    px(ctx, 3, 3, FARM_PALETTE.sparkleCore, 1, 1);
  } else {
    px(ctx, 3, 0, FARM_PALETTE.sunflowerSpec, 1, 7);
    px(ctx, 0, 3, FARM_PALETTE.sunflowerSpec, 7, 1);
    px(ctx, 2, 2, FARM_PALETTE.sunflowerHi, 3, 3);
    px(ctx, 3, 3, FARM_PALETTE.sparkleCore, 1, 1);
  }
  return toNearestTexture(c);
}

function renderSmokeFrame(frame: number): PIXI.Texture {
  const [c, ctx] = makeCanvas(10, 10);
  if (frame === 0) {
    px(ctx, 3, 3, FARM_PALETTE.cobbleHi, 4, 4);
  } else if (frame === 1) {
    px(ctx, 2, 3, FARM_PALETTE.cobbleLight, 6, 4);
    px(ctx, 3, 2, FARM_PALETTE.cobbleHi, 4, 4);
  } else {
    px(ctx, 1, 3, FARM_PALETTE.cobbleLight, 3, 3);
    px(ctx, 5, 2, FARM_PALETTE.cobbleHi, 4, 3);
    px(ctx, 3, 5, FARM_PALETTE.cobbleLight, 4, 2);
  }
  return toNearestTexture(c);
}

function renderShadowEllipse(w: number, h: number): PIXI.Texture {
  const [c, ctx] = makeCanvas(w, h);
  const rx = w / 2;
  const ry = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const nx = (x - rx + 0.5) / rx;
      const ny = (y - ry + 0.5) / ry;
      if (nx * nx + ny * ny <= 1) {
        px(ctx, x, y, FARM_PALETTE.shadowIndigo);
      }
    }
  }
  return toNearestTexture(c);
}

export function createFarmSpriteAtlas(): FarmSpriteAtlas {
  // Mandatory PixiJS v8 global nearest-neighbor lock BEFORE creating any texture
  PIXI.TextureStyle.defaultOptions.scaleMode = "nearest";
  PIXI.TexturePool.textureOptions.scaleMode = "nearest";

  const bedKinds: ReadonlyArray<FarmBedKind> = [
    "empty",
    "tilled",
    "worktree",
    "greenhouse",
    "coldframe",
    "barn",
  ];
  const beds = {} as Record<BedTextureKey, PIXI.Texture>;
  for (const kind of bedKinds) {
    beds[`${kind}:dry`] = renderRaisedBed(kind, false);
    beds[`${kind}:wet`] =
      kind === "barn" || kind === "empty" ? beds[`${kind}:dry`] : renderRaisedBed(kind, true);
  }

  const stages: ReadonlyArray<CropVisualStage> = [
    "empty",
    "queued",
    "starting",
    "working",
    "waiting",
    "approval",
    "user_only",
    "input",
    "failed",
    "limited",
    "ripe",
    "ready",
    "settled",
  ];
  const crops = {} as Record<CropTextureKey, ReadonlyArray<PIXI.Texture>>;
  for (const st of stages) {
    for (const v of CROP_VARIETIES) {
      const staticStage = st === "empty" || st === "queued" || st === "settled" || st === "failed";
      if (staticStage) {
        const t0 = renderCropSprite(st, v, 0);
        crops[`${st}:${v}`] = [t0, t0, t0];
      } else {
        crops[`${st}:${v}`] = [
          renderCropSprite(st, v, 0),
          renderCropSprite(st, v, 1),
          renderCropSprite(st, v, -1),
        ];
      }
    }
  }

  const fences = renderFenceSprites();

  return {
    grassTiles: [0, 1, 2, 3].map(renderMeadowVariant),
    cobbleTile: renderCobbleTile(),
    plankTile: renderPlankTile(),
    waterFrames: [0, 1, 2].map(renderWaterFrame),
    fencePost: fences.post,
    fenceRailNE: fences.railNE,
    fenceRailNW: fences.railNW,
    beds,
    crops,
    bubbles: {
      approval: renderStatusBubble("approval"),
      user_only: renderStatusBubble("user_only"),
      input: renderStatusBubble("input"),
      failed: renderStatusBubble("failed"),
      limited: renderStatusBubble("limited"),
      ripe: renderStatusBubble("ripe"),
    },
    buildings: {
      "post-office": renderBuilding("post-office"),
      watermill: renderBuilding("watermill"),
      pier: renderBuilding("pier"),
      "tool-shed": renderBuilding("tool-shed"),
    },
    waterWheel: renderWaterWheel(),
    postMailFlagUp: renderPostMailFlag(true),
    postMailFlagDown: renderPostMailFlag(false),
    sprinklerFrames: [0, 1].map(renderSprinklerFrame),
    plotPrFlag: renderPlotPrFlag(),
    plotPlanScroll: renderPlotPlanScroll(),
    helperFrames: [0, 1].map(renderHelperFrame),
    sparkleFrames: [0, 1, 2].map(renderSparkleFrame),
    smokeFrames: [0, 1, 2].map(renderSmokeFrame),
    shadowCrop: renderShadowEllipse(22, 10),
    shadowBuilding: renderShadowEllipse(58, 22),
  };
}
