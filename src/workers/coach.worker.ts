import { expose } from 'comlink';
import { advise, type CoachRequest } from '../coach/advise';
import { analyseShot, type AnalysisInput } from '../coach/analysis';
import { runSystem, type SystemKind } from '../coach/diamonds';
import { solveSetup } from '../lessons/judge';
import type { Setup } from '../lessons/types';
import { landingArea, type Skill } from '../coach/skill';
import { makeRng, type BallPos, type PhysicsParams, type ShaftKind, type Shot, type Table } from '../physics';

const api = {
  solve: (s: Setup, t: Table, p: PhysicsParams, shaft: ShaftKind) => solveSetup(s, t, p, shaft),
  landing: (balls: BallPos[], shot: Shot, skill: Skill, t: Table, p: PhysicsParams) =>
    landingArea(balls, shot, skill, t, p, makeRng(17)),
  system: (kind: SystemKind, balls: BallPos[], target: number, shot: Shot, t: Table, p: PhysicsParams) =>
    runSystem(kind, balls, target, shot, t, p),
  analyse: (q: AnalysisInput, t: Table, p: PhysicsParams) => analyseShot(q, t, p),
  advise: (q: CoachRequest, t: Table, p: PhysicsParams, progress: (f: number) => void) =>
    advise(q, t, p, { progress }),
};
export type CoachApi = typeof api;
expose(api);
