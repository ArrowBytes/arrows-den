/** Values that change every frame. Kept outside React and Zustand so nothing re-renders for them. */
export const live = {
  /** Gap between tip and cue ball while drawing the cue back, metres. */
  pull: 0.03,
  /** Aim margin for the shot on screen, radians to each side. */
  margin: null as { left: number; right: number } | null,
  /** Playback control. */
  skip: false,
  invalidate: (): void => {},
};
