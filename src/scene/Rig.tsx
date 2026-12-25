import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import type { DepthOfFieldEffect } from 'postprocessing';
import * as THREE from 'three';
import { clamp01, journey, journeyTarget } from './journey';

interface Key {
  at: number;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  /** Where the subject sits in the frame, as a fraction of the viewport. */
  shift: [number, number];
  /** Same for portrait screens, plus how much further back to stand. */
  tall: [number, number, number];
  aperture: number;
}

const keys: Key[] = [
  { at: 0.0, position: [5, 13, 47], target: [0, 2.2, 0], fov: 27, shift: [0.17, 0.14], tall: [0, 0.16, 1.32], aperture: 2.6 },
  { at: 0.6, position: [-7, 11, 40], target: [0, 1.6, 0], fov: 25, shift: [0.16, 0.12], tall: [0, 0.2, 1.45], aperture: 3 },
  { at: 1.0, position: [-13, 13, 27], target: [0, 1.2, 0], fov: 24, shift: [0.15, 0.06], tall: [0, 0.19, 1.6], aperture: 4.4 },
  { at: 1.45, position: [-5, 17, 18], target: [0.6, 1.1, 0.4], fov: 25, shift: [0.17, 0.04], tall: [0, 0.17, 1.55], aperture: 4.8 },
  { at: 1.76, position: [9, 11, 18], target: [0.6, 1.4, 0.6], fov: 24, shift: [0.17, 0.05], tall: [0, 0.18, 1.6], aperture: 5.2 },
  { at: 2.08, position: [13, 8, 26], target: [0, 1.2, 0], fov: 25, shift: [-0.15, 0.08], tall: [0, -0.1, 1.6], aperture: 4.6 },
  { at: 2.55, position: [5, 9.5, 28], target: [0.4, 0.9, 0], fov: 25, shift: [-0.15, 0.09], tall: [0, -0.12, 1.7], aperture: 4.6 },
  { at: 3.05, position: [25, 11, 38], target: [30, 5.6, -2], fov: 25, shift: [0.17, 0.05], tall: [0, -0.12, 1.75], aperture: 4 },
  { at: 3.45, position: [35, 17, 28], target: [30, 5.4, -2], fov: 25, shift: [0.19, 0.05], tall: [0, -0.12, 1.7], aperture: 4.2 },
  { at: 3.72, position: [35, 26, 17], target: [30, 5.2, -2], fov: 23, shift: [0.2, 0.03], tall: [0, -0.13, 1.55], aperture: 4.4 },
  { at: 4.15, position: [40, 32, 30], target: [38, 1, 0.5], fov: 27, shift: [0.26, 0.02], tall: [0, -0.13, 1.4], aperture: 2.6 },
  { at: 4.75, position: [47, 25, 38], target: [44, 1.5, 0.5], fov: 27, shift: [0.27, 0], tall: [0, -0.1, 1.4], aperture: 2.8 },
  { at: 5.1, position: [12, 22, 106], target: [11, 5, -4], fov: 30, shift: [0, 0.2], tall: [-0.34, 0.27, 1.75], aperture: 1.5 },
  { at: 5.42, position: [8, 23, 106], target: [11, 5, -4], fov: 30, shift: [0, 0.08], tall: [-0.34, 0.12, 1.75], aperture: 1.5 },
  { at: 5.72, position: [5, 24, 103], target: [11, 5, -4], fov: 30, shift: [0, -0.16], tall: [-0.34, -0.12, 1.75], aperture: 1.5 },
  { at: 6.12, position: [57, 14, 66], target: [60, 9.2, -8], fov: 27, shift: [0.3, 0.03], tall: [-0.05, -0.19, 1.28], aperture: 3 },
  { at: 7.0, position: [66, 16, 62], target: [60, 9.2, -8], fov: 27, shift: [0.3, 0.03], tall: [-0.05, -0.19, 1.28], aperture: 3 },
];

const channels = (k: Key) => [...k.position, ...k.target, k.fov, ...k.shift, ...k.tall, k.aperture];
const table = keys.map(channels);

/** Monotone cubic slopes: the camera never overshoots a key nor stops dead on it. */
const slopes = table.map((row, i) =>
  row.map((_, c) => {
    if (i === 0 || i === table.length - 1) return 0;
    const h0 = keys[i].at - keys[i - 1].at;
    const h1 = keys[i + 1].at - keys[i].at;
    const d0 = (table[i][c] - table[i - 1][c]) / h0;
    const d1 = (table[i + 1][c] - table[i][c]) / h1;
    return d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  })
);

const sample = (j: number, out: number[]) => {
  let i = 0;
  while (i < keys.length - 2 && j > keys[i + 1].at) i++;
  const h = keys[i + 1].at - keys[i].at;
  const t = clamp01((j - keys[i].at) / h);
  const t2 = t * t;
  const t3 = t2 * t;
  for (let c = 0; c < table[0].length; c++)
    out[c] = (2 * t3 - 3 * t2 + 1) * table[i][c] + (t3 - 2 * t2 + t) * h * slopes[i][c] + (3 * t2 - 2 * t3) * table[i + 1][c] + (t3 - t2) * h * slopes[i + 1][c];
  return out;
};

export const Rig = ({ focus }: { focus: React.RefObject<DepthOfFieldEffect | null> }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const size = useThree((s) => s.size);
  const values = useMemo(() => [...table[0]], []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const look = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      journey.pointerX = (event.clientX / window.innerWidth) * 2 - 1;
      journey.pointerY = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('pointermove', move, { passive: true });
    journey.value = journeyTarget();
    if (import.meta.env.DEV) Object.assign(window, { journey });
    return () => window.removeEventListener('pointermove', move);
  }, []);

  // Runs before everything else so all beats read the same instant.
  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    if (journey.started) journey.intro += delta;
    journey.value = THREE.MathUtils.damp(journey.value, journeyTarget(), 9, rawDelta);
    look.current.x = THREE.MathUtils.damp(look.current.x, journey.pointerX, 2.5, delta);
    look.current.y = THREE.MathUtils.damp(look.current.y, journey.pointerY, 2.5, delta);

    const v = sample(journey.value, values);
    const aspect = size.width / size.height;
    // 1 on phones held upright, 0 from landscape on.
    const tall = clamp01((1.15 - aspect) / 0.5);
    const back = 1 + (v[11] - 1) * tall;
    target.set(v[3], v[4], v[5]);
    camera.position.set(v[0], v[1], v[2]).sub(target).multiplyScalar(back);
    const reach = camera.position.length();
    camera.position.x += look.current.x * reach * 0.045;
    camera.position.y -= look.current.y * reach * 0.025;
    camera.position.add(target);
    camera.fov = v[6];
    const sx = v[7] + (v[9] - v[7]) * tall;
    const sy = v[8] + (v[10] - v[8]) * tall;
    camera.setViewOffset(size.width, size.height, -sx * size.width, -sy * size.height, size.width, size.height);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    if (focus.current) {
      const coc = focus.current.cocMaterial;
      coc.focusDistance = reach - 1.2;
      coc.focusRange = reach * 0.34;
      focus.current.bokehScale = v[12];
    }
  }, -10);
  return null;
};
