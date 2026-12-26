import * as THREE from 'three';
import type { Parts } from './room';

/**
 * The regulars: seated figures built from smooth simple shapes and lit like the rest of the room. Body parts that
 * stay still join the room's one big mesh; only the head and one forearm of each person move.
 */
export interface Look {
  skin: string;
  hair: string;
  top: string;
  legs: string;
  style: 'short' | 'long' | 'bun' | 'cap';
  beard?: boolean;
  /** Head to seat height, 1 for an average adult. */
  size?: number;
}
export interface Seat {
  /** Seat centre on its surface, the way the body faces (radians, physics axes) and how far the head turns. */
  at: readonly [number, number, number];
  face: number;
  turn: number;
  look: Look;
  /** Feet hang on a bar stool ring instead of reaching the floor. */
  high?: boolean;
  /** Who talks with whom. */
  group: number;
}

type P3 = readonly [number, number, number];
const T = THREE;

/** Rounded limb from one point to another. */
function limb(a: P3, b: P3, r0: number, r1: number): THREE.BufferGeometry {
  const p = new T.Vector3(...a);
  const d = new T.Vector3(...b).sub(p);
  const len = d.length();
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 4; i++) {
    const t = (i / 4) * (Math.PI / 2);
    pts.push(new T.Vector2(r0 * Math.sin(t), -r0 * Math.cos(t)));
  }
  for (let i = 0; i <= 4; i++) {
    const t = (i / 4) * (Math.PI / 2);
    pts.push(new T.Vector2(r1 * Math.cos(t), len + r1 * Math.sin(t)));
  }
  pts[0]!.x = pts[pts.length - 1]!.x = 0;
  const g = new T.LatheGeometry(pts, 12);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
  return g.translate(p.x, p.y, p.z);
}
const blob = (at: P3, s: P3, seg = 16): THREE.BufferGeometry =>
  new T.SphereGeometry(1, seg, Math.round(seg * 0.75))
    .rotateX(Math.PI / 2)
    .scale(...(s as [number, number, number]))
    .translate(...(at as [number, number, number]));

/** Head and hair around the top of the neck, facing +y. */
function head(add: (g: THREE.BufferGeometry, c: string) => void, k: Look): void {
  add(limb([0, -0.012, -0.07], [0, 0, 0.03], 0.05, 0.046), k.skin);
  add(blob([0, 0.012, 0.125], [0.074, 0.09, 0.106], 20), k.skin);
  add(blob([0, 0.034, 0.062], [0.054, 0.058, 0.05]), k.skin);
  add(limb([0, 0.098, 0.128], [0, 0.112, 0.098], 0.009, 0.014), k.skin);
  for (const s of [-1, 1]) {
    add(blob([s * 0.075, 0.004, 0.112], [0.012, 0.02, 0.028], 10), k.skin);
    add(blob([s * 0.03, 0.09, 0.132], [0.012, 0.009, 0.007], 10), '#efe6da');
    add(blob([s * 0.03, 0.0965, 0.132], [0.0055, 0.004, 0.0062], 8), '#1a120e');
    add(limb([s * 0.017, 0.098, 0.152], [s * 0.046, 0.086, 0.153], 0.004, 0.003), k.hair);
  }
  add(limb([-0.018, 0.093, 0.07], [0.018, 0.093, 0.07], 0.006, 0.006), '#8d4a3e');
  const cap = new T.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)
    .rotateX(Math.PI / 2)
    .scale(0.083, 0.1, 0.112)
    .rotateX(0.42)
    .translate(0, 0.0, 0.133);
  add(cap, k.hair);
  if (k.style === 'long') {
    add(blob([0, -0.05, 0.05], [0.088, 0.06, 0.15]), k.hair);
    for (const s of [-1, 1])
      add(limb([s * 0.076, 0.01, 0.15], [s * 0.082, 0.0, -0.05], 0.024, 0.022), k.hair);
  }
  if (k.style === 'bun') add(blob([0, -0.085, 0.215], [0.042, 0.042, 0.04]), k.hair);
  if (k.style === 'cap') {
    const crown = new T.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)
      .rotateX(Math.PI / 2)
      .scale(0.09, 0.104, 0.085)
      .translate(0, 0.006, 0.162);
    add(crown, '#2b3a44');
    add(blob([0, 0.115, 0.166], [0.062, 0.055, 0.007]), '#2b3a44');
  }
  if (k.beard) {
    add(blob([0, 0.045, 0.052], [0.058, 0.06, 0.046]), k.hair);
    add(limb([-0.022, 0.103, 0.083], [0.022, 0.103, 0.083], 0.007, 0.007), k.hair);
  }
}

export interface Mover {
  pivot: THREE.Vector3;
  /** Turn from body axes to the room. */
  face: number;
  turn: number;
  group: number;
  place: number;
  part: 'head' | 'arm';
  geo: THREE.BufferGeometry[];
}

