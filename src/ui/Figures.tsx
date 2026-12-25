import type { ReactNode } from 'react';
import type { FigureId } from '../lessons/types';

const INK = '#f1e8d8';
const SOFT = '#c2b5a0';
const CLOTH = '#2a8f96';
const OB = '#d58a24';
const BLUE = '#56b4e9';
const WOOD = '#6b3d24';
const CUE = '#dcbf8d';

const Pic = ({ label, h = 130, children }: { label: string; h?: number; children: ReactNode }) => (
  <svg
    viewBox={`0 0 280 ${h}`}
    role="img"
    aria-label={label}
    className="my-3 block w-full rounded border border-line bg-black/25"
    fontSize="10"
    fill={SOFT}
  >
    {children}
  </svg>
);
const Ball = ({
  x,
  y,
  r = 14,
  fill = INK,
  o = 1,
}: {
  x: number;
  y: number;
  r?: number;
  fill?: string;
  o?: number;
}) => <circle cx={x} cy={y} r={r} fill={fill} fillOpacity={o} />;
const L = ({ d, c = INK, w = 1.5, dash }: { d: string; c?: string; w?: number; dash?: string }) => (
  <path
    d={d}
    stroke={c}
    strokeWidth={w}
    strokeDasharray={dash}
    fill="none"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);
const T = ({
  x,
  y,
  children,
  a = 'middle',
}: {
  x: number;
  y: number;
  children: ReactNode;
  a?: 'start' | 'middle' | 'end';
}) => (
  <text x={x} y={y} textAnchor={a}>
    {children}
  </text>
);

