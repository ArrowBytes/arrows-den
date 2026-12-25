import { line, pot } from './build';
import type { Lesson } from './types';

const FL = 5; // far left corner
const FR = 2;
const LS = 4;
const RS = 1;

export const LESSONS: readonly Lesson[] = [
  {
    id: 'first-shot',
    title: 'Controls and your first shot',
    text: [
      'Tap a ball to point the cue at it. Drag left or right to turn the aim; slow drags turn it finely, and Shift makes it finer still. On a phone, the strip under the table does the same.',
      'The orange line shows where the object ball will go. When it runs into a pocket, press Shoot. You do not need power: a soft shot forgives more.',
    ],
    figure: 'controls',
    demo: pot(line(1, FL, 40, 1.2, 1.6, 8), 1, FL, 1.6),
    guided: pot(line(1, FL, 40, 1.2, 1.6, 8), 1, FL, 1.6),
    tests: [
      pot(line(2, FR, -40, 1, 1.4, -6), 2, FR, 1.6),
      pot(line(3, FL, 35, 1.2, 1.6, 12), 3, FL, 1.6),
      pot(line(4, FR, -45, 1.1, 1.8, -10), 4, FR, 1.6),
    ],
    pass: 2,
  },
  {
    id: 'stance',
    title: 'Stance, bridge, grip and routine',
    text: [
      'This site cannot see you and cannot correct your body. Use this page at a real table, with a friend or a phone camera to check you.',
      'Stance: feet about shoulder width, weight even, front knee slightly bent. Your head goes down over the cue so that your dominant eye, or the point between your eyes, sits above the shaft.',
      'Bridge: a firm hand flat on the cloth, 20 to 25 cm from the cue ball. An open V bridge is enough for most shots. Grip: hold the cue as you would a small bird, with the forearm hanging straight down at contact.',
      'Routine, the same every time: stand behind the shot and choose the line and speed. Step in and get down on that line. Take two or three slow practice strokes. Pause, look at the object ball, then stroke through and stay down.',
    ],
    figure: 'stance',
    demo: pot(line(1, FL, 38, 1.6, 2, 0), 1, FL, 2.3, { b: -0.13 }, 'Watch the straight follow-through.'),
    guided: pot(
      line(1, FL, 38, 1.6, 2, 0),
      1,
      FL,
      2.3,
      { b: -0.13 },
      'Try the routine: choose the line standing (camera 2), then get down (camera 1) and shoot.',
    ),
    tests: [
      {
        ask: 'When do you decide the aim?',
        options: [
          'Once you are down on the shot',
          'Standing behind it, before you bend',
          'During the final stroke',
        ],
        answer: 1,
        why: 'Aim standing, where you can see the whole line. Getting down on a chosen line is easier than finding it from below.',
      },
      {
        ask: 'Where should your forearm be as the tip meets the ball?',
        options: ['Hanging straight down', 'Well forward of the elbow', 'Well behind the elbow'],
        answer: 0,
        why: 'A vertical forearm at contact keeps the tip moving level through the ball.',
      },
      {
        ask: 'What are your eyes on during the final forward stroke?',
        options: ['The cue tip', 'Your bridge hand', 'The object ball'],
        answer: 2,
        why: 'Most good players settle on the object ball, the thing they mean to hit.',
      },
      pot(line(5, FR, -38, 1.6, 2, 0), 5, FR, 2.3, { b: -0.13 }),
    ],
    pass: 3,
  },
  {
    id: 'straight',
    title: 'Straight shots and centre ball',
    text: [
      'A straight shot is the best test of your stroke. There is only one line, and any sideways error in the cue shows at once.',
      'Strike the vertical centre line of the cue ball, half a tip low so that it does not follow the ball into the pocket. Even a small amount of accidental sidespin pushes the cue ball off line and turns the object ball.',
    ],
    figure: 'tips',
    demo: pot(line(1, FL, 40, 1.8, 2.2), 1, FL, 2.3, { b: -0.13 }),
    guided: pot(line(1, FL, 40, 1.8, 2.2), 1, FL, 2.3, { b: -0.13 }),
    tests: [
      pot(line(2, FL, 38, 1.8, 2.2), 2, FL, 2.3, { b: -0.13 }),
      pot(line(3, FR, -38, 2, 2.4), 3, FR, 2.3, { b: -0.13 }),
      pot(line(4, FR, -34, 2, 2), 4, FR, 2.3, { b: -0.13 }),
      pot(line(5, FL, 34, 2.2, 2.6), 5, FL, 2.3, { b: -0.13 }),
    ],
    pass: 3,
  },
  {
    id: 'ghost-ball',
    title: 'Ghost-ball aiming',
    text: [
      'Imagine a ball frozen to the object ball on the exact opposite side from the pocket. Send the middle of the cue ball to the middle of that ghost ball.',
      'The usual mistake is aiming at the contact point itself. The cue ball is as wide as the object ball, so that always hits too thick.',
    ],
    figure: 'ghost',
    demo: pot(line(1, FL, 40, 1.3, 1.8, 25), 1, FL, 1.8),
    guided: pot(line(1, FL, 40, 1.3, 1.8, 25), 1, FL, 1.8),
    tests: [
      pot(line(2, FL, 35, 1.2, 1.6, 20), 2, FL, 1.8),
      pot(line(3, FR, -40, 1.2, 1.6, -22), 3, FR, 1.8),
      pot(line(4, FL, 42, 1.4, 1.8, 30), 4, FL, 1.9),
      pot(line(6, FR, -36, 1.3, 1.8, -28), 6, FR, 1.9),
    ],
    pass: 3,
  },
  {
    id: 'fractions',
    title: 'Contact points and fractions',
    text: [
      'Seen from the cue ball, every cut covers part of the object ball. Straight is a full hit. A half-ball hit covers half and cuts the ball 30 degrees: aim the centre of the cue at the edge of the ball.',
      'Three-quarter is about 14 degrees and quarter-ball about 49. Learn those pictures and judge everything else between them.',
    ],
    figure: 'fractions',
    demo: pot(line(1, FL, 42, 1.3, 1.8, 30), 1, FL, 1.8, {}, 'A half-ball hit.'),
    guided: pot(
      line(1, FL, 42, 1.3, 1.8, 30),
      1,
      FL,
      1.8,
      {},
      'Half ball: put the aim line on the edge of the 1.',
    ),
    tests: [
      {
        ask: 'Which fraction gives a cut of about 30 degrees?',
        options: ['Three-quarter ball', 'Half ball', 'Quarter ball'],
        answer: 1,
        why: 'Half the ball covered means the line of centres is 30 degrees off your line.',
      },
      pot(line(2, FL, 40, 1.2, 1.6, 14.5), 2, FL, 1.8, {}, 'Three-quarter hit: pot the 2.'),
      pot(line(3, FR, -42, 1.2, 1.6, -30), 3, FR, 1.8, {}, 'Half-ball hit: pot the 3.'),
      pot(line(4, FR, -45, 1, 1.4, -48), 4, FR, 2.2, {}, 'Quarter-ball hit: pot the 4.'),
    ],
    pass: 3,
  },
  {
    id: 'cuts',
    title: 'Cut angles from thick to thin',
    text: [
      'The thinner the cut, the smaller the target and the less speed passes to the object ball. A 60-degree cut gives it only half the cue ball’s speed.',
      'So hit thin cuts a little firmer, and expect the cue ball to keep moving. Under pressure most players hit thin cuts too thick.',
    ],
    figure: 'fractions',
    demo: pot(line(1, FL, 48, 1.1, 1.6, 52), 1, FL, 2.4),
    guided: pot(line(1, FL, 48, 1.1, 1.6, 52), 1, FL, 2.4),
    tests: [
      pot(line(2, FL, 42, 1.2, 1.6, 15), 2, FL, 1.8),
      pot(line(3, FR, -42, 1.2, 1.6, -30), 3, FR, 1.9),
      pot(line(4, FL, 45, 1.1, 1.5, 42), 4, FL, 2.1),
      pot(line(5, FR, -48, 1, 1.4, -52), 5, FR, 2.4),
      pot(line(6, FL, 52, 0.9, 1.3, 60), 6, FL, 2.8),
    ],
    pass: 3,
  },
  {
    id: 'speed',
    title: 'Speed control and lagging',
    text: [
      'Speed decides where the cue ball stops, how wide the pocket plays, and how much a ball is thrown. It is the skill most players practise least.',
      'Rolling distance grows with the square of speed: hit twice as hard and the ball goes nearly four times as far. In the lag, roll the ball to the foot rail and back so that it stops close to the head rail.',
    ],
    figure: 'speed',
    demo: {
      balls: [[0, -2, 0.6]],
      goal: {
        say: 'Lag to the foot rail and back to the head rail.',
        cueIn: { x: -3.55, y: 0.6, w: 0.45, h: 1.3 },
      },
      ideal: { speed: 2.33 },
      near: 0,
    },
    guided: {
      balls: [[0, -2, 0.6]],
      goal: {
        say: 'Lag: off the foot rail, then stop in the green box.',
        cueIn: { x: -3.5, y: 0.6, w: 0.5, h: 1.3 },
      },
      ideal: { speed: 2.33 },
      near: 0,
    },
    tests: [
      {
        balls: [[0, -2, 0.6]],
        goal: { say: 'Lag into the box at the head rail.', cueIn: { x: -3.4, y: 0.6, w: 0.6, h: 1.3 } },
        ideal: { speed: 2.33 },
        near: 0,
      },
      {
        balls: [[0, -2, -0.6]],
        goal: { say: 'Lag into the box at the head rail.', cueIn: { x: -3.4, y: -0.6, w: 0.6, h: 1.3 } },
        ideal: { speed: 2.33 },
        near: 0,
      },
      {
        balls: [[0, -3, 0]],
        goal: {
          say: 'Roll the cue ball into the box, without touching the foot rail.',
          rails: [0, 0],
          cueIn: { x: 2.6, y: 0, w: 0.9, h: 1 },
        },
        ideal: { speed: 1.02 },
        near: 0,
      },
      {
        balls: [[0, -3, 0]],
        goal: { say: 'Stop in the middle of the table.', cueIn: { x: 0, y: 0, w: 0.7, h: 1 } },
        ideal: { speed: 1.4 },
        near: 0,
      },
    ],
    pass: 3,
  },
  {
    id: 'stop-follow-draw',
    title: 'Stop, stun, follow and draw',
    text: [
      'On a straight shot the cue ball gives all its forward motion to the object ball. Only its spin is left. No spin, and it stops dead. Topspin rolls it on. Backspin pulls it back.',
      'The cloth turns backspin into forward roll on the way. A stop shot over a long distance therefore needs a lower tip or more speed than a short one.',
    ],
    figure: 'tips',
    demo: {
      balls: line(1, FL, 40, 1.6, 1.8),
      goal: { say: 'Stop shot.', pot: { ball: 1, pocket: FL }, stop: 0.35 },
      ideal: { speed: 2.6, b: -0.16 },
    },
    guided: {
      balls: line(1, FL, 40, 1.6, 1.8),
      goal: {
        say: 'Pot the 1 and stop the cue ball where it hits.',
        pot: { ball: 1, pocket: FL },
        stop: 0.45,
      },
      ideal: { speed: 2.6, b: -0.16 },
      tip: 'Half a tip below centre, medium speed.',
    },
    tests: [
      {
        balls: line(2, FR, -40, 1.6, 1.8),
        goal: {
          say: 'Stop shot: pot the 2 and stay within the length of a hand.',
          pot: { ball: 2, pocket: FR },
          stop: 0.6,
        },
        ideal: { speed: 2.6, b: -0.16 },
      },
      {
        balls: line(3, FL, 40, 1.8, 1.6),
        goal: {
          say: 'Follow: pot the 3 and roll into the circle.',
          pot: { ball: 3, pocket: FL },
          cueIn: { x: 3.2, y: 1.3, r: 0.75 },
        },
        ideal: { speed: 1.9, b: 0.3 },
      },
      {
        balls: line(4, FL, 40, 1.8, 1.4),
        goal: {
          say: 'Draw: pot the 4 and pull back into the circle.',
          pot: { ball: 4, pocket: FL },
          cueIn: { x: 1.2, y: -0.4, r: 0.75 },
        },
        ideal: { speed: 3, b: -0.4 },
      },
      {
        balls: line(5, FR, -40, 1.8, 1.4),
        goal: {
          say: 'Draw again: pot the 5 and pull back into the circle.',
          pot: { ball: 5, pocket: FR },
          cueIn: { x: 1.2, y: 0.4, r: 0.75 },
        },
        ideal: { speed: 3, b: -0.4 },
      },
    ],
    pass: 2,
  },
  {
    id: 'tangent',
    title: 'Tangent line and the 30-degree rule',
    text: [
      'With no topspin or backspin at contact, the cue ball leaves at a right angle to the object ball’s path. That is the tangent line.',
      'A rolling cue ball bends forward from it. For any cut from about a quarter to a three-quarter hit, it ends up about 30 degrees off its original line. Make a peace sign: one finger along the shot, the other shows the way out.',
    ],
    figure: 'tangent',
    demo: {
      balls: line(1, FL, 60, 0.9, 1.8, 30),
      goal: { say: 'A rolling half-ball hit.', pot: { ball: 1, pocket: FL } },
      ideal: { speed: 1.8, b: 0.25 },
    },
    guided: {
      balls: line(1, FL, 60, 0.9, 1.8, 30),
      goal: {
        say: 'Pot the 1 with a rolling cue ball and watch it follow the 30-degree line.',
        pot: { ball: 1, pocket: FL },
      },
      ideal: { speed: 1.8, b: 0.25 },
    },
    tests: [
      {
        ask: 'You hit a half-ball cut with a rolling cue ball. Where does it go?',
        options: ['Straight on', 'About 30 degrees off its first line', 'At a right angle to its first line'],
        answer: 1,
        why: 'Rolling cue balls leave at about 30 degrees over a wide range of hits.',
      },
      {
        balls: line(2, FL, 60, 0.9, 1.6, 30),
        goal: {
          say: 'Follow the 30-degree line: pot the 2 and finish in the box.',
          pot: { ball: 2, pocket: FL },
          cueIn: { x: 3.4, y: 0.3, w: 0.6, h: 1 },
        },
        ideal: { speed: 1.25, b: 0.25 },
      },
      {
        balls: line(3, LS, 90, 1, 1.4, -30),
        goal: {
          say: 'Stun along the tangent line: pot the 3 in the side and finish in the box.',
          pot: { ball: 3, pocket: LS },
          cueIn: { x: -1.6, y: 0.85, w: 1, h: 0.6 },
        },
        ideal: { speed: 2.6, b: -0.18 },
      },
      {
        balls: line(4, RS, -90, 1, 1.4, 30),
        goal: {
          say: 'Stun again: pot the 4 in the side and finish in the box.',
          pot: { ball: 4, pocket: RS },
          cueIn: { x: -1.6, y: -0.85, w: 1, h: 0.6 },
        },
        ideal: { speed: 2.6, b: -0.18 },
      },
    ],
    pass: 3,
    aids: ['tangent', 'thirty'],
  },
  {
    id: 'throw',
    title: 'Throw and how to allow for it',
    text: [
      'The balls rub as they touch, and the cue ball drags the object ball a little in the direction it is moving. The ball goes thicker than the ghost-ball line says, by up to about five degrees.',
      'Throw is largest on slow, stunned, roughly half-ball hits. Speed, follow and draw all reduce it. The cure is simple: cut slow half-ball shots slightly thinner than they look.',
    ],
    figure: 'throw',
    demo: pot(
      line(1, FL, 40, 2.2, 1.4, 32),
      1,
      FL,
      1.8,
      { b: -0.1 },
      'A slow stun cut. The line is a little thinner than the ghost ball.',
    ),
    guided: pot(line(1, FL, 40, 2.2, 1.4, 32), 1, FL, 1.8, { b: -0.1 }),
    tests: [
      {
        ask: 'A slow half-ball cut keeps missing on the thick side. What should you change?',
        options: ['Aim thinner', 'Aim thicker', 'Hit it slower'],
        answer: 0,
        why: 'Throw carries the ball to the thick side, so aim a touch thinner.',
      },
      pot(line(2, FL, 38, 2, 1.4, 30), 2, FL, 1.8),
      pot(line(3, FR, -38, 2, 1.4, -30), 3, FR, 1.8),
      pot(line(4, FL, 42, 2, 1.4, 36), 4, FL, 1.9),
    ],
    pass: 3,
    aids: ['effects'],
  },
  {
    id: 'sidespin',
    title: 'Sidespin, squirt and swerve',
    text: [
      'Hitting left or right of centre does three things you did not ask for. The cue ball squirts off to the other side. It then swerves back a little. And its spin throws the object ball.',
      'Those errors change with speed, distance and cue. Avoid sidespin until you miss few centre-ball shots. Its real job is changing the angle off a rail when speed and height alone cannot give you position.',
    ],
    figure: 'squirt',
    demo: {
      balls: line(1, FL, 50, 1.2, 1.6, 10),
      goal: { say: 'Running side widens the rebound.', pot: { ball: 1, pocket: FL } },
      ideal: { speed: 2.2, a: 0.35, b: 0.1 },
    },
    guided: {
      balls: line(1, FL, 50, 1.2, 1.6, 10),
      goal: {
        say: 'Pot the 1 with one tip of right side. Notice how far the aim line sits from the ghost ball.',
        pot: { ball: 1, pocket: FL },
      },
      ideal: { speed: 2.2, a: 0.25 },
      tip: 'One tip right.',
    },
    tests: [
      {
        ask: 'You hit the cue ball on its right side. Which way does it start?',
        options: ['A little to the left', 'A little to the right', 'Exactly along the cue'],
        answer: 0,
        why: 'That is squirt: the ball is pushed away from the side you strike.',
      },
      {
        ask: 'When is sidespin worth its cost?',
        options: ['On most cuts', 'To change the angle off a rail for position', 'To make a long pot safer'],
        answer: 1,
        why: 'It almost never helps the pot. It is a position tool.',
      },
      pot(
        line(2, FR, -45, 1, 1.2, -10),
        2,
        FR,
        2,
        { a: 0 },
        'Pot the 2. Choose whether you need side at all.',
      ),
      pot(line(3, FL, 45, 1, 1.2, 10), 3, FL, 2, { a: 0 }, 'Pot the 3 the simple way.'),
    ],
    pass: 3,
    aids: ['effects'],
  },
  {
    id: 'rail-shots',
    title: 'Rail shots and frozen balls',
    text: [
      'A ball on the rail can still be potted. Hit the ball and the cushion at the same moment, or the cushion a hair first. Medium-soft speed keeps the pocket open.',
      'When the cue ball is on the rail, the cue has to rise over the wood. That makes accidental side much more costly, so shorten the bridge, strike close to centre and keep it smooth.',
    ],
    figure: 'rail',
    demo: pot(
      [
        [0, 0.6, 0.5],
        [1, 2.4, 1.79],
      ],
      1,
      FL,
      1.8,
    ),
    guided: pot(
      [
        [0, 0.6, 0.5],
        [1, 2.4, 1.79],
      ],
      1,
      FL,
      1.8,
      {},
      'Pot the 1 along the rail.',
    ),
    tests: [
      pot(
        [
          [0, 0.8, -0.4],
          [2, 2.6, -1.79],
        ],
        2,
        FR,
        1.8,
        {},
        'Pot the 2 along the rail.',
      ),
      pot(
        [
          [0, 1.2, 0.8],
          [3, 2.9, 1.79],
        ],
        3,
        FL,
        1.8,
        {},
        'Pot the 3 along the rail.',
      ),
      pot(
        [
          [0, -0.4, -1.79],
          [4, 2.7, -1.5],
        ],
        4,
        FR,
        2,
        {},
        'The cue ball is on the rail. Pot the 4.',
      ),
      pot(
        [
          [0, 0.4, 1.79],
          [5, 2.9, 1.5],
        ],
        5,
        FL,
        2,
        {},
        'From the rail again: pot the 5.',
      ),
    ],
    pass: 2,
  },
  {
    id: 'position',
    title: 'Position play: angles, zones, three ahead',
    text: [
      'Plan three balls at a time: the one you pot, the one you want next, and the one after that. The third tells you which side of the second to be on.',
      'Play for an area, not a spot. A small angle lets the cue ball move naturally; dead straight leaves you stuck. Where you can, bring the cue ball in along the line of the next shot, so that wrong speed still leaves an angle.',
    ],
    figure: 'angles',
    demo: {
      balls: [...line(1, FL, 45, 1.2, 1.5, 20), [2, 2.4, -1], [3, -1, 0.6]],
      goal: {
        say: 'Pot the 1 and come round for the 2.',
        pot: { ball: 1, pocket: FL },
        cueIn: { x: 1.6, y: -0.1, r: 1 },
      },
      ideal: { speed: 2.3 },
    },
    guided: {
      balls: [...line(1, FL, 45, 1.2, 1.5, 20), [2, 2.4, -1], [3, -1, 0.6]],
      goal: {
        say: 'Pot the 1 and finish in the circle, ready for the 2.',
        pot: { ball: 1, pocket: FL },
        cueIn: { x: 1.6, y: -0.1, r: 1 },
      },
      ideal: { speed: 2.3 },
    },
    tests: [
      {
        ask: 'Why play for an angle rather than a dead straight shot?',
        options: [
          'Straight shots are harder to pot',
          'An angle lets the cue ball travel to the next ball',
          'It looks better',
        ],
        answer: 1,
        why: 'From dead straight the cue ball can only go forward or back.',
      },
      {
        balls: [...line(1, FR, -45, 1.2, 1.5, -20), [2, 2.4, 1]],
        goal: {
          say: 'Pot the 1 and finish in the circle for the 2.',
          pot: { ball: 1, pocket: FR },
          cueIn: { x: 1.6, y: 0.1, r: 1 },
        },
        ideal: { speed: 2.3 },
      },
      {
        balls: [...line(1, LS, 90, 1, 1.4, -20), [2, -2.8, 0.8]],
        goal: {
          say: 'Pot the 1 in the side and drift into the box for the 2.',
          pot: { ball: 1, pocket: LS },
          cueIn: { x: -1.3, y: 0.5, w: 1, h: 1 },
        },
        ideal: { speed: 2.6, b: -0.18 },
      },
      {
        balls: [
          [0, 1.4, 0],
          [1, 2.7, 0.9],
          [2, 2.9, -1],
        ],
        goal: { say: 'Run both balls: the 1, then the 2.', run: 'rotation' },
        ideal: { speed: 1.8 },
      },
    ],
    pass: 2,
    aids: ['landing'],
  },
  {
    id: 'banks',
    title: 'Bank shots',
    text: [
      'A ball leaves the rail at nearly the angle it arrived, so the mirror picture is the starting point. Imagine the pocket reflected in the rail and aim at that reflection.',
      'Real rails differ from the mirror. Hard hits rebound shorter, soft rolling hits rebound longer, and spin from a cut changes both. Pick one medium speed and learn how it behaves.',
    ],
    figure: 'diamonds',
    demo: pot(
      [
        [0, 0.55, -0.7],
        [1, 0.75, 0.7],
      ],
      1,
      RS,
      2.4,
      {},
      'Bank the 1 across the table into the right side.',
    ),
    guided: pot(
      [
        [0, 0.55, -0.7],
        [1, 0.75, 0.7],
      ],
      1,
      RS,
      2.4,
      {},
      'Bank the 1 across into the right side.',
    ),
    tests: [
      pot(
        [
          [0, -0.55, -0.6],
          [2, -0.75, 0.8],
        ],
        2,
        RS,
        2.4,
        {},
        'Bank the 2 into the right side.',
      ),
      pot(
        [
          [0, 0.5, 0.6],
          [3, 0.7, -0.8],
        ],
        3,
        LS,
        2.4,
        {},
        'Bank the 3 into the left side.',
      ),
      pot(
        [
          [0, 0.9, -0.6],
          [4, 1.7, 0.7],
        ],
        4,
        FR,
        2.6,
        {},
        'Bank the 4 off the left rail into the far right corner.',
      ),
    ],
    pass: 1,
    aids: ['diamonds'],
  },
  {
    id: 'kicks',
    title: 'Kick shots and the diamond system',
    text: [
      'When a ball is hidden, send the cue ball off a rail first. For one rail, use the mirror: aim at the reflection of the ball. The diamonds on the wood are your ruler.',
      'For three rails, the corner-five system: cue-ball number minus arrival number gives the diamond to aim through. It assumes medium speed and a little running side, so treat it as a first guess and adjust. The diamond card compares it with what the simulation does.',
    ],
    figure: 'diamonds',
    demo: {
      balls: [
        [0, -1.5, -0.6],
        [5, 0, -0.6],
        [1, 1.6, -0.6],
      ],
      goal: { say: 'Kick off one rail to the 1.', hit: 1, rails: [1, 1] },
      ideal: { speed: 2.2 },
      near: -45,
    },
    guided: {
      balls: [
        [0, -1.5, -0.6],
        [5, 0, -0.6],
        [1, 1.6, -0.6],
      ],
      goal: { say: 'The 5 blocks you. Kick off one rail and hit the 1.', hit: 1, rails: [1, 1] },
      ideal: { speed: 2.2 },
      near: -45,
    },
    tests: [
      {
        ask: 'Corner-five: your cue ball counts 5 and you want to arrive at 2 on the third rail. Where do you aim on the first?',
        options: ['At 2', 'At 3', 'At 7'],
        answer: 1,
        why: 'Five minus two is three.',
      },
      {
        balls: [
          [0, -1.4, 0.7],
          [5, 0, 0.7],
          [2, 1.5, 0.7],
        ],
        goal: { say: 'Kick off one rail and hit the 2.', hit: 2, rails: [1, 1] },
        ideal: { speed: 2.2 },
        near: 45,
      },
      {
        balls: [
          [0, -2, 0.3],
          [5, -0.5, 0.2],
          [3, 1.4, 0.2],
        ],
        goal: { say: 'Reach the 3 by any rail.', hit: 3, rails: [1, 3] },
        ideal: { speed: 2.2 },
        near: 45,
      },
      {
        balls: [
          [0, -3, 1],
          [5, -1.8, 0.8],
          [4, 1, 0.4],
        ],
        goal: { say: 'Reach the 4 by any rail.', hit: 4, rails: [1, 3] },
        ideal: { speed: 2.4 },
        near: 20,
      },
    ],
    pass: 2,
    aids: ['diamonds'],
  },
  {
    id: 'combinations',
    title: 'Combinations, caroms and tickies',
    text: [
      'In a combination the first ball becomes the cue ball. Find the ghost ball for the last ball, then send the first ball there. Errors multiply, so save it for balls close together or close to a pocket.',
      'A carom sends the cue ball off one ball into another; use the tangent line to see it. A ticky hits the rail just before the ball, then the rail again.',
    ],
    figure: 'ghost',
    demo: {
      balls: [
        [0, 1.4, 0.2],
        [1, 2.6, 1],
        [9, 3.45, 1.55],
      ],
      goal: { say: 'Send the 1 into the 9.', hit: 1, pot: { ball: 9, pocket: FL } },
      ideal: { speed: 2 },
    },
    guided: {
      balls: [
        [0, 1.4, 0.2],
        [1, 2.6, 1],
        [9, 3.45, 1.55],
      ],
      goal: { say: 'Hit the 1 first and pot the 9.', hit: 1, pot: { ball: 9, pocket: FL } },
      ideal: { speed: 2 },
    },
    tests: [
      {
        balls: [
          [0, 1.6, -0.3],
          [2, 2.8, -1.1],
          [9, 3.5, -1.6],
        ],
        goal: { say: 'Combination: hit the 2 first and pot the 9.', hit: 2, pot: { ball: 9, pocket: FR } },
        ideal: { speed: 2 },
      },
      {
        balls: [
          [0, 1.2, 0.4],
          [3, 2.6, 1.2],
          [9, 3.62, 1.72],
        ],
        goal: { say: 'Combination: hit the 3 first and pot the 9.', hit: 3, pot: { ball: 9, pocket: FL } },
        ideal: { speed: 2 },
      },
      {
        balls: [
          [0, 0.4, 0],
          [4, 1.8, 0.5],
          [9, 3.7, -1.72],
        ],
        goal: { say: 'Carom: glance off the 4 and knock in the 9.', hit: 4, pot: { ball: 9, pocket: FR } },
        ideal: { speed: 2.9 },
      },
    ],
    pass: 1,
  },
  {
    id: 'safeties',
    title: 'Safety play',
    text: [
      'When no pot is better than even, make the other player’s life hard. The two simplest ideas: hide the cue ball behind another ball, or leave a long distance with a rail in the way.',
      'It must be legal: hit the right ball first, then send something to a rail. Control one ball well. A thin hit moves the cue ball far and the object ball little; a thick stop shot does the reverse.',
    ],
    figure: 'speed',
    demo: {
      balls: [
        [0, 2, 0.6],
        [1, 3.4, 0.9],
        [6, -2.6, -0.5],
      ],
      goal: { say: 'Thin the 1 and send the cue ball to the far end.', hit: 1, legal: true, leave: 0.35 },
      ideal: { speed: 2.2 },
    },
    guided: {
      balls: [
        [0, 2, 0.6],
        [1, 3.4, 0.9],
        [6, -2.6, -0.5],
      ],
      goal: {
        say: 'Play safe off the 1: legal hit, and leave no good shot on it.',
        hit: 1,
        legal: true,
        leave: 0.4,
      },
      ideal: { speed: 2.2 },
    },
    tests: [
      {
        ask: 'What makes a safety legal?',
        options: [
          'Any contact with any ball',
          'Lowest ball first in 9-ball, then a rail or a pocket',
          'The cue ball must touch two rails',
        ],
        answer: 1,
        why: 'After the first legal contact some ball must reach a rail or drop.',
      },
      {
        balls: [
          [0, 1.8, -0.5],
          [2, 3.3, -1],
          [7, -2, 0.6],
        ],
        goal: { say: 'Safe off the 2: leave no good shot.', hit: 2, legal: true, leave: 0.4 },
        ideal: { speed: 2.2 },
      },
      {
        balls: [
          [0, -1, 0],
          [3, 1, 0.2],
          [8, 0.5, -1],
          [6, 2, 1],
        ],
        goal: { say: 'Safe off the 3: leave no good shot.', hit: 3, legal: true, leave: 0.4 },
        ideal: { speed: 2.2 },
      },
    ],
    pass: 2,
    aids: ['landing'],
  },
  {
    id: 'jumps',
    title: 'Jump shots',
    text: [
      'A legal jump comes from hitting down. The cue ball is squeezed against the slate and bounces. Digging under the ball to scoop it is a foul.',
      'Use the short jump cue, raise it to about 45 degrees and strike near the centre with a quick, relaxed stroke. More angle jumps shorter and higher. The side view shows the peak, the landing and the gap over the ball in your way.',
    ],
    figure: 'jump',
    demo: {
      balls: [
        [0, -0.8, 0],
        [5, 0.3, 0.06],
        [1, 2.2, 0],
      ],
      goal: { say: 'Jump the 5 and hit the 1.', hit: 1, avoid: [5], jump: true },
      ideal: { speed: 3.7, elevation: 45, cue: 'jump' },
      near: 0,
    },
    guided: {
      balls: [
        [0, -0.8, 0],
        [5, 0.3, 0.06],
        [1, 2.2, 0],
      ],
      goal: { say: 'Clear the 5 and hit the 1.', hit: 1, avoid: [5], jump: true },
      ideal: { speed: 3.7, elevation: 45, cue: 'jump' },
      near: 0,
      tip: 'Jump cue, 45 degrees, about 8 mph.',
    },
    tests: [
      {
        balls: [
          [0, -1, 0.4],
          [6, 0.1, 0.4],
          [2, 2, 0.35],
        ],
        goal: { say: 'Clear the 6 and hit the 2.', hit: 2, avoid: [6], jump: true },
        ideal: { speed: 3.7, elevation: 45, cue: 'jump' },
        near: 0,
      },
      {
        balls: [
          [0, -1, -0.5],
          [6, 0.25, -0.5],
          [3, 2.4, -0.5],
        ],
        goal: { say: 'The blocker is further off. Hit the 3.', hit: 3, avoid: [6], jump: true },
        ideal: { speed: 4, elevation: 45, cue: 'jump' },
        near: 0,
      },
      {
        balls: [
          [0, 1.2, 0.2],
          [7, 2.1, 0.65],
          [4, 3.4, 1.42],
        ],
        goal: { say: 'Jump the 7 and hit the 4.', hit: 4, avoid: [7], jump: true },
        ideal: { speed: 3.6, elevation: 48, cue: 'jump' },
      },
    ],
    pass: 2,
  },
  {
    id: 'masse',
    title: 'Curve and masse basics',
    text: [
      'Raise the cue, strike to one side, and the spin tilts: the cloth then pulls the cue ball into a curve toward the side you hit. More angle, more side and less speed all bend it more.',
      'For a small bend, about 30 degrees of elevation and one to two tips of side are enough. Keep the speed firm, so the curve has not finished before the blocking ball. Full masse is hard to control and hard on the cloth. Learn the gentle version.',
    ],
    figure: 'masse',
    demo: {
      balls: [
        [0, -1.2, 0],
        [5, 0.6, -0.04],
        [1, 2.6, 0],
      ],
      goal: { say: 'Curve round the 5 to reach the 1.', hit: 1, avoid: [5] },
      ideal: { speed: 4, elevation: 30, a: 0.42, b: -0.2 },
      near: 8,
    },
    guided: {
      balls: [
        [0, -1.2, 0],
        [5, 0.6, -0.04],
        [1, 2.6, 0],
      ],
      goal: { say: 'Curve round the 5 and hit the 1.', hit: 1, avoid: [5], rails: [0, 0] },
      ideal: { speed: 4, elevation: 30, a: 0.42, b: -0.2 },
      near: 8,
      tip: 'Raise the cue to 30 degrees, strike 1½ tips right and a little low, about 9 mph. Aim roughly nine degrees left of the 1.',
    },
    tests: [
      {
        balls: [
          [0, -1.2, 0.5],
          [6, 0.6, 0.54],
          [2, 2.6, 0.5],
        ],
        goal: { say: 'Curve round the 6 and hit the 2.', hit: 2, avoid: [6], rails: [0, 0] },
        ideal: { speed: 4, elevation: 30, a: -0.42, b: -0.2 },
        near: -8,
      },
      {
        balls: [
          [0, -1.4, -0.4],
          [6, 0.2, -0.44],
          [3, 2.2, -0.4],
        ],
        goal: { say: 'Curve round the 6 and hit the 3.', hit: 3, avoid: [6], rails: [0, 0] },
        ideal: { speed: 4, elevation: 30, a: 0.42, b: -0.2 },
        near: 8,
      },
    ],
    pass: 1,
  },
  {
    id: 'break',
    title: 'The 9-ball break',
    text: [
      'Hit the 1 full. A square hit at a speed you control spreads the rack better than a wild hard one. Aim to stop the cue ball near the middle of the table.',
      'A legal 9-ball break pots a ball or drives four object balls to a rail. Break from near the side rail, use centre ball or a hair above, and accept less speed if the hit is not square.',
    ],
    figure: 'break',
    demo: {
      balls: RACK(),
      goal: { say: 'Full hit on the 1.', hit: 1, spread: 4 },
      ideal: { speed: 8.4, cue: 'break' },
    },
    guided: {
      balls: RACK(),
      goal: { say: 'Break: drive at least four balls to the rails.', hit: 1, spread: 4 },
      ideal: { speed: 8.4, cue: 'break' },
    },
    tests: [
      {
        balls: RACK(),
        goal: { say: 'Drive six balls to the rails and keep the cue ball on the table.', hit: 1, spread: 6 },
        ideal: { speed: 8.6, cue: 'break' },
      },
      {
        balls: RACK(1),
        goal: { say: 'From the other side: six balls to the rails.', hit: 1, spread: 6 },
        ideal: { speed: 8.6, cue: 'break' },
      },
      {
        balls: RACK(),
        goal: {
          say: 'Six balls to the rails, cue ball in the middle half of the table.',
          hit: 1,
          spread: 6,
          cueIn: { x: 0, y: 0, w: 2.4, h: 1.75 },
        },
        ideal: { speed: 8, b: 0.05, cue: 'break' },
      },
    ],
    pass: 2,
  },
  {
    id: 'run-out',
    title: 'Running out a 9-ball rack',
    text: [
      'Before the first shot, find the trouble: balls touching each other, balls on rails, and a long trip between two numbers. Decide where you will deal with it.',
      'Then play the shortest natural path each time. Take the pocket that leaves the cue ball least to do. If the run is not there, choose the ball on which you will play safe.',
    ],
    figure: 'angles',
    demo: {
      balls: [
        [0, 1.3, 0.2],
        [7, 2.8, 1.1],
        [8, 2.9, -1],
        [9, 0.3, 0.9],
      ],
      goal: { say: 'The first shot of a three-ball run.', pot: { ball: 7, pocket: FL } },
      ideal: { speed: 1.7 },
    },
    guided: {
      balls: [
        [0, 1.3, 0.2],
        [7, 2.8, 1.1],
        [8, 2.9, -1],
        [9, 0.3, 0.9],
      ],
      goal: { say: 'Run the 7, 8 and 9. Ask the coach if you are unsure.', run: 'rotation' },
      ideal: { speed: 1.7 },
    },
    tests: [
      {
        balls: [
          [0, 1.2, -0.3],
          [8, 2.6, -1.2],
          [9, 2.6, 1],
        ],
        goal: { say: 'Run the 8 and 9.', run: 'rotation' },
        ideal: { speed: 1.7 },
      },
      {
        balls: [
          [0, -0.6, 0.2],
          [7, 0.2, 1.1],
          [8, 2.6, 0.9],
          [9, 2.4, -1],
        ],
        goal: { say: 'Run the 7, 8 and 9.', run: 'rotation' },
        ideal: { speed: 1.6 },
      },
      {
        balls: [
          [0, 1.6, 0],
          [6, 3, -1],
          [7, 2.9, 1.1],
          [8, -0.2, 1],
          [9, -2.8, -1],
        ],
        goal: { say: 'Run the 6, 7, 8 and 9.', run: 'rotation' },
        ideal: { speed: 1.7 },
      },
    ],
    pass: 1,
  },
  {
    id: 'eight-ball',
    title: '8-ball patterns',
    text: [
      'After the break, choose the group with fewer problems, not the one with more balls down. Look for clusters, blocked pockets and an easy way to the 8.',
      'Break clusters early, while other balls are there to fall back on. Then work backwards from the 8: the ball that leads to it is the key ball. Save it for last.',
    ],
    figure: 'angles',
    demo: {
      balls: [
        [0, 1.4, 0],
        [1, 2.8, 1],
        [8, 2.9, -1.1],
      ],
      goal: { say: 'The key ball, then the 8.', pot: { ball: 1, pocket: FL } },
      ideal: { speed: 1.7 },
    },
    guided: {
      balls: [
        [0, 1.4, 0],
        [1, 2.8, 1],
        [8, 2.9, -1.1],
      ],
      goal: { say: 'Pot the 1, then the 8.', run: 'eight' },
      ideal: { speed: 1.7 },
    },
    tests: [
      {
        ask: 'Solids: five left, all open. Stripes: four left, two frozen together on a rail. Which group?',
        options: ['Solids', 'Stripes', 'It makes no difference'],
        answer: 0,
        why: 'Five open balls are easier than four with a cluster.',
      },
      {
        ask: 'When should you break up a cluster?',
        options: [
          'As late as possible',
          'Early, with another easy ball to fall back on',
          'Only when it is the last thing left',
        ],
        answer: 1,
        why: 'Early on you have an insurance ball if the split goes wrong.',
      },
      {
        ask: 'What is the key ball?',
        options: ['The first ball you pot', 'The ball that gives you position on the 8', 'The 8 itself'],
        answer: 1,
        why: 'Choose it first and keep it until the end.',
      },
      {
        balls: [
          [0, -0.8, 0.1],
          [2, 0.3, 1],
          [3, 2.7, 0.9],
          [8, 2.7, -1],
        ],
        goal: { say: 'Run the 2 and 3 in the best order, then the 8.', run: 'eight' },
        ideal: { speed: 1.6 },
      },
    ],
    pass: 3,
  },
];

/** Tight 1-on-spot diamond in diamonds of table, with the cue ball near one side rail. */
function RACK(side = 0): (readonly [number, number, number])[] {
  const d = 0.18001 * 1.0002;
  const dx = d * Math.cos(Math.PI / 6);
  const rows = [[1], [2, 3], [4, 9, 5], [6, 7], [8]];
  const out: [number, number, number][] = [[0, -2.06, side ? 0.9 : -0.9]];
  rows.forEach((r, i) => r.forEach((id, k) => out.push([id, 2 + i * dx, (k - (r.length - 1) / 2) * d])));
  return out;
}
