import { line, pot } from './build';
import type { Drill, Setup, Spot } from './types';

const FL = 5;
const FR = 2;
const NR = 0;
const RS = 1;
const flip = (s: Setup): Setup => {
  const m = [3, 4, 5, 0, 1, 2];
  const g = s.goal;
  return {
    ...s,
    balls: s.balls.map(([id, x, y]) => [id, x, -y] as const),
    near: s.near === undefined ? undefined : -s.near,
    ideal: { ...s.ideal, a: s.ideal.a ? -s.ideal.a : s.ideal.a },
    goal: {
      ...g,
      pot: g.pot && { ball: g.pot.ball, pocket: g.pot.pocket === undefined ? undefined : m[g.pot.pocket] },
      cueIn: g.cueIn && { ...g.cueIn, y: -g.cueIn.y },
    },
  };
};
/** Alternate sides so that a drill never trains one side only. */
const both = (n: number, make: (i: number) => Setup): Setup[] =>
  Array.from({ length: n }, (_, i) => (i % 2 ? flip(make(i)) : make(i)));

const straight = (ob: number, cue: number): Setup[] =>
  both(10, (i) => pot(line(1 + (i % 9), FL, 37 + (i % 3) * 2, ob, cue), 1 + (i % 9), FL, 2.4, { b: -0.14 }));
const ladder = (cuts: readonly number[], cue: number): Setup[] =>
  both(10, (i) => {
    const c = cuts[Math.floor(i / 2) % cuts.length]!;
    return pot(
      line(1 + (i % 9), FL, 42 + c * 0.14, 1.1, cue, c),
      1 + (i % 9),
      FL,
      1.8 + c * 0.013,
      {},
      `Pot the ${1 + (i % 9)}. ${c}-degree cut.`,
    );
  });

const control = (r: number): Setup[] =>
  both(9, (i) => {
    const kind = Math.floor(i / 3);
    const balls = line(1 + i, FL, 40, 1.8, 1.4);
    if (kind === 0)
      return {
        balls,
        goal: {
          say: `Stop: pot the ${1 + i} and hold the cue ball.`,
          pot: { ball: 1 + i, pocket: FL },
          stop: r,
        },
        ideal: { speed: 2.4, b: -0.13 },
      };
    if (kind === 1)
      return {
        balls,
        goal: {
          say: `Follow: pot the ${1 + i} and roll into the circle.`,
          pot: { ball: 1 + i, pocket: FL },
          cueIn: { x: 3.1, y: 1.25, r: r + 0.15 },
        },
        ideal: { speed: 1.9, b: 0.25 },
      };
    return {
      balls,
      goal: {
        say: `Draw: pot the ${1 + i} and come back into the circle.`,
        pot: { ball: 1 + i, pocket: FL },
        cueIn: { x: 1.2, y: -0.4, r: r + 0.15 },
      },
      ideal: { speed: 3, b: -0.4 },
    };
  });

const lag = (h: number, w: number): Setup[] =>
  Array.from({ length: 10 }, (_, i) => ({
    balls: [[0, -2, i % 2 ? -0.7 : 0.7]] as Spot[],
    goal: {
      say: 'Lag: off the foot rail and back. Closest to the head rail scores most.',
      cueIn: { x: -3.75, y: i % 2 ? -0.7 : 0.7, w, h },
      near: true,
    },
    ideal: { speed: 2.38 },
    near: 0,
  }));

/** One cut, many targets: the same pot to ever different places. */
const wheel = (r: number): Setup[] => {
  const spots: { x: number; y: number; s: Setup['ideal'] }[] = [
    { x: 3.2, y: 0.6, s: { speed: 1.5, b: -0.1 } },
    { x: 2.3, y: 0.4, s: { speed: 1.8 } },
    { x: 1.7, y: 0, s: { speed: 2.25 } },
    { x: 1.2, y: -0.7, s: { speed: 2.65 } },
    { x: 3.1, y: -0.8, s: { speed: 2.6, b: -0.2 } },
    { x: 3.8, y: -0.4, s: { speed: 2.6, b: -0.4 } },
    { x: 0.6, y: 0.3, s: { speed: 2.2, b: 0.25 } },
    { x: -1, y: 0, s: { speed: 2.6, b: 0.25 } },
  ];
  return spots.map((q, i) => ({
    balls: line(1, FL, 45, 1.2, 1.5, 20),
    goal: {
      say: `Same pot, target ${i + 1} of 8.`,
      pot: { ball: 1, pocket: FL },
      cueIn: { x: q.x, y: q.y, r },
    },
    ideal: q.s,
  }));
};

