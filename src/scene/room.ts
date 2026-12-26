import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../physics/rng';
import { NAME } from '../name';
import { animate, seat, type Look, type Seat } from './people';
import { radialTexture, woodTexture } from './textures';

/**
 * The lounge. Nothing in it moves, so its light is worked out once per vertex when it is built and then costs
 * nothing: one draw call per material and no real lights beyond the table's own.
 * Physics coordinates: x along the table, y to the left, z up from the cloth.
 */
const X = 4;
const Y = 3;
const FLOOR = -0.785;
const CEIL = 1.7;
/** Half size of the table's outline, which shades the floor. */
const TABLE = [1.45, 0.82] as const;

type V3 = readonly [number, number, number];
interface Lamp {
  at: V3;
  c: V3;
  k: number;
}
type Wall = 'foot' | 'head' | 'left' | 'right';

const WARM: V3 = [1, 0.62, 0.3];
const wallMatrix = (w: Wall): THREE.Matrix4 => {
  const [a, x, y] = (
    {
      foot: [Math.PI / 2, X, 0],
      head: [-Math.PI / 2, -X, 0],
      left: [Math.PI, 0, Y],
      right: [0, 0, -Y],
    } as const
  )[w];
  return new THREE.Matrix4().makeRotationZ(a).setPosition(x, y, 0);
};
/** Wall-local (u along, v into the room, z up) to world. */
const onWall = (w: Wall, u: number, v: number, z: number): V3 => {
  const p = new THREE.Vector3(u, v, z).applyMatrix4(wallMatrix(w));
  return [p.x, p.y, p.z];
};

const SCONCES: [Wall, number][] = [
  ['left', -2.1],
  ['left', 2.1],
  ['right', -2.5],
  ['right', 1.9],
  ['head', -1.9],
  ['head', 1.9],
];
const LAMPS: Lamp[] = [
  ...SCONCES.map(([w, u]): Lamp => ({ at: onWall(w, u, 0.2, 0.82), c: WARM, k: 0.16 })),
  { at: onWall('foot', 0, 0.55, 0.75), c: [1, 0.55, 0.22], k: 0.3 },
  { at: onWall('foot', -0.9, 0.5, 0.45), c: [1, 0.55, 0.22], k: 0.14 },
  { at: onWall('foot', 0.9, 0.5, 0.45), c: [1, 0.55, 0.22], k: 0.14 },
  { at: onWall('foot', 0, 0.75, 0), c: [1, 0.3, 0.18], k: 0.1 },
];
/** Little pendants over the two lounge tables, and light on the two at the bar. */
const PENDANTS = [-0.85, 0.85].map((u) => onWall('left', u, 0.86, 0.62));
for (const at of PENDANTS) LAMPS.push({ at, c: [1, 0.7, 0.4], k: 0.2 });
LAMPS.push({ at: onWall('foot', 1.5, 1.6, 1), c: [1, 0.68, 0.4], k: 0.24 });

/** The long table lamp: a downward-facing strip, sampled at five points. */
const STRIP = [-0.8, -0.4, 0, 0.4, 0.8];

function lightAt(p: THREE.Vector3, n: THREE.Vector3): [number, number, number] {
  let r = 0.02;
  let g = 0.0135;
  let b = 0.009;
  for (const l of LAMPS) {
    const dx = l.at[0] - p.x;
    const dy = l.at[1] - p.y;
    const dz = l.at[2] - p.z;
    const d2 = dx * dx + dy * dy + dz * dz + 0.015;
    const f = (l.k * Math.max(0, (dx * n.x + dy * n.y + dz * n.z) / Math.sqrt(d2))) / d2;
    r += l.c[0] * f;
    g += l.c[1] * f;
    b += l.c[2] * f;
  }
  for (const sx of STRIP) {
    const dx = sx - p.x;
    const dy = -p.y;
    const dz = 1.34 - p.z;
    if (dz <= 0) continue;
    if (p.z < 0) {
      const t = -p.z / dz;
      if (Math.abs(p.x + dx * t) < TABLE[0] && Math.abs(p.y + dy * t) < TABLE[1]) continue;
    }
    const d2 = dx * dx + dy * dy + dz * dz;
    const d = Math.sqrt(d2);
    const f = (0.42 * (dz / d) * Math.max(0, (dx * n.x + dy * n.y + dz * n.z) / d)) / d2;
    r += f;
    g += f * 0.74;
    b += f * 0.46;
  }
  return [r, g, b];
}

/** Light a finished geometry that is already in world position. */
function bake(geo: THREE.BufferGeometry, color: string, glow = 0): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const out = new Float32Array(pos.count * 3);
  const c = new THREE.Color(color);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const [r, g, b] = lightAt(p.fromBufferAttribute(pos, i), n.fromBufferAttribute(nor, i));
    out[i * 3] = c.r * (r + glow);
    out[i * 3 + 1] = c.g * (g + glow);
    out[i * 3 + 2] = c.b * (b + glow);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

