import type { FarmChimneyTone, FarmLighthouseTone } from "./farmBuildingTelemetry";
import type { FarmTransitionEffect } from "./farmTransitions";

export type FarmVfxEmitterKind =
  | "approval"
  | "action"
  | "input"
  | "request"
  | "plan"
  | "failed"
  | "limited"
  | "preparing"
  | "working"
  | "waiting"
  | "woke"
  | "ripe_unseen";

export interface FarmVfxPlotEmitter {
  readonly u: number;
  readonly v: number;
  readonly kind: FarmVfxEmitterKind;
  readonly phase: number;
  /** Optional 0..6 completed stage count for `preparing` worktree setup progress bar. */
  readonly progressStages?: number | null;
}

/**
 * Pixel-snapped water foam, canal ripples, and 4-tone Pier lighthouse matching nb3 palette.
 * Drawn directly into the 640x360 logical coordinate space before Y-sorted actors.
 */
export function drawFarmWaterVfx(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  options?: {
    readonly lighthouseTone?: FarmLighthouseTone;
    readonly watermillActivity?: number;
  },
): void {
  const activity = Math.max(0, options?.watermillActivity ?? 0);
  const cascadeCount = activity > 0 ? Math.min(14, 9 + activity * 2) : 9;
  const speed = activity > 0 ? Math.min(1.6, 1.05 + activity * 0.14) : 0.9;
  for (let i = 0; i < cascadeCount; i += 1) {
    const t = (timeSec * speed + i / cascadeCount) % 1;
    const spread = ((i * 37) % 11) - 5;
    const px = Math.round(274 - t * 24 + spread);
    const py = Math.round(62 + t * 18 + Math.sin(t * Math.PI) * 2);
    ctx.fillStyle = t < 0.45 ? "rgba(232, 248, 248, 0.85)" : "rgba(180, 228, 228, 0.55)";
    ctx.fillRect(px, py, t < 0.5 ? 2 : 1, 1);
  }

  // Pixel-verified open-water canal highlight shimmer points (≥7px pure teal margin from roof/bridge/pier/boat)
  const ripples: ReadonlyArray<readonly [number, number, number]> = [
    [384, 16, 0.0],
    [366, 15, 1.1],
    [240, 86, 2.0],
    [222, 95, 0.7],
    [204, 99, 1.6],
    [132, 142, 2.5],
    [24, 194, 0.3],
  ];
  for (const [bx, by, offset] of ripples) {
    const wave = Math.sin(timeSec * 2.1 + offset);
    if (wave < -0.2) continue;
    const drift = Math.round(wave * 2);
    const len = wave > 0.45 ? 5 : 3;
    ctx.fillStyle = wave > 0.55 ? "rgba(218, 244, 242, 0.65)" : "rgba(154, 214, 214, 0.42)";
    ctx.fillRect(bx + drift, by - Math.round(drift * 0.5), len, 1);
  }

  // Pier lighthouse lantern driven 1:1 by live fleet health (emerald / amber / coral / slate)
  const tone = options?.lighthouseTone ?? "emerald";
  const freq = tone === "coral" ? 4.8 : tone === "amber" ? 3.4 : tone === "slate" ? 1.2 : 2.4;
  const lanternPulse = 0.55 + 0.35 * Math.sin(timeSec * freq);
  const [outerRgb, coreRgb] =
    tone === "coral"
      ? ["232, 108, 96", "255, 184, 172"]
      : tone === "amber"
        ? ["240, 182, 86", "255, 226, 158"]
        : tone === "slate"
          ? ["128, 148, 170", "184, 202, 220"]
          : ["110, 228, 184", "182, 250, 220"];
  ctx.fillStyle = `rgba(${outerRgb}, ${(0.28 * lanternPulse).toFixed(3)})`;
  ctx.fillRect(104, 118, 7, 7);
  ctx.fillStyle = `rgba(${coreRgb}, ${(0.56 * lanternPulse).toFixed(3)})`;
  ctx.fillRect(106, 120, 3, 3);
}

