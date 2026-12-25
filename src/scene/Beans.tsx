import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import * as THREE from 'three';
import { quality } from '../lib/device';
import { beansUrl, seeded, spillUrl, useGeometry, useMap } from './assets';
import { beats, journey } from './journey';
import { noiseGlsl, patchMaterial } from './shader';

export interface Spill {
  frames: number;
  count: number;
  first: number;
  extent: number;
  scales: Uint8Array;
  positions: Int16Array;
  rotations: Int8Array;
}

export const useSpill = (): Spill => {
  const data = useLoader(THREE.FileLoader, spillUrl, (loader) => loader.setResponseType('arraybuffer')) as ArrayBuffer;
  return useMemo(() => {
    const [frames, count, first] = new Uint16Array(data, 0, 4);
    const extent = new Float32Array(data, 8, 1)[0];
    const at = 12 + Math.ceil(count / 4) * 4;
    return {
      frames, count, first, extent,
      scales: new Uint8Array(data, 12, count),
      positions: new Int16Array(data, at, frames * count * 3),
      rotations: new Int8Array(data, at + frames * count * 6, frames * count * 4),
    };
  }, [data]);
};

/** Resting place of every bean, used by the ground coffee and the contact shadow. */
export const restPosition = (spill: Spill, i: number, target = new THREE.Vector3()) => {
  const o = ((spill.frames - 1) * spill.count + i) * 3;
  return target.fromArray(spill.positions, o).multiplyScalar(spill.extent / 32767);
};

const FIRST_REST = 44;
const uniforms = { uRoast: { value: 0 }, uGrind: { value: 0 } };

export const useBeanMaterial = () => {
  const normalMap = useMap('bean_nor', { clamp: true, baked: true });
  const mask = useMap('bean_mask', { clamp: true, baked: true });
  return useMemo(() => {
    const material = new THREE.MeshPhysicalMaterial({ normalMap, roughness: 0.6, clearcoat: 1, clearcoatRoughness: 0.32 });
    material.normalScale.set(0.9, -0.9);
    return patchMaterial(material, 'bean', {
      uniforms: { ...uniforms, uMask: { value: mask } },
      vertexHead: /* glsl */ `
        attribute vec4 aSeed; attribute vec2 aInfo; uniform float uRoast, uGrind;
        varying vec4 vSeed; varying vec3 vObj; varying float vRoast, vGrind, vShade; varying vec2 vBeanUv;`,
      vertex: {
        begin_vertex: /* glsl */ `
          vSeed = aSeed; vObj = position; vBeanUv = uv;
          float lag = (aSeed.x - .5) * .16 * sin(clamp(uRoast, 0., 1.) * 3.1416);
          vRoast = aInfo.x < 0. ? clamp(uRoast + lag, 0., 1.) : aInfo.x;
          float front = clamp(((instanceMatrix[3].x * .8 + instanceMatrix[3].z * .35) + 10.) / 20., 0., 1.);
          vGrind = aInfo.x < 0. ? clamp((uGrind * 1.5 - front - aSeed.y * .12) / .32, 0., 1.) : 0.;
          transformed *= vec3(1. + (aSeed.y - .5) * .16, 1. + (aSeed.z - .5) * .2, 1. + (aSeed.w - .5) * .14);
          transformed.y += (aSeed.w - .5) * .22 * position.x * position.x;
          transformed *= (.93 + .15 * smoothstep(.35, .8, vRoast)) * (1. - .45 * vGrind) * step(vGrind, .985);
          vec3 up = normalize(vec3(instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y));
          vShade = mix(1., mix(.3, 1., smoothstep(-.45, .5, dot(up, position) + (aInfo.y - .5) * .75)), .85);`,
      },
      fragmentHead: /* glsl */ `
        uniform sampler2D uMask; varying vec4 vSeed; varying vec3 vObj; varying float vRoast, vGrind, vShade; varying vec2 vBeanUv;
        vec3 beanMask; float beanOil;
        ${noiseGlsl}
        vec3 s2l(vec3 c){return pow(c, vec3(2.2));}
        vec3 roastRamp(float t){
          vec3 c = s2l(vec3(.55,.585,.42));
          c = mix(c, s2l(vec3(.72,.59,.34)), smoothstep(.06,.27,t));
          c = mix(c, s2l(vec3(.43,.315,.215)), smoothstep(.26,.44,t));
          c = mix(c, s2l(vec3(.34,.222,.145)), smoothstep(.43,.62,t));
          c = mix(c, s2l(vec3(.30,.165,.095)), smoothstep(.62,.84,t));
          return mix(c, s2l(vec3(.235,.135,.088)), smoothstep(.86,1.,t)); }`,
      fragment: {
        map_fragment: /* glsl */ `
          beanMask = texture2D(uMask, vBeanUv).rgb;
          float blotch = fbm3(vObj * 4. + vSeed.xyz * 20.);
          float t = vRoast + (blotch - .5) * .16 * smoothstep(.05, .5, vRoast) * (1. - .5 * vRoast);
          vec3 skin = roastRamp(clamp(t, 0., 1.)) * (.78 + .44 * beanMask.b) * (.84 + .32 * vSeed.z);
          vec3 seam = mix(s2l(vec3(.74,.70,.52)), s2l(vec3(.60,.41,.24)), smoothstep(.2,.7,vRoast));
          seam = mix(seam, s2l(vec3(.40,.25,.15)), smoothstep(.75,1.,vRoast));
          skin = mix(skin, seam, smoothstep(.35, .95, beanMask.g) * .75);
          skin *= mix(.35, 1., beanMask.r);
          if (vGrind > .0) {
            float crumb = noise3(vObj * 13. + vSeed.xyz * 9.) * .65 + noise3(vObj * 34.) * .35;
            float edge = crumb - vGrind * 1.05;
            if (edge < 0.) discard;
            skin = mix(s2l(vec3(.27,.15,.085)), skin, smoothstep(0., .12, edge));
          }
          diffuseColor.rgb = skin;
          beanOil = smoothstep(.62, 1., vRoast) * smoothstep(.3, .62, blotch + (vSeed.w - .5) * .35);`,
        roughnessmap_fragment: `roughnessFactor = mix(.66, .5, smoothstep(.4, .9, vRoast)) + (beanMask.b - .5) * .25;`,
        clearcoat_normal_fragment_maps: ``,
        lights_physical_fragment: `material.clearcoat = beanOil * .75 * beanMask.r;`,
        aomap_fragment: /* glsl */ `
          float occ = vShade * mix(.55, 1., beanMask.r);
          reflectedLight.indirectDiffuse *= occ; reflectedLight.indirectSpecular *= occ * occ;
          reflectedLight.directDiffuse *= mix(1., occ, .45); clearcoatSpecularIndirect *= occ;`,
      },
    });
  }, [normalMap, mask]);
};