const seg = (l: number): number => Math.max(1, Math.min(48, Math.ceil(l / 0.16)));

/** Collects geometry per material. */
export class Parts {
  readonly wood: THREE.BufferGeometry[] = [];
  readonly plain: THREE.BufferGeometry[] = [];
  private readonly rng = makeRng(31);

  add(
    geo: THREE.BufferGeometry,
    m: THREE.Matrix4,
    color: string,
    kind: 'wood' | 'plain' = 'plain',
    glow = 0,
  ): void {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(m);
    this[kind].push(bake(g, color, glow));
  }
  /** Box centred at (u, v, z) in the wall's frame, grain along its longest side. */
  box(m: THREE.Matrix4, s: V3, at: V3, color: string, kind: 'wood' | 'plain' = 'plain'): void {
    const g = new THREE.BoxGeometry(s[0], s[1], s[2], seg(s[0]), seg(s[1]), seg(s[2]));
    g.translate(at[0], at[1], at[2]);
    if (kind === 'wood') {
      const k = s.indexOf(Math.max(...s));
      const pos = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      const du = this.rng();
      const dv = this.rng();
      for (let i = 0; i < pos.count; i++) {
        const q = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        const along = q[k]!;
        uv.setXY(i, along / 1.3 + du, (q[0]! + q[1]! + q[2]! - along) / 0.42 + dv);
      }
    }
    this.add(g, m, color, kind);
  }
  cyl(
    m: THREE.Matrix4,
    r0: number,
    r1: number,
    h: number,
    at: V3,
    color: string,
    glow = 0,
    sides = 14,
  ): void {
    const g = new THREE.CylinderGeometry(r1, r0, h, sides, 1);
    g.rotateX(Math.PI / 2);
    g.translate(at[0], at[1], at[2] + h / 2);
    this.add(g, m, color, 'plain', glow);
  }
  /** Soft-edged cushion. */
  pad(m: THREE.Matrix4, s: V3, at: V3, color: string): void {
    const g = new THREE.BoxGeometry(s[0], s[1], s[2], 10, 6, 6);
    const pos = g.getAttribute('position');
    const r = 0.035;
    const v = new THREE.Vector3();
    const q = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      q.set(
        THREE.MathUtils.clamp(v.x, -s[0] / 2 + r, s[0] / 2 - r),
        THREE.MathUtils.clamp(v.y, -s[1] / 2 + r, s[1] / 2 - r),
        THREE.MathUtils.clamp(v.z, -s[2] / 2 + r, s[2] / 2 - r),
      );
      v.sub(q);
      if (v.lengthSq() > 0) v.setLength(r);
      v.add(q);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    g.translate(at[0], at[1], at[2]);
    this.add(g, m, color);
  }
}

// ---- drawn surfaces ------------------------------------------------------------------------------

function draw(
  w: number,
  h: number,
  f: (g: CanvasRenderingContext2D, w: number, h: number) => void,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string): void => {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
};
const path = (g: CanvasRenderingContext2D, pts: number[][], c: string, w: number): void => {
  g.strokeStyle = c;
  g.lineWidth = w;
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!)));
  g.stroke();
};

