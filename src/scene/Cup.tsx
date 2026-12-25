import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { quality } from '../lib/device';
import { propsUrl, useGeometry, useMap } from './assets';
import { beats, clamp01, journey, ramp, smooth } from './journey';
import { noiseGlsl, patchMaterial } from './shader';

const CUP: [number, number, number] = [30, 0.55, -2];
/** Same inner profile as scripts/blender/ceramics.py: height, radius. */
const inner: [number, number][] = [[0.62, 0], [0.75, 1.6], [1.35, 2.5], [2.6, 3.05], [4.2, 3.35], [6.1, 3.55]];
const radiusAt = (y: number) => {
  for (let i = 1; i < inner.length; i++) {
    const [y0, r0] = inner[i - 1];
    const [y1, r1] = inner[i];
    if (y <= y1) return r0 + (r1 - r0) * Math.sqrt(clamp01((y - y0) / (y1 - y0))) ** (i < 3 ? 1 : 1.6);
  }
  return 3.55;
};
const FULL = 4.95;
const SPOUT = 9.3;

/** Speckled glaze; `dipped` leaves the foot of the cup in raw clay. */
export const useStoneware = (dipped = false) =>
  useMemo(
    () =>
      patchMaterial(new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.7, clearcoatRoughness: 0.12 }), `stoneware-${dipped}`, {
        vertexHead: `varying vec3 vObj;`,
        vertex: { begin_vertex: `vObj = position;` },
        fragmentHead: `varying vec3 vObj; float bare; ${noiseGlsl}`,
        fragment: {
          map_fragment: /* glsl */ `
            float n = fbm3(vObj * 1.1);
            vec3 glaze = mix(vec3(.80,.72,.585), vec3(.69,.585,.44), n * .8);
            float dots = smoothstep(.80, .90, noise3(vObj * 7.)) * .75 + smoothstep(.86, .93, noise3(vObj * 13. + 4.)) * .55;
            glaze = mix(glaze, vec3(.16,.075,.035), clamp(dots, 0., 1.) * .8);
            float rim = smoothstep(6.02, 6.2, vObj.y) + smoothstep(6.75, 7.05, length(vObj.xz));
            glaze = mix(glaze, vec3(.33,.155,.07), clamp(rim, 0., 1.) * (.35 + .5 * noise3(vObj * vec3(3.,1.,3.))));
            float line = 1.0 + .14 * sin(atan(vObj.z, vObj.x) * 2.) + .10 * noise3(vObj * 1.4);
            bare = ${dipped ? 'smoothstep(line + .03, line - .05, vObj.y) * step(1.9, length(vObj.xz) + step(vObj.y, .6))' : 'smoothstep(.32, .22, vObj.y)'};
            vec3 clay = vec3(.30,.135,.065) * (.75 + .5 * noise3(vObj * 9.));
            diffuseColor.rgb = mix(glaze, clay, bare);`,
          roughnessmap_fragment: `roughnessFactor = mix(.26 + .14 * n, .88, bare);`,
          lights_physical_fragment: `material.clearcoat *= 1. - bare;`,
        },
      }),
    [dipped]
  );

const liquid = { uFoam: { value: 0 }, uTime: { value: 0 }, uHit: { value: 0 }, uStart: { value: 0 }, uEnd: { value: 0 }, uFall: { value: 1 } };

