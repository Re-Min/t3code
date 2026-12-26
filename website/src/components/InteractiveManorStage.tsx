import { useEffect, useMemo, useRef, useState } from "react";
import type { BuildingInfo, CopyBundle, Locale, ThemeMode } from "../lib/i18n";
import { manorSfx } from "../lib/sfx";

const LOGICAL_W = 640;
const LOGICAL_H = 360;

type PlotStage =
  | "approval"
  | "working"
  | "ripe"
  | "wilted"
  | "greenhouse"
  | "worktree"
  | "snoozed"
  | "settled"
  | "empty";

type BedSprite =
  | "bed_tilled_dry"
  | "bed_tilled_wet"
  | "bed_worktree"
  | "bed_greenhouse"
  | "bed_coldframe"
  | "bed_barn_crate";

type CropSprite =
  | "crop_sprout"
  | "crop_growing"
  | "crop_ripe_sunflower"
  | "crop_ripe_pumpkin"
  | "crop_ripe_berries"
  | "crop_wilted";

interface DemoPlot {
  id: string;
  slotIndex: number;
  u: number;
  v: number;
  stage: PlotStage;
  bed: BedSprite;
  crop?: CropSprite;
  titleEn: string;
  titleZh: string;
  repo: string;
  branch: string;
  provider: "Claude Code" | "Codex" | "OpenCode" | "ACP";
  command?: string;
  summaryEn: string;
  summaryZh: string;
  diffStat: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface TreeAnchor {
  u: number;
  v: number;
  species: "oak" | "pine" | "willow";
}

interface BuildingAnchor {
  id: BuildingInfo["id"];
  u: number;
  v: number;
  labelOffsetY: number;
  badgeCount?: number;
}

// Exact coordinates from apps/web/public/farm-assets/scene_meta.json
const TREES: TreeAnchor[] = [
  { u: 203.12, v: 48.4, species: "pine" },
  { u: 135.94, v: 79.31, species: "willow" },
  { u: 47.27, v: 126.33, species: "pine" },
  { u: 412.7, v: 99.46, species: "oak" },
  { u: 514.81, v: 145.14, species: "pine" },
  { u: 552.43, v: 231.12, species: "oak" },
  { u: 434.2, v: 271.43, species: "pine" },
  { u: 326.72, v: 314.42, species: "oak" },
  { u: 103.7, v: 213.66, species: "willow" },
];

const BUILDINGS: BuildingAnchor[] = [
  { id: "watermill", u: 329.4, v: 76.29, labelOffsetY: -22, badgeCount: 2 },
  { id: "post-office", u: 430.17, v: 122.64, labelOffsetY: -26, badgeCount: 3 },
  { id: "pier", u: 99.67, v: 161.02, labelOffsetY: -18, badgeCount: 2 },
  { id: "tool-shed", u: 516.15, v: 165.63, labelOffsetY: -22 },
];

// Warm glowing cottage windows for Twilight mode
const TWILIGHT_WINDOWS = [
  { x: 326, y: 74, r: 22 },
  { x: 428, y: 120, r: 24 },
  { x: 512, y: 163, r: 22 },
  { x: 100, y: 158, r: 20 },
];

const INITIAL_PLOTS: DemoPlot[] = [
  {
    id: "p1",
    slotIndex: 0,
    u: 293.47,
    v: 135.89,
    stage: "greenhouse",
    bed: "bed_greenhouse",
    crop: "crop_ripe_berries",
    titleEn: "2.5D Isometric Z-Depth Sorter",
    titleZh: "2.5D 斜侧深度排序引擎",
    repo: "soutii/web",
    branch: "main",
    provider: "Claude Code",
    summaryEn: "Pinned flagship session — 60fps canvas sorting with zero flicker across 30+ plots.",
    summaryZh: "置顶主线会话 —— 30+ 块田地同屏 60fps 深度排序零闪烁。",
    diffStat: "+184 -42 · 4 files",
  },
  {
    id: "p2",
    slotIndex: 1,
    u: 322.35,
    v: 150.33,
    stage: "approval",
    bed: "bed_tilled_dry",
    crop: "crop_sprout",
    titleEn: "OAuth 2.1 PKCE Token Rotation",
    titleZh: "OAuth 2.1 PKCE 令牌轮换",
    repo: "atlas-api",
    branch: "feat/pkce-rotate",
    provider: "Claude Code",
    command: "pnpm --filter auth test --run pkce.spec.ts",
    summaryEn:
      "Agent wants permission to run the integration test suite after updating token refresh locks.",
    summaryZh: "智能体更新了刷新锁逻辑，正在请求执行集成测试套件。",
    diffStat: "+96 -18 · 3 files",
  },
  {
    id: "p3",
    slotIndex: 2,
    u: 351.24,
    v: 164.77,
    stage: "ripe",
    bed: "bed_tilled_wet",
    crop: "crop_ripe_sunflower",
    titleEn: "Stripe v2 Webhook Idempotency",
    titleZh: "Stripe v2 回调幂等性保障",
    repo: "billing-core",
    branch: "fix/webhook-dedupe",
    provider: "Codex",
    summaryEn: "All 42 unit & replay tests passing. Ready for diff review and harvest!",
    summaryZh: "42 项单元与重放测试全部通过，可以审阅 Diff 并一键收获！",
    diffStat: "+142 -29 · 5 files",
  },
  {
    id: "p4",
    slotIndex: 3,
    u: 380.12,
    v: 179.21,
    stage: "worktree",
    bed: "bed_worktree",
    crop: "crop_ripe_pumpkin",
    titleEn: "HTTP/3 ALPN Connection Pool",
    titleZh: "HTTP/3 ALPN 连接池优化",
    repo: "edge-proxy",
    branch: "wt/http3-pool",
    provider: "OpenCode",
    summaryEn: "Isolated git worktree branch — benchmark improved P99 latency by 38%.",
    summaryZh: "运行在独立 Git 工作树 —— P99 延迟降低 38%，准备合入。",
    diffStat: "+311 -74 · 7 files",
  },
  {
    id: "p5",
    slotIndex: 6,
    u: 264.58,
    v: 150.33,
    stage: "working",
    bed: "bed_tilled_wet",
    crop: "crop_growing",
    titleEn: "iPhone Dynamic Island Safe-Area",
    titleZh: "iPhone 灵动岛安全区适配",
    repo: "mobile-shell",
    branch: "feat/ios-hud",
    provider: "Claude Code",
    summaryEn: "Streaming edits to landscape HUD margins and testing Capacitor 9 status bar sync.",
    summaryZh: "正在流式调整横屏 HUD 安全边距并验证 Capacitor 9 状态栏同步。",
    diffStat: "+64 -19 · 2 files",
  },
  {
    id: "p6",
    slotIndex: 7,
    u: 293.47,
    v: 164.77,
    stage: "approval",
    bed: "bed_tilled_dry",
    crop: "crop_sprout",
    titleEn: "SQLite FTS5 Chinese Tokenizer",
    titleZh: "SQLite FTS5 中文全文分词",
    repo: "soutii/server",
    branch: "feat/zh-search",
    provider: "Codex",
    command: "git mv migrations/009_fts.sql migrations/010_fts_cjk.sql",
    summaryEn:
      "Paused for approval before renaming the migration file and rebuilding the search index.",
    summaryZh: "重命名迁移脚本并重建跨会话全文索引前，等待你确认批准。",
    diffStat: "+78 -11 · 2 files",
  },
  {
    id: "p7",
    slotIndex: 8,
    u: 322.35,
    v: 179.21,
    stage: "wilted",
    bed: "bed_tilled_dry",
    crop: "crop_wilted",
    titleEn: "Nightly DMG Notarization Check",
    titleZh: "夜间版 DMG 公证流水线检查",
    repo: "soutii/ci",
    branch: "ci/macos-release",
    provider: "ACP",
    summaryEn: "Exited with code 1: missing APPLE_TEAM_ID env secret. Retry with ad-hoc fallback.",
    summaryZh: "退出码 1：缺少 APPLE_TEAM_ID 密钥。点击重试切换至本地自签名模式。",
    diffStat: "+22 -8 · 1 file",
  },
  {
    id: "p8",
    slotIndex: 9,
    u: 351.24,
    v: 193.66,
    stage: "working",
    bed: "bed_tilled_wet",
    crop: "crop_growing",
    titleEn: "Twilight Firefly Particle Shader",
    titleZh: "暮光萤火虫粒子光效",
    repo: "soutii/web",
    branch: "polish/twilight",
    provider: "Claude Code",
    summaryEn: "Tuning warm lantern alpha curves and 0Hz idle throttling when canvas is inactive.",
    summaryZh: "正在微调暖灯透明度曲线与空闲 0Hz 零功耗节流策略。",
    diffStat: "+119 -33 · 3 files",
  },
  {
    id: "p9",
    slotIndex: 12,
    u: 235.7,
    v: 164.77,
    stage: "snoozed",
    bed: "bed_coldframe",
    crop: "crop_sprout",
    titleEn: "GraphQL v4 Schema Migration",
    titleZh: "GraphQL v4 模式迁移",
    repo: "atlas-api",
    branch: "chore/gql-v4",
    provider: "OpenCode",
    summaryEn: "Snoozed inside a protective glass coldframe until Monday's backend freeze lifts.",
    summaryZh: "暂存在保温冷棚中，等待下周后端封版解除后继续。",
    diffStat: "+41 -12 · 2 files",
  },
  {
    id: "p10",
    slotIndex: 13,
    u: 264.58,
    v: 179.21,
    stage: "settled",
    bed: "bed_barn_crate",
    titleEn: "v0.1.17 Cross-Platform Build",
    titleZh: "v0.1.17 全平台构建归档",
    repo: "soutii/release",
    branch: "main",
    provider: "Claude Code",
    summaryEn: "Harvested & settled — macOS, Windows, Linux & Android release workflows verified.",
    summaryZh: "已丰收归仓 —— macOS / Windows / Linux / Android 构建管线全部验证通过。",
    diffStat: "+412 -85 · 9 files",
  },
  {
    id: "p11",
    slotIndex: 14,
    u: 293.47,
    v: 193.66,
    stage: "empty",
    bed: "bed_tilled_dry",
    titleEn: "Open Tilled Bed",
    titleZh: "空闲良田",
    repo: "soutii/web",
    branch: "new-thread",
    provider: "Claude Code",
    summaryEn: "Freshly tilled soil ready for a new agent thread. Click below to plant!",
    summaryZh: "刚翻好的肥沃良田，点击下方按钮立即种下一条全新智能体任务！",
    diffStat: "Ready to sow",
  },
  {
    id: "p12",
    slotIndex: 15,
    u: 322.35,
    v: 208.1,
    stage: "empty",
    bed: "bed_tilled_dry",
    titleEn: "Open Tilled Bed",
    titleZh: "空闲良田",
    repo: "atlas-api",
    branch: "new-thread",
    provider: "Codex",
    summaryEn: "Freshly tilled soil ready for a parallel worktree thread. Click to plant!",
    summaryZh: "适合启动独立工作树并行任务，点击下方按钮立刻播种！",
    diffStat: "Ready to sow",
  },
];

const SEED_TASKS = [
  {
    titleEn: "Refactor WebSocket Auto-Reconnect",
    titleZh: "重构 WebSocket 断线无感重连",
    repo: "soutii/server",
    branch: "feat/ws-backoff",
    provider: "Claude Code" as const,
    summaryEn: "Sprouted just now! Adding exponential jittered reconnect and replay cursor.",
    summaryZh: "刚刚破土萌芽！正在实现指数退避重连与游标断点续传。",
  },
  {
    titleEn: "Add 16-Bit Pixel Sound Effects Pack",
    titleZh: "新增 16-bit 像素庄园音效包",
    repo: "soutii/web",
    branch: "feat/manor-sfx",
    provider: "Codex" as const,
    summaryEn: "Sprouted just now! Synthesizing cozy harvest chimes and wooden UI clicks.",
    summaryZh: "刚刚破土萌芽！正在调试丰收铃音与木质铭牌按键音效。",
  },
  {
    titleEn: "Optimize Android Gradle Release Cache",
    titleZh: "加速 Android APK 构建缓存",
    repo: "mobile-shell",
    branch: "ci/gradle-cache",
    provider: "OpenCode" as const,
    summaryEn: "Sprouted just now! Cutting CI APK packaging time down under 90 seconds.",
    summaryZh: "刚刚破土萌芽！正在将 CI 打包耗时压缩到 90 秒以内。",
  },
];

// Patrol waypoints along the Manor cobblestone paths
const PATROL_PATH = [
  { u: 215, v: 224 },
  { u: 288, v: 262 },
  { u: 378, v: 245 },
  { u: 438, v: 196 },
  { u: 382, v: 148 },
  { u: 294, v: 118 },
  { u: 228, v: 146 },
];

function samplePatrol(
  offset: number,
  timeSec: number,
): { u: number; v: number; facingLeft: boolean } {
  const speed = 0.045;
  const t = (timeSec * speed + offset) % 1;
  const scaled = t * PATROL_PATH.length;
  const i0 = Math.floor(scaled) % PATROL_PATH.length;
  const i1 = (i0 + 1) % PATROL_PATH.length;
  const frac = scaled - Math.floor(scaled);
  const p0 = PATROL_PATH[i0]!;
  const p1 = PATROL_PATH[i1]!;
  return {
    u: p0.u + (p1.u - p0.u) * frac,
    v: p0.v + (p1.v - p0.v) * frac,
    facingLeft: p1.u < p0.u,
  };
}

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  u: number,
  v: number,
  rx: number,
  ry: number,
  stroke: string,
  fill?: string,
) {
  ctx.beginPath();
  ctx.moveTo(u, v - ry);
  ctx.lineTo(u + rx, v);
  ctx.lineTo(u, v + ry);
  ctx.lineTo(u - rx, v);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.25;
  ctx.stroke();
}

