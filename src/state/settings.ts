import { z } from './zod';
import { create } from 'zustand';
import { DEFAULT_PARAMS, makeTable, type PhysicsParams, type Table } from '../physics';
import { load, save } from './storage';

export const AID_KEYS = [
  'ghost',
  'aimLine',
  'objectPath',
  'cuePath',
  'tangent',
  'thirty',
  'fraction',
  'margin',
  'landing',
  'diamonds',
  'effects',
] as const;
export type AidKey = (typeof AID_KEYS)[number];
export type Aids = Record<AidKey, boolean>;
export type AssistPreset = 'full' | 'partial' | 'none' | 'reveal' | 'custom';

export const AID_LABELS: Record<AidKey, string> = {
  ghost: 'Ghost ball and contact point',
  aimLine: 'Line of aim',
  objectPath: 'Object-ball path, with throw',
  cuePath: 'Cue-ball path to rest',
  tangent: 'Tangent line (stun)',
  thirty: '30-degree line (rolling)',
  fraction: 'Cut angle and ball fraction',
  margin: 'Margin of error',
  landing: 'Cue-ball landing area',
  diamonds: 'Diamond system',
  effects: 'Squirt, swerve and throw',
};

const aids = (on: readonly AidKey[]): Aids =>
  Object.fromEntries(AID_KEYS.map((k) => [k, on.includes(k)])) as Aids;
export const PRESETS: Record<Exclude<AssistPreset, 'custom'>, Aids> = {
  full: aids(['ghost', 'aimLine', 'objectPath', 'cuePath', 'fraction', 'margin']),
  partial: aids(['ghost', 'aimLine']),
  none: aids([]),
  reveal: aids([]),
};
PRESETS.partial.aimLine = false;

export { SKILLS, type Skill } from '../coach/skill';

const bool = z.boolean();
const SettingsSchema = z.object({
  tableSize: z.enum(['9ft', '8ft', '7ft']).default('9ft'),
  pockets: z.enum(['forgiving', 'standard', 'tight']).default('standard'),
  muRoll: z.number().min(0.004).max(0.02).default(DEFAULT_PARAMS.muRoll),
  eCushion: z.number().min(0.75).max(1).default(DEFAULT_PARAMS.eCushion),
  /** Multiplier on ball-ball friction: 1 is ordinary clean balls. */
  ballFriction: z.number().min(0.3).max(2).default(1),
  shaft: z.enum(['standard', 'low-deflection']).default('standard'),
  units: z.enum(['mph', 'kmh']).default('mph'),
  rackStyle: z.enum(['one-on-spot', 'nine-on-spot']).default('one-on-spot'),
  threeBallRule: bool.default(true),
  players: z.union([z.literal(1), z.literal(2)]).default(1),
  preset: z.enum(['full', 'partial', 'none', 'reveal', 'custom']).default('full'),
  aids: z
    .object(Object.fromEntries(AID_KEYS.map((k) => [k, bool])) as Record<AidKey, z.ZodBoolean>)
    .default(PRESETS.full),
  skill: z.enum(['beginner', 'intermediate', 'advanced', 'pro']).default('intermediate'),
  lighting: z.enum(['lounge', 'bright']).default('lounge'),
  quality: z.enum(['auto', 'low', 'medium', 'high']).default('auto'),
  effects: z.number().min(0).max(1).default(0.8),
  ambience: z.number().min(0).max(1).default(0),
  motion: z.enum(['system', 'reduced', 'full']).default('system'),
  shotMethod: z.enum(['power', 'stroke']).default('power'),
  seenIntro: bool.default(false),
});
export type Settings = z.infer<typeof SettingsSchema>;
export const DEFAULT_SETTINGS: Settings = SettingsSchema.parse({});

interface SettingsStore extends Settings {
  set: (patch: Partial<Settings>) => void;
  setPreset: (p: Exclude<AssistPreset, 'custom'>) => void;
  toggleAid: (k: AidKey) => void;
}

export const useSettings = create<SettingsStore>((set) => ({
  ...load('settings', SettingsSchema as z.ZodType<Settings>, DEFAULT_SETTINGS),
  set: (patch) => set(patch),
  setPreset: (preset) => set({ preset, aids: { ...PRESETS[preset] } }),
  toggleAid: (k) => set((s) => ({ preset: 'custom', aids: { ...s.aids, [k]: !s.aids[k] } })),
}));

useSettings.subscribe((s) => save('settings', SettingsSchema.parse(s)));

/** Lessons borrow the guides without touching what the player chose. */
export const useAidOverride = create<{ value: { preset: AssistPreset; aids: Aids } | null }>(() => ({
  value: null,
}));
export const activeAids = (): { preset: AssistPreset; aids: Aids } =>
  useAidOverride.getState().value ?? useSettings.getState();
export const useAids = (): { preset: AssistPreset; aids: Aids } => {
  const own = useSettings();
  return useAidOverride((s) => s.value) ?? own;
};

export interface World {
  p: PhysicsParams;
  table: Table;
}
let cache: { key: string; world: World } | null = null;

/** Physics parameters and table for the current settings. Same object until something relevant changes. */
export function world(s: Settings = useSettings.getState()): World {
  const key = [s.tableSize, s.pockets, s.muRoll, s.eCushion, s.ballFriction].join('|');
  if (cache?.key !== key) {
    const p: PhysicsParams = {
      ...DEFAULT_PARAMS,
      muRoll: s.muRoll,
      eCushion: s.eCushion,
      muBallA: DEFAULT_PARAMS.muBallA * s.ballFriction,
      muBallB: DEFAULT_PARAMS.muBallB * s.ballFriction,
    };
    cache = { key, world: { p, table: makeTable(s.tableSize, s.pockets, p) } };
  }
  return cache.world;
}

export const reducedMotion = (): boolean => {
  const m = useSettings.getState().motion;
  return (
    m === 'reduced' ||
    (m === 'system' &&
      typeof matchMedia !== 'undefined' &&
      matchMedia('(prefers-reduced-motion: reduce)').matches)
  );
};

/** Speed in the user's unit, from m/s. */
export const showSpeed = (ms: number, units: Settings['units']): string =>
  units === 'mph' ? `${(ms / 0.44704).toFixed(1)} mph` : `${(ms * 3.6).toFixed(1)} km/h`;
