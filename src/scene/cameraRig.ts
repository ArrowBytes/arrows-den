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
  private appliedCover = '';
  aspect = 1.6;
  /** Share of the screen height hidden by controls at the bottom; the view is centred above it. */
  covered = 0;
  /** Share of the width taken by the shot console; the overhead view is fitted beside it. */
  side = 0;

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

  update(mode: CameraMode, c: CameraContext, dt: number): boolean {
    const portrait = this.aspect < 1;
    const z = this.zoom[mode];
    this.wantUp.set(0, 1, 0);
    let fov = portrait ? 62 : 46;
    const dir = c.aim + this.look;
    const cx = Math.cos(dir);
    const cy = Math.sin(dir);
    const { cue } = c;
    const view = c.running && (mode === 'cue' || mode === 'standing') ? 'watch' : mode;
    switch (view) {
      case 'cue': {
        // Chin over the cue: about 30 cm above the cloth, half a metre behind the ball.
        const d = 0.62 * z;
        toScene(cue.x - cx * d, cue.y - cy * d, 0.2 + 0.13 * z + this.lookUp * 0.6, this.wantPos);
        toScene(cue.x + cx * 0.75, cue.y + cy * 0.75, 0.0 - this.lookUp * 0.1, this.wantTarget);
        break;
      }
      case 'standing': {
        const d = 1.25 * z;
        toScene(cue.x - cx * d, cue.y - cy * d, 0.72 * z + 0.12 + this.lookUp * 0.5, this.wantPos);
        toScene(cue.x + cx * 0.7, cue.y + cy * 0.7, 0, this.wantTarget);
        break;
      }
      case 'watch': {
        // Straighten up behind the shot far enough to see where everything goes.
        const px = cue.x - Math.cos(c.aim) * 1.15;
        const py = cue.y - Math.sin(c.aim) * 1.15;
        toScene(px, py, 0.88, this.wantPos);
        toScene(
          cue.x * 0.35 + Math.cos(c.aim) * 0.35,
          cue.y * 0.35 + Math.sin(c.aim) * 0.25,
          0,
          this.wantTarget,
        );
        break;
      }
      case 'orbit': {
        const d = (portrait ? 3.1 : 2.35) * z;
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
        // Long side across the screen in landscape, up the screen in portrait.
        const h = portrait
          ? Math.max(L / 2 / half / (1 - this.covered - 0.06), W / 2 / (half * this.aspect))
          : Math.max(W / 2 / half, L / 2 / (half * this.aspect * (1 - this.side)));
        this.wantPos.set(0, h * (this.side ? 1.04 : 1.12) * z, 0);
        this.wantTarget.set(0, 0, 0);
        if (portrait) this.wantUp.set(1, 0, 0);
        else this.wantUp.set(0, 0, -1);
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
    const k = c.instant || !this.started ? 1 : 1 - Math.exp(-dt * 5.5);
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
    const side = mode === 'top' && !portrait ? this.side : 0;
    const cover = `${this.covered}|${side}`;
    cam.position.copy(this.pos);
    cam.up.copy(this.up);
    cam.lookAt(this.target);
    if (cam.fov !== this.fov || cam.aspect !== this.aspect || cover !== this.appliedCover) {
      this.appliedCover = cover;
      if (this.covered > 0 || side > 0)
        cam.setViewOffset(
          1000 * this.aspect,
          1000,
          side * 500 * this.aspect,
          this.covered * 500,
          1000 * this.aspect,
          1000,
        );
      else cam.clearViewOffset();
      cam.fov = this.fov;
      cam.aspect = this.aspect;
      cam.updateProjectionMatrix();
    }
    return before >= 1e-4;
  }
}
