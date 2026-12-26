// Lightweight zero-asset 16-bit cozy RPG Web Audio synth (strictly opt-in via SFX toggle)

class ManorSfx {
  private ctx: AudioContext | null = null;
  public enabled = false;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
    endFreq?: number,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  select() {
    this.playTone(520, 0.055, "triangle", 0.07, 0, 660);
  }

  building() {
    this.playTone(392, 0.08, "triangle", 0.07, 0);
    this.playTone(587.3, 0.11, "triangle", 0.07, 0.055);
  }

  approve() {
    this.playTone(440, 0.08, "triangle", 0.08, 0);
    this.playTone(554.37, 0.09, "triangle", 0.08, 0.06);
    this.playTone(659.25, 0.14, "sine", 0.08, 0.12);
  }

  harvest() {
    this.playTone(523.25, 0.07, "square", 0.045, 0);
    this.playTone(659.25, 0.07, "square", 0.045, 0.055);
    this.playTone(783.99, 0.08, "square", 0.045, 0.11);
    this.playTone(1046.5, 0.18, "triangle", 0.08, 0.165);
  }

  plant() {
    this.playTone(220, 0.07, "triangle", 0.08, 0, 140);
    this.playTone(493.88, 0.09, "triangle", 0.07, 0.065, 587.33);
  }

  decline() {
    this.playTone(330, 0.09, "triangle", 0.07, 0, 240);
  }
}

export const manorSfx = new ManorSfx();
