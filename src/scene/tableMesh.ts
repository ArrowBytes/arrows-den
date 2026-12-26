import * as THREE from 'three';
import { NAME } from '../name';
import { DIAMOND_SETBACK, type LineCushion, type ArcCushion, type Table } from '../physics';
import { clothTextures, leatherTexture, woodTexture } from './textures';

/** Everything here is in physics coordinates: x along the table, y across, z up from the cloth. */
const CUSHION_BACK = 0.0505;
const APRON = 0.13;

/**
 * Front edge of one rail, from pocket to pocket, matching the collision geometry exactly. `max` limits how far
 * the undercut may go before it would fold through a tightly rounded point.
 */
function railFront(
  nose: LineCushion,
  arcs: ArcCushion[],
  facings: LineCushion[],
): { x: number; y: number; nx: number; ny: number; max: number }[] {
  const pts: { x: number; y: number; nx: number; ny: number; max: number }[] = [];
  const end = (arc: ArcCushion, f: LineCushion, reverse: boolean): void => {
    const list: typeof pts = [
      { x: f.px + f.tx * f.len, y: f.py + f.ty * f.len, nx: f.nx, ny: f.ny, max: 1 },
      { x: f.px, y: f.py, nx: f.nx, ny: f.ny, max: arc.r * 0.96 },
    ];
    const a0 = Math.atan2(f.ny, f.nx);
    let da = Math.atan2(nose.ny, nose.nx) - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    for (let i = 1; i <= 8; i++) {
      const a = a0 + (da * i) / 8;
      list.push({
        x: arc.cx + arc.r * Math.cos(a),
        y: arc.cy + arc.r * Math.sin(a),
        nx: Math.cos(a),
        ny: Math.sin(a),
        max: arc.r * 0.96,
      });
    }
    if (reverse) list.reverse();
    pts.push(...list);
  };
  end(arcs[0]!, facings[0]!, false);
  end(arcs[1]!, facings[1]!, true);
  return pts;
}

function cushionGeometry(
  t: Table,
  front: ReturnType<typeof railFront>,
  nose: LineCushion,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const h = t.noseH;
  // Profile from the cloth up: undercut, nose, top edge.
  const profile = [
    [-0.017, 0.004],
    [-0.0045, h - 0.006],
    [0, h - 0.0015],
    [-0.0012, h + 0.002],
    [-0.005, h + 0.0036],
  ] as const;
  const n = profile.length;
  for (const q of front)
    for (const [o, z] of profile)
      pos.push(q.x + q.nx * Math.max(o, -q.max), q.y + q.ny * Math.max(o, -q.max), z);
  // Winding depends on which way the front runs relative to its normal.
  const flip = nose.tx * nose.ny - nose.ty * nose.nx < 0;
  for (let i = 0; i < front.length - 1; i++) {
    for (let k = 0; k < n - 1; k++) {
      const a = i * n + k;
      const b = a + n;
      if (!flip) idx.push(a, a + 1, b, b, a + 1, b + 1);
      else idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const strip = new THREE.BufferGeometry();
  strip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  strip.setIndex(idx);
  strip.computeVertexNormals();

  // Flat top from the nose back to the wood.
  const contour = front.map((q) => new THREE.Vector2(q.x - q.nx * 0.005, q.y - q.ny * 0.005));
  const back = (q: THREE.Vector2): THREE.Vector2 =>
    nose.ny !== 0
      ? new THREE.Vector2(q.x, -Math.sign(nose.ny) * (t.halfW + CUSHION_BACK))
      : new THREE.Vector2(-Math.sign(nose.nx) * (t.halfL + CUSHION_BACK), q.y);
  const beyond = (q: THREE.Vector2): boolean =>
    nose.ny !== 0 ? Math.abs(q.y) > t.halfW + CUSHION_BACK : Math.abs(q.x) > t.halfL + CUSHION_BACK;
  while (beyond(contour[0]!) && beyond(contour[1]!)) contour.shift();
  const shape = [...contour, back(contour[contour.length - 1]!), back(contour[0]!)];
  if (THREE.ShapeUtils.isClockWise(shape)) shape.reverse();
  const tris = THREE.ShapeUtils.triangulateShape(shape, []);
  const top = new THREE.BufferGeometry();
  top.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      shape.flatMap((q) => [q.x, q.y, h + 0.0036]),
      3,
    ),
  );
  top.setIndex(tris.flat());
  top.computeVertexNormals();
  return mergeSimple([strip, top]);
}