const beanAttributes = (geometry: THREE.BufferGeometry, count: number, info: (i: number) => [number, number], seed: number) => {
  const random = seeded(seed);
  const own = geometry.clone();
  const seeds = new Float32Array(count * 4).map(() => random());
  const infos = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) infos.set(info(i), i * 2);
  own.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  own.setAttribute('aInfo', new THREE.InstancedBufferAttribute(infos, 2));
  return own;
};

const a = new THREE.Vector3();
const b = new THREE.Vector3();
const qa = new THREE.Quaternion();
const qb = new THREE.Quaternion();
const m = new THREE.Matrix4();
const s = new THREE.Vector3();

export const Beans = ({ spill, material }: { spill: Spill; material: THREE.Material }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const last = useRef(-1);
  const base = useGeometry(beansUrl, quality === 'high' ? 'bean' : 'beanLow');
  const geometry = useMemo(() => {
    // How buried each bean is: neighbours resting above it.
    const p = Array.from({ length: spill.count }, (_, i) => restPosition(spill, i));
    return beanAttributes(base, spill.count, (i) => {
      let above = 0;
      for (const o of p) if (o.y > p[i].y + 0.25 && Math.hypot(o.x - p[i].x, o.z - p[i].z) < 1) above++;
      return [-1, 1 - Math.min(1, above / 4)];
    }, 5);
  }, [base, spill]);

  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    uniforms.uRoast.value = beats.roast();
    uniforms.uGrind.value = beats.grind();
    mesh.visible = beats.grind() < 1;
    const { frames, count, first, extent, positions, rotations, scales } = spill;
    const frame = Math.min(FIRST_REST, journey.intro * 20) + beats.secondPour() * (frames - 1 - FIRST_REST);
    if (frame === last.current) return;
    last.current = frame;
    const f0 = Math.min(frames - 1, Math.floor(frame));
    const f1 = Math.min(frames - 1, f0 + 1);
    const t = frame - f0;
    for (let i = 0; i < count; i++) {
      const o0 = f0 * count + i;
      const o1 = f1 * count + i;
      a.fromArray(positions, o0 * 3).lerp(b.fromArray(positions, o1 * 3), t).multiplyScalar(extent / 32767);
      qa.fromArray(rotations, o0 * 4).normalize().slerp(qb.fromArray(rotations, o1 * 4).normalize(), t);
      const waiting = i >= first ? frame <= FIRST_REST + 0.01 : frame <= 0;
      m.compose(a, qa, s.setScalar(waiting ? 0 : scales[i] / 200));
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[geometry, material, spill.count]} castShadow receiveShadow frustumCulled={false} />;
};

interface StillProps {
  material: THREE.Material;
  count: number;
  roast: number;
  seed: number;
  place: (i: number, random: () => number) => THREE.Vector3;
  tumble?: number;
}

/** Beans that never move: the ones in the sack and a few strays on the table. */
export const StillBeans = ({ material, count, roast, seed, place, tumble = 1 }: StillProps) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const base = useGeometry(beansUrl, 'beanLow');
  const geometry = useMemo(() => beanAttributes(base, count, () => [roast, 0.9], seed), [base, count, roast, seed]);
  useEffect(() => {
    const random = seeded(seed);
    const euler = new THREE.Euler();
    for (let i = 0; i < count; i++) {
      const p = place(i, random);
      const flip = random() < 0.45 ? Math.PI : 0;
      euler.set(flip + (random() - 0.5) * tumble, random() * 6.283, (random() - 0.5) * tumble);
      ref.current?.setMatrixAt(i, m.compose(p, qa.setFromEuler(euler), s.setScalar(0.92 + random() * 0.2)));
    }
    if (!ref.current) return;
    ref.current.instanceMatrix.needsUpdate = true;
    ref.current.computeBoundingSphere();
  }, [count, place, seed, tumble]);
  return <instancedMesh ref={ref} args={[geometry, material, count]} castShadow receiveShadow />;
};