function drawBuildingPlaque(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  hovered: boolean,
  selected: boolean,
  badgeCount?: number,
) {
  ctx.save();
  ctx.font = 'bold 8px "Silkscreen", ui-monospace, monospace';
  const textW = ctx.measureText(label).width;
  const badgeW = badgeCount ? 14 : 0;
  const padX = 5;
  const w = Math.ceil(textW + badgeW + padX * 2);
  const h = 14;
  const bx = Math.round(x - w / 2);
  const by = Math.round(y - h / 2);

  // Drop shadow
  ctx.fillStyle = "rgba(12, 10, 14, 0.72)";
  ctx.fillRect(bx + 1, by + 2, w, h);

  // Dark pixel border
  ctx.fillStyle = "#1c161b";
  ctx.fillRect(bx - 1, by - 1, w + 2, h + 2);

  // Plaque body
  ctx.fillStyle = selected ? "#5b422a" : hovered ? "#354739" : "#242e27";
  ctx.fillRect(bx, by, w, h);

  // Top gold highlight
  ctx.fillStyle = selected || hovered ? "#e9d282" : "rgba(228, 215, 156, 0.45)";
  ctx.fillRect(bx, by, w, 1);

  ctx.textBaseline = "middle";
  ctx.fillStyle = "#141013";
  ctx.fillText(label, bx + padX + 1, by + h / 2 + 1);
  ctx.fillStyle = selected || hovered ? "#fff6d6" : "#eae0c4";
  ctx.fillText(label, bx + padX, by + h / 2);

  if (badgeCount) {
    const cx = bx + w - 12;
    ctx.fillStyle = "#c88a3b";
    ctx.fillRect(cx, by + 2, 9, 10);
    ctx.fillStyle = "#1b1418";
    ctx.fillText(String(badgeCount), cx + 2, by + h / 2 + 0.5);
  }
  ctx.restore();
}

