import * as THREE from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { S } from '../physics/ball';
import {
  poseAt,
  simulate,
  type BallPos,
  type PhysicsParams,
  type Pose,
  type Segment,
  type Shot,
  type Table,
} from '../physics';
import { naturalAngle, type Preview } from '../coach/preview';
import type { Aids } from '../state/settings';

/** Okabe-Ito colours: distinguishable with every common colour-vision deficiency. Dashes differ as well. */
export const GUIDE = {
  aim: { color: '#f6efe0', width: 2, dash: null },
  object: { color: '#f0a30a', width: 3.4, dash: null },
  other: { color: '#f0a30a', width: 1.6, dash: [0.012, 0.012] },
  cue: { color: '#56b4e9', width: 3, dash: [0.045, 0.02] },
  tangent: { color: '#e59ac5', width: 2.4, dash: [0.008, 0.014] },
  thirty: { color: '#3fd0a0', width: 2.4, dash: [0.03, 0.012] },
  ideal: { color: '#ffe28a', width: 3.2, dash: [0.02, 0.01] },
  actual: { color: '#ff8b6b', width: 2.6, dash: [0.006, 0.01] },
  diamond: { color: '#f6efe0', width: 2.2, dash: [0.05, 0.025] },
  zone: { color: '#3fd0a0', width: 3, dash: null },
} as const;
export type GuideKey = keyof typeof GUIDE;

type P3 = [number, number, number];
const LIFT = 0.0022;

/** Sample a recorded path. Straight pieces need two points, curved and airborne ones more. */
export function samplePath(segs: readonly Segment[], p: PhysicsParams, from = 0, to = Infinity): P3[] {
  const out: P3[] = [];
  const pose = {} as Pose;
  for (const s of segs) {
    if (s.s >= S.Pocketed || s.t1 < from) continue;
    if (s.t0 > to) break;
    const a = Math.max(s.t0, from);
    const b = Math.min(s.t1, to);
    if (!Number.isFinite(b)) {
      out.push([s.x, s.y, Math.max(LIFT, s.z - p.R + LIFT)]);
      break;
    }
    const curved = s.s === S.Sliding || s.s === S.Airborne;
    const n = curved ? Math.max(3, Math.min(24, Math.ceil((b - a) * 40))) : 1;
    for (let k = 0; k < n; k++) {
      const q = poseAt(s, a + ((b - a) * k) / n, p, pose);
      out.push([q.x, q.y, Math.max(LIFT, q.z - p.R + LIFT)]);
    }
    const q = poseAt(s, b, p, pose);
    if (b === to) out.push([q.x, q.y, Math.max(LIFT, q.z - p.R + LIFT)]);
  }
  return out;
}

export interface OverlayInput {
  preview: Preview | null;
  cue: BallPos | null;
  shot: Shot;
  balls: readonly BallPos[];
  aids: Aids;
  margin: { left: number; right: number } | null;
  landing: { x: number; y: number; rx: number; ry: number; rot: number } | null;
  ideal: number | null;
  /** Post-shot comparison from the layout the shot started from. */
  reveal: { start: readonly BallPos[]; shot: Shot; ideal: number | null } | null;
  diamonds: { points: [number, number][]; label: string }[];
  arc: boolean;
  /** Targets to stop in or place on: circles or rectangles on the cloth. */
  zones: Zone[];
}
export interface Zone {
  x: number;
  y: number;
  /** Circle radius, or half-width and half-height for a rectangle. */
  r?: number;
  w?: number;
  h?: number;
}

const crowdedShot = (q: Preview): boolean => {
  let n = 0;
  for (const l of q.sim.paths.values()) if (l.length > 1) n++;
  return n > 6;
};

export class Overlay {
  readonly root = new THREE.Group();
  private readonly mats: Record<GuideKey, LineMaterial>;
  private readonly lines: Line2[] = [];
  private used = 0;
  private readonly ghost: THREE.Mesh;
  private readonly ring: THREE.Mesh;
  private readonly dot: THREE.Mesh;
  private readonly end: THREE.Mesh;
  private readonly cone: THREE.Mesh;
  private readonly area: THREE.Mesh;
  private readonly idealGhost: THREE.Mesh;

