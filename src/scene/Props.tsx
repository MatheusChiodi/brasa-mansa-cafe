import { useCallback, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { coffees } from '../content';
import { propsUrl, useGeometry, useMap } from './assets';
import { StillBeans } from './Beans';
import { useStoneware } from './Cup';
import { selection } from '../lib/selection';
import { patchMaterial } from './shader';

const PaperBag = () => {
  const geometry = useGeometry(propsUrl, 'bag');
  const paper = useMap('plaster_nor', { repeat: [5, 4] });
  const faisca = useMap('label_faisca', { clamp: true, baked: true });
  const mansa = useMap('label_mansa', { clamp: true, baked: true });
  const ticao = useMap('label_ticao', { clamp: true, baked: true });
  const labels = useMemo(() => ({ faisca, mansa, ticao }), [faisca, mansa, ticao]);
  const state = useRef({ from: { value: mansa }, to: { value: mansa }, mix: { value: 1 }, color: { value: new THREE.Color(coffees[1].paper) }, id: 'mansa' });
  const material = useMemo(() => {
    const s = state.current;
    const m = new THREE.MeshPhysicalMaterial({ normalMap: paper, roughness: 0.74, sheen: 0.25, sheenRoughness: 0.7, side: THREE.DoubleSide });
    m.normalScale.set(0.75, 0.75);
    return patchMaterial(m, 'bag', {
      uniforms: { uFrom: s.from, uTo: s.to, uMix: s.mix, uPaper: s.color },
      vertexHead: `varying vec2 vInk;`,
      vertex: { uv_vertex: `vInk = uv;` },
      fragmentHead: `uniform sampler2D uFrom, uTo; uniform float uMix; uniform vec3 uPaper; varying vec2 vInk; float ink;`,
      fragment: {
        map_fragment: `ink = mix(texture2D(uFrom, vInk).r, texture2D(uTo, vInk).r, smoothstep(vInk.y - .15, vInk.y + .15, uMix * 1.3 - .15 + step(1., uMix)));
          diffuseColor.rgb = mix(uPaper, vec3(.84, .74, .58), ink);`,
        roughnessmap_fragment: `roughnessFactor = mix(roughnessFactor, .55, ink);`,
      },
    });
  }, [paper]);
  const paperColor = useMemo(() => new THREE.Color(), []);
  useFrame((_, delta) => {
    const s = state.current;
    if (s.id !== selection.coffee) {
      s.from.value = s.to.value;
      s.to.value = labels[selection.coffee];
      s.id = selection.coffee;
      s.mix.value = 0;
    }
    s.mix.value = Math.min(1, s.mix.value + delta * 1.8);
    paperColor.set(coffees.find((c) => c.id === selection.coffee)?.paper ?? coffees[1].paper);
    s.color.value.lerp(paperColor, 1 - Math.exp(-delta * 5));
  });
  return <mesh geometry={geometry} material={material} position={[61, 0, -8]} rotation={[0, -0.16, 0]} scale={1.12} castShadow receiveShadow />;
};

const Sack = ({ beans }: { beans: THREE.Material }) => {
  const geometry = useGeometry(propsUrl, 'sack');
  const map = useMap('burlap_diff', { srgb: true, repeat: [11, 6] });
  const normalMap = useMap('burlap_nor', { repeat: [11, 6] });
  const label = useMap('label_sack', { clamp: true, baked: true });
  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ map, normalMap, roughness: 0.95, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new THREE.Color('#c9a878'), side: THREE.DoubleSide });
    m.normalScale.set(1.2, 1.2);
    return patchMaterial(m, 'sack', {
      uniforms: { uLabel: { value: label } },
      vertexHead: `varying vec2 vInk;`,
      vertex: { uv_vertex: `vInk = uv;` },
      fragmentHead: `uniform sampler2D uLabel; varying vec2 vInk;`,
      fragment: {
        map_fragment: `vec2 q = vec2((.42 - vInk.x) / .34, (vInk.y - .35) / .27);
          float stamp = q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1. ? texture2D(uLabel, q).r : 0.;
          diffuseColor.rgb *= vec3(1., 1.03, 1.12);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.20, .19, .11), stamp * smoothstep(.05, .32, diffuseColor.r) * .95);`,
      },
    });
  }, [map, normalMap, label]);
  const place = useCallback((i: number, random: () => number) => {
    const angle = i * 2.39996;
    const r = 8.2 * Math.sqrt((i + 0.5) / 330);
    return new THREE.Vector3(Math.cos(angle) * r + (random() - 0.5) * 0.4, 14.2 + 1.5 * (1 - (r / 9) ** 2) + (random() - 0.5) * 0.4, Math.sin(angle) * r + (random() - 0.5) * 0.4);
  }, []);
  return (
    <group position={[-37, 0, -25]} rotation={[0, 0.55, 0]}>
      <mesh geometry={geometry} material={material} scale={[0.94, 1.34, 0.94]} castShadow receiveShadow />
      <mesh position={[0, 13.9, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[9, 40]} />
        <meshStandardMaterial color="#26261a" roughness={1} />
      </mesh>
      <StillBeans material={beans} count={330} roast={0.03} seed={12} place={place} tumble={1.1} />
    </group>
  );
};

