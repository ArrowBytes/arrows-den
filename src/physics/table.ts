import {
  NOSE_HEIGHT_RATIO,
  POCKET_PRESETS,
  POCKET_SHAPE,
  RAIL_WIDTH,
  TABLE_SIZES,
  type PhysicsParams,
  type PocketPreset,
  type TableSize,
} from './constants';

/**
 * Table coordinates: origin at the centre of the bed, x along the length (head rail at -x, foot rail at +x),
 * y across the width, z up from the cloth.
 */
export interface LineCushion {
  kind: 'line';
  id: number;
  /** Rail this belongs to: 0 +y left half ... used for names and rail counting. */
  rail: RailId;
  part: 'nose' | 'facing';
  px: number;
  py: number;
  /** Unit direction along the segment. */
  tx: number;
  ty: number;
  len: number;
  /** Unit normal pointing to the open side. */
  nx: number;
  ny: number;
}
export interface ArcCushion {
  kind: 'arc';
  id: number;
  rail: RailId;
  part: 'point';
  cx: number;
  cy: number;
  r: number;
  /** Bisector of the arc's normals and cosine of its half-span. */
  bx: number;
  by: number;
  cosHalf: number;
}
export type Cushion = LineCushion | ArcCushion;
export type RailId = 'head' | 'foot' | 'left' | 'right';

export interface Pocket {
  id: number;
  kind: 'corner' | 'side';
  /** Middle of the mouth line. */
  mx: number;
  my: number;
  /** Outward axis. */
  ax: number;
  ay: number;
  halfMouth: number;
  /** Drop circle cut into the slate. */
  hx: number;
  hy: number;
  hr: number;
  /** Distance along the axis where the ball meets the back liner. */
  back: number;
}

export interface Table {
  size: TableSize;
  preset: PocketPreset;
  L: number;
  W: number;
  halfL: number;
  halfW: number;
  noseH: number;
  /** Horizontal nose-to-centre distance when a ball resting on the cloth touches the nose. */
  reach: number;
  railWidth: number;
  cushions: Cushion[];
  pockets: Pocket[];
  headX: number;
  footX: number;
}

export const POCKET_KEYS = [
  'head-right',
  'side-right',
  'foot-right',
  'head-left',
  'side-left',
  'foot-left',
] as const;

