/** Pocket names as seen from the head of the table, where the break is played. */
export const POCKET_NAMES = [
  'near right corner',
  'right side',
  'far right corner',
  'near left corner',
  'left side',
  'far left corner',
] as const;
export const pocketName = (id: number): string => POCKET_NAMES[id] ?? 'pocket';
export const ballName = (id: number): string => (id === 0 ? 'the cue ball' : `the ${id}`);
export const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
