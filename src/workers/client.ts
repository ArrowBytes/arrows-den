import { wrap, type Remote } from 'comlink';
import type { CoachApi } from './coach.worker';

const start = (): { worker: Worker; api: Remote<CoachApi> } => {
  const worker = new Worker(new URL('./coach.worker.ts', import.meta.url), { type: 'module' });
  return { worker, api: wrap<CoachApi>(worker) };
};
/** Light work: landing area, diamond systems, post-shot analysis. */
let light: ReturnType<typeof start> | null = null;
export const lightWorker = (): Remote<CoachApi> => (light ??= start()).api;