/** Four original prints in the manner of old travel and exhibition posters. */
const PRINTS: ((g: CanvasRenderingContext2D, w: number, h: number) => void)[] = [
  (g, w, h) => {
    // Three rails round a table, seen from above.
    g.fillStyle = '#d9c6a0';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#1f5358';
    g.fillRect(w * 0.18, h * 0.12, w * 0.64, h * 0.76);
    path(
      g,
      [
        [w * 0.32, h * 0.8],
        [w * 0.82, h * 0.44],
        [w * 0.52, h * 0.12],
        [w * 0.18, h * 0.38],
        [w * 0.6, h * 0.72],
      ],
      '#e9dcc0',
      4,
    );
    disc(g, w * 0.32, h * 0.8, 14, '#f3ead6');
    disc(g, w * 0.6, h * 0.72, 14, '#a5382a');
  },
  (g, w, h) => {
    // A ball rising like a moon over a dark horizon.
    g.fillStyle = '#26201d';
    g.fillRect(0, 0, w, h);
    disc(g, w / 2, h * 0.42, w * 0.3, '#d99a3c');
    disc(g, w / 2 - w * 0.06, h * 0.38, w * 0.1, '#efe3c8');
    g.fillStyle = '#6e2a22';
    g.fillRect(0, h * 0.62, w, h * 0.38);
    for (let i = 0; i < 5; i++)
      path(
        g,
        [
          [w * (0.3 - i * 0.03), h * (0.67 + i * 0.06)],
          [w * (0.7 + i * 0.03), h * (0.67 + i * 0.06)],
        ],
        '#d99a3c',
        3,
      );
  },
  (g, w, h) => {
    // Overlapping balls: the fractions of a hit.
    g.fillStyle = '#e2d3b4';
    g.fillRect(0, 0, w, h);
    ['#8a2f25', '#1f5358', '#c58a2e'].forEach((c, i) => {
      g.globalAlpha = 0.92;
      disc(g, w * 0.42, h * (0.22 + i * 0.28), w * 0.17, c);
      g.globalAlpha = 0.6;
      disc(g, w * (0.42 + 0.09 * (i + 1)), h * (0.22 + i * 0.28), w * 0.17, '#2a211b');
    });
    g.globalAlpha = 1;
  },
  (g, w, h) => {
    // A street lamp at night.
    g.fillStyle = '#1b2a33';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#d8a24c';
    g.beginPath();
    g.moveTo(w * 0.5, h * 0.24);
    g.lineTo(w * 0.86, h);
    g.lineTo(w * 0.14, h);
    g.fill();
    g.fillStyle = '#10181d';
    g.fillRect(w * 0.485, h * 0.2, w * 0.03, h * 0.8);
    g.fillRect(w * 0.38, h * 0.17, w * 0.24, h * 0.05);
    disc(g, w * 0.66, h * 0.88, 16, '#f0e6d0');
  },
];

const rug = (): THREE.CanvasTexture =>
  draw(1024, 640, (g, w, h) => {
    g.fillStyle = '#5a2019';
    g.fillRect(0, 0, w, h);
    g.lineWidth = 10;
    g.strokeStyle = '#a57a45';
    g.strokeRect(34, 34, w - 68, h - 68);
    g.lineWidth = 3;
    g.strokeRect(56, 56, w - 112, h - 112);
    g.fillStyle = '#7d3a26';
    for (let x = 90; x < w - 60; x += 46)
      for (let y = 90; y < h - 60; y += 46) {
        g.save();
        g.translate(x, y);
        g.rotate(Math.PI / 4);
        g.fillRect(-7, -7, 14, 14);
        g.restore();
      }
    const rng = makeRng(5);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,210,160'},${rng() * 0.09})`;
      g.fillRect(rng() * w, rng() * h, 1 + rng() * 6, 1.5);
    }
  });

/** Flat panel facing into the room, the right way round for the viewer. */
function panel(w: number, h: number, at: V3, m: THREE.Matrix4): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, seg(w), seg(h));
  g.applyMatrix4(
    new THREE.Matrix4()
      .makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0))
      .setPosition(...at),
  );
  return g.applyMatrix4(m);
}

// ---- furniture -----------------------------------------------------------------------------------

const WALNUT = '#a8693f';
const DARK = '#6d4027';
const BRASS = '#c89a50';
const OXBLOOD = '#7c241c';

function panelling(p: Parts, w: Wall, half: number): void {
  const m = wallMatrix(w);
  const top = 0.42;
  const h = top - FLOOR;
  p.box(m, [half * 2, 0.02, h], [0, 0.01, FLOOR + h / 2], DARK, 'wood');
  p.box(m, [half * 2, 0.045, 0.16], [0, 0.0225, FLOOR + 0.08], WALNUT, 'wood');
  p.box(m, [half * 2, 0.04, 0.09], [0, 0.02, top - 0.09], WALNUT, 'wood');
  p.box(m, [half * 2, 0.07, 0.035], [0, 0.035, top], WALNUT, 'wood');
  const n = Math.round((half * 2) / 0.8);
  const step = (half * 2) / n;
  for (let i = 0; i <= n; i++)
    p.box(m, [0.1, 0.038, h - 0.2], [-half + i * step, 0.019, FLOOR + h / 2], WALNUT, 'wood');
  for (let i = 0; i < n; i++)
    p.box(
      m,
      [step - 0.28, 0.03, h - 0.45],
      [-half + (i + 0.5) * step, 0.015, FLOOR + h / 2 + 0.02],
      '#8a5432',
      'wood',
    );
  // Upper wall and picture rail.
  p.box(m, [half * 2, 0.012, CEIL - top], [0, 0.006, (CEIL + top) / 2], '#5d6a5c');
  p.box(m, [half * 2, 0.05, 0.05], [0, 0.025, CEIL - 0.14], WALNUT, 'wood');
}

