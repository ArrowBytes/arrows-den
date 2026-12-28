export type FigureId =
  | 'controls'
  | 'stance'
  | 'ghost'
  | 'fractions'
  | 'speed'
  | 'tips'
  | 'tangent'
  | 'throw'
  | 'squirt'
  | 'rail'
  | 'angles'
  | 'diamonds'
  | 'jump'
  | 'masse'
  | 'break';

export interface Topic {
  id: string;
  title: string;
  /** Short paragraphs. */
  text: readonly string[];
  figure?: FigureId;
}

/** The pool guide behind the info button: short explanations, nothing to complete. */
export const TOPICS: readonly { title: string; topics: readonly Topic[] }[] = [
  {
    title: 'Start here',
    topics: [
      {
        id: 'first-shot',
        title: 'Controls',
        text: [
          'Tap a ball to point the cue at it. Drag left or right to turn the aim; slow drags turn it finely, and Shift makes it finer still. On a phone, the strip under the table does the same.',
          'The orange line shows where the object ball will go. When it runs into a pocket, press Shoot. You do not need power: a soft shot forgives more.',
        ],
        figure: 'controls',
      },
      {
        id: 'stance',
        title: 'Stance, bridge and grip',
        text: [
          'This site cannot see you and cannot correct your body. Use this page at a real table, with a friend or a phone camera to check you.',
          'Stance: feet about shoulder width, weight even, front knee slightly bent. Your head goes down over the cue so that your dominant eye, or the point between your eyes, sits above the shaft.',
          'Bridge: a firm hand flat on the cloth, 20 to 25 cm from the cue ball. An open V bridge is enough for most shots. Grip: hold the cue as you would a small bird, with the forearm hanging straight down at contact.',
          'Routine, the same every time: stand behind the shot and choose the line and speed. Step in and get down on that line. Take two or three slow practice strokes. Pause, look at the object ball, then stroke through and stay down.',
        ],
        figure: 'stance',
      },
      {
        id: 'straight',
        title: 'Straight shots and centre ball',
        text: [
          'A straight shot is the best test of your stroke. There is only one line, and any sideways error in the cue shows at once.',
          'Strike the vertical centre line of the cue ball, half a tip low so that it does not follow the ball into the pocket. Even a small amount of accidental sidespin pushes the cue ball off line and turns the object ball.',
        ],
        figure: 'tips',
      },
    ],
  },
  {
    title: 'Aiming',
    topics: [
      {
        id: 'ghost-ball',
        title: 'Ghost-ball aiming',
        text: [
          'Imagine a ball frozen to the object ball on the exact opposite side from the pocket. Send the middle of the cue ball to the middle of that ghost ball.',
          'The usual mistake is aiming at the contact point itself. The cue ball is as wide as the object ball, so that always hits too thick.',
        ],
        figure: 'ghost',
      },
      {
        id: 'fractions',
        title: 'Contact points and fractions',
        text: [
          'Seen from the cue ball, every cut covers part of the object ball. Straight is a full hit. A half-ball hit covers half and cuts the ball 30 degrees: aim the centre of the cue at the edge of the ball.',
          'Three-quarter is about 14 degrees and quarter-ball about 49. Learn those pictures and judge everything else between them.',
        ],
        figure: 'fractions',
      },
      {
        id: 'cuts',
        title: 'Cut angles from thick to thin',
        text: [
          'The thinner the cut, the smaller the target and the less speed passes to the object ball. A 60-degree cut gives it only half the cue ball’s speed.',
          'So hit thin cuts a little firmer, and expect the cue ball to keep moving. Under pressure most players hit thin cuts too thick.',
        ],
        figure: 'fractions',
      },
      {
        id: 'throw',
        title: 'Throw and how to allow for it',
        text: [
          'The balls rub as they touch, and the cue ball drags the object ball a little in the direction it is moving. The ball goes thicker than the ghost-ball line says, by up to about five degrees.',
          'Throw is largest on slow, stunned, roughly half-ball hits. Speed, follow and draw all reduce it. The cure is simple: cut slow half-ball shots slightly thinner than they look.',
        ],
        figure: 'throw',
      },
    ],
  },
  {
    title: 'The cue ball',
    topics: [
      {
        id: 'speed',
        title: 'Speed control and lagging',
        text: [
          'Speed decides where the cue ball stops, how wide the pocket plays, and how much a ball is thrown. It is the skill most players practise least.',
          'Rolling distance grows with the square of speed: hit twice as hard and the ball goes nearly four times as far. In the lag, roll the ball to the foot rail and back so that it stops close to the head rail.',
        ],
        figure: 'speed',
      },
      {
        id: 'stop-follow-draw',
        title: 'Stop, stun, follow and draw',
        text: [
          'On a straight shot the cue ball gives all its forward motion to the object ball. Only its spin is left. No spin, and it stops dead. Topspin rolls it on. Backspin pulls it back.',
          'The cloth turns backspin into forward roll on the way. A stop shot over a long distance therefore needs a lower tip or more speed than a short one.',
        ],
        figure: 'tips',
      },
      {
        id: 'tangent',
        title: 'Tangent line and the 30-degree rule',
        text: [
          'With no topspin or backspin at contact, the cue ball leaves at a right angle to the object ball’s path. That is the tangent line.',
          'A rolling cue ball bends forward from it. For any cut from about a quarter to a three-quarter hit, it ends up about 30 degrees off its original line. Make a peace sign: one finger along the shot, the other shows the way out.',
        ],
        figure: 'tangent',
      },
      {
        id: 'sidespin',
        title: 'Sidespin, squirt and swerve',
        text: [
          'Hitting left or right of centre does three things you did not ask for. The cue ball squirts off to the other side. It then swerves back a little. And its spin throws the object ball.',
          'Those errors change with speed, distance and cue. Avoid sidespin until you miss few centre-ball shots. Its real job is changing the angle off a rail when speed and height alone cannot give you position.',
        ],
        figure: 'squirt',
      },
      {
        id: 'position',
        title: 'Position play: angles, zones, three ahead',
        text: [
          'Plan three balls at a time: the one you pot, the one you want next, and the one after that. The third tells you which side of the second to be on.',
          'Play for an area, not a spot. A small angle lets the cue ball move naturally; dead straight leaves you stuck. Where you can, bring the cue ball in along the line of the next shot, so that wrong speed still leaves an angle.',
        ],
        figure: 'angles',
      },
    ],
  },
  {
    title: 'Harder shots',
    topics: [
      {
        id: 'rail-shots',
        title: 'Rail shots and frozen balls',
        text: [
          'A ball on the rail can still be potted. Hit the ball and the cushion at the same moment, or the cushion a hair first. Medium-soft speed keeps the pocket open.',
          'When the cue ball is on the rail, the cue has to rise over the wood. That makes accidental side much more costly, so shorten the bridge, strike close to centre and keep it smooth.',
        ],
        figure: 'rail',
      },
      {
        id: 'banks',
        title: 'Bank shots',
        text: [
          'A ball leaves the rail at nearly the angle it arrived, so the mirror picture is the starting point. Imagine the pocket reflected in the rail and aim at that reflection.',
          'Real rails differ from the mirror. Hard hits rebound shorter, soft rolling hits rebound longer, and spin from a cut changes both. Pick one medium speed and learn how it behaves.',
        ],
        figure: 'diamonds',
      },
      {
        id: 'kicks',
        title: 'Kick shots and the diamond system',
        text: [
          'When a ball is hidden, send the cue ball off a rail first. For one rail, use the mirror: aim at the reflection of the ball. The diamonds on the wood are your ruler.',
          'For three rails, the corner-five system: cue-ball number minus arrival number gives the diamond to aim through. It assumes medium speed and a little running side, so treat it as a first guess and adjust. The diamond card compares it with what the simulation does.',
        ],
        figure: 'diamonds',
      },
      {
        id: 'combinations',
        title: 'Combinations, caroms and tickies',
        text: [
          'In a combination the first ball becomes the cue ball. Find the ghost ball for the last ball, then send the first ball there. Errors multiply, so save it for balls close together or close to a pocket.',
          'A carom sends the cue ball off one ball into another; use the tangent line to see it. A ticky hits the rail just before the ball, then the rail again.',
        ],
        figure: 'ghost',
      },
      {
        id: 'jumps',
        title: 'Jump shots',
        text: [
          'A legal jump comes from hitting down. The cue ball is squeezed against the slate and bounces. Digging under the ball to scoop it is a foul.',
          'Use the short jump cue, raise it to about 45 degrees and strike near the centre with a quick, relaxed stroke. More angle jumps shorter and higher. The side view shows the peak, the landing and the gap over the ball in your way.',
        ],
        figure: 'jump',
      },
      {
        id: 'masse',
        title: 'Curve and masse basics',
        text: [
          'Raise the cue, strike to one side, and the spin tilts: the cloth then pulls the cue ball into a curve toward the side you hit. More angle, more side and less speed all bend it more.',
          'For a small bend, about 30 degrees of elevation and one to two tips of side are enough. Keep the speed firm, so the curve has not finished before the blocking ball. Full masse is hard to control and hard on the cloth. Learn the gentle version.',
        ],
        figure: 'masse',
      },
    ],
  },
  {
    title: 'Games',
    topics: [
      {
        id: 'rules-nine',
        title: '9-ball rules in short',
        text: [
          'Always hit the lowest-numbered ball first. Any ball that drops then counts, and whoever legally pots the 9 wins, even early on a combination.',
          'After the first contact a ball must drop or something must reach a rail, or it is a foul. A foul gives the other player the cue ball anywhere on the table. Three fouls in a row lose the rack.',
          'Right after the break the player may push out once: roll the cue ball anywhere. The other player then chooses who shoots.',
        ],
      },
      {
        id: 'rules-eight',
        title: '8-ball rules in short',
        text: [
          'One player has the solids, 1 to 7, the other the stripes, 9 to 15. The first ball legally potted after the break decides. Clear your group, then pot the 8 in the pocket you called.',
          'Hit your own group first, then pot a ball or send something to a rail. Potting the 8 too early, in the wrong pocket or with a foul loses the rack.',
        ],
      },
      {
        id: 'break',
        title: 'The 9-ball break',
        text: [
          'Hit the 1 full. A square hit at a speed you control spreads the rack better than a wild hard one. Aim to stop the cue ball near the middle of the table.',
          'A legal 9-ball break pots a ball or drives four object balls to a rail. Break from near the side rail, use centre ball or a hair above, and accept less speed if the hit is not square.',
        ],
        figure: 'break',
      },
      {
        id: 'run-out',
        title: 'Running out a 9-ball rack',
        text: [
          'Before the first shot, find the trouble: balls touching each other, balls on rails, and a long trip between two numbers. Decide where you will deal with it.',
          'Then play the shortest natural path each time. Take the pocket that leaves the cue ball least to do. If the run is not there, choose the ball on which you will play safe.',
        ],
        figure: 'angles',
      },
      {
        id: 'eight-ball',
        title: '8-ball patterns',
        text: [
          'After the break, choose the group with fewer problems, not the one with more balls down. Look for clusters, blocked pockets and an easy way to the 8.',
          'Break clusters early, while other balls are there to fall back on. Then work backwards from the 8: the ball that leads to it is the key ball. Save it for last.',
        ],
        figure: 'angles',
      },
      {
        id: 'safeties',
        title: 'Safety play',
        text: [
          'When no pot is better than even, make the other player’s life hard. The two simplest ideas: hide the cue ball behind another ball, or leave a long distance with a rail in the way.',
          'It must be legal: hit the right ball first, then send something to a rail. Control one ball well. A thin hit moves the cue ball far and the object ball little; a thick stop shot does the reverse.',
        ],
        figure: 'speed',
      },
      {
        id: 'words',
        title: 'Words you will hear',
        text: [
          'Scratch: the cue ball drops. Object ball: the ball you mean to pot. English or side: spin from hitting left or right of centre. Shape: good position for the next ball. Leave: where the balls end up.',
          'Kitchen: the area behind the head string, where the break is played. Key ball: the one that sets up the last. Hanger: a ball sitting in the pocket mouth. Dogged it: missed one you should have made.',
        ],
      },
      {
        id: 'table',
        title: 'The table and the balls',
        text: [
          'A 9-foot table has a playing surface of 100 by 50 inches, twice as long as wide. The diamonds on the rails divide it into eight by four equal squares.',
          'Balls are 2¼ inches across. A tournament corner pocket is about 4½ inches wide at the mouth: two balls just miss fitting side by side. Side pockets are about half an inch wider.',
        ],
      },
    ],
  },
];
