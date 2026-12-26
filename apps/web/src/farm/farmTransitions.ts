import {
  isPlotActiveWorkStage,
  isPlotBlockingInterruptStage,
  type FarmManorProjection,
  type FarmPlotItem,
} from "./farmProjection";
import { FARM_BUILDINGS } from "./farmSceneMeta";

export type FarmTransitionKind =
  | "harvest_burst"
  | "crate_harvest"
  | "sprout_plant"
  | "alert_pop"
  | "guest_courier"
  | "pr_courier"
  | "wilt_puff"
  | "wake_ripple"
  | "watermill_surge";

export type FarmTransitionTone = "gold" | "coral" | "info" | "success" | "error" | "dew" | "water";

export interface FarmTransitionEffect {
  readonly id: string;
  readonly kind: FarmTransitionKind;
  readonly tone: FarmTransitionTone;
  readonly fromU?: number;
  readonly fromV?: number;
  readonly toU: number;
  readonly toV: number;
  readonly startedAtMs: number;
  readonly durationMs: number;
}

const POST_OFFICE = FARM_BUILDINGS.find((building) => building.id === "post-office") ?? {
  u: 428,
  v: 112,
};
const TOOL_SHED_BARN = FARM_BUILDINGS.find((building) => building.id === "tool-shed") ?? {
  u: 516,
  v: 158,
};
const WATERMILL_SPILLWAY = { u: 274, v: 62 } as const;

const DURATION_MS: Record<FarmTransitionKind, number> = {
  harvest_burst: 1500,
  crate_harvest: 1350,
  sprout_plant: 950,
  alert_pop: 1100,
  guest_courier: 1250,
  pr_courier: 1250,
  wilt_puff: 1000,
  wake_ripple: 1200,
  watermill_surge: 1500,
};

/**
 * Pure edge detector comparing consecutive manor projections into one-shot VFX events.
 * Suppresses first-frame replay, mode/zoom switches, hidden tabs, and bulk reconnect floods.
 */
