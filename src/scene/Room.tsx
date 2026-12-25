import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { quality } from '../lib/device';
import { roomUrl, useMap } from './assets';
import { restPosition, type Spill } from './Beans';
import { beats, journey, ramp } from './journey';
import { patchMaterial } from './shader';

export const Light = () => {
  const { scene, gl } = useThree();
  const room = useLoader(HDRLoader, roomUrl);
  const sun = useRef<THREE.SpotLight>(null);
  const ember = useRef<THREE.SpotLight>(null);
  const emberTarget = useMemo(() => new THREE.Object3D(), []);
  const sunTarget = useMemo(() => {
    const target = new THREE.Object3D();
    target.position.set(16, 0, -4);
    return target;
  }, []);

  useEffect(() => {
    room.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = room;
    return () => {
      scene.environment = null;
    };
  }, [room, scene]);

  /** Sun through the panes: a soft-edged gobo projected by the key light. */
  const panes = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const c = canvas.getContext('2d') as CanvasRenderingContext2D;
    c.fillStyle = '#221c16';
    c.fillRect(0, 0, 512, 512);
    c.filter = 'blur(3.5px)';
    c.fillStyle = '#fff';
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) c.fillRect(24 + i * 95, 70 + j * 96, 86, 87);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, []);

  const last = useRef('');
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
  }, [gl]);

  useFrame(() => {
    const roast = beats.roast();
    const j = journey.value;
    if (sun.current) sun.current.intensity = 5.2 - 2.2 * Math.sin(Math.min(1, ramp(1.2, 2.0)) * Math.PI) - 0.8 * ramp(2.6, 3.1) * (1 - ramp(3.9, 4.3));
    if (ember.current) ember.current.intensity = 2.4 * Math.sin(roast * Math.PI) ** 1.2;
    scene.environmentIntensity = 1.0 - 0.5 * ramp(1.1, 1.6) * (1 - ramp(3.8, 4.4));
    // Shadows only need a new pass while something is moving.
    const state = [Math.min(3, journey.intro).toFixed(2), beats.secondPour().toFixed(4), roast.toFixed(3), beats.grind().toFixed(3), beats.pour().toFixed(3), j > 5.9].join();
    if (state !== last.current) {
      last.current = state;
      gl.shadowMap.needsUpdate = true;
    }
  });

  const size = quality === 'high' ? 4096 : 2048;
  return (
    <>
      <primitive object={sunTarget} />
      <primitive object={emberTarget} />
      <spotLight
        ref={sun} target={sunTarget} position={[-92, 92, -66]} color="#ffe4c2" angle={0.36} penumbra={0.4} decay={0} map={panes}
        castShadow shadow-mapSize={[size, size]} shadow-bias={-0.0004} shadow-normalBias={0.03} shadow-radius={quality === 'high' ? 5 : 2.6}
        shadow-camera-near={70} shadow-camera-far={260}
      />
      <spotLight ref={ember} target={emberTarget} position={[26, 9, 24]} color="#ff8740" angle={0.6} penumbra={1} decay={0} />
    </>
  );
};

const wallStops: [number, string][] = [
  [0, '#66763f'], [1.04, '#66763f'], [1.27, '#a9802c'], [1.5, '#c9531f'], [1.76, '#48200f'], [2.55, '#34170d'], [3.75, '#34170d'],
  [4.2, '#c45320'], [4.8, '#c45320'], [5.08, '#5a6a38'], [5.95, '#5a6a38'], [6.3, '#cdb692'],
];
const stops = wallStops.map(([at, color]) => ({ at, color: new THREE.Color(color) }));

const wallColor = (j: number, target: THREE.Color) => {
  let i = 0;
  while (i < stops.length - 2 && j > stops[i + 1].at) i++;
  return target.lerpColors(stops[i].color, stops[i + 1].color, ramp(stops[i].at, stops[i + 1].at, j));
};

export const Wall = () => {
  const normalMap = useMap('plaster_nor', { repeat: [5, 2.5] });
  const map = useMap('plaster_tone', { repeat: [2.4, 1.2] });
  const patch = useRef({ value: 1 });
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.88 });
    m.normalScale.set(0.7, 0.7);
    return patchMaterial(m, 'wall', {
      uniforms: { uPatch: patch.current },
      vertexHead: `varying vec3 vAt;`,
      vertex: { begin_vertex: `vAt = position;` },
      fragmentHead: /* glsl */ `
        uniform float uPatch; varying vec3 vAt;
        float bar(float x, float n, float w){ float f = abs(fract(x * n) - .5) * 2.; return smoothstep(1., 1. - w, f); }
        float pane(vec2 p){ vec2 q = vec2(p.x - p.y * .28, p.y); vec2 e = smoothstep(vec2(0.), vec2(.05), q) * smoothstep(vec2(1.), vec2(.95), q);
          return e.x * e.y * bar(q.x, 3., .16) * bar(q.y, 4., .13); }`,
      fragment: {
        map_fragment: `= diffuseColor.rgb *= .72 + .56 * texture2D(map, vMapUv).r;`,
        lights_fragment_end: /* glsl */ `
          float beam = pane((vAt.xy - vec2(-46., -8.)) / vec2(54., 50.)) + .7 * pane((vAt.xy - vec2(34., -10.)) / vec2(54., 50.));
          float fall = mix(2.5, 1.25, smoothstep(-70., 95., vAt.x)) * mix(.62, 1., smoothstep(-32., 26., vAt.y));
          reflectedLight.indirectDiffuse *= fall;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.,.86,.66) * beam * uPatch;`,
      },
    });
  }, [map, normalMap]);
  useFrame(() => {
    wallColor(journey.value, material.color);
    patch.current.value = 0.55 - 0.45 * ramp(1.2, 1.7) * (1 - ramp(4.6, 5.2));
  });
  return (
    <mesh position={[14, 26, -74]} material={material}>
      <planeGeometry args={[360, 130]} />
    </mesh>
  );
};

