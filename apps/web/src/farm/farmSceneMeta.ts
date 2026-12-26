export const FARM_LOGICAL_WIDTH = 640;
export const FARM_LOGICAL_HEIGHT = 360;

export type FarmBuildingId = "watermill" | "pier" | "post-office" | "tool-shed";
export type FarmTreeSpecies = "pine" | "oak" | "willow";
export type FarmBedSpriteKey =
  | "bed_tilled_dry"
  | "bed_tilled_wet"
  | "bed_worktree"
  | "bed_greenhouse"
  | "bed_coldframe"
  | "bed_barn_crate";
export type FarmCropSpriteKey =
  | "crop_sprout"
  | "crop_growing"
  | "crop_ripe_sunflower"
  | "crop_ripe_berries"
  | "crop_ripe_pumpkin"
  | "crop_wilted";
export type FarmHelperSpriteKey =
  | "helper_farmer_a"
  | "helper_farmer_b"
  | "pet_shiba"
  | "pet_cat"
  | "pet_piggy";

export interface FarmPlotSlotAnchor {
  readonly index: number;
  readonly col: number;
  readonly row: number;
  readonly u: number;
  readonly v: number;
}

export interface FarmBuildingAnchor {
  readonly id: FarmBuildingId;
  readonly u: number;
  readonly v: number;
  readonly hitRadiusX: number;
  readonly hitRadiusY: number;
  readonly hitTop: number;
  readonly hitBottom: number;
  readonly badgeOffsetY: number;
}

export interface FarmTreePitAnchor {
  readonly id: string;
  readonly species: FarmTreeSpecies;
  readonly u: number;
  readonly v: number;
}

export const FARM_PLOT_STEP_COL_U = 28.885;
export const FARM_PLOT_STEP_COL_V = 14.442;
export const FARM_PLOT_STEP_ROW_U = -28.885;
export const FARM_PLOT_STEP_ROW_V = 14.442;

/**
 * Exact 6x5 = 30 isometric plot slot anchors exported from the 30.0-deg 2:1 greybox.
 * Each slot sits cleanly inside the limestone courtyard without overlapping walls.
 */
export const FARM_COURTYARD_SLOTS: ReadonlyArray<FarmPlotSlotAnchor> = [
  { index: 0, col: 0, row: 0, u: 293.47, v: 135.89 },
  { index: 1, col: 1, row: 0, u: 322.35, v: 150.33 },
  { index: 2, col: 2, row: 0, u: 351.24, v: 164.77 },
  { index: 3, col: 3, row: 0, u: 380.12, v: 179.21 },
  { index: 4, col: 4, row: 0, u: 409.01, v: 193.66 },
  { index: 5, col: 5, row: 0, u: 437.89, v: 208.1 },
  { index: 6, col: 0, row: 1, u: 264.58, v: 150.33 },
  { index: 7, col: 1, row: 1, u: 293.47, v: 164.77 },
  { index: 8, col: 2, row: 1, u: 322.35, v: 179.21 },
  { index: 9, col: 3, row: 1, u: 351.24, v: 193.66 },
  { index: 10, col: 4, row: 1, u: 380.12, v: 208.1 },
  { index: 11, col: 5, row: 1, u: 409.01, v: 222.54 },
  { index: 12, col: 0, row: 2, u: 235.7, v: 164.77 },
  { index: 13, col: 1, row: 2, u: 264.58, v: 179.21 },
  { index: 14, col: 2, row: 2, u: 293.47, v: 193.66 },
  { index: 15, col: 3, row: 2, u: 322.35, v: 208.1 },
  { index: 16, col: 4, row: 2, u: 351.24, v: 222.54 },
  { index: 17, col: 5, row: 2, u: 380.12, v: 236.99 },
  { index: 18, col: 0, row: 3, u: 206.81, v: 179.21 },
  { index: 19, col: 1, row: 3, u: 235.7, v: 193.66 },
  { index: 20, col: 2, row: 3, u: 264.58, v: 208.1 },
  { index: 21, col: 3, row: 3, u: 293.47, v: 222.54 },
  { index: 22, col: 4, row: 3, u: 322.35, v: 236.99 },
  { index: 23, col: 5, row: 3, u: 351.24, v: 251.43 },
  { index: 24, col: 0, row: 4, u: 177.92, v: 193.66 },
  { index: 25, col: 1, row: 4, u: 206.81, v: 208.1 },
  { index: 26, col: 2, row: 4, u: 235.7, v: 222.54 },
  { index: 27, col: 3, row: 4, u: 264.58, v: 236.99 },
  { index: 28, col: 4, row: 4, u: 293.47, v: 251.43 },
  { index: 29, col: 5, row: 4, u: 322.35, v: 265.87 },
];

