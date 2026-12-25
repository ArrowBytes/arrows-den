import type { SimEvent } from '../physics';
import { makeRng } from '../physics/rng';
import { useSettings } from '../state/settings';
import { loudness, renderHit, renderRoom, TOP, type Hit } from './synth';

const LEVELS = 7;
const TAKES = 3;
const VOICES = 18;

/** Procedural sound. Every effect is synthesised, scaled by impact speed. Starts only after a user gesture. */
class Sound {
  private ctx: AudioContext | null = null;
  private fx!: GainNode;
  private room!: GainNode;
  private noise!: AudioBuffer;
  private ambient: AudioScheduledSourceNode[] = [];
  private readonly takes = new Map<string, AudioBuffer>();

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    // Let the front of each hit through and only hold back pile-ups; the soft clip catches what is left.
    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -9;
    out.ratio.value = 4;
    out.attack.value = 0.004;
    out.release.value = 0.09;
    const clip = ctx.createWaveShaper();
    clip.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(1.25 * (i / 512 - 1)) / 1.02);
    out.connect(clip).connect(ctx.destination);
    this.fx = ctx.createGain();
    this.room = ctx.createGain();
    this.fx.connect(out);
    const walls = ctx.createConvolver();
    walls.normalize = false;
    const ir = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 0.55), ctx.sampleRate);
    ir.copyToChannel(renderRoom(ctx.sampleRate, 5), 0);
    ir.copyToChannel(renderRoom(ctx.sampleRate, 6), 1);
    walls.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    this.fx.connect(walls).connect(wet).connect(out);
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

  /** A ready-made take near this speed; rendered once, then reused. */
  private take(hit: Hit, speed: number): AudioBuffer {
    const c = this.ctx!;
    const level = Math.max(1, Math.round(Math.min(1, speed / TOP[hit]) ** 0.5 * LEVELS));
    const n = Math.floor(Math.random() * TAKES);
    const key = `${hit}${level}/${n}`;
    let b = this.takes.get(key);
    if (!b) {
      const d = renderHit(hit, TOP[hit] * (level / LEVELS) ** 2, c.sampleRate, 1 + level * 17 + n * 101);
      b = c.createBuffer(1, d.length, c.sampleRate);
      b.copyToChannel(d, 0);
      this.takes.set(key, b);
    }
    return b;
  }

  private play(hit: Hit, speed: number, delay = 0, level = 1): void {
    const c = this.ctx;
    if (!c || c.state === 'closed') return;
    const s = c.createBufferSource();
    s.buffer = this.take(hit, speed);
    s.playbackRate.value = 0.98 + Math.random() * 0.04;
    const g = c.createGain();
    g.gain.value = loudness(hit, speed) * level;
    s.connect(g).connect(this.fx);
    s.start(c.currentTime + delay);
  }

  strike(speed: number, miscue: boolean): void {
    this.play(miscue ? 'miscue' : 'tip', speed);
  }

  /**
   * Everything that happened in one drawn frame, `t0` being where the frame began. Each hit is placed at its own
   * moment, so a break crackles instead of landing as one click.
   */
  events(list: readonly SimEvent[], t0: number, rate: number): void {
    const hits = list.flatMap((e): { hit: Hit; speed: number; t: number }[] => {
      switch (e.type) {
        case 'ball':
        case 'cushion':
          return e.speed < 0.02 ? [] : [{ hit: e.type, speed: e.speed, t: e.t }];
        case 'pocket':
        case 'land':
          return [{ hit: e.type, speed: e.speed, t: e.t }];
        case 'off':
          return [{ hit: 'floor', speed: 2, t: e.t }];
        default:
          return [];
      }
    });
    hits.sort((a, b) => loudness(b.hit, b.speed) - loudness(a.hit, a.speed));
    const loud = hits.slice(0, VOICES);
    // Many hits in one frame share the headroom.
    const level = Math.max(1, loud.length / 3) ** -0.35;
    for (const h of loud) this.play(h.hit, h.speed, Math.max(0, h.t - t0) / rate, level);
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
