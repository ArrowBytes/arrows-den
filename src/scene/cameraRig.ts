import * as THREE from 'three';
import type { Table } from '../physics';
import type { CameraMode } from '../state/session';

export interface CameraContext {
  cue: { x: number; y: number };
  aim: number;
  running: boolean;
  /** Snap instead of gliding: reduced motion, or the player is turning the aim. */
  instant: boolean;
}

/** Physics (x, y, z-up) to scene (x, y-up, -z). */
export const toScene = (x: number, y: number, z: number, out = new THREE.Vector3()): THREE.Vector3 =>
  out.set(x, z, -y);

export interface Inset {
  l: number;
  r: number;
  t: number;
  b: number;
}
/** Where a player can stand: clear of the walls, the bar stools and the people on the banquette. */
const ROOM = { x0: -3.65, x1: 2.7, y0: -2.55, y1: 1.95 };
/** Eye height above the cloth of someone standing: about 1.75 m from the floor. */
const EYE = 0.97;

/** Computes where the camera wants to be for each mode and glides there. */
export class CameraRig {
  readonly camera = new THREE.PerspectiveCamera(46, 1, 0.02, 40);
  /** Player adjustments, kept per mode. */
  private zoom: Record<CameraMode, number> = { cue: 1, standing: 1, orbit: 1, top: 1, follow: 1 };
  private yaw = 0.7;
  private pitch = 0.62;
  private look = 0;
  private lookUp = 0;
  private readonly pos = new THREE.Vector3(-2.6, 1.4, 0);
  private readonly target = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly wantPos = new THREE.Vector3();
  private readonly wantTarget = new THREE.Vector3();
  private readonly wantUp = new THREE.Vector3();
  private fov = 46;
  private started = false;
  private applied = '';
  aspect = 1.6;
  /** Shares of the screen taken by controls along each edge. The table is framed in what is left. */
  readonly inset: Inset = { l: 0, r: 0, t: 0, b: 0 };
  private readonly eased: Inset = { l: 0, r: 0, t: 0, b: 0 };

  constructor(private readonly table: Table) {}

  /** Look around with a right-drag or two fingers. */
  orbit(mode: CameraMode, dx: number, dy: number): void {
    if (mode === 'orbit' || mode === 'follow') {
      this.yaw -= dx * 0.006;
      this.pitch = Math.max(0.08, Math.min(1.5, this.pitch + dy * 0.005));
    } else {
      this.look = Math.max(-1.2, Math.min(1.2, this.look - dx * 0.004));
      this.lookUp = Math.max(-0.2, Math.min(0.9, this.lookUp + dy * 0.004));
    }
  }
  resetLook(): void {
    this.look = this.lookUp = 0;
  }
  zoomBy(mode: CameraMode, f: number): void {
    this.zoom[mode] = Math.max(0.45, Math.min(2.2, this.zoom[mode] * f));
  }

