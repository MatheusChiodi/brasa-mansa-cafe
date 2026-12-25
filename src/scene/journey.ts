import { progress } from '../lib/scroll';

/** Sections in page order. The journey is the sum of their progress: 2.5 = halfway through the third. */
export const chapters = ['abertura', 'torra', 'moagem', 'xicara', 'cardapio', 'casa', 'pedido'] as const;

export const journey = {
  value: 0,
  /** Seconds since the scene became visible; drives only the first pour of beans. */
  intro: 0,
  started: false,
  pointerX: 0,
  pointerY: 0,
};

export const journeyTarget = () => chapters.reduce((sum, name) => sum + (progress[name] ?? 0), 0);

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ramp = (from: number, to: number, x = journey.value) => clamp01((x - from) / (to - from));
export const smooth = (x: number) => x * x * (3 - 2 * x);

/** Every beat of the story as a pure function of scroll, so it runs backwards just as well. */
export const beats = {
  secondPour: () => ramp(0.03, 0.56),
  roast: () => ramp(0.98, 1.74),
  grind: () => ramp(2.04, 2.52),
  pour: () => ramp(3.08, 3.64),
};