const Liquid = () => {
  const ref = useRef<THREE.Mesh>(null);
  const crema = useMap('crema');
  const geometry = useMemo(() => {
    const g = new THREE.RingGeometry(0, 1, 72, 26).rotateX(-Math.PI / 2);
    const p = g.getAttribute('position');
    // Surface tension climbs the wall.
    for (let i = 0; i < p.count; i++) p.setY(i, 0.075 * Math.exp((Math.hypot(p.getX(i), p.getZ(i)) - 1) * 26));
    g.computeVertexNormals();
    return g;
  }, []);
  const material = useMemo(
    () =>
      patchMaterial(new THREE.MeshPhysicalMaterial({ map: crema, roughness: 0.1 }), 'liquid', {
        uniforms: liquid,
        fragmentHead: /* glsl */ `
          uniform float uFoam, uTime, uHit; float foam; float lift;
          ${noiseGlsl}
          float ring(vec2 p, vec2 c){ float d = length(p - c); return sin(d * 34. - uTime * 11.) * exp(-d * 6.5); }`,
        fragment: {
          map_pars_fragment: `float height(vec2 p){ return texture2D(map, p * .46 + .5).b; }`,
          map_fragment: /* glsl */ `=
            vec2 at = vMapUv * 2. - 1.; float r = length(at);
            float swirl = .5 * exp(-r * 1.6); vec2 flow = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * at;
            vec3 tap = texture2D(map, flow * .46 + .5).rgb;
            foam = smoothstep(-.16, .16, uFoam * 1.35 - tap.g);
            float tone = .53 + (tap.r - .5) * .62 + (noise3(vec3(at * 60., 1.)) - .5) * .10 + (.07 - .16 * smoothstep(.78, 1., r));
            vec3 gold = mix(vec3(.19,.062,.016), vec3(.50,.235,.075), smoothstep(.22, .72, tone));
            gold = mix(gold, vec3(.70,.42,.18), smoothstep(.66, .95, tone));
            float hit = uHit * (exp(-pow(length(at - vec2(0., .39)) * 5., 2.)) + exp(-pow(length(at + vec2(0., .39)) * 5., 2.)));
            gold = mix(gold, vec3(.33,.125,.035), clamp(hit, 0., 1.) * .65);
            diffuseColor.rgb = mix(vec3(.022,.0065,.0025), gold, foam) * mix(1., .5, smoothstep(.965, 1., r));`,
          roughnessmap_fragment: `roughnessFactor = mix(.05, .36, foam);`,
          normal_fragment_maps: /* glsl */ `
            float e = .004; vec2 q = flow; float h0 = height(q);
            vec2 grad = vec2(height(q + vec2(e, 0.)) - h0, height(q + vec2(0., e)) - h0) * foam * .26;
            float w0 = ring(at, vec2(0., .39)) + ring(at, vec2(0., -.39));
            grad += vec2(ring(at + vec2(e, 0.), vec2(0., .39)) + ring(at + vec2(e, 0.), vec2(0., -.39)) - w0, ring(at + vec2(0., e), vec2(0., .39)) + ring(at + vec2(0., e), vec2(0., -.39)) - w0) * .55 * uHit;
            normal = normalize(normal + (viewMatrix * vec4(-grad.x, 0., grad.y, 0.)).xyz);`,
        },
      }),
    [crema]
  );
  useFrame((_, delta) => {
    const pour = beats.pour();
    const level = 0.72 + (FULL - 0.72) * smooth(ramp(0.05, 0.97, pour)) ** 0.85;
    const mesh = ref.current;
    if (!mesh) return;
    mesh.visible = pour > 0.05;
    mesh.position.y = level;
    const r = radiusAt(level) + 0.03;
    mesh.scale.set(r, 1, r);
    liquid.uFoam.value = 0.28 + 0.72 * smooth(ramp(0.1, 1, pour));
    liquid.uHit.value = ramp(0.05, 0.1, pour) * (1 - ramp(0.95, 1, pour));
    liquid.uTime.value += Math.min(delta, 0.05);
    // The stream leaves the spout, lands, then breaks off at the top.
    const drop = SPOUT - CUP[1] - level + 0.25;
    liquid.uFall.value = drop;
    liquid.uStart.value = drop * ramp(0.94, 1, pour) ** 2;
    liquid.uEnd.value = drop * ramp(0, 0.05, pour) ** 2;
  });
  return <mesh ref={ref} geometry={geometry} material={material} receiveShadow />;
};

const Streams = () => {
  const group = useRef<THREE.Group>(null);
  const geometry = useMemo(() => new THREE.CylinderGeometry(1, 1, 1, 14, 90, false).translate(0, -0.5, 0), []);
  const material = useMemo(
    () =>
      patchMaterial(new THREE.MeshPhysicalMaterial({ color: '#4a1c08', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }), 'stream', {
        uniforms: liquid,
        vertexHead: `uniform float uStart, uEnd, uTime, uFall; varying float vDown;`,
        vertex: {
          begin_vertex: /* glsl */ `
            float d = mix(uStart, uEnd, -position.y); vDown = d;
            float a = atan(position.z, position.x);
            float slim = .30 / pow(1. + d * 1.35, .42);
            slim *= 1. + .13 * sin(a * 2. + d * 2.1 - uTime * 2.) + .05 * sin(d * 7. - uTime * 16.);
            float caps = smoothstep(0., .16, d - uStart + .02) * smoothstep(0., .22, uEnd - d + .02);
            slim *= mix(sqrt(max(caps, 0.)), 1., step(d, .05) * step(uStart, .001));
            transformed = vec3(position.x * slim + .035 * sin(d * 1.3 - uTime * 3.) * d * .4, -d, position.z * slim + .03 * sin(d * 1.7 + uTime * 2.) * d * .3);`,
        },
        fragmentHead: `varying float vDown; uniform float uTime; ${noiseGlsl}`,
        fragment: {
          map_fragment: /* glsl */ `
            float vein = noise3(vec3(vNormal.x * 2.4, vDown * .5 - uTime * 1.4, vNormal.z * 2.4));
            diffuseColor.rgb = mix(vec3(.075,.02,.006), vec3(.36,.135,.036), smoothstep(.3, .8, vein));`,
        },
      }),
    []
  );
  useFrame(() => {
    const pour = beats.pour();
    if (group.current) group.current.visible = pour > 0 && pour < 1;
  });
  return (
    <group ref={group} position={[CUP[0], SPOUT, CUP[2]]}>
      <mesh geometry={geometry} material={material} position={[0, 0, 1.38]} castShadow frustumCulled={false} />
      <mesh geometry={geometry} material={material} position={[0, 0, -1.38]} castShadow frustumCulled={false} />
    </group>
  );
};