function bar(p: Parts): void {
  const m = wallMatrix('foot');
  const W = 3;
  p.box(m, [W, 0.42, 0.92], [0, 0.21, FLOOR + 0.46], DARK, 'wood');
  p.box(m, [W + 0.1, 0.5, 0.05], [0, 0.25, FLOOR + 0.945], WALNUT, 'wood');
  for (let i = 0; i < 5; i++) {
    p.box(m, [0.5, 0.02, 0.7], [-1.2 + i * 0.6, 0.43, FLOOR + 0.46], '#8a5432', 'wood');
    p.cyl(m, 0.012, 0.012, 0.03, [-1.0 + i * 0.6, 0.455, FLOOR + 0.62], BRASS);
  }
  for (const u of [-W / 2 + 0.05, 0, W / 2 - 0.05])
    p.box(m, [0.09, 0.24, 1.18], [u, 0.12, 0.79], WALNUT, 'wood');
  p.box(m, [W + 0.14, 0.3, 0.1], [0, 0.15, 1.42], WALNUT, 'wood');
  const rng = makeRng(12);
  const glass = ['#7d3c12', '#a8661c', '#2f4a2a', '#6b1d14', '#c9a56a', '#3a2a1c', '#8d8f78'];
  for (const z of [0.34, 0.74, 1.1]) {
    p.box(m, [W - 0.1, 0.22, 0.022], [0, 0.12, z - 0.011], WALNUT, 'wood');
    for (let u = -W / 2 + 0.19; u < W / 2 - 0.14; u += 0.085 + rng() * 0.05) {
      if (Math.abs(u) < 0.1) continue;
      const r = 0.027 + rng() * 0.013;
      const h = 0.15 + rng() * 0.06;
      const neck = 0.3 + rng() * 0.12;
      const g = new THREE.LatheGeometry(
        [
          [0, 0],
          [r, 0],
          [r, h * 0.62],
          [r * neck, h * 0.8],
          [r * neck, h * 1.1],
          [0, h * 1.1],
        ].map(([x, y]) => new THREE.Vector2(x, y)),
        9,
      );
      g.rotateX(Math.PI / 2);
      g.translate(u, 0.12 + rng() * 0.03, z);
      p.add(g, m, glass[Math.floor(rng() * glass.length)]!, 'plain', 0.1);
    }
  }
}

function banquette(p: Parts): void {
  const m = wallMatrix('left');
  p.box(m, [3.4, 0.5, 0.28], [0, 0.27, FLOOR + 0.14], DARK, 'wood');
  for (let i = 0; i < 4; i++) {
    const u = -1.275 + i * 0.85;
    p.pad(m, [0.84, 0.54, 0.17], [u, 0.33, FLOOR + 0.37], OXBLOOD);
    p.pad(m, [0.84, 0.15, 0.56], [u, 0.12, FLOOR + 0.72], OXBLOOD);
    for (const a of [-0.24, 0, 0.24])
      for (const b of [0.62, 0.84]) p.cyl(m, 0.012, 0.012, 0.012, [u + a, 0.198, FLOOR + b], '#3c100c');
  }
  p.box(m, [3.5, 0.16, 0.04], [0, 0.09, FLOOR + 1.02], WALNUT, 'wood');
  for (const u of [-0.85, 0.85]) roundTable(p, m, u, 0.86);
}

function roundTable(p: Parts, m: THREE.Matrix4, u: number, v: number): void {
  p.cyl(m, 0.2, 0.17, 0.02, [u, v, FLOOR], BRASS, 0, 24);
  p.cyl(m, 0.022, 0.022, 0.66, [u, v, FLOOR + 0.02], BRASS);
  p.cyl(m, 0.28, 0.28, 0.03, [u, v, FLOOR + 0.68], DARK, 0, 28);
  p.cyl(m, 0.034, 0.038, 0.035, [u + 0.09, v - 0.05, FLOOR + 0.712], '#b5651d', 0.12);
  p.cyl(m, 0.05, 0.05, 0.004, [u - 0.1, v + 0.06, FLOOR + 0.711], '#cbb78f');
}

function stool(p: Parts, x: number, y: number): void {
  const m = new THREE.Matrix4();
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    p.cyl(m, 0.016, 0.014, 0.7, [x + 0.14 * Math.cos(a), y + 0.14 * Math.sin(a), FLOOR], DARK);
  }
  p.cyl(m, 0.165, 0.165, 0.012, [x, y, FLOOR + 0.24], BRASS, 0, 20);
  p.cyl(m, 0.18, 0.175, 0.07, [x, y, FLOOR + 0.7], OXBLOOD, 0, 24);
}