/** Returns a locked courtyard anchor for slots 0..29, or an outer meadow terrace for 30+. */
export function resolvePlotSlotAnchor(index: number): FarmPlotSlotAnchor {
  const locked = FARM_COURTYARD_SLOTS[index];
  if (locked) return locked;
  const overflowIndex = index - FARM_COURTYARD_SLOTS.length;
  const row = 5 + Math.floor(overflowIndex / 6);
  const col = overflowIndex % 6;
  const origin = FARM_COURTYARD_SLOTS[0]!;
  return {
    index,
    col,
    row,
    u: origin.u + col * FARM_PLOT_STEP_COL_U + row * FARM_PLOT_STEP_ROW_U,
    v: origin.v + col * FARM_PLOT_STEP_COL_V + row * FARM_PLOT_STEP_ROW_V + 16,
  };
}

export const FARM_BUILDINGS: ReadonlyArray<FarmBuildingAnchor> = [
  {
    id: "watermill",
    u: 324,
    v: 64,
    hitRadiusX: 46,
    hitRadiusY: 44,
    hitTop: 50,
    hitBottom: 38,
    badgeOffsetY: -48,
  },
  {
    id: "pier",
    u: 96,
    v: 162,
    hitRadiusX: 48,
    hitRadiusY: 44,
    hitTop: 56,
    hitBottom: 36,
    badgeOffsetY: -56,
  },
  {
    id: "post-office",
    u: 428,
    v: 112,
    hitRadiusX: 46,
    hitRadiusY: 56,
    hitTop: 80,
    hitBottom: 42,
    badgeOffsetY: -86,
  },
  {
    id: "tool-shed",
    u: 516,
    v: 158,
    hitRadiusX: 46,
    hitRadiusY: 44,
    hitTop: 50,
    hitBottom: 38,
    badgeOffsetY: -50,
  },
];

export const FARM_TREE_PITS: ReadonlyArray<FarmTreePitAnchor> = [
  { id: "tree_nw_1", species: "pine", u: 203.12, v: 48.4 },
  { id: "tree_nw_2", species: "willow", u: 135.94, v: 79.31 },
  { id: "tree_nw_3", species: "pine", u: 47.27, v: 126.33 },
  { id: "tree_ne_meadow_1", species: "oak", u: 504, v: 62 },
  { id: "tree_ne_meadow_2", species: "pine", u: 582, v: 108 },
  { id: "tree_ne_1", species: "oak", u: 552.43, v: 231.12 },
  { id: "tree_e_1", species: "pine", u: 434.2, v: 271.43 },
  { id: "tree_se_1", species: "oak", u: 326.72, v: 314.42 },
  { id: "tree_sw_1", species: "willow", u: 103.7, v: 213.66 },
];

export const FARM_ASSET_URLS = {
  master: "/farm-assets/manor_master_640x360.png",
  beds: {
    bed_tilled_dry: "/farm-assets/sprites/bed_tilled_dry.png",
    bed_tilled_wet: "/farm-assets/sprites/bed_tilled_wet.png",
    bed_worktree: "/farm-assets/sprites/bed_worktree.png",
    bed_greenhouse: "/farm-assets/sprites/bed_greenhouse.png",
    bed_coldframe: "/farm-assets/sprites/bed_coldframe.png",
    bed_barn_crate: "/farm-assets/sprites/bed_barn_crate.png",
  } satisfies Record<FarmBedSpriteKey, string>,
  crops: {
    crop_sprout: "/farm-assets/sprites/crop_sprout.png",
    crop_growing: "/farm-assets/sprites/crop_growing.png",
    crop_ripe_sunflower: "/farm-assets/sprites/crop_ripe_sunflower.png",
    crop_ripe_berries: "/farm-assets/sprites/crop_ripe_berries.png",
    crop_ripe_pumpkin: "/farm-assets/sprites/crop_ripe_pumpkin.png",
    crop_wilted: "/farm-assets/sprites/crop_wilted.png",
  } satisfies Record<FarmCropSpriteKey, string>,
  trees: {
    pine: "/farm-assets/trees/tree_pine.png",
    oak: "/farm-assets/trees/tree_oak.png",
    willow: "/farm-assets/trees/tree_willow.png",
  } satisfies Record<FarmTreeSpecies, string>,
  helpers: {
    helper_farmer_a: "/farm-assets/helpers/helper_farmer_a.png",
    helper_farmer_b: "/farm-assets/helpers/helper_farmer_b.png",
    pet_shiba: "/farm-assets/helpers/pet_shiba.png",
    pet_cat: "/farm-assets/helpers/pet_cat.png",
    pet_piggy: "/farm-assets/helpers/pet_piggy.png",
  } satisfies Record<FarmHelperSpriteKey, string>,
} as const;

export const FARM_HELPER_WALK_POINTS: ReadonlyArray<{ readonly u: number; readonly v: number }> = [
  { u: 256, v: 118 },
  { u: 332, v: 108 },
  { u: 392, v: 140 },
  { u: 454, v: 174 },
  { u: 468, v: 218 },
  { u: 392, v: 260 },
  { u: 316, v: 294 },
  { u: 224, v: 250 },
  { u: 162, v: 214 },
  { u: 168, v: 158 },
];