export function detectFarmTransitions(
  previous: FarmManorProjection | null,
  next: FarmManorProjection,
  options: {
    readonly nowMs: number;
    readonly visible?: boolean;
    readonly maxBatchPlotTransitions?: number;
  },
): ReadonlyArray<FarmTransitionEffect> {
  if (previous === null || options.visible === false) return [];
  if (previous.resolvedMode !== next.resolvedMode) return [];
  if (previous.zoomedProject?.id !== next.zoomedProject?.id) return [];

  const maxBatch = options.maxBatchPlotTransitions ?? 5;
  const prevByKey = new Map<string, Exclude<FarmPlotItem, { readonly kind: "empty" }>>();
  for (const plot of previous.plots) {
    if (plot.kind !== "empty") prevByKey.set(plot.key, plot);
  }
  const nextKeys = new Set<string>();
  for (const plot of next.plots) {
    if (plot.kind !== "empty") nextKeys.add(plot.key);
  }

  const plotEffects: FarmTransitionEffect[] = [];
  let transitionedPlots = 0;

  // Emit crate_harvest when settled threads leave the courtyard (showSettled: false).
  if (next.telemetry.settledCount > previous.telemetry.settledCount) {
    for (const prev of prevByKey.values()) {
      if (prev.kind !== "thread" || prev.stage === "settled") continue;
      if (nextKeys.has(prev.key)) continue;
      transitionedPlots += 1;
      plotEffects.push({
        id: `crate:${prev.key}:${options.nowMs}`,
        kind: "crate_harvest",
        tone: "gold",
        fromU: prev.anchor.u,
        fromV: prev.anchor.v,
        toU: TOOL_SHED_BARN.u,
        toV: TOOL_SHED_BARN.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.crate_harvest,
      });
    }
  }

  for (const plot of next.plots) {
    if (plot.kind === "empty") continue;
    const prev = prevByKey.get(plot.key);

    // Newly surfaced woke plot triggers a wake ripple; newly planted thread triggers a sprout pop.
    if (!prev) {
      if (plot.stage === "woke") {
        transitionedPlots += 1;
        plotEffects.push({
          id: `wake:${plot.key}:${options.nowMs}`,
          kind: "wake_ripple",
          tone: "dew",
          toU: plot.anchor.u,
          toV: plot.anchor.v,
          startedAtMs: options.nowMs,
          durationMs: DURATION_MS.wake_ripple,
        });
      } else if (plot.kind === "thread" && plot.stage !== "settled" && plot.stage !== "snoozed") {
        transitionedPlots += 1;
        plotEffects.push({
          id: `plant:${plot.key}:${options.nowMs}`,
          kind: "sprout_plant",
          tone: "success",
          toU: plot.anchor.u,
          toV: plot.anchor.v,
          startedAtMs: options.nowMs,
          durationMs: DURATION_MS.sprout_plant,
        });
      }
      continue;
    }

    const stageChanged = prev.stage !== plot.stage;
    const guestIncreased = plot.pendingGuestMessageCount > prev.pendingGuestMessageCount;
    const prHealthChanged = prev.prHealth !== plot.prHealth;
    if (!stageChanged && !guestIncreased && !prHealthChanged) continue;

    transitionedPlots += 1;

    if (stageChanged && prev.stage !== "settled" && plot.stage === "settled") {
      plotEffects.push({
        id: `crate:${plot.key}:${options.nowMs}`,
        kind: "crate_harvest",
        tone: "gold",
        fromU: plot.anchor.u,
        fromV: plot.anchor.v,
        toU: TOOL_SHED_BARN.u,
        toV: TOOL_SHED_BARN.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.crate_harvest,
      });
    } else if (stageChanged && isPlotActiveWorkStage(prev.stage) && plot.stage === "ripe_unseen") {
      plotEffects.push({
        id: `harvest:${plot.key}:${options.nowMs}`,
        kind: "harvest_burst",
        tone: "gold",
        toU: plot.anchor.u,
        toV: plot.anchor.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.harvest_burst,
      });
    } else if (guestIncreased || (stageChanged && plot.stage === "request")) {
      plotEffects.push({
        id: `guest:${plot.key}:${options.nowMs}`,
        kind: "guest_courier",
        tone: "gold",
        fromU: POST_OFFICE.u,
        fromV: POST_OFFICE.v,
        toU: plot.anchor.u,
        toV: plot.anchor.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.guest_courier,
      });
    } else if (
      stageChanged &&
      !isPlotBlockingInterruptStage(prev.stage) &&
      (plot.stage === "approval" || plot.stage === "action" || plot.stage === "input")
    ) {
      plotEffects.push({
        id: `alert:${plot.key}:${options.nowMs}`,
        kind: "alert_pop",
        tone: plot.stage === "input" ? "info" : "coral",
        toU: plot.anchor.u,
        toV: plot.anchor.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.alert_pop,
      });
    } else if (stageChanged && prev.stage !== "failed" && plot.stage === "failed") {
      plotEffects.push({
        id: `wilt:${plot.key}:${options.nowMs}`,
        kind: "wilt_puff",
        tone: "error",
        toU: plot.anchor.u,
        toV: plot.anchor.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.wilt_puff,
      });
    } else if (stageChanged && prev.stage === "snoozed" && plot.stage === "woke") {
      plotEffects.push({
        id: `wake:${plot.key}:${options.nowMs}`,
        kind: "wake_ripple",
        tone: "dew",
        toU: plot.anchor.u,
        toV: plot.anchor.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.wake_ripple,
      });
    } else if (
      (prev.stage === "waiting" && prev.isWatchingPr && stageChanged) ||
      (prHealthChanged && (plot.prHealth === "approved" || plot.prHealth === "failing"))
    ) {
      plotEffects.push({
        id: `pr:${plot.key}:${options.nowMs}`,
        kind: "pr_courier",
        tone: plot.prHealth === "failing" || plot.stage === "failed" ? "coral" : "success",
        fromU: POST_OFFICE.u,
        fromV: POST_OFFICE.v,
        toU: plot.anchor.u,
        toV: plot.anchor.v,
        startedAtMs: options.nowMs,
        durationMs: DURATION_MS.pr_courier,
      });
    }
  }

  // Suppress bulk bursts caused by reconnect snapshots or filter toggles.
  if (transitionedPlots > maxBatch) return [];

  const effects = [...plotEffects];
  if (next.telemetry.workflowThreadCount > previous.telemetry.workflowThreadCount) {
    effects.push({
      id: `watermill:${options.nowMs}`,
      kind: "watermill_surge",
      tone: "water",
      toU: WATERMILL_SPILLWAY.u,
      toV: WATERMILL_SPILLWAY.v,
      startedAtMs: options.nowMs,
      durationMs: DURATION_MS.watermill_surge,
    });
  }

  return effects;
}