export function makeTable(size: TableSize, preset: PocketPreset, p: PhysicsParams): Table {
  const { length: L, width: W } = TABLE_SIZES[size];
  const hl = L / 2;
  const hw = W / 2;
  const noseH = NOSE_HEIGHT_RATIO * 2 * p.R;
  const sin = (noseH - p.R) / p.R;
  const mouth = POCKET_PRESETS[preset];
  const S = POCKET_SHAPE;
  const pockets: Pocket[] = [];
  const cornerInset = mouth.corner / Math.SQRT2;
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 0, 1]) {
      const corner = sx !== 0;
      const ax = corner ? sx * Math.SQRT1_2 : 0;
      const ay = corner ? sy * Math.SQRT1_2 : sy;
      const mx = corner ? sx * (hl - cornerInset / 2) : 0;
      const my = corner ? sy * (hw - cornerInset / 2) : sy * hw;
      const hr = corner ? S.cornerHole : S.sideHole;
      const shelf = corner ? S.cornerShelf : S.sideShelf;
      pockets.push({
        id: pockets.length,
        kind: corner ? 'corner' : 'side',
        mx,
        my,
        ax,
        ay,
        halfMouth: (corner ? mouth.corner : mouth.side) / 2,
        hx: mx + ax * (shelf + hr),
        hy: my + ay * (shelf + hr),
        hr,
        back: shelf + 2 * hr - p.R,
      });
    }
  }

  const cushions: Cushion[] = [];
  /** One rail from virtual lip A to lip B with the open side on the left of A->B rotated to `n`. */
  const addRail = (
    rail: RailId,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    nx: number,
    ny: number,
    cutA: number,
    cutB: number,
    kindA: 'corner' | 'side',
    kindB: 'corner' | 'side',
  ): void => {
    const len = Math.hypot(bx - ax, by - ay);
    const tx = (bx - ax) / len;
    const ty = (by - ay) / len;
    const rA = kindA === 'corner' ? S.cornerPoint : S.sidePoint;
    const rB = kindB === 'corner' ? S.cornerPoint : S.sidePoint;
    const trimA = rA * Math.tan((Math.PI - cutA) / 2);
    const trimB = rB * Math.tan((Math.PI - cutB) / 2);
    cushions.push({
      kind: 'line',
      id: cushions.length,
      rail,
      part: 'nose',
      px: ax + tx * trimA,
      py: ay + ty * trimA,
      tx,
      ty,
      len: len - trimA - trimB,
      nx,
      ny,
    });
    const end = (
      ex: number,
      ey: number,
      ox: number,
      oy: number,
      cut: number,
      r: number,
      trim: number,
      kind: 'corner' | 'side',
    ): void => {
      // (ox, oy): direction along the rail toward the pocket. The facing turns away from the table by 180 - cut.
      const phi = Math.PI - cut;
      const fx = ox * Math.cos(phi) - nx * Math.sin(phi);
      const fy = oy * Math.cos(phi) - ny * Math.sin(phi);
      const fnx = nx * Math.cos(phi) + ox * Math.sin(phi);
      const fny = ny * Math.cos(phi) + oy * Math.sin(phi);
      const cx = ex - ox * trim - nx * r;
      const cy = ey - oy * trim - ny * r;
      const bl = Math.hypot(nx + fnx, ny + fny);
      cushions.push({
        kind: 'arc',
        id: cushions.length,
        rail,
        part: 'point',
        cx,
        cy,
        r,
        bx: (nx + fnx) / bl,
        by: (ny + fny) / bl,
        cosHalf: Math.cos(phi / 2),
      });
      const depth = kind === 'corner' ? S.cornerShelf + S.cornerHole : 0.055;
      cushions.push({
        kind: 'line',
        id: cushions.length,
        rail,
        part: 'facing',
        px: ex + fx * trim,
        py: ey + fy * trim,
        tx: fx,
        ty: fy,
        len: depth - trim,
        nx: fnx,
        ny: fny,
      });
    };
    end(ax, ay, -tx, -ty, cutA, rA, trimA, kindA);
    end(bx, by, tx, ty, cutB, rB, trimB, kindB);
  };
  const c = cornerInset;
  const s = mouth.side / 2;
  for (const sy of [-1, 1]) {
    const rail: RailId = sy > 0 ? 'left' : 'right';
    addRail(rail, -hl + c, sy * hw, -s, sy * hw, 0, -sy, S.cornerCut, S.sideCut, 'corner', 'side');
    addRail(rail, s, sy * hw, hl - c, sy * hw, 0, -sy, S.sideCut, S.cornerCut, 'side', 'corner');
  }
  for (const sx of [-1, 1]) {
    addRail(
      sx > 0 ? 'foot' : 'head',
      sx * hl,
      -hw + c,
      sx * hl,
      hw - c,
      -sx,
      0,
      S.cornerCut,
      S.cornerCut,
      'corner',
      'corner',
    );
  }
  return {
    size,
    preset,
    L,
    W,
    halfL: hl,
    halfW: hw,
    noseH,
    reach: p.R * Math.sqrt(1 - sin * sin),
    railWidth: RAIL_WIDTH,
    cushions,
    pockets,
    headX: -L / 4,
    footX: L / 4,
  };
}

/** Pocket whose opening contains this point, or -1. */
export function pocketZone(t: Table, x: number, y: number): number {
  for (const p of t.pockets) {
    const dx = x - p.mx;
    const dy = y - p.my;
    const s = dx * p.ax + dy * p.ay;
    if (s >= -1e-9 && s <= p.back + 0.03 && Math.abs(dx * p.ay - dy * p.ax) <= p.halfMouth) return p.id;
  }
  return -1;
}

export const insideNoses = (t: Table, x: number, y: number): boolean =>
  Math.abs(x) <= t.halfL && Math.abs(y) <= t.halfW;
