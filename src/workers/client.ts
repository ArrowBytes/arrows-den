import { proxy, wrap, type Remote } from 'comlink';
import type { Advice, CoachRequest } from '../coach/advise';
import type { PhysicsParams, Table } from '../physics';
import type { CoachApi } from './coach.worker';

const start = (): { worker: Worker; api: Remote<CoachApi> } => {
  const worker = new Worker(new URL('./coach.worker.ts', import.meta.url), { type: 'module' });
  return { worker, api: wrap<CoachApi>(worker) };
};
/** Light work: landing area, diamond systems, post-shot analysis. */
let light: ReturnType<typeof start> | null = null;
export const lightWorker = (): Remote<CoachApi> => (light ??= start()).api;

/** The coach has its own worker so that cancelling can simply stop it. */
let heavy: ReturnType<typeof start> | null = null;
export function cancelCoach(): void {
  heavy?.worker.terminate();
  heavy = null;
}
export async function askCoach(
  q: CoachRequest,
  t: Table,
  p: PhysicsParams,
  progress: (f: number) => void,
): Promise<Advice> {
  cancelCoach();
  const w = (heavy = start());
  const failed = new Promise<never>((_, reject) => {
    w.worker.onerror = () => reject(new Error('The coach stopped unexpectedly.'));
  });
  return (await Promise.race([w.api.advise(q, t, p, proxy(progress)), failed])) as Advice;
}