/** Pixel-locked atmosphere & plot-local particles driven strictly by live T3 states. */
export function drawFarmForegroundVfx(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  emitters: ReadonlyArray<FarmVfxPlotEmitter>,
  activeWorkCount: number,
  chimneyTone: FarmChimneyTone = "normal",
): void {
  // Watermill chimney: calm white smoke when work is running
  if (activeWorkCount > 0) {
    for (let i = 0; i < 4; i += 1) {
      const life = (timeSec * 0.38 + i * 0.25) % 1;
      const sx = Math.round(434 + Math.sin(life * 4.5 + i) * 3 + life * 7);
      const sy = Math.round(32 - life * 18);
      const size = life < 0.35 ? 2 : life < 0.7 ? 3 : 2;
      const alpha = (1 - life) * 0.42;
      ctx.fillStyle = `rgba(226, 232, 236, ${alpha.toFixed(3)})`;
      ctx.fillRect(sx, sy, size, size);
    }
  }

  // Tool Shed chimney: escalates to amber/coral alert smoke on real HostPressure elevated/severe
  if (activeWorkCount > 0 || chimneyTone !== "normal") {
    const puffCount = chimneyTone === "severe" ? 6 : chimneyTone === "elevated" ? 5 : 4;
    const speed = chimneyTone === "severe" ? 0.56 : chimneyTone === "elevated" ? 0.46 : 0.38;
    const rgb =
      chimneyTone === "severe"
        ? "236, 118, 92"
        : chimneyTone === "elevated"
          ? "240, 186, 94"
          : "226, 232, 236";
    const baseAlpha = chimneyTone === "severe" ? 0.68 : chimneyTone === "elevated" ? 0.56 : 0.42;
    for (let i = 0; i < puffCount; i += 1) {
      const life = (timeSec * speed + i / puffCount + 0.14) % 1;
      const sx = Math.round(534 + Math.sin(life * 4.5 + i) * 3 + life * 7);
      const sy = Math.round(118 - life * (chimneyTone === "severe" ? 22 : 18));
      const size = life < 0.35 ? 2 : life < 0.7 ? 3 : 2;
      ctx.fillStyle = `rgba(${rgb}, ${((1 - life) * baseAlpha).toFixed(3)})`;
      ctx.fillRect(sx, sy, size, size);
    }
  }

  // Plot-local natural feedback particles — calm states (ready/sprout/snoozed/settled) emit nothing
  for (const emitter of emitters) {
    const ux = Math.round(emitter.u);
    const uy = Math.round(emitter.v);

    switch (emitter.kind) {
      case "working": {
        // Crisp irrigation mist droplets around actively running beds
        for (let i = 0; i < 2; i += 1) {
          const t = (timeSec * 1.15 + emitter.phase + i * 0.5) % 1;
          const dx = Math.round(Math.cos(emitter.phase * 6 + i * 3.1) * (4 + t * 4));
          const dy = Math.round(-6 - Math.sin(t * Math.PI) * 7);
          ctx.fillStyle = `rgba(148, 224, 236, ${((1 - t) * 0.78).toFixed(3)})`;
          ctx.fillRect(ux + dx, uy + dy, 1, 2);
        }
        break;
      }
      case "preparing": {
        // Crisp 6-segment pixel worktree setup progress bar + subtle soil flecks
        const barW = 20;
        const bx = ux - Math.floor(barW / 2);
        const by = uy + 7;
        ctx.fillStyle = "#241d22";
        ctx.fillRect(bx, by, barW, 4);
        const filled =
          emitter.progressStages != null
            ? Math.max(1, Math.min(6, emitter.progressStages))
            : (Math.floor(timeSec * 2.2 + emitter.phase * 6) % 6) + 1;
        for (let seg = 0; seg < 6; seg += 1) {
          ctx.fillStyle = seg < filled ? "#76c8d8" : "#443d3a";
          ctx.fillRect(bx + 1 + seg * 3, by + 1, 2, 2);
        }
        const t = (timeSec * 1.4 + emitter.phase) % 1;
        const dx = Math.round(Math.sin(t * Math.PI * 2 + emitter.phase * 5) * 6);
        const dy = Math.round(-4 - Math.sin(t * Math.PI) * 5);
        ctx.fillStyle = `rgba(182, 146, 108, ${((1 - t) * 0.72).toFixed(3)})`;
        ctx.fillRect(ux + dx, uy + dy, 2, 1);
        break;
      }
      case "waiting": {
        // Single slow-breathing pale cyan dewdrop (waiting on PR checks or background work)
        const pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 1.8 + emitter.phase * 6));
        ctx.fillStyle = `rgba(154, 218, 228, ${pulse.toFixed(3)})`;
        ctx.fillRect(ux - 1, uy - 17, 2, 2);
        break;
      }
      case "ripe_unseen": {
        // Exclusive golden harvest pollen glints for freshly completed, unvisited work
        for (let i = 0; i < 2; i += 1) {
          const t = (timeSec * 0.68 + emitter.phase + i * 0.47) % 1;
          const dx = Math.round(Math.sin(t * Math.PI * 2 + emitter.phase * 4 + i * 2.3) * 7);
          const dy = Math.round(-7 - t * 11);
          const alpha = Math.sin(t * Math.PI) * 0.88;
          ctx.fillStyle = `rgba(246, 218, 122, ${alpha.toFixed(3)})`;
          ctx.fillRect(ux + dx, uy + dy, 2, 2);
        }
        break;
      }
      case "woke": {
        // Cool morning-dew sparkles showing a snoozed plot just woke up
        const t = (timeSec * 0.8 + emitter.phase) % 1;
        const dx = Math.round(Math.cos(t * Math.PI * 2 + emitter.phase * 5) * 6);
        const dy = Math.round(-6 - t * 10);
        const alpha = Math.sin(t * Math.PI) * 0.85;
        ctx.fillStyle = `rgba(232, 246, 255, ${alpha.toFixed(3)})`;
        ctx.fillRect(ux + dx, uy + dy, 2, 2);
        break;
      }
      case "approval":
      case "action": {
        const pulse = 0.45 + 0.55 * Math.sin(timeSec * 4.2 + emitter.phase * 6);
        ctx.fillStyle = `rgba(236, 120, 96, ${(0.62 * pulse).toFixed(3)})`;
        ctx.fillRect(ux - 1, uy - 23, 2, 2);
        break;
      }
      case "input": {
        const pulse = 0.45 + 0.55 * Math.sin(timeSec * 3.8 + emitter.phase * 6);
        ctx.fillStyle = `rgba(118, 200, 232, ${(0.62 * pulse).toFixed(3)})`;
        ctx.fillRect(ux - 1, uy - 23, 2, 2);
        break;
      }
      case "request": {
        const pulse = 0.45 + 0.55 * Math.sin(timeSec * 3.6 + emitter.phase * 6);
        ctx.fillStyle = `rgba(242, 190, 94, ${(0.65 * pulse).toFixed(3)})`;
        ctx.fillRect(ux - 1, uy - 23, 2, 2);
        break;
      }
      case "plan": {
        const pulse = 0.4 + 0.45 * Math.sin(timeSec * 2.2 + emitter.phase * 6);
        ctx.fillStyle = `rgba(124, 212, 168, ${(0.58 * pulse).toFixed(3)})`;
        ctx.fillRect(ux - 1, uy - 21, 2, 2);
        break;
      }
      case "limited": {
        const pulse = 0.35 + 0.45 * Math.sin(timeSec * 1.5 + emitter.phase * 6);
        ctx.fillStyle = `rgba(234, 178, 76, ${(0.6 * pulse).toFixed(3)})`;
        ctx.fillRect(ux - 1, uy - 21, 2, 2);
        break;
      }
      case "failed": {
        const t = (timeSec * 0.45 + emitter.phase) % 1;
        const dy = Math.round(-6 - t * 6);
        const alpha = Math.sin(t * Math.PI) * 0.45;
        ctx.fillStyle = `rgba(176, 92, 78, ${alpha.toFixed(3)})`;
        ctx.fillRect(ux + (emitter.phase > 0.5 ? 2 : -2), uy + dy, 2, 1);
        break;
      }
    }
  }

  // Calm drifting courtyard breeze leaves (3 subtle olive petals)
  for (let i = 0; i < 3; i += 1) {
    const t = (timeSec * 0.065 + i * 0.33) % 1;
    const lx = Math.round(80 + t * 470);
    const ly = Math.round(90 + i * 74 + Math.sin(timeSec * 1.4 + i * 2.1) * 14 + t * 42);
    ctx.fillStyle = "rgba(176, 188, 120, 0.55)";
    ctx.fillRect(lx, ly, 2, 1);
  }
}