  /**
   * Turn the head until the whole table sits in the middle of the free part of the screen. Returns the tangent of
   * half the field of view that needs, or infinity when part of the table is behind the viewer.
   */
  private frame(x: number, y: number, z: number, w: number, h: number): number {
    const ox = this.table.halfL + this.table.railWidth;
    const oy = this.table.halfW + this.table.railWidth;
    let yaw = Math.atan2(-y, -x);
    let pitch = Math.atan2(-z, Math.hypot(x, y));
    let need = Infinity;
    for (let k = 0; k < 7; k++) {
      const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const px of [-ox, ox])
        for (const py of [-oy, oy]) {
          const dx = px - x;
          const dy = py - y;
          const dz = 0.04 - z;
          const flat = dx * cy + dy * sy;
          const f = flat * cp + dz * sp;
          if (f < 0.12) return Infinity;
          const u = (dx * sy - dy * cy) / f;
          const v = (dz * cp - flat * sp) / f;
          x0 = Math.min(x0, u);
          x1 = Math.max(x1, u);
          y0 = Math.min(y0, v);
          y1 = Math.max(y1, v);
        }
      need = Math.max((x1 - x0) / 2 / (this.aspect * w), (y1 - y0) / 2 / h);
      yaw -= Math.atan((x0 + x1) / 2);
      pitch += Math.atan((y0 + y1) / 2);
    }
    this.gaze = [yaw, pitch];
    return need;
  }
  private gaze: [number, number] = [0, 0];

  /** The table end this player steps toward: -1 foot, 1 head. Kept while aiming near straight across. */
  private end = 1;

  /**
   * Stand behind the shot, far enough back to take in the whole table. Where the wall or a narrow screen makes that
   * impossible, step round toward the end of the table, no further than needed. Returns the field of view.
   */
  private stand(cue: { x: number; y: number }, dir: number, zoom: number, w: number, h: number): number {
    const out = (p: number, d: number, lo: number, hi: number): number =>
      d > 1e-6 ? (p - lo) / d : d < -1e-6 ? (p - hi) / d : Infinity;
    const z = EYE + this.lookUp * 0.5;
    const comfy = Math.tan((45 * Math.PI) / 360);
    const most = Math.tan((72 * Math.PI) / 360);
    if (Math.abs(Math.cos(dir)) > 0.25) this.end = Math.sign(Math.cos(dir));
    const turn = Math.atan2(-Math.sin(dir) * this.end, Math.cos(dir) * this.end);
    /** From straight behind the shot (0) to square at the table's end, on its centre line (1). */
    const at = (step: number, back: number | null): number => {
      const a = dir + turn * step;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      const y = cue.y * (1 - step);
      const far = Math.max(0.5, Math.min(out(cue.x, cx, ROOM.x0, ROOM.x1), out(y, cy, ROOM.y0, ROOM.y1)));
      const d = back === null ? far : 0.9 + (far - 0.9) * back;
      toScene(cue.x - cx * d, y - cy * d, z, this.wantPos);
      return this.frame(cue.x - cx * d, y - cy * d, z, w, h);
    };
    /** Smallest value for which `need` is within `limit`, given that 1 is. */
    const least = (need: (v: number) => number, limit: number): number => {
      let [lo, hi] = [0, 1];
      for (let k = 0; k < 12; k++) {
        const mid = (lo + hi) / 2;
        if (need(mid) > limit) lo = mid;
        else hi = mid;
      }
      return need(hi);
    };
    let t = at(0, null);
    if (t < comfy) t = least((b) => at(0, b), comfy);
    else if (t > most) {
      const square = at(1, null);
      t = square < most ? least((v) => at(v, null), most) : square;
    }
    const [yaw, pitch] = this.gaze;
    const v = toScene(Math.cos(yaw) * Math.cos(pitch), Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch));
    this.wantTarget.copy(this.wantPos).addScaledVector(v, 2);
    return Math.min(125, (Math.atan(Math.min(t, 9) * zoom * 1.03) * 360) / Math.PI);
  }

  update(mode: CameraMode, c: CameraContext, dt: number): boolean {
    const k = c.instant || !this.started ? 1 : 1 - Math.exp(-dt * 5.5);
    // Panels coming and going shift the picture gently, whatever else is happening.
    const slide = this.started && dt > 0 ? 1 - Math.exp(-dt * 7) : 1;
    let sliding = 0;
    const e = this.eased;
    for (const q of ['l', 'r', 't', 'b'] as const) {
      const d = this.inset[q] - e[q];
      e[q] = Math.abs(d) < 2e-4 ? this.inset[q] : e[q] + d * slide;
      sliding += Math.abs(this.inset[q] - e[q]);
    }
    const freeW = Math.max(0.3, 1 - e.l - e.r);
    const freeH = Math.max(0.3, 1 - e.t - e.b);
    const portrait = this.aspect < 1;
    const z = this.zoom[mode];
    this.wantUp.set(0, 1, 0);
    let fov = portrait ? 62 : 46;
    const dir = c.aim + this.look;
    const cx = Math.cos(dir);
    const cy = Math.sin(dir);
    const { cue } = c;
    const full = mode === 'standing' || (mode === 'cue' && c.running);
    switch (full ? 'standing' : mode) {
      case 'standing':
        fov = this.stand(cue, dir, z, freeW, freeH);
        break;
      case 'cue': {
        // Chin over the cue: about 30 cm above the cloth, half a metre behind the ball.
        const d = 0.62 * z;
        toScene(cue.x - cx * d, cue.y - cy * d, 0.2 + 0.13 * z + this.lookUp * 0.6, this.wantPos);
        toScene(cue.x + cx * 0.75, cue.y + cy * 0.75, 0.0 - this.lookUp * 0.1, this.wantTarget);
        break;
      }
      case 'orbit': {
        const d = ((portrait ? 3.1 : 2.35) * z) / Math.max(0.6, Math.min(freeW, freeH + 0.1));
        toScene(
          -Math.cos(this.yaw) * Math.cos(this.pitch) * d,
          -Math.sin(this.yaw) * Math.cos(this.pitch) * d,
          Math.sin(this.pitch) * d + 0.05,
          this.wantPos,
        );
        this.wantTarget.set(0, 0, 0);
        break;
      }
      case 'top': {
        fov = 34;
        const half = Math.tan((fov * Math.PI) / 360);
        const L = this.table.L + 0.42;
        const W = this.table.W + 0.42;
        // Long side along the longer side of the free space.
        const tall = this.aspect * freeW < freeH;
        const [across, up] = tall ? [W, L] : [L, W];
        const h = Math.max(up / 2 / (half * freeH), across / 2 / (half * this.aspect * freeW));
        this.wantPos.set(0, h * 1.03 * z, 0);
        if (tall) this.wantUp.set(1, 0, 0);
        else this.wantUp.set(0, 0, -1);
        this.wantTarget.set(0, 0, 0);
        break;
      }
      case 'follow': {
        const d = 1.1 * z;
        toScene(
          cue.x - Math.cos(this.yaw) * d * Math.cos(this.pitch),
          cue.y - Math.sin(this.yaw) * d * Math.cos(this.pitch),
          0.12 + d * Math.sin(this.pitch),
          this.wantPos,
        );
        toScene(cue.x, cue.y, 0.02, this.wantTarget);
        break;
      }
    }
    if (mode !== 'top') {
      // Stay inside the lounge.
      this.wantPos.x = THREE.MathUtils.clamp(this.wantPos.x, -3.75, 3.4);
      this.wantPos.z = THREE.MathUtils.clamp(this.wantPos.z, -2.6, 2.75);
    }
    this.started = true;
    const before =
      this.pos.distanceTo(this.wantPos) +
      this.target.distanceTo(this.wantTarget) +
      this.up.distanceTo(this.wantUp) +
      Math.abs(this.fov - fov) * 0.02;
    this.pos.lerp(this.wantPos, k);
    this.target.lerp(this.wantTarget, k);
    this.up.lerp(this.wantUp, k).normalize();
    this.fov += (fov - this.fov) * k;
    if (before < 1e-4) {
      this.pos.copy(this.wantPos);
      this.target.copy(this.wantTarget);
    }
    const cam = this.camera;
    cam.position.copy(this.pos);
    cam.up.copy(this.up);
    cam.lookAt(this.target);
    // Down the cue the far wall may run under the header; everywhere else the table keeps clear of it.
    const right = (e.l - e.r) / 2;
    const down = ((mode === 'cue' && !c.running ? 0 : e.t) - e.b) / 2;
    const now = `${right.toFixed(5)}|${down.toFixed(5)}`;
    if (cam.fov !== this.fov || cam.aspect !== this.aspect || now !== this.applied) {
      this.applied = now;
      const w = 1000 * this.aspect;
      if (right || down) cam.setViewOffset(w, 1000, -right * w, -down * 1000, w, 1000);
      else cam.clearViewOffset();
      cam.fov = this.fov;
      cam.aspect = this.aspect;
      cam.updateProjectionMatrix();
    }
    return before >= 1e-4 || sliding > 0;
  }
}