const Steam = () => {
  const ref = useRef<THREE.Mesh>(null);
  const { camera } = useThree();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uAmount: { value: 0 } },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime, uAmount; varying vec2 vUv; ${noiseGlsl}
          void main(){
            vec2 p = vUv; float t = uTime * .22;
            float bend = (fbm3(vec3(p.x * 1.5, p.y * 1.6 - t, t * .5)) - .5) * .75 * p.y;
            float x = p.x - .5 + bend;
            float wisps = smoothstep(.42, .78, fbm3(vec3(x * 7., p.y * 1.7 - t * 1.5, 3. + t * .35))) ;
            float shape = exp(-x * x * mix(46., 14., p.y)) * smoothstep(0., .16, p.y) * smoothstep(1., .25, p.y);
            gl_FragColor = vec4(vec3(1., .94, .86) * .9, wisps * shape * uAmount);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    []
  );
  useFrame((_, delta) => {
    const mesh = ref.current;
    if (!mesh) return;
    material.uniforms.uTime.value += Math.min(delta, 0.05);
    material.uniforms.uAmount.value = 0.34 * ramp(0.6, 1, beats.pour()) * (1 - ramp(5.2, 5.8));
    mesh.visible = material.uniforms.uAmount.value > 0.001;
    mesh.rotation.y = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z);
  });
  return (
    <mesh ref={ref} material={material} position={[CUP[0], CUP[1] + 11.4, CUP[2]]} renderOrder={5}>
      <planeGeometry args={[12, 13]} />
    </mesh>
  );
};

export const Cup = () => {
  const stoneware = useStoneware();
  const dipped = useStoneware(true);
  const cup = useGeometry(propsUrl, 'cup');
  const saucer = useGeometry(propsUrl, 'saucer');
  const metal = useGeometry(propsUrl, 'metal');
  const grip = useGeometry(propsUrl, 'grip');
  const spoon = useGeometry(propsUrl, 'spoon');
  const fibre = useMap('fibre', { repeat: [3, 3] });
  const machine = useRef<THREE.Group>(null);

  const steel = useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#cfc8bd', metalness: 1, roughness: 0.17, envMapIntensity: 1.35 }), []);
  const brushed = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ color: '#c9b083', metalness: 1, roughness: 0.27, envMapIntensity: 1.2 });
    return patchMaterial(m, 'spoon', {
      vertexHead: `varying vec3 vObj;`,
      vertex: { begin_vertex: `vObj = position;` },
      fragmentHead: `varying vec3 vObj; ${noiseGlsl}`,
      fragment: { roughnessmap_fragment: `roughnessFactor += (noise3(vObj * vec3(1.2, 30., 26.)) - .5) * .10 + (fbm3(vObj * 1.4) - .5) * .16;` },
    });
  }, []);
  const walnut = useMemo(() => {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.22, roughnessMap: fibre });
    return patchMaterial(m, 'walnut', {
      vertexHead: `varying vec3 vObj;`,
      vertex: { begin_vertex: `vObj = position;` },
      fragmentHead: `varying vec3 vObj; ${noiseGlsl}`,
      fragment: {
        map_fragment: `float g = noise3(vec3(vObj.xy * 5. + noise3(vObj * .5) * 2., vObj.z * .35)) * .6 + noise3(vec3(vObj.xy * 17., vObj.z * .9)) * .4;
          diffuseColor.rgb = mix(vec3(.045,.018,.008), vec3(.20,.085,.035), g);`,
        roughnessmap_fragment: `=float roughnessFactor = .36 + g * .2;`,
      },
    });
  }, [fibre]);
  const head = useMemo(
    () => new THREE.LatheGeometry([[0, 0], [3.9, 0], [4.55, 0.12], [4.7, 0.35], [4.72, 3.2], [4.95, 3.5], [5, 9], [5.2, 9.3], [5.2, 22]].map(([x, y]) => new THREE.Vector2(x, y)), 96),
    []
  );

  useFrame(() => {
    // The machine swings out of the way once the cup is full.
    const away = smooth(ramp(3.66, 3.98));
    if (machine.current) {
      machine.current.position.y = SPOUT + away * 34;
      machine.current.visible = away < 1 && journey.value > 2.3;
    }
  });

  return (
    <>
      <group position={[CUP[0], 0, CUP[2]]}>
        <mesh geometry={saucer} material={stoneware} castShadow receiveShadow />
        <mesh geometry={cup} material={dipped} position={[0, 0.55, 0]} rotation={[0, -0.55, 0]} castShadow receiveShadow />
        <mesh geometry={spoon} material={brushed} position={[-0.6, 1.12, 5.3]} rotation={[0.05, 0.16, -0.02]} scale={0.86} castShadow receiveShadow />
        <group position={[0, 0.55, 0]}>
          <Liquid />
        </group>
      </group>
      <Streams />
      <group ref={machine} position={[CUP[0], SPOUT, CUP[2]]}>
        <group rotation={[0, Math.PI / 2, 0]}>
          <mesh geometry={metal} material={steel} castShadow={quality === 'high'} receiveShadow />
          <mesh geometry={grip} material={walnut} castShadow={quality === 'high'} />
        </group>
        <mesh geometry={head} material={steel} position={[0, 7.3, 0]} />
      </group>
      <Steam />
    </>
  );
};