/** x, z, radius, height of the things standing on the table; darkens the wood under them. */
const contacts: [number, number, number, number][] = [
  [-25, -19, 10.5, 1], [30, -2, 4.6, 0.9], [46, 4, 4.6, 0.9], [61, -8, 5.2, 1],
];

export const Table = ({ spill }: { spill: Spill }) => {
  const map = useMap('wood_diff', { srgb: true });
  const normalMap = useMap('wood_nor');
  const roughnessMap = useMap('wood_rough');
  const fibre = useMap('fibre');
  const pile = useRef({ value: 1 });
  const heap = useRef({ value: 0 });

  /** Soft shadow of the handful, stamped once from where each bean comes to rest. */
  const stain = useMemo(() => {
    const n = 192;
    const field = new Float32Array(n * n);
    const p = new THREE.Vector3();
    for (let i = 0; i < spill.count; i++) {
      restPosition(spill, i, p);
      const cx = (p.x / 36 + 0.5) * n;
      const cy = (p.z / 36 + 0.5) * n;
      const r = ((0.95 + p.y * 0.5) / 36) * n;
      const strength = 0.62 / (1 + p.y * 0.9);
      for (let y = Math.max(0, Math.floor(cy - r * 2)); y < Math.min(n, cy + r * 2); y++)
        for (let x = Math.max(0, Math.floor(cx - r * 2)); x < Math.min(n, cx + r * 2); x++)
          field[y * n + x] += strength * Math.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (r * r)) * 1.6);
    }
    const data = new Uint8Array(n * n).map((_, i) => 255 * Math.exp(-field[i]));
    const texture = new THREE.DataTexture(data, n, n, THREE.RedFormat);
    texture.minFilter = texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }, [spill]);

  const material = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ map, normalMap, roughnessMap, roughness: 1, envMapIntensity: 0.9 });
    m.normalScale.set(0.55, 0.55);
    return patchMaterial(m, 'table', {
      uniforms: { uFibre: { value: fibre }, uStain: { value: stain }, uPile: pile.current, uHeap: heap.current, uContacts: { value: contacts.map((c) => new THREE.Vector4(...c)) } },
      vertexHead: `varying vec3 vAt;`,
      vertex: { begin_vertex: `vAt = (modelMatrix * vec4(position, 1.)).xyz;` },
      fragmentHead: /* glsl */ `
        uniform sampler2D uFibre, uStain; uniform float uPile, uHeap; uniform vec4 uContacts[4]; varying vec3 vAt; vec3 fibreTap; float contact;`,
      fragment: {
        map_fragment: /* glsl */ `
          fibreTap = texture2D(uFibre, vAt.xz / vec2(9., 7.)).rgb;
          diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.2)) * vec3(.78, .80, .74) * (.62 + .76 * fibreTap.b);
          contact = 1.;
          for (int i = 0; i < 4; i++) { float d = length(vAt.xz - uContacts[i].xy) - uContacts[i].z; contact *= 1. - uContacts[i].w * .82 * exp(-max(d, 0.) * .62); }
          vec2 s = vAt.xz / 36. + .5;
          if (s.x > 0. && s.x < 1. && s.y > 0. && s.y < 1.) contact *= mix(1., texture2D(uStain, s).r, uPile);
          contact *= 1. - uHeap * .7 * exp(-max(length(vAt.xz) - 5.8, 0.) * .9);`,
        normal_fragment_maps: `normal = normalize(normal + (viewMatrix * vec4(fibreTap.r * 2. - 1., 0., -(fibreTap.g * 2. - 1.), 0.)).xyz * .5);`,
        roughnessmap_fragment: `roughnessFactor = clamp(roughnessFactor + (.5 - fibreTap.b) * .35, .25, 1.);`,
        aomap_fragment: /* glsl */ `
          reflectedLight.indirectDiffuse *= contact; reflectedLight.indirectSpecular *= contact; reflectedLight.directDiffuse *= mix(1., contact, .35);`,
      },
    });
  }, [map, normalMap, roughnessMap, fibre, stain]);

  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(320, 240).rotateX(-Math.PI / 2).translate(16, 0, 76);
    const position = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i) / 64 + 0.18, -position.getZ(i) / 64 + 0.36);
    return g;
  }, []);

  useFrame(() => {
    const settled = ramp(0.6, 2.2, journey.intro) * (0.55 + 0.45 * ramp(0.25, 1, beats.secondPour()));
    pile.current.value = settled * (1 - beats.grind());
    heap.current.value = beats.grind();
  });

  return <mesh geometry={geometry} material={material} receiveShadow />;
};