const Breakfast = () => {
  const stoneware = useStoneware();
  const saucer = useGeometry(propsUrl, 'saucer');
  const bread = useGeometry(propsUrl, 'bread');
  const linen = useGeometry(propsUrl, 'linen');
  const map = useMap('bread_diff', { srgb: true, baked: true });
  const normalMap = useMap('bread_nor', { baked: true });
  const weave = useMap('burlap_nor', { repeat: [5, 4] });
  const crust = useMemo(() => new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(1, -1), roughness: 0.62, sheen: 0.3, sheenColor: new THREE.Color('#ffce85'), sheenRoughness: 0.5 }), [map, normalMap]);
  const cloth = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color: '#cbbb9c', normalMap: weave, roughness: 0.9, sheen: 0.5, sheenRoughness: 0.5, side: THREE.DoubleSide });
    m.normalScale.set(0.5, 0.5);
    return patchMaterial(m, 'cloth', {
      vertexHead: `varying vec2 vWeave;`,
      vertex: { uv_vertex: `vWeave = uv;` },
      fragmentHead: `varying vec2 vWeave;`,
      // Two woven stripes near each hem.
      fragment: { map_fragment: `float h = min(vWeave.x, 1. - vWeave.x); float band = step(.07, h) * step(h, .10) + step(.115, h) * step(h, .125);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .095, .022), band * .85);` },
    });
  }, [weave]);
  return (
    <>
      <mesh geometry={linen} material={cloth} position={[50, 0, 11]} rotation={[0, 0.5, 0]} castShadow receiveShadow />
      <group position={[45, 0, 3]}>
        <mesh geometry={saucer} material={stoneware} scale={[1.14, 1, 1.14]} castShadow receiveShadow />
        <mesh geometry={bread} material={crust} position={[-2.5, 0.72, 1.3]} rotation={[0, 0.4, 0]} castShadow receiveShadow />
        <mesh geometry={bread} material={crust} position={[2.3, 0.72, 1.5]} rotation={[0.05, 2.6, 0]} scale={0.94} castShadow receiveShadow />
        <mesh geometry={bread} material={crust} position={[-0.1, 0.72, -2.5]} rotation={[0, 4.4, 0.06]} scale={1.05} castShadow receiveShadow />
      </group>
    </>
  );
};

export const Props = ({ beans }: { beans: THREE.Material }) => {
  const stray = useCallback((i: number, random: () => number) => {
    const angle = random() * 6.283;
    const r = 1.2 + random() ** 1.6 * 7;
    return new THREE.Vector3(56 + Math.cos(angle) * r, 0.26 + (i % 9 === 0 ? 0.3 : 0), 0.5 + Math.sin(angle) * r * 0.45);
  }, []);
  return (
    <>
      <Sack beans={beans} />
      <Breakfast />
      <PaperBag />
      <StillBeans material={beans} count={34} roast={0.86} seed={8} place={stray} tumble={0.35} />
    </>
  );
};