/** Merge indexed position/normal geometries and add planar UVs in metres. */
export function mergeSimple(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let base = 0;
  for (const g of gs) {
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      uv.push(p.getX(i), p.getY(i) + p.getZ(i));
    }
    const ix = g.getIndex();
    if (ix) for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i));
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

function roundedRect(hx: number, hy: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-hx + r, -hy);
  s.lineTo(hx - r, -hy);
  s.absarc(hx - r, -hy + r, r, -Math.PI / 2, 0, false);
  s.lineTo(hx, hy - r);
  s.absarc(hx - r, hy - r, r, 0, Math.PI / 2, false);
  s.lineTo(-hx + r, hy);
  s.absarc(-hx + r, hy - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-hx, -hy + r);
  s.absarc(-hx + r, -hy + r, r, Math.PI, 1.5 * Math.PI, false);
  return s;
}

/** Inner outline of the wooden frame: a rectangle whose corners and middles bulge around the pockets. */
function frameHole(t: Table): THREE.Path {
  const X = t.halfL + CUSHION_BACK;
  const Y = t.halfW + CUSHION_BACK;
  const pts: THREE.Vector2[] = [];
  // Walk clockwise-from-above order: right-middle, foot-right, foot-left, left-middle, head-left, head-right.
  const order = [1, 2, 5, 4, 3, 0];
  for (const i of order) {
    const q = t.pockets[i]!;
    const r = q.hr + 0.006;
    const dy = (q.hy > 0 ? Y : -Y) - q.hy;
    const dx = (q.hx > 0 ? X : -X) - q.hx;
    const onY = Math.sqrt(r * r - dy * dy);
    let a0: number;
    let a1: number;
    if (q.kind === 'side') {
      a0 = q.hy < 0 ? Math.atan2(dy, -onY) : Math.atan2(dy, onY);
      a1 = q.hy < 0 ? Math.atan2(dy, onY) : Math.atan2(dy, -onY);
    } else {
      const onX = Math.sqrt(r * r - dx * dx);
      const sx = Math.sign(q.hx);
      const sy = Math.sign(q.hy);
      const alongY = Math.atan2(dy, -sx * onY); // point on the long rail line
      const alongX = Math.atan2(-sy * onX, dx); // point on the short rail line
      [a0, a1] = sx * sy < 0 ? [alongY, alongX] : [alongX, alongY];
    }
    while (a1 < a0) a1 += 2 * Math.PI;
    for (let k = 0; k <= 20; k++) {
      const a = a0 + ((a1 - a0) * k) / 20;
      pts.push(new THREE.Vector2(q.hx + r * Math.cos(a), q.hy + r * Math.sin(a)));
    }
  }
  return new THREE.Path(pts);
}

export interface TableMesh {
  root: THREE.Group;
  bed: THREE.Mesh;
}

