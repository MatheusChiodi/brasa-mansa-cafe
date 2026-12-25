import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { quality } from '../lib/device';
import { seeded, useMap } from './assets';
import { restPosition, type Spill } from './Beans';
import { beats, clamp01, smooth } from './journey';
import { patchMaterial } from './shader';

const moundRadius = (angle: number) => 6.3 * (1 + 0.07 * Math.sin(angle * 2 + 1) + 0.05 * Math.sin(angle * 5) + 0.03 * Math.sin(angle * 9 + 2));

/** Height of the heap at (x, z), in centimetres. Negative past its edge. */
const moundHeight = (x: number, z: number) => {
  const d = Math.hypot(x, z) / moundRadius(Math.atan2(z, x));
  const bump = Math.sin(x * 1.3 + 1) * Math.sin(z * 1.1) * 0.12 + Math.sin(x * 2.9) * Math.sin(z * 3.3 + 2) * 0.05;
  return 3.1 * ((Math.exp(-d * d * 2.1) - 0.1225) / 0.8775) + bump * Math.max(0, 1 - d);
};

const uniforms = { uGrind: { value: 0 }, uMound: { value: 0 } };

const chunkGeometry = () => {
  const random = seeded(31);
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const position = geometry.getAttribute('position');
  const moved = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => v.toFixed(2)).join();
    if (!moved.has(key)) moved.set(key, 0.55 + random() * 0.75);
    const k = moved.get(key) as number;
    position.setXYZ(i, position.getX(i) * k, position.getY(i) * k * 0.7, position.getZ(i) * k);
  }
  geometry.computeVertexNormals();
  return geometry;
};

export const Grounds = ({ spill }: { spill: Spill }) => {
  const group = useRef<THREE.Group>(null);
  const normalMap = useMap('grounds_nor');
  const tone = useMap('grounds_tone');

  const heap = useMemo(() => {
    const rings = quality === 'high' ? 90 : 50;
    const segments = quality === 'high' ? 140 : 80;
    const geometry = new THREE.RingGeometry(0.001, 1, segments, rings).rotateX(-Math.PI / 2);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < position.count; i++) {
      const angle = Math.atan2(position.getZ(i), position.getX(i));
      const r = Math.hypot(position.getX(i), position.getZ(i)) * moundRadius(angle) * 1.06;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      position.setXYZ(i, x, moundHeight(x, z), z);
      uv.setXY(i, x / 4, -z / 4);
    }
    geometry.computeVertexNormals();
    return geometry;
  }, []);

  const heapMaterial = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({ map: tone, normalMap, roughness: 0.92 });
    material.normalScale.set(1.3, 1.3);
    return patchMaterial(material, 'heap', {
      uniforms,
      vertexHead: `uniform float uMound;`,
      vertex: { begin_vertex: `transformed.y = position.y * uMound - (1. - uMound) * .12;` },
      fragment: {
        map_fragment: /* glsl */ `=
          vec2 g = texture2D(map, vMapUv).rg;
          diffuseColor.rgb = mix(vec3(.018,.0075,.0035), vec3(.115,.052,.024), g.r) * mix(.3, 1., g.g);`,
      },
    });
  }, [tone, normalMap]);

  const grains = useMemo(() => {
    const random = seeded(77);
    const count = quality === 'high' ? 13000 : 4200;
    const chunk = chunkGeometry();
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', chunk.getAttribute('position'));
    geometry.setAttribute('normal', chunk.getAttribute('normal'));
    geometry.instanceCount = count;
    const from = new Float32Array(count * 4);
    const to = new Float32Array(count * 4);
    const seed = new Float32Array(count * 4).map(() => random());
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      restPosition(spill, i % spill.count, p);
      const front = clamp01((p.x * 0.8 + p.z * 0.35 + 10) / 20);
      from.set([p.x + (random() - 0.5) * 0.8, Math.max(0.05, p.y + (random() - 0.5) * 0.45), p.z + (random() - 0.5) * 0.7, front], i * 4);
      const stray = random() < 0.13;
      const angle = random() * 6.283;
      const r = stray ? moundRadius(angle) * (0.96 + random() ** 2.4 * 0.85) : moundRadius(angle) * Math.sqrt(random()) * 0.97;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      const size = (stray ? 0.028 : 0.036) + random() ** 2 * 0.06;
      to.set([x, Math.max(0, moundHeight(x, z)), z, size], i * 4);
    }
    geometry.setAttribute('aFrom', new THREE.InstancedBufferAttribute(from, 4));
    geometry.setAttribute('aTo', new THREE.InstancedBufferAttribute(to, 4));
    geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    return geometry;
  }, [spill]);

  const grainMaterial = useMemo(
    () =>
      patchMaterial(new THREE.MeshStandardMaterial({ roughness: 0.85 }), 'grain', {
        uniforms,
        vertexHead: /* glsl */ `
          uniform float uGrind, uMound; attribute vec4 aFrom, aTo, aSeed; varying float vTone;
          mat3 spin(vec4 s, float k){ vec3 a = normalize(s.xyz - .5 + 1e-3); float t = s.w * 6.28 + k; float c = cos(t), n = sin(t);
            return mat3(c)+(1.-c)*outerProduct(a,a)+n*mat3(0.,a.z,-a.y,-a.z,0.,a.x,a.y,-a.x,0.); }`,
        vertex: {
          beginnormal_vertex: /* glsl */ `
            float born = clamp((uGrind * 1.5 - aFrom.w - aSeed.x * .30) / .12, 0., 1.);
            float go = clamp((uGrind * 1.5 - aFrom.w - .06 - aSeed.x * .32) / (.38 + .25 * aSeed.y), 0., 1.);
            go = go * go * (3. - 2. * go);
            mat3 turn = spin(aSeed, (1. - go) * 7.);
            objectNormal = turn * objectNormal;`,
          begin_vertex: /* glsl */ `
            vec3 spot = mix(aFrom.xyz, vec3(aTo.x, aTo.y * uMound, aTo.z), go);
            spot.y = max(spot.y + sin(go * 3.1416) * (.15 + aSeed.z * .55), aTo.w * .35);
            transformed = turn * position * aTo.w * born + spot;
            vTone = aSeed.y;`,
        },
        fragmentHead: `varying float vTone;`,
        fragment: { map_fragment: `diffuseColor.rgb = mix(vec3(.022,.0095,.0045), vec3(.13,.06,.028), vTone * vTone);` },
      }),
    []
  );

  useFrame(() => {
    const grind = beats.grind();
    uniforms.uGrind.value = grind;
    uniforms.uMound.value = smooth(clamp01((grind - 0.12) / 0.88));
    if (group.current) group.current.visible = grind > 0;
  });

  return (
    <group ref={group}>
      <mesh geometry={heap} material={heapMaterial} castShadow receiveShadow />
      <mesh geometry={grains} material={grainMaterial} receiveShadow frustumCulled={false} />
    </group>
  );
};