interface Props {
  locale: Locale;
  theme: ThemeMode;
  copy: CopyBundle;
  onToast: (msg: string) => void;
}

function formatDiffStatForLocale(diffStat: string, locale: Locale): string {
  if (locale !== "zh") return diffStat;
  if (diffStat === "Ready to sow") return "待播种";
  return diffStat.replace(/\b(\d+)\s+files?\b/g, "$1 个文件").replace(/\brunning\b/g, "运行中");
}

export function InteractiveManorStage({ locale, theme, copy, onToast }: Props) {
  const cabinetRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [inView, setInView] = useState(true);
  const [plots, setPlots] = useState<DemoPlot[]>(() => INITIAL_PLOTS);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>("p2");
  const [selectedBuildingId, setSelectedBuildingId] = useState<BuildingInfo["id"] | null>(null);
  const [hoveredTarget, setHoveredTarget] = useState<
    { kind: "plot"; id: string } | { kind: "building"; id: BuildingInfo["id"] } | null
  >(null);
  const [sfxEnabled, setSfxEnabled] = useState(false);
  const [harvestCount, setHarvestCount] = useState(1);
  const seedCounterRef = useRef(0);
  const particlesRef = useRef<Particle[]>([]);

  // Refs synced for animation loop without restarting RAF
  const stateRef = useRef({
    plots,
    selectedPlotId,
    selectedBuildingId,
    hoveredTarget,
    theme,
    locale,
    buildings: copy.buildingsSection.items,
  });
  useEffect(() => {
    stateRef.current = {
      plots,
      selectedPlotId,
      selectedBuildingId,
      hoveredTarget,
      theme,
      locale,
      buildings: copy.buildingsSection.items,
    };
  }, [
    plots,
    selectedPlotId,
    selectedBuildingId,
    hoveredTarget,
    theme,
    locale,
    copy.buildingsSection.items,
  ]);

  // Preload all authentic 16-bit Manor pixel assets
  const imagesRef = useRef<Record<string, HTMLImageElement>>({});
  const [assetsReady, setAssetsReady] = useState(false);

  useEffect(() => {
    const manifest: Record<string, string> = {
      master: "./assets/farm/manor_master_640x360.png",
      bed_tilled_dry: "./assets/farm/sprites/bed_tilled_dry.png",
      bed_tilled_wet: "./assets/farm/sprites/bed_tilled_wet.png",
      bed_worktree: "./assets/farm/sprites/bed_worktree.png",
      bed_greenhouse: "./assets/farm/sprites/bed_greenhouse.png",
      bed_coldframe: "./assets/farm/sprites/bed_coldframe.png",
      bed_barn_crate: "./assets/farm/sprites/bed_barn_crate.png",
      crop_sprout: "./assets/farm/sprites/crop_sprout.png",
      crop_growing: "./assets/farm/sprites/crop_growing.png",
      crop_ripe_sunflower: "./assets/farm/sprites/crop_ripe_sunflower.png",
      crop_ripe_pumpkin: "./assets/farm/sprites/crop_ripe_pumpkin.png",
      crop_ripe_berries: "./assets/farm/sprites/crop_ripe_berries.png",
      crop_wilted: "./assets/farm/sprites/crop_wilted.png",
      tree_oak: "./assets/farm/trees/tree_oak.png",
      tree_pine: "./assets/farm/trees/tree_pine.png",
      tree_willow: "./assets/farm/trees/tree_willow.png",
      pet_shiba: "./assets/farm/helpers/pet_shiba.png",
      pet_cat: "./assets/farm/helpers/pet_cat.png",
      pet_piggy: "./assets/farm/helpers/pet_piggy.png",
      helper_farmer_a: "./assets/farm/helpers/helper_farmer_a.png",
    };

    let alive = true;
    let loaded = 0;
    const keys = Object.keys(manifest);
    const map: Record<string, HTMLImageElement> = {};

    for (const k of keys) {
      const img = new Image();
      img.src = manifest[k]!;
      img.onload = () => {
        if (!alive) return;
        map[k] = img;
        loaded += 1;
        if (loaded === keys.length) {
          imagesRef.current = map;
          setAssetsReady(true);
        }
      };
    }

    return () => {
      alive = false;
    };
  }, []);

  const spawnBurst = (u: number, v: number, colors: string[], count = 14) => {
    for (let i = 0; i < count; i++) {
      // Deterministic golden-ratio jitter for natural organic pixel burst
      const j1 = ((i * 37) % 10) / 10 - 0.5;
      const j2 = ((i * 53) % 10) / 10;
      const angle = (Math.PI * 2 * i) / count + j1 * 0.4;
      const speed = 15 + j2 * 26;
      particlesRef.current.push({
        x: u + j1 * 8,
        y: v - 6 + (j2 - 0.5) * 6,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 18,
        life: 0,
        maxLife: 0.65 + j2 * 0.45,
        color: colors[i % colors.length]!,
        size: i % 2 === 0 ? 2 : 3,
      });
    }
  };

  // 0Hz offscreen idle pause when Manor cabinet scrolls out of view or tab is hidden
  useEffect(() => {
    const el = cabinetRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let visible = true;
    const sync = () => setInView(visible && !document.hidden);
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        sync();
      },
      { rootMargin: "120px" },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  // Main 2.5D pixel-art render loop (pauses at 0Hz when off-screen)
  useEffect(() => {
    if (!assetsReady || !inView) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let rafId = 0;
    let prevMs = performance.now();

    const fireflies = Array.from({ length: 16 }, (_, i) => ({
      baseX: 90 + ((i * 73) % 470),
      baseY: 70 + ((i * 59) % 220),
      phase: i * 1.17,
      speed: 0.7 + (i % 4) * 0.25,
    }));

    const render = (nowMs: number) => {
      const dt = Math.min(0.05, (nowMs - prevMs) / 1000);
      prevMs = nowMs;
      const timeSec = reducedMotion ? 0 : nowMs / 1000;
      const st = stateRef.current;
      const imgs = imagesRef.current;
      const isNight = st.theme === "twilight";

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

      // 1. Studio 2:1 isometric Manor world
      if (imgs.master) {
        ctx.drawImage(imgs.master, 0, 0, LOGICAL_W, LOGICAL_H);
      }

      // 2. Z-sorted drawables (plots + helpers + trees)
      const drawables: { sortY: number; draw: () => void }[] = [];

      for (const plot of st.plots) {
        const isSel = st.selectedPlotId === plot.id;
        const isHov = st.hoveredTarget?.kind === "plot" && st.hoveredTarget.id === plot.id;

        drawables.push({
          sortY: plot.v,
          draw: () => {
            if (isSel) {
              drawIsoDiamond(
                ctx,
                plot.u,
                plot.v + 1,
                22,
                11,
                "#fff6d6",
                "rgba(255, 246, 214, 0.22)",
              );
            } else if (isHov) {
              drawIsoDiamond(ctx, plot.u, plot.v + 1, 21, 10.5, "rgba(255, 246, 214, 0.85)");
            } else if (plot.stage === "approval") {
              const pulse = 0.45 + 0.45 * Math.sin(timeSec * 5.2 + plot.slotIndex);
              drawIsoDiamond(
                ctx,
                plot.u,
                plot.v + 1,
                21,
                10.5,
                `rgba(244, 198, 92, ${pulse.toFixed(2)})`,
                `rgba(244, 198, 92, ${(pulse * 0.16).toFixed(2)})`,
              );
            }

            const bedImg = imgs[plot.bed];
            if (bedImg) {
              const bw = Math.round(bedImg.width * 0.68);
              const bh = Math.round(bedImg.height * 0.68);
              ctx.save();
              ctx.globalAlpha = plot.stage === "empty" ? (isHov || isSel ? 0.94 : 0.64) : 1;
              ctx.drawImage(
                bedImg,
                Math.round(plot.u - bw / 2),
                Math.round(plot.v - bh * 0.66),
                bw,
                bh,
              );
              ctx.restore();
            }

            // Empty bed wooden '+' sign stake
            if (plot.stage === "empty") {
              const sx = Math.round(plot.u + 11);
              const sy = Math.round(plot.v - 7);
              ctx.fillStyle = "#241d22";
              ctx.fillRect(sx - 1, sy + 3, 4, 8);
              ctx.fillStyle = "#7a5538";
              ctx.fillRect(sx, sy + 4, 2, 6);
              ctx.fillStyle = "#241d22";
              ctx.fillRect(sx - 4, sy - 3, 10, 7);
              ctx.fillStyle = isHov || isSel ? "#fff6d6" : "#dfd5bc";
              ctx.fillRect(sx - 3, sy - 2, 8, 5);
              ctx.fillStyle = "#4b6944";
              ctx.fillRect(sx, sy - 1, 2, 3);
              ctx.fillRect(sx - 1, sy, 4, 1);
            }

            if (plot.crop) {
              const cropImg = imgs[plot.crop];
              if (cropImg) {
                const cw = Math.round(cropImg.width * 0.66);
                const ch = Math.round(cropImg.height * 0.66);
                const sway =
                  plot.stage === "working"
                    ? Math.round(Math.sin(timeSec * 4.2 + plot.slotIndex) * 1.1)
                    : plot.stage === "ripe" || plot.stage === "worktree"
                      ? Math.round(Math.sin(timeSec * 1.8 + plot.slotIndex) * 0.6)
                      : 0;
                const lift = isHov || isSel ? 1.5 : 0;
                ctx.drawImage(
                  cropImg,
                  Math.round(plot.u - cw / 2 + sway),
                  Math.round(plot.v - ch * 0.88 - 2 - lift),
                  cw,
                  ch,
                );
              }
            }

            // Floating pixel status indicator above key plots
            if (plot.stage === "approval") {
              const bob = Math.round(Math.sin(timeSec * 5.2 + plot.slotIndex) * 2);
              const mx = Math.round(plot.u - 5);
              const my = Math.round(plot.v - 30 + bob);
              ctx.fillStyle = "#241d22";
              ctx.fillRect(mx - 1, my - 1, 12, 12);
              ctx.fillStyle = "#f2c15a";
              ctx.fillRect(mx, my, 10, 10);
              ctx.fillStyle = "#fff5d1";
              ctx.fillRect(mx, my, 10, 2);
              ctx.fillStyle = "#241d22";
              ctx.fillRect(mx + 4, my + 2, 2, 4);
              ctx.fillRect(mx + 4, my + 7, 2, 2);
            } else if (plot.stage === "ripe" || plot.stage === "worktree") {
              const tw = 0.5 + 0.5 * Math.sin(timeSec * 3.4 + plot.slotIndex * 2);
              if (tw > 0.35) {
                const sx = Math.round(plot.u + 9);
                const sy = Math.round(plot.v - 22 - tw * 3);
                ctx.fillStyle = "#fff4bd";
                ctx.fillRect(sx, sy - 2, 1, 5);
                ctx.fillRect(sx - 2, sy, 5, 1);
              }
            } else if (plot.stage === "wilted") {
              const bob = Math.round(Math.sin(timeSec * 3.5) * 1.2);
              const mx = Math.round(plot.u - 5);
              const my = Math.round(plot.v - 26 + bob);
              ctx.fillStyle = "#241d22";
              ctx.fillRect(mx - 1, my - 1, 11, 11);
              ctx.fillStyle = "#c95a54";
              ctx.fillRect(mx, my, 9, 9);
              ctx.fillStyle = "#fff0ec";
              ctx.fillRect(mx + 2, my + 2, 2, 2);
              ctx.fillRect(mx + 5, my + 2, 2, 2);
              ctx.fillRect(mx + 3, my + 4, 3, 1);
              ctx.fillRect(mx + 2, my + 5, 2, 2);
              ctx.fillRect(mx + 5, my + 5, 2, 2);
            }
          },
        });
      }

      // Wandering cozy pets & farmer helper
      const critters: { sprite: string; offset: number; targetH: number }[] = [
        { sprite: "pet_shiba", offset: 0.08, targetH: 18 },
        { sprite: "pet_cat", offset: 0.44, targetH: 17 },
        { sprite: "pet_piggy", offset: 0.76, targetH: 17 },
        { sprite: "helper_farmer_a", offset: 0.25, targetH: 22 },
      ];
      for (const c of critters) {
        const pos = samplePatrol(c.offset, timeSec);
        const hop = reducedMotion ? 0 : Math.abs(Math.sin(timeSec * 5 + c.offset * 12)) * 1.5;
        drawables.push({
          sortY: pos.v + 1,
          draw: () => {
            const img = imgs[c.sprite];
            if (!img) return;
            const tw = Math.round((img.width / img.height) * c.targetH);
            ctx.fillStyle = "rgba(24, 28, 20, 0.35)";
            ctx.fillRect(Math.round(pos.u - 5), Math.round(pos.v - 1), 10, 3);
            ctx.save();
            ctx.translate(Math.round(pos.u), Math.round(pos.v - hop));
            if (pos.facingLeft) ctx.scale(-1, 1);
            ctx.drawImage(img, -Math.round(tw / 2), -c.targetH + 2, tw, c.targetH);
            ctx.restore();
          },
        });
      }

      // 9 anchored 16-bit Manor trees
      for (const tree of TREES) {
        drawables.push({
          sortY: tree.v + 3,
          draw: () => {
            const img = imgs[`tree_${tree.species}`];
            if (!img) return;
            const s = tree.species === "pine" ? 0.72 : 0.7;
            const tw = Math.round(img.width * s);
            const th = Math.round(img.height * s);
            ctx.drawImage(img, Math.round(tree.u - tw / 2), Math.round(tree.v - th + 6), tw, th);
          },
        });
      }

      drawables.sort((a, b) => a.sortY - b.sortY);
      for (const item of drawables) item.draw();

      // 3. Twilight night veil + glowing warm cottage windows + golden fireflies
      if (isNight) {
        ctx.fillStyle = "rgba(12, 22, 34, 0.38)";
        ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

        for (const win of TWILIGHT_WINDOWS) {
          const g = ctx.createRadialGradient(win.x, win.y, 2, win.x, win.y, win.r);
          g.addColorStop(0, "rgba(255, 212, 118, 0.34)");
          g.addColorStop(1, "rgba(255, 212, 118, 0)");
          ctx.fillStyle = g;
          ctx.fillRect(win.x - win.r, win.y - win.r, win.r * 2, win.r * 2);
        }

        for (const ff of fireflies) {
          const fx = ff.baseX + Math.sin(timeSec * ff.speed + ff.phase) * 14;
          const fy = ff.baseY + Math.cos(timeSec * ff.speed * 0.8 + ff.phase) * 8;
          const alpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * 2.6 + ff.phase));
          ctx.fillStyle = `rgba(246, 225, 138, ${alpha.toFixed(2)})`;
          ctx.fillRect(Math.round(fx), Math.round(fy), 2, 2);
        }
      }

      // 4. Interactive Building Plaques
      for (const b of BUILDINGS) {
        const info = st.buildings.find((item) => item.id === b.id);
        const label = info ? info.name : b.id;
        const isSel = st.selectedBuildingId === b.id;
        const isHov = st.hoveredTarget?.kind === "building" && st.hoveredTarget.id === b.id;
        drawBuildingPlaque(ctx, b.u, b.v + b.labelOffsetY, label, isHov, isSel, b.badgeCount);
      }

      // 5. Harvest / Approve / Plant Pixel Particles
      if (particlesRef.current.length > 0) {
        const next: Particle[] = [];
        for (const p of particlesRef.current) {
          p.life += dt;
          if (p.life >= p.maxLife) continue;
          p.vy += 42 * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const alpha = 1 - p.life / p.maxLife;
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
          next.push(p);
        }
        ctx.globalAlpha = 1;
        particlesRef.current = next;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [assetsReady, inView]);

  // Hit-test pointer against plots and building plaques
  const hitTest = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const u = ((clientX - rect.left) / rect.width) * LOGICAL_W;
    const v = ((clientY - rect.top) / rect.height) * LOGICAL_H;

    // Buildings first (their plaques sit above the paddock)
    for (const b of BUILDINGS) {
      if (Math.abs(u - b.u) < 38 && Math.abs(v - (b.v + b.labelOffsetY)) < 16) {
        return { kind: "building" as const, id: b.id };
      }
      if (Math.abs(u - b.u) < 28 && Math.abs(v - b.v) < 24) {
        return { kind: "building" as const, id: b.id };
      }
    }

    // Closest isometric plot diamond
    let best: { id: string; dist: number } | null = null;
    for (const p of plots) {
      const dx = (u - p.u) / 22;
      const dy = (v - (p.v - 4)) / 15;
      const d = Math.abs(dx) + Math.abs(dy);
      if (d <= 1.25 && (!best || d < best.dist)) {
        best = { id: p.id, dist: d };
      }
    }
    return best ? { kind: "plot" as const, id: best.id } : null;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    setHoveredTarget((prev) => {
      if (!hit && !prev) return prev;
      if (hit && prev && hit.kind === prev.kind && hit.id === prev.id) return prev;
      return hit;
    });
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const hit = hitTest(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === "building") {
      manorSfx.building();
      setSelectedBuildingId(hit.id);
      setSelectedPlotId(null);
    } else {
      manorSfx.select();
      setSelectedPlotId(hit.id);
      setSelectedBuildingId(null);
    }
  };

  const toggleSfx = () => {
    const next = !sfxEnabled;
    manorSfx.enabled = next;
    setSfxEnabled(next);
    if (next) manorSfx.select();
  };

  const updatePlot = (id: string, updater: (p: DemoPlot) => DemoPlot) => {
    setPlots((prev) => prev.map((p) => (p.id === id ? updater(p) : p)));
  };

  const handleApprove = (plot: DemoPlot) => {
    manorSfx.approve();
    spawnBurst(plot.u, plot.v - 8, ["#f4de8a", "#99c47c", "#ffffff"], 16);
    updatePlot(plot.id, (p) => ({
      ...p,
      stage: "working",
      bed: "bed_tilled_wet",
      crop: "crop_growing",
      command: undefined,
      summaryEn:
        "Approved! Tests executing live inside the integrated terminal — progress streaming.",
      summaryZh: "已批准！集成终端正在实时跑测试，进度条稳步推进中。",
    }));
    onToast(copy.sandbox.toastApproved);
  };

  const handleDecline = (plot: DemoPlot) => {
    manorSfx.decline();
    updatePlot(plot.id, (p) => ({
      ...p,
      stage: "snoozed",
      bed: "bed_coldframe",
      crop: "crop_sprout",
      command: undefined,
      summaryEn: "Command declined and parked safely in a coldframe awaiting your follow-up note.",
      summaryZh: "命令已拒绝，会话已安放进冷棚等待你的进一步指示。",
    }));
    onToast(copy.sandbox.toastDeclined);
  };

  const handleHarvest = (plot: DemoPlot) => {
    manorSfx.harvest();
    spawnBurst(plot.u, plot.v - 10, ["#f5d76e", "#e8a547", "#fff6d6", "#9ac477"], 22);
    setHarvestCount((c) => c + 1);
    updatePlot(plot.id, (p) => ({
      ...p,
      stage: "settled",
      bed: "bed_barn_crate",
      crop: undefined,
      summaryEn:
        "Harvested & settled cleanly! Full conversation & diff archived in SQLite history.",
      summaryZh: "已丰收归档！完整上下文与代码差异已永久存入本地 SQLite 投影库。",
    }));
    onToast(copy.sandbox.toastHarvested);
  };

  const handleRetry = (plot: DemoPlot) => {
    manorSfx.approve();
    spawnBurst(plot.u, plot.v - 8, ["#8cc48e", "#f4de8a", "#9ec6e4"], 14);
    updatePlot(plot.id, (p) => ({
      ...p,
      stage: "working",
      bed: "bed_tilled_wet",
      crop: "crop_growing",
      summaryEn: "Retried with local ad-hoc signing fallback — build pipeline green and running!",
      summaryZh: "已切换至本地自签名模式重试 —— 构建流水线已恢复绿灯运行！",
    }));
    onToast(copy.sandbox.toastRetried);
  };

  const handleFinishNow = (plot: DemoPlot) => {
    manorSfx.approve();
    spawnBurst(plot.u, plot.v - 10, ["#f4de8a", "#fff7d1"], 14);
    updatePlot(plot.id, (p) => ({
      ...p,
      stage: "ripe",
      bed: "bed_tilled_wet",
      crop: "crop_ripe_sunflower",
      summaryEn: "Turn finished with 0 errors and all tests green — ripe and ready to harvest!",
      summaryZh: "本轮任务零报错完成、全部测试绿灯通过 —— 作物成熟可以收获啦！",
    }));
  };

  const handlePlant = (targetPlot?: DemoPlot) => {
    const emptyPlot = targetPlot ?? plots.find((p) => p.stage === "empty");
    if (!emptyPlot) {
      const settledPlot = plots.find((p) => p.stage === "settled");
      if (!settledPlot) return;
      handlePlant(settledPlot);
      return;
    }
    const seed = SEED_TASKS[seedCounterRef.current % SEED_TASKS.length]!;
    seedCounterRef.current += 1;
    manorSfx.plant();
    spawnBurst(emptyPlot.u, emptyPlot.v - 6, ["#9ac477", "#d9c27c", "#ffffff"], 14);
    updatePlot(emptyPlot.id, (p) => ({
      ...p,
      stage: "working",
      bed: "bed_tilled_wet",
      crop: "crop_sprout",
      titleEn: seed.titleEn,
      titleZh: seed.titleZh,
      repo: seed.repo,
      branch: seed.branch,
      provider: seed.provider,
      summaryEn: seed.summaryEn,
      summaryZh: seed.summaryZh,
      diffStat: "+24 -0 · running",
    }));
    setSelectedPlotId(emptyPlot.id);
    setSelectedBuildingId(null);
    onToast(copy.sandbox.toastPlanted);
  };

  const handleReset = () => {
    manorSfx.select();
    setPlots(INITIAL_PLOTS);
    setHarvestCount(1);
    setSelectedPlotId("p2");
    setSelectedBuildingId(null);
  };

  const counts = useMemo(() => {
    let needs = 0;
    let running = 0;
    let ripe = 0;
    for (const p of plots) {
      if (p.stage === "approval" || p.stage === "wilted") needs += 1;
      else if (p.stage === "working") running += 1;
      else if (p.stage === "ripe" || p.stage === "worktree" || p.stage === "greenhouse") ripe += 1;
    }
    return { needs, running, ripe };
  }, [plots]);

  const selectedPlot = plots.find((p) => p.id === selectedPlotId) ?? null;
  const selectedBuilding =
    copy.buildingsSection.items.find((b) => b.id === selectedBuildingId) ?? null;

  const handleShareManorScore = async () => {
    const shareText =
      locale === "zh"
        ? `我在 Soutii 16-bit 像素庄园清空了全部待审批任务、丰收 ${harvestCount} 块 AI 编程田地！免费开源，浏览器直接试玩：https://soutii.com`
        : `I just tended my 16-bit pixel-art coding manor on Soutii (${harvestCount} agent threads harvested, 0 approvals pending)! Try the live 2.5D manor in your browser: https://soutii.com`;
    try {
      await navigator.clipboard.writeText(shareText);
      onToast(
        locale === "zh"
          ? "✦ 庄园战绩已复制，快去 X / 朋友圈 / 即刻分享吧！"
          : "✦ Manor score copied — ready to share on X or Discord!",
      );
    } catch {
      const url = `https://x.com/intent/tweet?text=${encodeURIComponent(shareText)}`;
      window.open(url, "_blank", "noopener,noreferrer");
    }
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Enter") return;
    e.preventDefault();
    const order = plots.map((p) => p.id);
    const curIdx = selectedPlotId ? order.indexOf(selectedPlotId) : -1;
    if (e.key === "Enter" && selectedPlot) {
      if (selectedPlot.stage === "approval") handleApprove(selectedPlot);
      else if (
        selectedPlot.stage === "ripe" ||
        selectedPlot.stage === "worktree" ||
        selectedPlot.stage === "greenhouse"
      )
        handleHarvest(selectedPlot);
      else if (selectedPlot.stage === "wilted") handleRetry(selectedPlot);
      else if (selectedPlot.stage === "empty") handlePlant(selectedPlot);
      return;
    }
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const nextId = order[(curIdx + delta + order.length) % order.length] ?? order[0]!;
    manorSfx.select();
    setSelectedPlotId(nextId);
    setSelectedBuildingId(null);
  };

  return (
    <div ref={cabinetRef} className="sandbox-cabinet">
      {/* Top In-Game Manor HUD Bar */}
      <div className="sandbox-hud">
        <div className="sandbox-hud-left">
          <span className="pixel-badge badge-wood">{copy.sandbox.title}</span>
          <div className="hud-counters">
            <button
              type="button"
              className={`hud-pill ${counts.needs > 0 ? "pill-urgent" : "pill-ok"}`}
              onClick={() => {
                const urgent = plots.find((p) => p.stage === "approval" || p.stage === "wilted");
                if (urgent) {
                  manorSfx.select();
                  setSelectedPlotId(urgent.id);
                  setSelectedBuildingId(null);
                }
              }}
            >
              <span className="dot" />
              <strong>{counts.needs}</strong> {copy.sandbox.needsYou}
            </button>
            <span className="hud-pill pill-sage">
              <span className="dot" />
              <strong>{counts.running}</strong> {copy.sandbox.running}
            </span>
            <span className="hud-pill pill-gold">
              <span className="dot" />
              <strong>{counts.ripe}</strong> {copy.sandbox.ripe}
            </span>
            <span className="hud-pill pill-slate">
              <strong>{harvestCount}</strong> {copy.sandbox.harvested}
            </span>
          </div>
        </div>
        <div className="sandbox-hud-actions">
          <button
            type="button"
            className="manor-btn manor-btn-sm manor-btn-primary"
            onClick={() => handlePlant()}
          >
            {copy.sandbox.plantBtn}
          </button>
          <button
            type="button"
            className={`manor-btn manor-btn-sm ${sfxEnabled ? "is-active" : ""}`}
            onClick={toggleSfx}
            aria-pressed={sfxEnabled}
          >
            {sfxEnabled ? `🔊 ${copy.sandbox.sfxOn}` : `🔇 ${copy.sandbox.sfxOff}`}
          </button>
          <button type="button" className="manor-btn manor-btn-sm" onClick={handleReset}>
            ↺ {copy.sandbox.reset}
          </button>
        </div>
      </div>

      {counts.needs === 0 && (
        <div className="quest-banner">
          <span>✦ {copy.sandbox.questComplete}</span>
          <div className="quest-banner-actions">
            <button
              type="button"
              className="quest-banner-share"
              onClick={() => void handleShareManorScore()}
            >
              ↗ {locale === "zh" ? "复制战绩分享" : "Share Score"}
            </button>
            <a href="#download" className="quest-banner-cta">
              ▶ {copy.nav.download}
            </a>
          </div>
        </div>
      )}

      {/* Playable Stage Grid: 2.5D Pixel Canvas + Side Parchment Inspector */}
      <div className="sandbox-body">
        <div className="sandbox-canvas-frame">
          <canvas
            ref={canvasRef}
            width={LOGICAL_W}
            height={LOGICAL_H}
            tabIndex={0}
            className="sandbox-canvas"
            style={{ cursor: hoveredTarget ? "pointer" : "default" }}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoveredTarget(null)}
            onClick={handleCanvasClick}
            onKeyDown={handleCanvasKeyDown}
            aria-label={
              locale === "zh"
                ? "Soutii 2.5D 交互式像素庄园（方向键切换地块，回车执行）"
                : "Interactive Soutii 2.5D Pixel-Art Manor (Arrow keys to cycle plots, Enter to act)"
            }
          />
          <div className="sandbox-hint-strip">{copy.sandbox.hint}</div>
          <div
            className="mobile-plot-strip"
            aria-label={locale === "zh" ? "快速切换庄园地块与建筑" : "Quick select manor plots"}
          >
            {plots
              .filter((p) => ["approval", "ripe", "wilted", "worktree", "empty"].includes(p.stage))
              .slice(0, 5)
              .map((p) => {
                const icon =
                  p.stage === "approval"
                    ? "!"
                    : p.stage === "ripe"
                      ? "🌻"
                      : p.stage === "wilted"
                        ? "✕"
                        : p.stage === "worktree"
                          ? "🎃"
                          : "+";
                const label = locale === "zh" ? p.titleZh : p.titleEn;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`mobile-plot-chip ${selectedPlotId === p.id ? "is-selected" : ""}`}
                    onClick={() => {
                      manorSfx.select();
                      setSelectedPlotId(p.id);
                      setSelectedBuildingId(null);
                    }}
                  >
                    <span>{icon}</span> {label}
                  </button>
                );
              })}
            {copy.buildingsSection.items.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`mobile-plot-chip ${selectedBuildingId === b.id ? "is-selected" : ""}`}
                onClick={() => {
                  manorSfx.building();
                  setSelectedBuildingId(b.id);
                  setSelectedPlotId(null);
                }}
              >
                ⌂ {b.name}
              </button>
            ))}
          </div>
        </div>

        {/* Live Plot / Building Inspector */}
        <aside className="sandbox-inspector" aria-live="polite">
          {selectedPlot ? (
            <div className="inspector-card">
              <div className="inspector-header">
                <div className="inspector-sprite-box">
                  <img
                    src={`./assets/farm/sprites/${selectedPlot.bed}.png`}
                    alt=""
                    className="sprite-bed"
                  />
                  {selectedPlot.crop && (
                    <img
                      src={`./assets/farm/sprites/${selectedPlot.crop}.png`}
                      alt=""
                      className="sprite-crop"
                    />
                  )}
                </div>
                <div className="inspector-title-wrap">
                  <span className={`stage-chip stage-${selectedPlot.stage}`}>
                    {copy.sandbox.stages[selectedPlot.stage]}
                  </span>
                  <h3 className="inspector-title">
                    {locale === "zh" ? selectedPlot.titleZh : selectedPlot.titleEn}
                  </h3>
                </div>
              </div>

              <div className="inspector-meta">
                <span className="meta-tag">{selectedPlot.repo}</span>
                <span className="meta-tag">{selectedPlot.branch}</span>
                <span className="meta-tag tag-provider">{selectedPlot.provider}</span>
              </div>

              <p className="inspector-summary">
                {locale === "zh" ? selectedPlot.summaryZh : selectedPlot.summaryEn}
              </p>

              {selectedPlot.command && (
                <div className="inspector-cmd">
                  <span className="cmd-prompt">$</span>
                  <code>{selectedPlot.command}</code>
                </div>
              )}

              <div className="inspector-diff">
                {formatDiffStatForLocale(selectedPlot.diffStat, locale)}
              </div>

              <div className="inspector-actions">
                {selectedPlot.stage === "approval" && (
                  <>
                    <button
                      type="button"
                      className="manor-btn manor-btn-primary"
                      onClick={() => handleApprove(selectedPlot)}
                    >
                      ✓ {copy.sandbox.approveBtn}
                    </button>
                    <button
                      type="button"
                      className="manor-btn"
                      onClick={() => handleDecline(selectedPlot)}
                    >
                      ✕ {copy.sandbox.declineBtn}
                    </button>
                  </>
                )}
                {(selectedPlot.stage === "ripe" ||
                  selectedPlot.stage === "worktree" ||
                  selectedPlot.stage === "greenhouse") && (
                  <button
                    type="button"
                    className="manor-btn manor-btn-gold"
                    onClick={() => handleHarvest(selectedPlot)}
                  >
                    ✦ {copy.sandbox.harvestBtn}
                  </button>
                )}
                {selectedPlot.stage === "wilted" && (
                  <button
                    type="button"
                    className="manor-btn manor-btn-primary"
                    onClick={() => handleRetry(selectedPlot)}
                  >
                    ↻ {copy.sandbox.retryBtn}
                  </button>
                )}
                {selectedPlot.stage === "working" && (
                  <button
                    type="button"
                    className="manor-btn manor-btn-gold"
                    onClick={() => handleFinishNow(selectedPlot)}
                  >
                    ⚡ {copy.sandbox.finishNowBtn}
                  </button>
                )}
                {(selectedPlot.stage === "empty" || selectedPlot.stage === "settled") && (
                  <button
                    type="button"
                    className="manor-btn manor-btn-primary"
                    onClick={() => handlePlant(selectedPlot)}
                  >
                    + {copy.sandbox.plantHereBtn}
                  </button>
                )}
                {selectedPlot.stage === "snoozed" && (
                  <button
                    type="button"
                    className="manor-btn manor-btn-primary"
                    onClick={() => handleRetry(selectedPlot)}
                  >
                    ▶ {copy.sandbox.retryBtn}
                  </button>
                )}
              </div>

              <p className="inspector-footnote">{copy.sandbox.openInAppNote}</p>
            </div>
          ) : selectedBuilding ? (
            <div className="inspector-card">
              <div className="inspector-header">
                <div className="inspector-sprite-box inspector-icon-box">
                  <img
                    src={selectedBuilding.icon}
                    alt={selectedBuilding.name}
                    className="sprite-building"
                  />
                </div>
                <div className="inspector-title-wrap">
                  <span className="stage-chip stage-worktree">{selectedBuilding.badge}</span>
                  <h3 className="inspector-title">{selectedBuilding.name}</h3>
                  <div className="inspector-subtitle">{selectedBuilding.subtitle}</div>
                </div>
              </div>
              <p className="inspector-summary">{selectedBuilding.description}</p>
              <ul className="inspector-list">
                {selectedBuilding.highlights.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
              <p className="inspector-footnote">{copy.sandbox.openInAppNote}</p>
            </div>
          ) : (
            <div className="inspector-card inspector-empty">
              <h3>{copy.sandbox.inspectorEmptyTitle}</h3>
              <p>{copy.sandbox.inspectorEmptyDesc}</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