  constructor(
    private readonly p: PhysicsParams,
    private readonly table: Table,
  ) {
    this.mats = Object.fromEntries(
      Object.entries(GUIDE).map(([k, g]) => [
        k,
        new LineMaterial({
          color: g.color,
          linewidth: g.width,
          dashed: g.dash !== null,
          dashSize: g.dash?.[0] ?? 1,
          gapSize: g.dash?.[1] ?? 0,
          transparent: true,
          opacity: k === 'other' ? 0.55 : 0.92,
          depthWrite: false,
          toneMapped: false,
        }),
      ]),
    ) as Record<GuideKey, LineMaterial>;
    const flat = (color: string, opacity: number): THREE.MeshBasicMaterial =>
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      });
    const ball = (color: string, opacity: number): THREE.Mesh =>
      new THREE.Mesh(
        new THREE.SphereGeometry(p.R, 32, 16),
        new THREE.MeshStandardMaterial({
          color,
          transparent: true,
          opacity,
          roughness: 0.4,
          depthWrite: false,
        }),
      );
    this.ghost = ball('#ffffff', 0.34);
    this.idealGhost = ball(GUIDE.ideal.color, 0.42);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(p.R * 0.94, p.R * 1.04, 40), flat('#f6efe0', 0.85));
    this.dot = new THREE.Mesh(
      new THREE.SphereGeometry(0.0036, 12, 8),
      new THREE.MeshBasicMaterial({ color: '#ff5b3a', toneMapped: false, depthTest: false }),
    );
    this.dot.renderOrder = 5;
    this.end = new THREE.Mesh(new THREE.RingGeometry(p.R * 0.8, p.R, 36), flat(GUIDE.cue.color, 0.9));
    this.cone = new THREE.Mesh(new THREE.BufferGeometry(), flat(GUIDE.object.color, 0.24));
    this.area = new THREE.Mesh(new THREE.CircleGeometry(1, 48), flat(GUIDE.cue.color, 0.2));
    this.root.add(this.ghost, this.idealGhost, this.ring, this.dot, this.end, this.cone, this.area);
    this.clear();
  }

  resize(w: number, h: number): void {
    for (const m of Object.values(this.mats)) m.resolution.set(w, h);
  }

  clear(): void {
    this.used = 0;
    for (const l of this.lines) l.visible = false;
    for (const m of [this.ghost, this.idealGhost, this.ring, this.dot, this.end, this.cone, this.area])
      m.visible = false;
  }

  private line(key: GuideKey, pts: readonly P3[]): void {
    if (pts.length < 2) return;
    let l = this.lines[this.used];
    if (!l) {
      l = new Line2(new LineGeometry(), this.mats[key]);
      l.frustumCulled = false;
      l.renderOrder = 2;
      this.lines.push(l);
      this.root.add(l);
    }
    this.used++;
    l.geometry.dispose();
    l.geometry = new LineGeometry();
    l.geometry.setPositions(pts.flat());
    l.material = this.mats[key];
    l.computeLineDistances();
    l.visible = true;
  }

  private outline(z: Zone): void {
    const pts: P3[] = [];
    if (z.r !== undefined)
      for (let i = 0; i <= 48; i++) {
        const a = (i * Math.PI) / 24;
        pts.push([z.x + z.r * Math.cos(a), z.y + z.r * Math.sin(a), LIFT]);
      }
    else
      for (const [i, j] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
        [-1, -1],
      ] as const)
        pts.push([z.x + i * (z.w ?? 0.1), z.y + j * (z.h ?? 0.1), LIFT]);
    this.line('zone', pts);
  }

  /** Extend a direction from a point to the cushion line. */
  private toRail(x: number, y: number, dir: number, max = 9): P3 {
    const c = Math.cos(dir);
    const s = Math.sin(dir);
    const hx = this.table.halfL - this.table.reach;
    const hy = this.table.halfW - this.table.reach;
    const tx = c > 1e-9 ? (hx - x) / c : c < -1e-9 ? (-hx - x) / c : Infinity;
    const ty = s > 1e-9 ? (hy - y) / s : s < -1e-9 ? (-hy - y) / s : Infinity;
    const d = Math.max(0, Math.min(tx, ty, max));
    return [x + c * d, y + s * d, LIFT];
  }

  update(o: OverlayInput): void {
    this.clear();
    const { preview: q, cue, shot, aids, balls } = o;
    for (const z of o.zones) this.outline(z);
    if (!cue) return;
    if (o.reveal) {
      const { start, shot: played, ideal } = o.reveal;
      if (ideal !== null) this.drawPlayed('ideal', start, { ...played, aim: ideal });
      this.drawPlayed('actual', start, played);
      return;
    }
    if (o.ideal !== null) this.drawPlayed('ideal', balls, { ...shot, aim: o.ideal });
    for (const d of o.diamonds)
      this.line(
        'diamond',
        d.points.map(([x, y]) => [x, y, LIFT * 1.5]),
      );
    if (!q) return;
    const c = q.contact;
    const cuePath = q.sim.paths.get(0) ?? [];

    if (aids.aimLine) {
      // The straight line the cue points along; it stops where the ball first meets something.
      const reach = c ? Math.hypot(c.gx - cue.x, c.gy - cue.y) : 9;
      this.line('aim', [[cue.x, cue.y, LIFT], this.toRail(cue.x, cue.y, shot.aim, reach)]);
    }
    if (aids.ghost && c) {
      this.ghost.visible = this.ring.visible = this.dot.visible = true;
      this.ghost.position.set(c.gx, c.gy, c.gz);
      this.ring.position.set(c.gx, c.gy, LIFT);
      this.dot.position.set((c.gx + c.ox) / 2, (c.gy + c.oy) / 2, (c.gz + this.p.R) / 2);
    }
    if (aids.cuePath || o.arc) {
      const pts = samplePath(
        cuePath,
        this.p,
        0,
        aids.cuePath && !crowdedShot(q) ? Infinity : (c?.t ?? Infinity),
      );
      this.line('cue', pts);
      const last = pts[pts.length - 1];
      if (aids.cuePath && last && !q.cuePocketed && !crowdedShot(q)) {
        this.end.visible = true;
        this.end.position.set(last[0], last[1], LIFT);
      }
    }
    // A break moves everything: drawing it all would bury the aim, and small errors make it meaningless anyway.
    const crowded = crowdedShot(q);
    if (aids.objectPath && c) {
      for (const [id, segs] of q.sim.paths) {
        if (id === 0 || segs.length < 2) continue;
        if (id !== c.ball && crowded) continue;
        this.line(id === c.ball && !crowded ? 'object' : 'other', samplePath(segs, this.p));
      }
    }
    if (c && !c.airborne && Math.abs(c.cut) > 0.03) {
      const side = c.cut > 0 ? -1 : 1;
      if (aids.tangent)
        this.line('tangent', [
          [c.gx, c.gy, LIFT],
          this.toRail(c.gx, c.gy, c.dir + c.cut + (side * Math.PI) / 2, 0.8),
        ]);
      if (aids.thirty)
        this.line('thirty', [
          [c.gx, c.gy, LIFT],
          this.toRail(c.gx, c.gy, c.dir + side * naturalAngle(c.cut), 0.8),
        ]);
    }
    if (aids.margin && o.margin && c && q.pocket !== null)
      this.drawMargin(balls, shot, o.margin, c.ball, q.pocket);
    if (aids.landing && o.landing) {
      this.area.visible = true;
      this.area.position.set(o.landing.x, o.landing.y, LIFT * 0.8);
      this.area.scale.set(Math.max(0.03, o.landing.rx), Math.max(0.03, o.landing.ry), 1);
      this.area.rotation.z = o.landing.rot;
    }
  }

  /** The two extreme object-ball paths that still drop, filled in between. */
  private drawMargin(
    balls: readonly BallPos[],
    shot: Shot,
    m: { left: number; right: number },
    ball: number,
    pocket: number,
  ): void {
    const path = (d: number): P3[] => {
      const r = simulate(balls, { ...shot, aim: shot.aim + d, miscueRoll: undefined }, this.table, this.p, {
        record: true,
        until: (e) => e.type === 'pocket' && e.ball === ball,
      });
      return samplePath(r.paths.get(ball) ?? [], this.p, 0, r.duration);
    };
    const a = path(m.left);
    const b = path(-m.right);
    if (a.length < 2 || b.length < 2) return;
    const q = this.table.pockets[pocket]!;
    const along = (pts: P3[], f: number): P3 => {
      let total = 0;
      const seg = pts.slice(1).map((v, i) => Math.hypot(v[0] - pts[i]![0], v[1] - pts[i]![1]));
      for (const s of seg) total += s;
      let left = f * total;
      for (let i = 0; i < seg.length; i++) {
        if (left <= seg[i]!) {
          const k = seg[i]! ? left / seg[i]! : 0;
          return [
            pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * k,
            pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * k,
            LIFT * 0.6,
          ];
        }
        left -= seg[i]!;
      }
      return pts[pts.length - 1]!;
    };
    const pos: number[] = [];
    const n = 24;
    for (let i = 0; i < n; i++) {
      const [p0, p1, p2, p3] = [
        along(a, i / n),
        along(b, i / n),
        along(a, (i + 1) / n),
        along(b, (i + 1) / n),
      ];
      if (Math.hypot(p2[0] - q.hx, p2[1] - q.hy) < q.hr * 0.6) break;
      pos.push(...p0, ...p1, ...p2, ...p1, ...p3, ...p2);
    }
    this.cone.geometry.dispose();
    this.cone.geometry = new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.Float32BufferAttribute(pos, 3),
    );
    this.cone.visible = pos.length > 0;
  }

  /** Cue ball to contact, the ghost ball, and the object ball's path, for one complete shot. */
  private drawPlayed(key: 'ideal' | 'actual', balls: readonly BallPos[], shot: Shot): void {
    const r = simulate(balls, { ...shot, miscueRoll: undefined }, this.table, this.p, { record: true });
    const hit = r.events.find((e) => e.type === 'ball');
    this.line(key, samplePath(r.paths.get(0) ?? [], this.p, 0, hit?.t ?? r.duration));
    if (hit?.type !== 'ball') return;
    const cueFirst = hit.a === 0;
    if (key === 'ideal') {
      this.idealGhost.visible = true;
      this.idealGhost.position.set(cueFirst ? hit.ax : hit.bx, cueFirst ? hit.ay : hit.by, this.p.R);
    }
    this.line(key, samplePath(r.paths.get(cueFirst ? hit.b : hit.a) ?? [], this.p));
  }

  dispose(): void {
    for (const l of this.lines) l.geometry.dispose();
    for (const m of Object.values(this.mats)) m.dispose();
  }
}