const FIGURES: Record<FigureId, () => ReactNode> = {
  controls: () => (
    <Pic label="Drag sideways to turn the aim; the orange line runs into the pocket" h={110}>
      <circle cx="236" cy="20" r="13" fill="#0b0806" stroke={WOOD} strokeWidth="4" />
      <L d="M60 84L160 52" />
      <Ball x={60} y={84} />
      <Ball x={160} y={52} o={0.35} />
      <Ball x={186} y={40} fill={OB} />
      <L d="M186 40L232 21" c={OB} w={2.5} />
      <L d="M84 100H36M42 95l-6 5 6 5M78 95l6 5-6 5" c={BLUE} />
      <T x={150} y={100}>
        drag to turn, line into the pocket, shoot
      </T>
    </Pic>
  ),
  stance: () => (
    <Pic
      label="Side view of the stance: head over the cue, forearm vertical, front knee slightly bent"
      h={150}
    >
      <path d="M10 74H150V92H10z" fill={WOOD} />
      <path d="M20 70H150V75H20z" fill={CLOTH} />
      <Ball x={48} y={64} r={6} />
      <L d="M56 63L232 52" c={CUE} w={3} />
      {/* back leg, front leg, torso, head, arms */}
      <L d="M196 76L214 108L222 142M196 76L176 110L180 142" c={INK} w={7} />
      <L d="M196 76L142 48" c={INK} w={11} />
      <circle cx="126" cy="38" r="10" fill={INK} />
      <L d="M142 50L104 62L84 62" c={SOFT} w={6} />
      <L d="M150 48L196 30L200 54" c={SOFT} w={6} />
      <L d="M200 20V66" c={BLUE} dash="3 3" w={1} />
      <T x={206} y={18} a="start">
        forearm straight down
      </T>
      <L d="M116 38L52 62" c={BLUE} dash="3 3" w={1} />
      <T x={92} y={22}>
        eyes over the cue
      </T>
      <T x={236} y={122} a="start">
        weight
      </T>
      <T x={236} y={134} a="start">
        even
      </T>
      <T x={140} y={122}>
        front knee bent
      </T>
    </Pic>
  ),
  ghost: () => (
    <Pic label="The ghost ball touches the object ball opposite the pocket">
      <circle cx="252" cy="18" r="13" fill="#0b0806" stroke={WOOD} strokeWidth="4" />
      <L d="M50 106L156 78" />
      <Ball x={50} y={106} />
      <Ball x={156} y={78} o={0.35} />
      <Ball x={180} y={62.5} fill={OB} />
      <L d="M156 78L246 20" c={OB} dash="5 4" />
      <circle cx="168" cy="70" r="2.6" fill="#ff5b3a" />
      <T x={140} y={106}>
        aim here, at the ghost ball
      </T>
      <T x={214} y={82}>
        contact point
      </T>
    </Pic>
  ),
  fractions: () => (
    <Pic label="Full, three-quarter, half and quarter hits as seen from the cue ball" h={92}>
      {[
        [0, 'Full', '0°'],
        [0.25, '3/4', '14°'],
        [0.5, '1/2', '30°'],
        [0.75, '1/4', '49°'],
      ].map(([off, name, deg], i) => {
        const x = 38 + i * 68;
        const d = (off as number) * 32;
        return (
          <g key={i}>
            <Ball x={x + d / 2} y={34} r={16} fill={OB} />
            <circle cx={x - d / 2} cy="34" r="16" fill={INK} fillOpacity="0.5" stroke={INK} />
            <T x={x} y={66}>
              {name}
            </T>
            <T x={x} y={80}>
              {deg}
            </T>
          </g>
        );
      })}
    </Pic>
  ),
  speed: () => (
    <Pic label="Twice the speed travels about four times as far" h={86}>
      <L d="M20 28H76" c={BLUE} w={3} />
      <Ball x={76} y={28} r={8} />
      <T x={92} y={32} a="start">
        1× speed
      </T>
      <L d="M20 58H244" c={BLUE} w={3} />
      <Ball x={244} y={58} r={8} />
      <T x={130} y={76}>
        2× speed, about four times as far
      </T>
    </Pic>
  ),
  tips: () => (
    <Pic label="Tip positions: above centre follows, centre slides, below centre draws" h={110}>
      <Ball x={56} y={52} r={38} />
      <circle cx="56" cy="52" r="19" fill="none" stroke="#a3341d" strokeDasharray="3 2" />
      {[36, 52, 68].map((y) => (
        <circle key={y} cx="56" cy={y} r="4.5" fill="#2f6181" />
      ))}
      <L d="M62 36H108M62 52H108M62 68H108" c={SOFT} w={0.8} />
      <T x={114} y={39} a="start">
        above centre: follow, rolls on
      </T>
      <T x={114} y={55} a="start">
        centre: slides, then rolls
      </T>
      <T x={114} y={71} a="start">
        below centre: stop or draw
      </T>
      <T x={56} y={104}>
        stay inside the dashes
      </T>
    </Pic>
  ),
  tangent: () => (
    <Pic label="A stunned ball leaves at ninety degrees, a rolling ball at about thirty degrees">
      <L d="M20 100H120" />
      <Ball x={120} y={100} o={0.35} />
      <Ball x={144.2} y={86} fill={OB} />
      <L d="M150 82L226 38" c={OB} w={2.5} />
      <L d="M120 100L162 28" c="#e59ac5" dash="2 4" w={2} />
      <L d="M120 100L212 126" c="#3fd0a0" dash="8 3" w={2} />
      <T x={150} y={20}>
        tangent line: no spin
      </T>
      <T x={232} y={112}>
        rolling: 30°
      </T>
      <Ball x={34} y={100} />
    </Pic>
  ),
  throw: () => (
    <Pic label="Friction drags the object ball toward the cue ball's direction">
      <L d="M20 96H112" />
      <Ball x={112} y={96} o={0.4} />
      <Ball x={136.2} y={82} fill={OB} />
      <L d="M136 82L232 26" c={INK} dash="4 4" w={1.2} />
      <L d="M136 82L240 40" c={OB} w={2.5} />
      <T x={196} y={24}>
        ghost-ball line
      </T>
      <T x={234} y={62}>
        real path: thicker
      </T>
      <L d="M118 74l12 14" c="#ff8b6b" w={2} />
      <T x={92} y={68}>
        the balls rub
      </T>
    </Pic>
  ),
  squirt: () => (
    <Pic label="Hitting the right side sends the cue ball left at first, then it swerves back">
      <L d="M14 84L56 74" c={CUE} w={4} />
      <Ball x={72} y={66} />
      <L d="M72 66L262 22" dash="4 4" w={1} />
      <path d="M72 66C140 42 200 26 262 30" stroke={BLUE} strokeWidth="2.4" fill="none" />
      <T x={150} y={30}>
        squirt
      </T>
      <T x={234} y={48}>
        swerve
      </T>
      <T x={160} y={78}>
        dashes: where the cue points
      </T>
    </Pic>
  ),
  rail: () => (
    <Pic label="Object ball against the rail: hit ball and cushion together">
      <path d="M0 0H280V18H0z" fill={WOOD} />
      <path d="M0 18H280V28H0z" fill={CLOTH} />
      <Ball x={176} y={42} fill={OB} />
      <Ball x={148.5} y={43} o={0.35} />
      <L d="M40 108L148 43" />
      <Ball x={40} y={108} />
      <L d="M190 42H264" c={OB} w={2.5} />
      <T x={130} y={106}>
        touch ball and rail together
      </T>
    </Pic>
  ),
  angles: () => (
    <Pic label="Entering along the line of the next shot forgives wrong speed">
      <Ball x={214} y={34} fill={OB} r={10} />
      <path d="M200 42L70 92L96 122z" fill="#3fd0a0" fillOpacity="0.18" stroke="#3fd0a0" />
      <L d="M30 128L180 58" c={BLUE} dash="8 4" w={2} />
      <T x={180} y={100}>
        come in along this wedge:
      </T>
      <T x={180} y={113}>
        any speed leaves a shot
      </T>
    </Pic>
  ),
  diamonds: () => (
    <Pic label="A one-rail path has equal angles in and out; the mirror image shows the aim">
      <path d="M0 0H280V12H0z" fill={WOOD} />
      {[30, 74, 118, 162, 206, 250].map((x) => (
        <path key={x} d={`M${x - 3} 6l3 -3 3 3 -3 3z`} fill={INK} />
      ))}
      <path d="M0 12H280V18H0z" fill={CLOTH} />
      <L d="M48 104L140 24L232 104" c={BLUE} w={2.2} dash="8 4" />
      <Ball x={48} y={104} r={10} />
      <Ball x={232} y={104} r={10} fill={OB} />
      <T x={110} y={58} a="end">
        equal
      </T>
      <T x={170} y={58} a="start">
        equal
      </T>
      <T x={140} y={120}>
        angle in = angle out, nearly
      </T>
    </Pic>
  ),
  jump: () => (
    <Pic label="The cue strikes down; the ball bounces off the slate and clears the blocker" h={110}>
      <path d="M0 92H280V98H0z" fill={CLOTH} />
      <Ball x={62} y={80} r={12} />
      <L d="M52 70L10 28" c={CUE} w={4} />
      <Ball x={146} y={80} r={12} fill={OB} />
      <path d="M62 80Q146 -6 230 80" stroke={BLUE} strokeWidth="2" strokeDasharray="6 3" fill="none" />
      <Ball x={146} y={37} r={12} o={0.4} />
      <T x={40} y={108}>
        hit down, near centre
      </T>
      <T x={220} y={36}>
        clear by a ball
      </T>
    </Pic>
  ),
  masse: () => (
    <Pic label="A raised cue with side spin bends the path round a ball">
      <Ball x={34} y={78} r={11} />
      <Ball x={130} y={78} r={11} fill={OB} />
      <Ball x={244} y={78} r={11} fill="#8a3b2a" />
      <path d="M34 78C90 36 150 34 233 72" stroke={BLUE} strokeWidth="2.4" fill="none" />
      <L d="M34 78L120 26" dash="4 4" w={1} />
      <T x={150} y={24}>
        cue points here
      </T>
      <T x={140} y={112}>
        curves toward the side you strike
      </T>
    </Pic>
  ),
  break: () => (
    <Pic label="From near the side rail, hit the head ball full" h={120}>
      <rect x="6" y="6" width="268" height="108" fill="none" stroke={WOOD} strokeWidth="6" />
      <L d="M72 10V110" c={SOFT} w={0.8} />
      <Ball x={66} y={92} r={6} />
      <L d="M66 92L192 61" />
      {[
        [204, 60],
        [214, 54],
        [214, 66],
        [224, 48],
        [224, 60],
        [224, 72],
        [234, 54],
        [234, 66],
        [244, 60],
      ].map(([x, y], i) => (
        <Ball key={i} x={x!} y={y!} r={5.6} fill={i === 4 ? '#e2bd77' : OB} />
      ))}
      <T x={130} y={104}>
        full hit, cue ball stays central
      </T>
    </Pic>
  ),
};
export const Figure = ({ id }: { id: FigureId }) => <>{FIGURES[id]()}</>;