const L_BALLS: Spot[] = [
  [1, 1, 1],
  [2, 1.7, 1],
  [3, 2.4, 1],
  [4, 2.4, 0.3],
  [5, 2.4, -0.4],
  [6, 2.4, -1.1],
];
const ell = (n: number): Setup[] => [
  {
    balls: [[0, 0.4, 0], ...L_BALLS.slice(0, n)],
    goal: { say: `Clear all ${n} in number order without a miss.`, run: 'rotation' },
    ideal: { speed: 1.7 },
  },
];
const circle = (n: number, r: number, any: boolean): Setup[] => [
  {
    balls: [
      [0, 0, 0],
      ...Array.from({ length: n }, (_, i): Spot => {
        const a = ((i + 0.5) * 2 * Math.PI) / n;
        return [i + 1, r * Math.cos(a), Math.min(1.75, r) * Math.sin(a)];
      }),
    ],
    goal: {
      say: `Clear the circle${any ? ', any order' : ' in number order'}.`,
      run: any ? 'any' : 'rotation',
    },
    ideal: { speed: 1.7 },
  },
];

const rails = (d: number, cue: Spot): Setup[] =>
  both(8, (i) =>
    pot(
      [cue, [1 + i, 3.9 - d - (i % 4) * 0.25, 1.79]],
      1 + i,
      FL,
      1.8,
      {},
      `Pot the ${1 + i} along the rail.`,
    ),
  );

const banks = (list: [Spot, Spot, number, number][]): Setup[] =>
  both(8, (i) => {
    const [c, o, pocket, speed] = list[Math.floor(i / 2) % list.length]!;
    return pot([c, o], o[0], pocket, speed, {}, `Bank the ${o[0]}.`);
  });
const kicks = (n: 1 | 2, gap: number): Setup[] =>
  both(8, (i) => {
    const x = -1.5 + (i % 4) * 0.2;
    return n === 1
      ? {
          balls: [
            [0, x, -0.5],
            [9, x + 1.5, -0.5],
            [1, x + gap, -0.5],
          ],
          goal: { say: 'Kick off one rail and hit the 1.', hit: 1, rails: [1, 1] },
          ideal: { speed: 2.2 },
          near: -45,
        }
      : {
          balls: [
            [0, x, 0.4],
            [9, x + 0.35, 0.72],
            [8, x + 0.35, 0.1],
            [1, x + gap, 0.9],
          ],
          goal: { say: 'Kick off two rails or more and hit the 1.', hit: 1, rails: [2, 4] },
          ideal: { speed: 2.8 },
        };
  });
const jumps = (gap: number, far: number): Setup[] =>
  both(8, (i) => {
    const y = 0.2 + (i % 4) * 0.2;
    return {
      balls: [
        [0, -1, y],
        [8, -1 + gap, y + 0.03],
        [1, -1 + far, y],
      ],
      goal: { say: 'Jump the 8 and hit the 1.', hit: 1, avoid: [8], jump: true },
      ideal: { speed: 3.7, elevation: 45, cue: 'jump' },
      near: 0,
    };
  });

const rack = (y: number): Spot[] => {
  const d = 0.18004;
  const rows = [[1], [2, 3], [4, 9, 5], [6, 7], [8]];
  return [
    [0, -2.06, y],
    ...rows.flatMap((r, i) =>
      r.map((id, k): Spot => [id, 2 + i * d * Math.cos(Math.PI / 6), (k - (r.length - 1) / 2) * d]),
    ),
  ];
};
const breaks = (spread: number, hold: boolean): Setup[] =>
  Array.from({ length: 5 }, (_, i) => ({
    balls: rack(i % 2 ? 0.9 : -0.9),
    goal: {
      say: `Break: ${spread} balls to the rails${hold ? ', cue ball in the middle' : ', no scratch'}.`,
      hit: 1,
      spread,
      ...(hold ? { cueIn: { x: 0, y: 0, w: 2.4, h: 1.75 } } : {}),
    },
    ideal: { speed: hold ? 8 : 8.4, b: hold ? 0.05 : 0, cue: 'break' },
  }));