function cueRack(p: Parts): void {
  const m = wallMatrix('right');
  const u0 = -0.4;
  p.box(m, [0.95, 0.03, 1.5], [u0, 0.05, 0.42], WALNUT, 'wood');
  p.box(m, [1.05, 0.12, 0.05], [u0, 0.1, -0.3], WALNUT, 'wood');
  p.box(m, [1.05, 0.09, 0.035], [u0, 0.1, 0.72], WALNUT, 'wood');
  p.box(m, [1.05, 0.1, 0.06], [u0, 0.08, 1.2], WALNUT, 'wood');
  for (let i = 0; i < 6; i++) {
    if (i === 3) continue; // The one you are using.
    const u = u0 - 0.36 + i * 0.145;
    p.cyl(m, 0.0145, 0.011, 0.72, [u, 0.11, -0.27], i % 2 ? '#3b1814' : '#241711', 0, 10);
    p.cyl(m, 0.011, 0.0112, 0.016, [u, 0.11, 0.45], BRASS, 0, 10);
    p.cyl(m, 0.011, 0.0064, 0.7, [u, 0.11, 0.466], '#d9bb87', 0, 10);
  }
  // Triangle on its hook.
  const s = 0.16;
  for (let i = 0; i < 3; i++) {
    const a = (i * 2 * Math.PI) / 3;
    const g = new THREE.BoxGeometry(s * 2, 0.045, 0.018);
    g.translate(0, 0, -s / Math.sqrt(3));
    g.rotateY(a);
    g.translate(0.62, 0.05, 0.66);
    p.add(g, m, WALNUT, 'plain');
  }
}

const LOOKS: Record<string, Look> = {
  ana: { skin: '#c98f6b', hair: '#2a1710', top: '#b98a2f', legs: '#27303f', style: 'long', size: 0.96 },
  ben: { skin: '#8a5638', hair: '#17100d', top: '#3f6a78', legs: '#2c2622', style: 'short', beard: true },
  cleo: { skin: '#6f432c', hair: '#120c0a', top: '#8e3b46', legs: '#1f2230', style: 'bun', size: 0.95 },
  dov: { skin: '#dca583', hair: '#7a4a26', top: '#5d6b45', legs: '#2f3644', style: 'cap' },
  eli: { skin: '#d79f7d', hair: '#9a9188', top: '#c9bda4', legs: '#3a2f28', style: 'short', beard: true },
  fay: { skin: '#b67a55', hair: '#5a2415', top: '#2f5d52', legs: '#262a36', style: 'long', size: 0.97 },
};
/** Two pairs on the banquette and one at the bar, each turned toward their friend. */
function regulars(): Seat[] {
  const bench = FLOOR + 0.455;
  const stoolTop = FLOOR + 0.77;
  const sit = (
    w: Wall,
    u: number,
    v: number,
    z: number,
    toward: number,
    group: number,
    look: Look,
    high = false,
  ): Seat => {
    const [ax, ay] = onWall(w, u, v, 0);
    const [bx, by] = onWall(w, u + toward, v + 0.55, 0);
    return {
      at: [ax, ay, z],
      face: Math.atan2(by - ay, bx - ax),
      turn: Math.sign(toward) * -0.75,
      look,
      high,
      group,
    };
  };
  return [
    sit('left', 0.5, 0.38, bench, 0.22, 0, LOOKS.ana!),
    sit('left', 1.24, 0.38, bench, -0.22, 0, LOOKS.ben!),
    sit('left', -1.24, 0.38, bench, 0.22, 1, LOOKS.dov!),
    sit('left', -0.5, 0.38, bench, -0.22, 1, LOOKS.cleo!),
    sit('foot', 1.2, 0.86, stoolTop, 0.4, 2, LOOKS.eli!, true),
    sit('foot', 1.88, 0.86, stoolTop, -0.4, 2, LOOKS.fay!, true),
  ];
}

function pendant(p: Parts, [x, y, z]: V3): void {
  const m = new THREE.Matrix4();
  p.cyl(m, 0.004, 0.004, CEIL - z - 0.1, [x, y, z + 0.1], '#2a1a10');
  p.cyl(m, 0.105, 0.03, 0.11, [x, y, z], '#1f4a42', 0.05, 20);
  p.cyl(m, 0.092, 0.092, 0.006, [x, y, z - 0.004], '#ffcf8a', 0.8, 20);
}

// ---- the name on the bar -----------------------------------------------------------------------