export function buildTable(t: Table, shadows: boolean): TableMesh {
  const root = new THREE.Group();
  const cloth = clothTextures();
  const clothMat = new THREE.MeshStandardMaterial({
    color: '#045670',
    envMapIntensity: 0.25,
    map: cloth.map,
    bumpMap: cloth.bump,
    bumpScale: 0.35,
    roughness: 0.95,
    metalness: 0,
  });
  const cushionMat = clothMat.clone();
  cushionMat.color.set('#045069');
  // Light bounced off the bed fills the undercut below the nose.
  cushionMat.emissive.set('#07343c');
  cushionMat.emissiveIntensity = 0.55;

  // Bed with six drop holes and visible slate thickness.
  const bedShape = roundedRect(t.halfL + 0.145, t.halfW + 0.145, 0.03);
  for (const q of t.pockets) {
    const h = new THREE.Path();
    h.absarc(q.hx, q.hy, q.hr, 0, Math.PI * 2, true);
    bedShape.holes.push(h);
  }
  const bedGeo = new THREE.ExtrudeGeometry(bedShape, { depth: 0.03, bevelEnabled: false, curveSegments: 40 });
  bedGeo.translate(0, 0, -0.03);
  const bed = new THREE.Mesh(bedGeo, clothMat);
  bed.receiveShadow = shadows;
  root.add(bed);

  const byRail = t.cushions;
  const rails: THREE.BufferGeometry[] = [];
  // makeTable emits, per rail: nose, arc A, facing A, arc B, facing B.
  for (let i = 0; i < byRail.length; i += 5) {
    const [nose, aA, fA, aB, fB] = byRail.slice(i, i + 5) as [
      LineCushion,
      ArcCushion,
      LineCushion,
      ArcCushion,
      LineCushion,
    ];
    rails.push(cushionGeometry(t, railFront(nose, [aA, aB], [fA, fB]), nose));
  }
  const cushions = new THREE.Mesh(mergeSimple(rails), cushionMat);
  cushions.castShadow = shadows;
  cushions.receiveShadow = shadows;
  cushionMat.side = THREE.DoubleSide;
  root.add(cushions);

  // Walnut frame.
  const wood = woodTexture([74, 42, 25], 3);
  wood.repeat.set(0.9, 3.2);
  const woodMat = new THREE.MeshPhysicalMaterial({
    map: wood,
    roughness: 0.38,
    clearcoat: 0.55,
    clearcoatRoughness: 0.25,
  });
  const ox = t.halfL + t.railWidth;
  const oy = t.halfW + t.railWidth;
  const frame = roundedRect(ox, oy, 0.075);
  frame.holes.push(frameHole(t));
  const top = t.noseH + 0.0046;
  const frameGeo = new THREE.ExtrudeGeometry(frame, {
    depth: 0.05,
    bevelEnabled: true,
    bevelSize: 0.005,
    bevelThickness: 0.005,
    bevelSegments: 3,
    bevelOffset: -0.005,
    curveSegments: 16,
  });
  frameGeo.translate(0, 0, top - 0.055);
  const frameMesh = new THREE.Mesh(frameGeo, woodMat);
  frameMesh.castShadow = shadows;
  frameMesh.receiveShadow = shadows;
  root.add(frameMesh);

  const apron = roundedRect(ox - 0.03, oy - 0.03, 0.06);
  const inner = new THREE.Path();
  inner.setFromPoints(
    roundedRect(ox - 0.055, oy - 0.055, 0.05)
      .getPoints(8)
      .reverse(),
  );
  apron.holes.push(inner);
  const apronGeo = new THREE.ExtrudeGeometry(apron, { depth: APRON, bevelEnabled: false, curveSegments: 10 });
  apronGeo.translate(0, 0, top - 0.055 - APRON);
  const apronMesh = new THREE.Mesh(apronGeo, woodMat);
  root.add(apronMesh);

  // Turned legs.
  const legProfile = [
    [0.075, 0],
    [0.08, 0.05],
    [0.05, 0.09],
    [0.058, 0.2],
    [0.085, 0.42],
    [0.09, 0.62],
    [0.09, 0.7],
  ].map(([r, z]) => new THREE.Vector2(r, z));
  const legGeo = new THREE.LatheGeometry(legProfile, 20);
  legGeo.rotateX(Math.PI / 2);
  legGeo.translate(0, 0, -0.785);
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, woodMat);
      leg.position.set(sx * (t.halfL - 0.12), sy * (t.halfW - 0.08), 0);
      root.add(leg);
    }

  // Leather pocket irons and dark buckets.
  const leather = leatherTexture(11);
  const leatherMat = new THREE.MeshStandardMaterial({
    color: '#2a1512',
    bumpMap: leather,
    bumpScale: 0.6,
    roughness: 0.62,
  });
  const bucketMat = new THREE.MeshStandardMaterial({
    color: '#0d0807',
    roughness: 1,
    side: THREE.DoubleSide,
  });
  for (const q of t.pockets) {
    const out = Math.atan2(q.ay, q.ax);
    const span = q.kind === 'corner' ? 2.05 : 1.62;
    const lip = new THREE.TorusGeometry(q.hr + 0.004, 0.0085, 10, 36, span * 2);
    lip.rotateZ(out - span);
    lip.scale(1, 1, 0.8);
    const lipMesh = new THREE.Mesh(lip, leatherMat);
    lipMesh.position.set(q.hx, q.hy, top + 0.001);
    root.add(lipMesh);
    const wall = new THREE.CylinderGeometry(q.hr + 0.003, q.hr - 0.006, 0.05, 32, 1, true, 0, span * 2);
    wall.rotateX(Math.PI / 2);
    wall.rotateZ(out - span + Math.PI / 2);
    const wallMesh = new THREE.Mesh(wall, leatherMat);
    leatherMat.side = THREE.DoubleSide;
    wallMesh.position.set(q.hx, q.hy, top - 0.026);
    root.add(wallMesh);
    const bucket = new THREE.CylinderGeometry(q.hr, q.hr * 0.8, 0.16, 28, 1, true);
    bucket.rotateX(Math.PI / 2);
    const b = new THREE.Mesh(bucket, bucketMat);
    b.position.set(q.hx, q.hy, -0.095);
    root.add(b);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(q.hr * 0.85, 24), bucketMat);
    floor.position.set(q.hx, q.hy, -0.17);
    root.add(floor);
  }

  // Inlaid mother-of-pearl diamonds.
  const dia = new THREE.CircleGeometry(1, 4);
  dia.scale(0.0125, 0.0058, 1);
  const spots: [number, number, number][] = [];
  for (let i = 1; i < 8; i++)
    if (i !== 4)
      for (const s of [-1, 1]) spots.push([-t.halfL + (i * t.L) / 8, s * (t.halfW + DIAMOND_SETBACK), 0]);
  for (let i = 1; i < 4; i++)
    for (const s of [-1, 1]) spots.push([s * (t.halfL + DIAMOND_SETBACK), -t.halfW + (i * t.W) / 4, 1]);
  const pearl = new THREE.InstancedMesh(
    dia,
    new THREE.MeshPhysicalMaterial({ color: '#efe4cf', roughness: 0.25, clearcoat: 1, iridescence: 0.4 }),
    spots.length,
  );
  const m = new THREE.Matrix4();
  spots.forEach(([x, y, r], i) =>
    pearl.setMatrixAt(i, m.makeRotationZ(r ? Math.PI / 2 : 0).setPosition(x, y, top + 0.0006)),
  );
  root.add(pearl);

  // Brass name plates in the end rails, readable from outside the table.
  const plate = document.createElement('canvas');
  plate.width = 512;
  plate.height = 96;
  const g = plate.getContext('2d')!;
  g.fillStyle = '#c79a4e';
  g.fillRect(0, 0, 512, 96);
  g.strokeStyle = '#5b3d18';
  g.lineWidth = 4;
  g.strokeRect(8, 8, 496, 80);
  g.fillStyle = '#2a1808';
  g.font = '600 58px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(NAME, 256, 51);
  const plateMap = new THREE.CanvasTexture(plate);
  plateMap.colorSpace = THREE.SRGBColorSpace;
  plateMap.anisotropy = 8;
  const plateMat = new THREE.MeshStandardMaterial({ map: plateMap, metalness: 0.55, roughness: 0.36 });
  for (const s of [-1, 1]) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.0338), plateMat);
    q.rotation.z = (s * Math.PI) / 2;
    q.position.set(s * (t.halfL + t.railWidth - 0.026), 0, top + 0.0008);
    root.add(q);
  }

  // Head string, foot spot and head spot, drawn faintly as on a real table.
  const mark = new THREE.MeshBasicMaterial({
    color: '#0b3a3e',
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const x of [t.footX, t.headX]) {
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 20), mark);
    s.position.set(x, 0, 0.0004);
    root.add(s);
  }
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.0022, t.W), mark);
  line.position.set(t.headX, 0, 0.0004);
  root.add(line);
  return { root, bed };
}
