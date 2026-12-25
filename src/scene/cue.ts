import * as THREE from 'three';
import { CUES, type CueKind, type PhysicsParams, type Shot } from '../physics';

/** The cue stick. Built along +x with the tip face at the origin, then placed behind the cue ball. */
export class CueMesh {
  readonly root = new THREE.Group();
  private readonly models = new Map<CueKind, THREE.Group>();

  constructor(
    private readonly p: PhysicsParams,
    shadows: boolean,
  ) {
    for (const kind of ['playing', 'break', 'jump'] as const) {
      const g = this.build(kind, shadows);
      g.visible = false;
      this.models.set(kind, g);
      this.root.add(g);
    }
  }

  private build(kind: CueKind, shadows: boolean): THREE.Group {
    const spec = CUES[kind];
    const g = new THREE.Group();
    const L = spec.length;
    const rAt = (s: number): number => spec.tipRadius + ((spec.buttRadius - spec.tipRadius) * s) / L;
    const part = (from: number, to: number, mat: THREE.Material): void => {
      const geo = new THREE.CylinderGeometry(rAt(from), rAt(to), to - from, 20, 1);
      geo.rotateZ(Math.PI / 2);
      geo.translate(-(from + to) / 2, 0, 0);
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadows;
      g.add(m);
    };
    const lacquer = (color: string, roughness = 0.3): THREE.MeshPhysicalMaterial =>
      new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: 0.7, clearcoatRoughness: 0.15 });
    const tip = new THREE.MeshStandardMaterial({
      color: kind === 'playing' ? '#3f6f8f' : '#5a4636',
      roughness: 0.95,
    });
    const maple = lacquer(kind === 'break' ? '#c9a06a' : '#dcbf8d', 0.42);
    const dark = lacquer(kind === 'jump' ? '#1d2a33' : kind === 'break' ? '#24150f' : '#3a1712');
    const brass = new THREE.MeshStandardMaterial({ color: '#b98d46', metalness: 1, roughness: 0.3 });
    const ivory = lacquer('#efe8d8', 0.25);
    const wrap = new THREE.MeshStandardMaterial({ color: '#17130f', roughness: 0.9 });
    part(0, 0.007, tip);
    part(0.007, 0.03, ivory);
    const joint = L * 0.5;
    part(0.03, joint - 0.012, maple);
    part(joint - 0.012, joint + 0.012, brass);
    part(joint + 0.012, L * 0.66, dark);
    part(L * 0.66, L * 0.87, wrap);
    part(L * 0.87, L * 0.88, brass);
    part(L * 0.88, L, dark);
    return g;
  }

  /** See-through when a steep cue would hide the shot from behind. */
  fade(on: boolean): void {
    if (on === this.faded) return;
    this.faded = on;
    this.root.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (!m) return;
      m.transparent = on;
      m.opacity = on ? 0.22 : 1;
      m.depthWrite = !on;
      m.needsUpdate = true;
    });
  }
  private faded = false;

  /** `pull` is the gap between tip and ball along the cue, metres. */
  place(x: number, y: number, shot: Shot, pull: number): void {
    for (const [k, m] of this.models) m.visible = k === shot.cue;
    const { R } = this.p;
    const c = Math.sqrt(Math.max(0, 1 - shot.a ** 2 - shot.b ** 2));
    const cp = Math.cos(shot.aim);
    const sp = Math.sin(shot.aim);
    const cT = Math.cos(shot.elevation);
    const sT = Math.sin(shot.elevation);
    const back = R * c + pull;
    this.root.position.set(
      x + R * (shot.a * sp + shot.b * sT * cp) - back * cT * cp,
      y + R * (-shot.a * cp + shot.b * sT * sp) - back * cT * sp,
      R + R * shot.b * cT + back * sT,
    );
    // Local +x points along the stroke: yaw by the aim, then pitch down by the elevation.
    this.root.rotation.set(0, shot.elevation, shot.aim, 'ZYX');
  }
}
