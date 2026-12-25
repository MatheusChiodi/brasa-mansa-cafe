import { useMemo } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { quality } from '../lib/device';

export const beansUrl = '/models/beans.glb';
export const propsUrl = '/models/props.glb';
export const spillUrl = '/models/spill.bin';
export const roomUrl = quality === 'high' ? '/hdri/room.hdr' : '/hdri/room-small.hdr';

export const useGeometry = (url: string, name: string) => {
  const { nodes } = useGLTF(url, false, true);
  return useMemo(() => {
    const mesh = nodes[name] as THREE.Mesh;
    // Quantised vertices carry their scale on the node; bake it so shaders can work in centimetres.
    mesh.updateWorldMatrix(true, false);
    const source = mesh.geometry;
    const geometry = new THREE.BufferGeometry();
    for (const key of ['position', 'normal', 'uv']) {
      const from = source.getAttribute(key);
      if (!from) continue;
      const to = new THREE.BufferAttribute(new Float32Array(from.count * from.itemSize), from.itemSize);
      for (let i = 0; i < from.count; i++) {
        to.setX(i, from.getX(i));
        to.setY(i, from.getY(i));
        if (from.itemSize > 2) to.setZ(i, from.getZ(i));
      }
      geometry.setAttribute(key, to);
    }
    geometry.setIndex(source.getIndex());
    geometry.applyMatrix4(mesh.matrixWorld);
    return geometry;
  }, [nodes, name]);
};

interface MapOptions {
  srgb?: boolean;
  repeat?: [number, number];
  clamp?: boolean;
  /** Maps painted for the UVs of our GLBs, whose origin is the top left corner. */
  baked?: boolean;
}

export const useMap = (name: string, { srgb, repeat, clamp, baked }: MapOptions = {}) => {
  const base = useTexture(`/textures/${name}.webp`);
  const rx = repeat?.[0] ?? 1;
  const ry = repeat?.[1] ?? 1;
  return useMemo(() => {
    const map = base.clone();
    map.wrapS = map.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.flipY = !baked;
    map.anisotropy = quality === 'high' ? 8 : 4;
    map.repeat.set(rx, ry);
    map.needsUpdate = true;
    return map;
  }, [base, srgb, rx, ry, clamp, baked]);
};

/** Repeatable randomness: the scene must look the same on every visit. */
export const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
