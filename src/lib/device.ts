export type Quality = 'high' | 'low';

const canUseWebGL = () => {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
};

export const hasWebGL = canUseWebGL();

/** Phones and modest machines get fewer effects and a lower pixel ratio. */
export const quality: Quality =
  window.matchMedia('(pointer: coarse)').matches ||
  window.innerWidth < 900 ||
  (navigator.hardwareConcurrency ?? 8) <= 4
    ? 'low'
    : 'high';

export const maxPixelRatio = quality === 'high' ? 1.75 : 1.4;