/** Adds the still parts to `still` and returns the parts that move, relative to their joints. */
export function seat(still: Parts, make: () => Parts, s: Seat, place: number): Mover[] {
  const { look: k } = s;
  const size = k.size ?? 1;
  const m = new T.Matrix4()
    .makeRotationZ(s.face - Math.PI / 2)
    .scale(new T.Vector3(size, size, size))
    .setPosition(...(s.at as [number, number, number]));
  const add = (g: THREE.BufferGeometry, c: string): void => still.add(g, m, c);

  // Trunk, leaning in a little toward the conversation.
  const lean = 0.1;
  const trunk = new T.LatheGeometry(
    (
      [
        [0, -0.005],
        [0.15, 0.01],
        [0.168, 0.07],
        [0.15, 0.18],
        [0.146, 0.27],
        [0.166, 0.39],
        [0.172, 0.46],
        [0.15, 0.525],
        [0.09, 0.57],
        [0.05, 0.585],
        [0, 0.585],
      ] as const
    ).map(([r, z]) => new T.Vector2(r, z)),
    22,
  )
    .rotateX(Math.PI / 2)
    .scale(1, 0.68, 1)
    .rotateX(-lean);
  add(trunk, k.top);
  const drop = s.high ? 0.42 : 0.4;
  for (const i of [-1, 1]) {
    const knee: P3 = [i * 0.115, 0.4, 0.07];
    const heel: P3 = [i * 0.12, s.high ? 0.3 : 0.4 + i * 0.05, 0.07 - drop];
    add(limb([i * 0.09, 0.03, 0.08], knee, 0.084, 0.06), k.legs);
    add(limb(knee, heel, 0.058, 0.04), k.legs);
    add(
      limb(
        [heel[0], heel[1] - 0.02, heel[2] - 0.035],
        [heel[0], heel[1] + 0.15, heel[2] - 0.047],
        0.04,
        0.032,
      ),
      '#1d1512',
    );
  }
  const y0 = 0.5 * Math.sin(lean);
  // Resting arm: forearm along the thigh.
  const rest = [
    [-0.185, y0, 0.49],
    [-0.235, y0 - 0.01, 0.23],
    [-0.12, y0 + 0.2, 0.165],
  ] as const;
  add(limb(rest[0], rest[1], 0.056, 0.043), k.top);
  add(limb(rest[1], rest[2], 0.042, 0.03), k.top);
  add(blob([-0.1, y0 + 0.24, 0.16], [0.034, 0.05, 0.022]), k.skin);
  // Talking arm: the upper arm is still, the forearm gestures from the elbow.
  const elbow: P3 = [0.24, y0 + 0.05, 0.245];
  add(limb([0.185, y0, 0.49], elbow, 0.056, 0.043), k.top);

  const world = (p: P3): THREE.Vector3 => new T.Vector3(...p).applyMatrix4(m);
  const mover = (
    part: Mover['part'],
    pivot: P3,
    build: (add: (g: THREE.BufferGeometry, c: string) => void) => void,
  ): Mover => {
    const parts = make();
    const mm = m.clone().multiply(new T.Matrix4().makeTranslation(...(pivot as [number, number, number])));
    // The head already looks at its neighbour when its light is worked out.
    if (part === 'head') mm.multiply(new T.Matrix4().makeRotationZ(s.turn));
    build((g, c) => parts.add(g, mm, c));
    const at = world(pivot);
    for (const g of parts.plain) g.translate(-at.x, -at.y, -at.z);
    return { pivot: at, face: s.face, turn: s.turn, group: s.group, place, part, geo: parts.plain };
  };
  return [
    mover('head', [0, 0.6 * Math.sin(lean) + 0.012, 0.625], (a) => head(a, k)),
    mover('arm', elbow, (a) => {
      a(limb([0, 0, 0], [-0.07, 0.19, 0.07], 0.042, 0.03), k.top);
      a(blob([-0.085, 0.235, 0.088], [0.03, 0.048, 0.024]), k.skin);
      a(limb([-0.105, 0.235, 0.09], [-0.112, 0.262, 0.112], 0.011, 0.009), k.skin);
    }),
  ];
}

/** Small smooth wander between -1 and 1. */
const drift = (t: number, k: number): number =>
  0.6 * Math.sin(t * 1.0 + k * 2.1) + 0.4 * Math.sin(t * 1.73 + k * 4.7);
/** 1 while this person has the word, 0 otherwise, with soft changes. Everyone in a group takes turns. */
export function speaking(t: number, group: number, place: number, of: number): number {
  const turn = 4.6 + group * 0.7;
  const x = t / turn + group * 0.37;
  const now = Math.floor(x) % of === place ? 1 : 0;
  const edge = (x - Math.floor(x)) * turn;
  return now * Math.min(1, edge / 0.5, (turn - edge) / 0.5);
}

/** Heads nod and turn, hands move with the words. */
export function animate(mesh: THREE.Object3D, q: Mover, t: number, of: number): void {
  const k = q.group * 7 + q.place * 3;
  const say = speaking(t, q.group, q.place, of);
  let pitch: number;
  let yaw: number;
  let roll = 0;
  if (q.part === 'head') {
    pitch = say * 0.075 * Math.sin(t * 5.1 + k) + 0.03 * drift(t * 0.6, k);
    // Listeners nod now and then.
    if (!say) pitch -= 0.07 * Math.max(0, Math.sin(t * 0.9 + k)) ** 12 * Math.sin(t * 9);
    yaw = 0.12 * drift(t * 0.45, k + 1);
    roll = 0.05 * drift(t * 0.5, k + 2);
  } else {
    pitch = say * (0.28 + 0.24 * Math.sin(t * 3.3 + k)) + 0.02 * drift(t * 0.4, k);
    yaw = say * 0.22 * Math.sin(t * 2.3 + k);
  }
  const f = q.face - Math.PI / 2 + (q.part === 'head' ? q.turn : 0);
  const side = new T.Vector3(Math.cos(f), Math.sin(f), 0);
  const front = new T.Vector3(-Math.sin(f), Math.cos(f), 0);
  mesh.quaternion
    .setFromAxisAngle(new T.Vector3(0, 0, 1), yaw)
    .multiply(new T.Quaternion().setFromAxisAngle(side, pitch))
    .multiply(new T.Quaternion().setFromAxisAngle(front, roll));
}