export const DRILLS: readonly Drill[] = [
  {
    id: 'straight-in',
    title: 'Straight-in',
    goal: 'Build a straight stroke. Any fault shows here first.',
    scoring: 'One point a pot, out of ten.',
    levels: [
      { name: 'Short', setups: straight(1.4, 1.4) },
      { name: 'Medium', setups: straight(1.8, 2.4) },
      { name: 'Long', setups: straight(2.2, 3.2) },
    ],
  },
  {
    id: 'cut-ladder',
    title: 'Cut ladder',
    goal: 'Step from thick to thin cuts on both sides.',
    scoring: 'One point a pot, out of ten.',
    levels: [
      { name: '10 to 40°', setups: ladder([10, 18, 26, 33, 40], 1.3) },
      { name: '15 to 55°', setups: ladder([15, 25, 35, 45, 55], 1.6) },
      { name: '30 to 65°', setups: ladder([30, 40, 50, 58, 65], 2) },
    ],
  },
  {
    id: 'stop-follow-draw',
    title: 'Stop, follow, draw',
    goal: 'Pot the ball and choose where the cue ball goes.',
    scoring: 'One point when the pot and the cue ball are both right, out of nine.',
    levels: [
      { name: 'Wide targets', setups: control(0.85) },
      { name: 'Medium', setups: control(0.6) },
      { name: 'Tight', setups: control(0.38) },
    ],
  },
  {
    id: 'lag',
    title: 'Lag',
    goal: 'Learn what one speed feels like: two table lengths exactly.',
    scoring: 'Up to ten points a shot for finishing near the head rail, out of 100.',
    levels: [
      { name: 'Wide', setups: lag(1.2, 1.3) },
      { name: 'Medium', setups: lag(1, 0.8) },
      { name: 'Tight', setups: lag(0.8, 0.45) },
    ],
  },
  {
    id: 'wagon-wheel',
    title: 'Wagon wheel',
    goal: 'One simple cut, eight different places for the cue ball.',
    scoring: 'One point a target reached, out of eight.',
    levels: [
      { name: 'Wide', setups: wheel(0.95) },
      { name: 'Medium', setups: wheel(0.65) },
      { name: 'Tight', setups: wheel(0.42) },
    ],
  },
  {
    id: 'l-drill',
    title: 'L-drill',
    goal: 'Six balls in an L. Pot them in order with small cue-ball moves.',
    scoring: 'One point a ball until you miss.',
    levels: [
      { name: 'Three balls', setups: ell(3) },
      { name: 'Four balls', setups: ell(4) },
      { name: 'All six', setups: ell(6) },
    ],
  },
  {
    id: 'circle',
    title: 'Circle drill',
    goal: 'Start in the middle of a ring and clear it without a miss.',
    scoring: 'One point a ball until you miss.',
    levels: [
      { name: 'Six, any order', setups: circle(6, 1.3, true) },
      { name: 'Eight, any order', setups: circle(8, 1.3, true) },
      { name: 'Eight in order', setups: circle(8, 1.3, false) },
    ],
  },
  {
    id: 'rail-shots',
    title: 'Rail shots',
    goal: 'Pot balls that sit against the cushion.',
    scoring: 'One point a pot, out of eight.',
    levels: [
      { name: 'Close', setups: rails(0.8, [0, 1.6, 0.9]) },
      { name: 'Medium', setups: rails(1.2, [0, 0.7, 0.6]) },
      { name: 'Long', setups: rails(1.7, [0, -0.6, 0.4]) },
    ],
  },
  {
    id: 'banks',
    title: 'Banks',
    goal: 'Learn how your rails rebound at one medium speed.',
    scoring: 'One point a bank, out of eight.',
    levels: [
      {
        name: 'Across the side',
        setups: banks([
          [[0, 0.55, -0.7], [1, 0.75, 0.7], RS, 2.4],
          [[0, -0.55, -0.6], [2, -0.75, 0.8], RS, 2.4],
          [[0, 0.45, -0.4], [3, 0.6, 0.9], RS, 2.4],
        ]),
      },
      {
        name: 'To the corner',
        setups: banks([
          [[0, 0.9, -0.6], [4, 1.7, 0.7], FR, 2.6],
          [[0, 0.7, -0.3], [5, 1.5, 0.9], FR, 2.6],
        ]),
      },
      {
        name: 'Long way',
        setups: banks([
          [[0, 0.4, -1], [6, 1.3, 0.3], FR, 2.8],
          [[0, -2, 0.2], [7, -1.1, 1.1], NR, 2.8],
        ]),
      },
    ],
  },
  {
    id: 'kicks',
    title: 'Kicks',
    goal: 'Reach a hidden ball off the rails.',
    scoring: 'One point a hit, out of eight.',
    levels: [
      { name: 'One rail, near', setups: kicks(1, 2.6) },
      { name: 'One rail, far', setups: kicks(1, 3.8) },
      { name: 'Two rails', setups: kicks(2, 3) },
    ],
  },
  {
    id: 'jumps',
    title: 'Jumps',
    goal: 'Clear a blocking ball cleanly and hit the one behind it.',
    scoring: 'One point a clean jump, out of eight.',
    levels: [
      { name: 'Room to land', setups: jumps(1.1, 3) },
      { name: 'Closer blocker', setups: jumps(0.95, 2.7) },
      { name: 'Long target', setups: jumps(1.1, 4) },
    ],
  },
  {
    id: 'break',
    title: 'Break practice',
    goal: 'A square hit first, speed second.',
    scoring: 'One point a good break, out of five.',
    levels: [
      { name: 'Four to the rails', setups: breaks(4, false) },
      { name: 'Six to the rails', setups: breaks(6, false) },
      { name: 'Six, cue ball held', setups: breaks(6, true) },
    ],
  },
  {
    id: 'ghost',
    title: 'Ghost-ball 9-ball',
    goal: 'Play a perfect opponent. You get ball in hand after the break; clear the table in order or the ghost wins.',
    scoring: 'One point a ball. Clear them all to beat the ghost.',
    levels: [3, 5, 9].map((n) => ({
      name: `${n} balls`,
      setups: [
        {
          balls: rack(-0.9).filter(([id]) => id === 0 || id === 9 || id < n),
          goal: { say: 'Break. Then take ball in hand and run out in order.', run: 'rotation' as const },
          ideal: { speed: n === 9 ? 8.4 : 6, cue: 'break' as const },
        },
      ],
    })),
  },
];
export const GHOST = 'ghost';
