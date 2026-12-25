// Hue-shifted 16-bit palette: top-left (315 deg) warm highlights, cool shadows, zero #000000.

export const FARM_PALETTE = {
  // Low-contrast meadow grass (steps 3-4 dominant so foreground crops pop)
  grassOutline: "#1e6f50",
  grassShadow: "#33984b",
  grassMid: "#5ac54f",
  grassWarm: "#6ed154",
  grassLight: "#84d958",
  grassHighlight: "#b6f26c",
  cloverDark: "#389c4c",
  cloverFlower: "#fff2c6",
  cloverPink: "#ff9eaa",

  // Dry tilled soil (idle / ready / ripe plots)
  soilOutline: "#45283c",
  soilDeep: "#522f35",
  soilDark: "#663931",
  soilMid: "#8f563b",
  soilLight: "#bf7a4d",
  soilHi: "#e0a872",

  // Wet / watered tilled soil (STRICTLY bound to active working/starting runs)
  soilWetOutline: "#24192e",
  soilWetDeep: "#311e30",
  soilWetDark: "#3b2434",
  soilWetMid: "#543336",
  soilWetLight: "#6e4645",
  soilWetSheen: "#8ea4b8", // 1px cool specular moisture glint

  // Raised wooden bed, fences, crates & warm oak UI framing
  woodOutline: "#2e222f",
  woodDeep: "#391f21",
  woodDark: "#5d2c28",
  woodRight: "#6b382a",
  woodLeft: "#8a4836",
  woodMid: "#9c563a",
  woodLight: "#bf6f4a",
  woodHi: "#e69c69",
  woodNail: "#d9b061",

  // Cobblestone courtyard & plank walkways
  cobbleOutline: "#2e222f",
  cobbleDark: "#4e5368",
  cobbleMid: "#7a8499",
  cobbleLight: "#a5b1c2",
  cobbleHi: "#dde4eb",
  plankDark: "#6c3f2c",
  plankMid: "#9b6440",
  plankHi: "#c9905b",

  // Pond water & beveled grass-to-soil bank (for Pier & Watermill)
  bankSoil: "#7b533c",
  waterDeep: "#124e89",
  waterMid: "#2474b5",
  waterShallow: "#3ea6dc",
  waterLight: "#74d2f0",
  waterFoam: "#e8fbff",

  // Greenhouse glass (pinned) & Coldframe frost (snoozed)
  glassDark: "#3f7b8e",
  glassMid: "#6cb8cc",
  glassLight: "#a7e6f2",
  glassHi: "#e8fbff",
  frostMid: "#b2d8f0",
  frostHi: "#edf8ff",

  // Vibrant high-contrast crop foliage (cooler deep teal shadow separates from meadow)
  leafOutline: "#134c4c",
  leafDeep: "#1e6f50",
  leafMid: "#38b764",
  leafLight: "#78dc58",
  leafHi: "#d3fc7e",

  // Wilted / failed / alert crop ramp (desaturated dry ochre-olive)
  wiltOutline: "#2e222f",
  wiltDark: "#4e443b",
  wiltMid: "#7a6b52",
  wiltLight: "#a8956e",

  // 5 Heirloom Crop Varieties (deterministic by project/thread id for spatial memory)
  tomatoOutline: "#571c27",
  tomatoDark: "#a82039",
  tomatoMid: "#e84855",
  tomatoHi: "#ff857a",
  tomatoSpec: "#ffe0d6",

  pumpkinOutline: "#59221c",
  pumpkinDark: "#b84e1f",
  pumpkinMid: "#e87a24",
  pumpkinHi: "#ffb84d",
  pumpkinSpec: "#fff0b8",

  sunflowerOutline: "#6e3b16",
  sunflowerDark: "#ba6d1e",
  sunflowerMid: "#edab32",
  sunflowerHi: "#ffd94a",
  sunflowerSpec: "#fff7c2",

  strawberryOutline: "#5e1738",
  strawberryDark: "#b5265a",
  strawberryMid: "#eb4d7a",
  strawberryHi: "#ff8fb0",
  strawberrySpec: "#ffe6ee",

  cornOutline: "#5a3c16",
  cornDark: "#c28c24",
  cornMid: "#f0c844",
  cornHi: "#ffea82",
  cornSpec: "#fffbe0",

  // Building roofs, plaster, brick & lit window glow
  roofRedOutline: "#4a1a2c",
  roofRedDark: "#891e2b",
  roofRedMid: "#c43436",
  roofRedLight: "#e85d4a",
  roofRedHi: "#f59b6e",

  roofBlueOutline: "#1a1c2c",
  roofBlueDark: "#2a3b5c",
  roofBlueMid: "#44688a",
  roofBlueLight: "#6a9bb5",
  roofBlueHi: "#a9d2e0",

  wallPlasterDark: "#c7b18e",
  wallPlasterMid: "#e8d6b5",
  wallPlasterHi: "#faf0d8",

  lanternSpill: "#d97724",
  lanternMid: "#f7b538",
  lanternHi: "#ffeb6e",
  lanternCore: "#fffce0",

  // High-contrast alert / status colors
  alertRed: "#e84855",
  alertRedDark: "#85282c",
  alertAmber: "#f59e0b",
  alertAmberDark: "#9d591f",
  alertBlue: "#3888d4",
  alertBlueDark: "#1f538c",
  alertGreen: "#4e9e42",

  // Ground AO shadow (rendered opaque inside alpha=0.32 shadowLayer)
  shadowIndigo: "#1a1932",
  sparkleCore: "#ffffff",
} as const;

export type CropVariety = "tomato" | "pumpkin" | "sunflower" | "strawberry" | "corn";

export const CROP_VARIETIES: ReadonlyArray<CropVariety> = [
  "tomato",
  "pumpkin",
  "sunflower",
  "strawberry",
  "corn",
];

/** Deterministic heirloom crop variety from project/thread ID (pure spatial memory, zero fake economy). */
export function varietyForId(id: string): CropVariety {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return CROP_VARIETIES[Math.abs(hash) % CROP_VARIETIES.length]!;
}
