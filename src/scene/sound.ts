import type { SimEvent } from '../physics';
import { makeRng } from '../physics/rng';
import { useSettings } from '../state/settings';

/** Procedural sound. Every effect is synthesised, scaled by impact speed. Starts only after a user gesture. */
class Sound {
  private ctx: AudioContext | null = null;
  private fx!: GainNode;
  private room!: GainNode;
  private noise!: AudioBuffer;
  private ambient: AudioScheduledSourceNode[] = [];
  private last = 0;

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    const out = ctx.createDynamicsCompressor();
    out.connect(ctx.destination);
    this.fx = ctx.createGain();
    this.room = ctx.createGain();
    this.fx.connect(out);
    this.room.connect(out);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    const rng = makeRng(99);
    for (let i = 0; i < d.length; i++) d[i] = rng() * 2 - 1;
    this.volumes();
  }

  volumes(): void {
    if (!this.ctx) return;
    const { effects, ambience } = useSettings.getState();
    this.fx.gain.setTargetAtTime(effects, this.ctx.currentTime, 0.03);
    this.room.gain.setTargetAtTime(ambience * 0.5, this.ctx.currentTime, 0.3);
    if (ambience > 0 && !this.ambient.length) this.startAmbience();
    if (ambience === 0 && this.ambient.length) {
      for (const n of this.ambient) n.stop();
      this.ambient = [];
    }
  }

  private burst(
    freq: number,
    q: number,
    dur: number,
    gain: number,
    type: BiquadFilterType = 'bandpass',
  ): void {
    const c = this.ctx!;
    const t = c.currentTime;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    s.connect(f).connect(g).connect(this.fx);
    s.start(t, (freq * 0.0137) % 0.5, dur);
  }

  private tone(freq: number, dur: number, gain: number, drop = 1): void {
    const c = this.ctx!;
    const t = c.currentTime;
    const o = c.createOscillator();
    o.frequency.setValueAtTime(freq, t);
    if (drop !== 1) o.frequency.exponentialRampToValueAtTime(freq * drop, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    o.connect(g).connect(this.fx);
    o.start(t);
    o.stop(t + dur);
  }

  strike(speed: number, miscue: boolean): void {
    if (!this.ctx) return;
    const v = Math.min(1, speed / 9);
    if (miscue) {
      this.burst(2600, 3, 0.09, 0.5);
      this.tone(1500, 0.07, 0.15, 0.6);
      return;
    }
    this.burst(900 + 900 * v, 1.4, 0.035 + 0.02 * v, 0.25 + 0.6 * v);
    this.tone(230 + 90 * v, 0.06, 0.18 + 0.3 * v, 0.6);
  }

  event(e: SimEvent): void {
    if (!this.ctx) return;
    const now = performance.now();
    switch (e.type) {
      case 'ball': {
        if (e.speed < 0.02) return;
        // A break fires dozens of contacts at once; a short gate keeps it from clipping.
        if (now - this.last < 6) return;
        this.last = now;
        const v = Math.min(1, e.speed / 6);
        this.tone(2300 + 700 * v, 0.03 + 0.02 * v, 0.06 + 0.34 * v ** 0.8, 0.92);
        this.tone(4700 + 900 * v, 0.018, 0.03 + 0.2 * v);
        this.burst(3800, 0.9, 0.012, 0.08 + 0.4 * v);
        return;
      }
      case 'cushion': {
        const v = Math.min(1, e.speed / 5);
        if (v < 0.01) return;
        this.burst(170 + 160 * v, 0.9, 0.09 + 0.06 * v, 0.2 + 0.7 * v, 'lowpass');
        this.tone(95 + 30 * v, 0.1, 0.1 + 0.3 * v, 0.7);
        return;
      }
      case 'pocket': {
        const v = Math.min(1, e.speed / 4);
        this.tone(120, 0.16, 0.3 + 0.3 * v, 0.55);
        this.burst(420, 0.8, 0.13, 0.25 + 0.4 * v, 'lowpass');
        return;
      }
      case 'land': {
        const v = Math.min(1, e.speed / 2.5);
        this.tone(150, 0.07, 0.15 + 0.5 * v, 0.6);
        this.burst(500, 0.8, 0.05, 0.15 + 0.4 * v, 'lowpass');
        return;
      }
      case 'off':
        this.tone(200, 0.12, 0.4, 0.5);
        this.burst(900, 1, 0.1, 0.3);
        return;
      default:
    }
  }

  /** Low room tone, a slow hum from the lamp and a hint of ice machine. */
  private startAmbience(): void {
    const c = this.ctx!;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 220;
    const g = c.createGain();
    g.gain.value = 0.16;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = c.createGain();
    lg.gain.value = 0.05;
    lfo.connect(lg).connect(g.gain);
    s.connect(f).connect(g).connect(this.room);
    const hum = c.createOscillator();
    hum.frequency.value = 60;
    const hg = c.createGain();
    hg.gain.value = 0.012;
    hum.connect(hg).connect(this.room);
    for (const n of [s, lfo, hum]) n.start();
    this.ambient = [s, lfo, hum];
  }
}

export const sound = new Sound();
useSettings.subscribe(() => sound.volumes());
