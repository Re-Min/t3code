export interface FarmVfxPlotEmitter {
  readonly u: number;
  readonly v: number;
  readonly kind: "working" | "ripe" | "attention";
  readonly phase: number;
}

/**
 * Pixel-snapped water foam and canal ripples matching the nb3 turquoise water palette.
 * Drawn directly into the 640x360 logical coordinate space before Y-sorted actors.
 */
export function drawFarmWaterVfx(ctx: CanvasRenderingContext2D, timeSec: number): void {
  // Watermill spillway foam cascade
  const cascadeCount = 9;
  for (let i = 0; i < cascadeCount; i += 1) {
    const t = (timeSec * 0.9 + i / cascadeCount) % 1;
    const spread = ((i * 37) % 11) - 5;
    const px = Math.round(274 - t * 24 + spread);
    const py = Math.round(62 + t * 18 + Math.sin(t * Math.PI) * 2);
    ctx.fillStyle = t < 0.45 ? "rgba(232, 248, 248, 0.85)" : "rgba(180, 228, 228, 0.55)";
    ctx.fillRect(px, py, t < 0.5 ? 2 : 1, 1);
  }

  // Gentle stepped canal highlight shimmer lines along the 2:1 diagonal stream
  const ripples: ReadonlyArray<readonly [number, number, number]> = [
    [392, 16, 0.0],
    [356, 34, 1.1],
    [226, 98, 2.0],
    [164, 128, 0.7],
    [138, 142, 2.5],
    [76, 174, 1.6],
    [42, 192, 0.3],
  ];
  for (const [bx, by, offset] of ripples) {
    const wave = Math.sin(timeSec * 2.1 + offset);
    if (wave < -0.2) continue;
    const drift = Math.round(wave * 2);
    const len = wave > 0.45 ? 5 : 3;
    ctx.fillStyle = wave > 0.55 ? "rgba(218, 244, 242, 0.65)" : "rgba(154, 214, 214, 0.42)";
    ctx.fillRect(bx + drift, by - Math.round(drift * 0.5), len, 1);
  }

  // Pier lantern subtle emerald glow pulse
  const lanternPulse = 0.55 + 0.35 * Math.sin(timeSec * 2.4);
  ctx.fillStyle = `rgba(110, 228, 184, ${(0.22 * lanternPulse).toFixed(3)})`;
  ctx.fillRect(104, 118, 7, 7);
  ctx.fillStyle = `rgba(182, 250, 220, ${(0.45 * lanternPulse).toFixed(3)})`;
  ctx.fillRect(106, 120, 3, 3);
}

/** Pixel-locked atmosphere particles driven by live active/ripe/attention plot states. */
export function drawFarmForegroundVfx(
  ctx: CanvasRenderingContext2D,
  timeSec: number,
  emitters: ReadonlyArray<FarmVfxPlotEmitter>,
  activeWorkCount: number,
): void {
  // Active chimney smoke puffs from the Watermill and Tool Shed when agents are running
  if (activeWorkCount > 0) {
    const chimneys: ReadonlyArray<readonly [number, number]> = [
      [434, 32],
      [534, 118],
    ];
    for (let c = 0; c < chimneys.length; c += 1) {
      const [cx, cy] = chimneys[c]!;
      for (let i = 0; i < 4; i += 1) {
        const life = (timeSec * 0.38 + i * 0.25 + c * 0.14) % 1;
        const sx = Math.round(cx + Math.sin(life * 4.5 + i) * 3 + life * 7);
        const sy = Math.round(cy - life * 18);
        const size = life < 0.35 ? 2 : life < 0.7 ? 3 : 2;
        const alpha = (1 - life) * 0.42;
        ctx.fillStyle = `rgba(226, 232, 236, ${alpha.toFixed(3)})`;
        ctx.fillRect(sx, sy, size, size);
      }
    }
  }

  // Plot-local natural feedback particles
  for (const emitter of emitters) {
    if (emitter.kind === "working") {
      // Crisp irrigation mist droplets around watered active beds
      for (let i = 0; i < 2; i += 1) {
        const t = (timeSec * 1.15 + emitter.phase + i * 0.5) % 1;
        const dx = Math.round(Math.cos(emitter.phase * 6 + i * 3.1) * (4 + t * 4));
        const dy = Math.round(-6 - Math.sin(t * Math.PI) * 7);
        ctx.fillStyle = `rgba(148, 224, 236, ${((1 - t) * 0.78).toFixed(3)})`;
        ctx.fillRect(Math.round(emitter.u) + dx, Math.round(emitter.v) + dy, 1, 2);
      }
    } else if (emitter.kind === "ripe") {
      // Soft golden harvest pollen glints
      const t = (timeSec * 0.7 + emitter.phase) % 1;
      const dx = Math.round(Math.sin(t * Math.PI * 2 + emitter.phase * 4) * 7);
      const dy = Math.round(-8 - t * 11);
      const alpha = Math.sin(t * Math.PI) * 0.85;
      ctx.fillStyle = `rgba(244, 214, 118, ${alpha.toFixed(3)})`;
      ctx.fillRect(Math.round(emitter.u) + dx, Math.round(emitter.v) + dy, 2, 2);
    } else {
      // Subtle pulsing coral beacon pixel ring for plots waiting on user input/approval
      const pulse = 0.45 + 0.55 * Math.sin(timeSec * 4.2 + emitter.phase);
      ctx.fillStyle = `rgba(236, 120, 96, ${(0.55 * pulse).toFixed(3)})`;
      ctx.fillRect(Math.round(emitter.u) - 1, Math.round(emitter.v) - 24, 2, 2);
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