/** Single-stroke capitals on a grid 1 high, for bending into neon tube. */
const LETTERS: Record<string, { w: number; s: [number, number][][] }> = {
  A: {
    w: 0.66,
    s: [
      [
        [0, 0],
        [0.33, 1],
        [0.66, 0],
      ],
      [
        [0.13, 0.36],
        [0.53, 0.36],
      ],
    ],
  },
  R: {
    w: 0.56,
    s: [
      [
        [0, 0],
        [0, 1],
        [0.32, 1],
        [0.5, 0.92],
        [0.55, 0.76],
        [0.5, 0.6],
        [0.32, 0.51],
        [0, 0.51],
      ],
      [
        [0.28, 0.51],
        [0.56, 0],
      ],
    ],
  },
  O: {
    w: 0.7,
    s: [
      Array.from({ length: 21 }, (_, i): [number, number] => {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / 20;
        return [0.35 + 0.35 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
      }),
    ],
  },
  W: {
    w: 0.92,
    s: [
      [
        [0, 1],
        [0.23, 0],
        [0.46, 0.8],
        [0.69, 0],
        [0.92, 1],
      ],
    ],
  },
  S: {
    w: 0.54,
    s: [
      [
        [0.52, 0.84],
        [0.4, 0.97],
        [0.24, 1],
        [0.08, 0.93],
        [0.02, 0.77],
        [0.09, 0.61],
        [0.27, 0.52],
        [0.45, 0.42],
        [0.53, 0.25],
        [0.46, 0.08],
        [0.28, 0],
        [0.12, 0.03],
        [0, 0.17],
      ],
    ],
  },
  D: {
    w: 0.62,
    s: [
      [
        [0, 0],
        [0, 1],
        [0.26, 1],
        [0.48, 0.9],
        [0.6, 0.7],
        [0.62, 0.5],
        [0.6, 0.3],
        [0.48, 0.1],
        [0.26, 0],
        [0, 0],
      ],
    ],
  },
  E: {
    w: 0.5,
    s: [
      [
        [0.5, 1],
        [0, 1],
        [0, 0],
        [0.5, 0],
      ],
      [
        [0, 0.52],
        [0.42, 0.52],
      ],
    ],
  },
  N: {
    w: 0.62,
    s: [
      [
        [0, 0],
        [0, 1],
        [0.62, 0],
        [0.62, 1],
      ],
    ],
  },
};
/** Strokes of a word centred on (0, 0), `h` high. */
function lettering(word: string, h: number): [number, number][][] {
  const gap = 0.24;
  const widths = [...word].map((c) => LETTERS[c]?.w ?? 0.34);
  let x = -(widths.reduce((a, b) => a + b, 0) + gap * (word.length - 1)) / 2;
  const out: [number, number][][] = [];
  [...word].forEach((c, i) => {
    for (const s of LETTERS[c]?.s ?? [])
      out.push(s.map(([u, z]): [number, number] => [(x + u) * h, (z - 0.5) * h]));
    x += widths[i]! + gap;
  });
  return out;
}

function sconce(p: Parts, w: Wall, u: number): void {
  const m = wallMatrix(w);
  p.box(m, [0.07, 0.015, 0.16], [u, 0.02, 0.76], BRASS);
  p.box(m, [0.014, 0.1, 0.014], [u, 0.07, 0.73], BRASS);
  p.cyl(m, 0.03, 0.03, 0.02, [u, 0.12, 0.725], BRASS);
  p.cyl(m, 0.062, 0.042, 0.13, [u, 0.12, 0.76], '#ffb466', 0.62, 18);
}

export function buildRoom(world: THREE.Group): {
  root: THREE.Group;
  setBright: (b: boolean) => void;
  /** Moves the people. Returns whether the picture changed. */
  tick: (t: number, still: boolean) => boolean;
} {
  const root = new THREE.Group();
  const p = new Parts();
  panelling(p, 'foot', Y);
  panelling(p, 'head', Y);
  panelling(p, 'left', X);
  panelling(p, 'right', X);
  bar(p);
  banquette(p);
  cueRack(p);
  for (const at of PENDANTS) pendant(p, at);
  const people = regulars();
  const movers = people.flatMap((q, i) =>
    seat(p, () => new Parts(), q, people.slice(0, i).filter((o) => o.group === q.group).length),
  );
  for (const u of [1.2, 1.88]) {
    const [x, y] = onWall('foot', u, 0.86, 0);
    stool(p, x, y);
  }
  for (const [w, u] of SCONCES) sconce(p, w, u);
  stool(p, 2.9, -2.35);
  stool(p, 2.3, -2.5);
  stool(p, -3.3, -1.1);
  roundTable(p, new THREE.Matrix4(), -3.35, -2.2);

  const lit: { m: THREE.MeshBasicMaterial; bright: number }[] = [];
  const mat = (o: THREE.MeshBasicMaterialParameters, bright = 2.6): THREE.MeshBasicMaterial => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, ...o });
    lit.push({ m, bright });
    return m;
  };
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = root): THREE.Mesh => {
    const q = new THREE.Mesh(geo, m);
    q.matrixAutoUpdate = false;
    parent.add(q);
    return q;
  };
  const merged = (list: THREE.BufferGeometry[], m: THREE.Material, parent?: THREE.Object3D): void => {
    mesh(mergeGeometries(list), m, parent);
    for (const g of list) g.dispose();
  };
  merged(p.wood, mat({ map: woodTexture([196, 160, 130], 21, 1.1) }));
  merged(p.plain, mat({}));

  const skin = mat({});
  const moving = movers.map((q) => {
    const g = new THREE.Mesh(mergeGeometries(q.geo), skin);
    for (const o of q.geo) o.dispose();
    g.position.copy(q.pivot);
    root.add(g);
    return { g, q };
  });

  // Floorboards and rug.
  const boards = draw(1024, 1024, (g, w, h) => {
    const rng = makeRng(77);
    for (let i = 0; i < 16; i++) {
      const y = (i * h) / 16;
      const v = 118 + rng() * 44;
      g.fillStyle = `rgb(${v},${v * 0.72},${v * 0.52})`;
      g.fillRect(0, y, w, h / 16);
      for (let k = 0; k < 40; k++) {
        g.fillStyle = `rgba(20,8,0,${rng() * 0.16})`;
        g.fillRect(0, y + rng() * 62, w, 0.6 + rng() * 1.6);
      }
      g.fillStyle = 'rgba(0,0,0,0.65)';
      g.fillRect(0, y, w, 2);
      g.fillRect(rng() * w, y, 3, h / 16);
    }
  });
  boards.wrapS = boards.wrapT = THREE.RepeatWrapping;
  boards.repeat.set(3.2, 3);
  const floor = new THREE.PlaneGeometry(X * 2, Y * 2, 56, 42).translate(0, 0, FLOOR);
  mesh(bake(floor, '#8a6248'), mat({ map: boards }));
  const carpet = new THREE.PlaneGeometry(4.3, 2.8, 40, 28).translate(0, 0, FLOOR + 0.006);
  mesh(bake(carpet, '#ffffff'), mat({ map: rug() }));

  // Ceiling with beams; hidden when the camera looks down from above it.
  const ceiling = new THREE.Group();
  const c = new Parts();
  const id = new THREE.Matrix4();
  c.box(id, [X * 2, Y * 2, 0.02], [0, 0, CEIL + 0.01], '#6d5a48', 'wood');
  for (const x of [-3, -1, 1, 3]) c.box(id, [0.16, Y * 2, 0.12], [x, 0, CEIL - 0.06], DARK, 'wood');
  merged(c.wood, mat({ map: woodTexture([170, 140, 116], 22, 1.1) }), ceiling);
  root.add(ceiling);
  root.userData.ceiling = ceiling;

  // Behind the bottles: amber light washing up a panel.
  const foot = wallMatrix('foot');
  const wash = draw(512, 256, (g, w, h) => {
    g.fillStyle = '#2a1206';
    g.fillRect(0, 0, w, h);
    for (const z of [0.98, 0.62, 0.3]) {
      const y = h * z;
      const q = g.createLinearGradient(0, y, 0, y - h * 0.32);
      q.addColorStop(0, 'rgba(255,150,58,0.85)');
      q.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = q;
      g.fillRect(0, y - h * 0.32, w, h * 0.32);
    }
  });
  mesh(
    panel(2.9, 1.1, [0, 0.022, 0.85], foot),
    mat({ map: wash, vertexColors: false, color: '#4a4a4a' }, 1.4),
  );

  // Framed prints.
  const frames = new Parts();
  const hang: [Wall, number, number, number][] = [
    ['left', -0.75, 0.46, 0],
    ['left', 0.75, 0.46, 2],
    ['head', -0.62, 0.5, 1],
    ['head', 0.62, 0.5, 3],
    ['right', 1.05, 0.4, 2],
    ['foot', -2.25, 0.46, 1],
  ];
  const art = PRINTS.map((f) => mat({ map: draw(256, 320, f) }));
  for (const [w, u, s, k] of hang) {
    const m = wallMatrix(w);
    const z = 0.96;
    frames.box(m, [s + 0.07, 0.03, s * 1.25 + 0.07], [u, 0.025, z], '#2e1a10');
    frames.box(m, [s + 0.02, 0.034, s * 1.25 + 0.02], [u, 0.025, z], BRASS);
    mesh(bake(panel(s, s * 1.25, [u, 0.044, z], m), '#ffffff'), art[k]!);
  }
  const plaque = draw(1024, 256, (g, w, h) => {
    g.fillStyle = '#2a1710';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9ad62';
    g.lineWidth = 8;
    g.strokeRect(20, 20, w - 40, h - 40);
    g.lineWidth = 15;
    g.lineCap = g.lineJoin = 'round';
    for (const s of lettering(NAME.toUpperCase(), 104)) {
      g.beginPath();
      s.forEach(([x, z], i) => (i ? g.lineTo(w / 2 + x, h / 2 - z) : g.moveTo(w / 2 + x, h / 2 - z)));
      g.stroke();
    }
  });
  const gilt = mat({ map: plaque });
  // Facing the bar's sign, and over the cue rack.
  for (const [w, u, z] of [
    ['head', 0, 1.42],
    ['left', 0, 1.42],
  ] as const) {
    const m = wallMatrix(w);
    frames.box(m, [1.0, 0.03, 0.27], [u, 0.02, z], BRASS);
    mesh(bake(panel(0.96, 0.24, [u, 0.04, z], m), '#ffffff', 0.12), gilt);
  }
  merged(frames.plain, mat({}));

  // The name in neon along the front of the bar, with an arrow under it.
  const neon = new THREE.Group();
  const tube = (pts: [number, number][], color: string, r = 0.0085): void => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    const v = pts.map(([u, z]) => new THREE.Vector3(-u, 0.468, z + 0.005));
    for (let i = 1; i < v.length; i++) path.add(new THREE.LineCurve3(v[i - 1], v[i]));
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), toneMapped: false, fog: false });
    const list: THREE.BufferGeometry[] = [];
    for (let i = 1; i < v.length; i++) {
      const d = v[i]!.clone().sub(v[i - 1]!);
      const g = new THREE.CapsuleGeometry(r, d.length(), 4, 8);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      list.push(
        g.translate(
          ...v[i]!.clone()
            .add(v[i - 1]!)
            .multiplyScalar(0.5)
            .toArray(),
        ),
      );
    }
    mesh(mergeGeometries(list).applyMatrix4(foot), m, neon);
    for (const g of list) g.dispose();
  };
  for (const s of lettering(NAME.toUpperCase(), 0.24)) tube(s, '#ff7a55');
  tube(
    [
      [-0.8, -0.2],
      [0.8, -0.2],
    ],
    '#ffd9a0',
    0.0065,
  );
  tube(
    [
      [0.7, -0.15],
      [0.8, -0.2],
      [0.7, -0.25],
    ],
    '#ffd9a0',
    0.0065,
  );
  for (const x of [-0.8, -0.74])
    for (const y of [-0.16, -0.24])
      tube(
        [
          [x, -0.2],
          [x - 0.05, y],
        ],
        '#ffd9a0',
        0.0065,
      );
  root.add(neon);

  // Soft glows around the few real light sources, in place of a full-screen bloom pass.
  const glow = radialTexture('rgba(255,190,110,0.5)', 'rgba(255,150,60,0)', 0.3);
  const red = radialTexture('rgba(255,90,60,0.35)', 'rgba(255,60,40,0)', 0.35);
  const halo = (at: V3, size: number, map: THREE.Texture): void => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
    );
    s.position.set(...at);
    s.scale.setScalar(size);
    root.add(s);
  };
  for (const [w, u] of SCONCES) halo(onWall(w, u, 0.16, 0.83), 0.62, glow);
  for (const u of [-0.6, -0.2, 0.2, 0.6]) halo(onWall('foot', u, 0.5, -0.02), 0.8, red);
  for (const at of PENDANTS) halo(at, 0.5, glow);

  // Light haze: the lamp's cone, just visible in the air.
  const haze = new THREE.BufferGeometry();
  const top = [
    [-0.93, -0.18],
    [0.93, -0.18],
    [0.93, 0.18],
    [-0.93, 0.18],
  ] as const;
  const pos: number[] = [];
  const col: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [ax, ay] = top[i]!;
    const [bx, by] = top[(i + 1) % 4]!;
    const low = (v: number, k: number): number => v * k;
    const A = [ax, ay, 1.35];
    const B = [bx, by, 1.35];
    const C = [low(bx, 1.5), low(by, 4.4), 0.12];
    const D = [low(ax, 1.5), low(ay, 4.4), 0.12];
    for (const q of [A, B, C, A, C, D]) {
      pos.push(...q);
      const k = q[2]! > 1 ? 0.024 : 0;
      col.push(k, k * 0.76, k * 0.46);
    }
  }
  haze.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  haze.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mist = mesh(
    haze,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    }),
  );
  mist.renderOrder = 5;

  let last = 0;
  root.userData.mist = mist;
  world.add(root);
  return {
    root,
    setBright: (b) => {
      for (const { m, bright } of lit) m.color.setScalar((m.vertexColors ? 1 : 0.28) * (b ? bright : 1));
      root.userData.misty = !b;
    },
    tick: (t, still) => {
      // Thirty pictures a second are plenty for this, and spare the battery.
      if (still || t - last < 1 / 31) return false;
      last = t;
      for (const { g, q } of moving) animate(g, q, t, 2);
      return true;
    },
  };
}