/** Pixel-snapped one-shot transition effects (harvest burst, couriers, alerts, wake ripples). */
export function drawFarmTransitionVfx(
  ctx: CanvasRenderingContext2D,
  nowMs: number,
  transitions: ReadonlyArray<FarmTransitionEffect>,
): void {
  for (const fx of transitions) {
    const age = nowMs - fx.startedAtMs;
    if (age < 0 || age > fx.durationMs) continue;
    const t = age / fx.durationMs;
    const inv = 1 - t;
    const ux = Math.round(fx.toU);
    const uy = Math.round(fx.toV);

    switch (fx.kind) {
      case "harvest_burst": {
        for (let i = 0; i < 12; i += 1) {
          const angle = (i / 12) * Math.PI * 2 + 0.25;
          const speed = 10 + (i % 3) * 5;
          const dx = Math.round(Math.cos(angle) * speed * t);
          const dy = Math.round(Math.sin(angle) * speed * 0.5 * t - Math.sin(t * Math.PI) * 14);
          ctx.fillStyle =
            i % 3 === 0
              ? `rgba(255, 246, 206, ${(inv * 0.95).toFixed(3)})`
              : `rgba(246, 210, 96, ${(inv * 0.92).toFixed(3)})`;
          ctx.fillRect(ux + dx, uy - 6 + dy, t < 0.65 ? 2 : 1, t < 0.65 ? 2 : 1);
        }
        break;
      }
      case "crate_harvest": {
        // Golden harvest pop at the settled bed followed by a crisp pixel parcel arcing to the barn.
        const sx = Math.round(fx.fromU ?? ux);
        const sy = Math.round(fx.fromV ?? uy);
        if (t < 0.42) {
          const popT = t / 0.42;
          const popInv = 1 - popT;
          for (let i = 0; i < 8; i += 1) {
            const angle = (i / 8) * Math.PI * 2 + 0.35;
            const dist = 6 + popT * 11;
            const dx = Math.round(Math.cos(angle) * dist);
            const dy = Math.round(Math.sin(angle) * dist * 0.5 - Math.sin(popT * Math.PI) * 9);
            ctx.fillStyle =
              i % 2 === 0
                ? `rgba(255, 244, 196, ${(popInv * 0.95).toFixed(3)})`
                : `rgba(244, 198, 84, ${(popInv * 0.9).toFixed(3)})`;
            ctx.fillRect(sx + dx, sy - 5 + dy, 2, 2);
          }
        }
        const flyT = Math.min(1, Math.max(0, (t - 0.1) / 0.72));
        if (t >= 0.1 && t < 0.84) {
          const ease = 1 - (1 - flyT) * (1 - flyT);
          const cx = Math.round(sx + (ux - sx) * ease);
          const cy = Math.round(
            sy - 5 + (uy - 12 - (sy - 5)) * ease - Math.sin(flyT * Math.PI) * 28,
          );
          // Warm trailing sparkles
          for (let trail = 2; trail >= 1; trail -= 1) {
            const tt = Math.max(0, ease - trail * 0.07);
            const tx = Math.round(sx + (ux - sx) * tt);
            const ty = Math.round(sy - 5 + (uy - 12 - (sy - 5)) * tt - Math.sin(tt * Math.PI) * 28);
            ctx.fillStyle = `rgba(246, 212, 108, ${(0.55 / trail).toFixed(3)})`;
            ctx.fillRect(tx, ty, 2, 2);
          }
          // Crisp 4x4 pixel crate parcel with 1px ink border
          ctx.fillStyle = "#241d22";
          ctx.fillRect(cx - 2, cy - 2, 5, 5);
          ctx.fillStyle = "#e8b454";
          ctx.fillRect(cx - 1, cy - 1, 3, 3);
          ctx.fillStyle = "#fff2c2";
          ctx.fillRect(cx - 1, cy - 1, 2, 1);
        } else if (t >= 0.84) {
          const arrivalInv = (1 - t) / 0.16;
          ctx.fillStyle = `rgba(255, 236, 168, ${(arrivalInv * 0.92).toFixed(3)})`;
          ctx.fillRect(ux - 4, uy - 12, 9, 1);
          ctx.fillRect(ux, uy - 16, 1, 9);
        }
        break;
      }
      case "sprout_plant": {
        // Fresh tilled-soil specks + spring-green leaf gleam rising from newly planted bed.
        for (let i = 0; i < 6; i += 1) {
          const angle = (i / 6) * Math.PI * 2 + 0.5;
          const dist = 4 + t * 9;
          const dx = Math.round(Math.cos(angle) * dist);
          const dy = Math.round(Math.sin(angle) * dist * 0.45 - Math.sin(t * Math.PI) * 5);
          ctx.fillStyle =
            i % 2 === 0
              ? `rgba(138, 212, 118, ${(inv * 0.9).toFixed(3)})`
              : `rgba(176, 136, 98, ${(inv * 0.78).toFixed(3)})`;
          ctx.fillRect(ux + dx, uy - 3 + dy, 2, 1);
        }
        const lift = Math.round(t * 9);
        ctx.fillStyle = `rgba(156, 232, 134, ${(inv * 0.9).toFixed(3)})`;
        ctx.fillRect(ux - 2, uy - 8 - lift, 5, 1);
        ctx.fillRect(ux, uy - 10 - lift, 1, 5);
        break;
      }
      case "alert_pop":
      case "wake_ripple": {
        const halfW = 14 + t * 14;
        const halfH = halfW * 0.5;
        const color =
          fx.tone === "info"
            ? `rgba(118, 200, 232, ${(inv * 0.88).toFixed(3)})`
            : fx.tone === "dew"
              ? `rgba(220, 244, 255, ${(inv * 0.9).toFixed(3)})`
              : `rgba(236, 120, 96, ${(inv * 0.9).toFixed(3)})`;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ux, Math.round(uy - halfH));
        ctx.lineTo(Math.round(ux + halfW), uy);
        ctx.lineTo(ux, Math.round(uy + halfH));
        ctx.lineTo(Math.round(ux - halfW), uy);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
        break;
      }
      case "guest_courier":
      case "pr_courier": {
        const sx = fx.fromU ?? ux;
        const sy = fx.fromV ?? uy;
        const flyT = Math.min(1, t / 0.78);
        const cx = sx + (fx.toU - sx) * flyT;
        const cy = sy + (fx.toV - sy) * flyT - Math.sin(flyT * Math.PI) * 26;
        const rgb =
          fx.tone === "success"
            ? "116, 214, 152"
            : fx.tone === "coral"
              ? "236, 120, 96"
              : "246, 204, 104";
        if (t < 0.8) {
          for (let trail = 2; trail >= 0; trail -= 1) {
            const tt = Math.max(0, flyT - trail * 0.06);
            const tx = Math.round(sx + (fx.toU - sx) * tt);
            const ty = Math.round(sy + (fx.toV - sy) * tt - Math.sin(tt * Math.PI) * 26);
            ctx.fillStyle = `rgba(${rgb}, ${(trail === 0 ? 0.95 : 0.45 / trail).toFixed(3)})`;
            ctx.fillRect(tx - 1, ty - 1, trail === 0 ? 3 : 2, trail === 0 ? 3 : 2);
          }
        } else {
          const arrivalInv = (1 - t) / 0.22;
          ctx.fillStyle = `rgba(${rgb}, ${(arrivalInv * 0.9).toFixed(3)})`;
          ctx.fillRect(Math.round(cx) - 3, Math.round(cy), 7, 1);
          ctx.fillRect(Math.round(cx), Math.round(cy) - 3, 1, 7);
        }
        break;
      }
      case "wilt_puff": {
        for (let i = 0; i < 5; i += 1) {
          const dx = Math.round((i - 2) * (2 + t * 3));
          const dy = Math.round(-4 - t * 10 - (i % 2) * 2);
          ctx.fillStyle = `rgba(168, 92, 76, ${(inv * 0.72).toFixed(3)})`;
          ctx.fillRect(ux + dx, uy + dy, 2, 1);
        }
        break;
      }
      case "watermill_surge": {
        for (let i = 0; i < 14; i += 1) {
          const dropT = (t * 1.4 + i / 14) % 1;
          const spread = ((i * 29) % 13) - 6;
          const px = Math.round(ux - dropT * 26 + spread);
          const py = Math.round(uy + dropT * 20);
          ctx.fillStyle = `rgba(236, 252, 252, ${(inv * 0.92).toFixed(3)})`;
          ctx.fillRect(px, py, 2, 1);
        }
        break;
      }
    }
  }
}
