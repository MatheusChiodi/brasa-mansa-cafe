import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { Bloom, DepthOfField, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing';
import * as THREE from 'three';
import { maxPixelRatio, quality } from '../lib/device';
import { Beans, useBeanMaterial, useSpill } from './Beans';
import { Cup } from './Cup';
import { Grounds } from './Grounds';
import { journey } from './journey';
import { Props } from './Props';
import { Rig } from './Rig';
import { Light, Table, Wall } from './Room';

/** Reports once the first complete frames are on screen, so the poster never fades onto an empty canvas. */
const Ready = ({ onReady }: { onReady: () => void }) => {
  const frames = useRef(0);
  useFrame(() => {
    if (++frames.current === 3) onReady();
  });
  return null;
};

const Scene = ({ onReady }: { onReady: () => void }) => {
  const spill = useSpill();
  const beans = useBeanMaterial();
  return (
    <>
      <Light />
      <Wall />
      <Table spill={spill} />
      <Beans spill={spill} material={beans} />
      <Grounds spill={spill} />
      <Cup />
      <Props beans={beans} />
      <Ready onReady={onReady} />
    </>
  );
};

const Stage = ({ paused, onReady }: { paused: boolean; onReady: () => void }) => {
  const [hidden, setHidden] = useState(document.hidden);
  const [dpr, setDpr] = useState(Math.min(window.devicePixelRatio, maxPixelRatio));
  // Last resort on slow machines, once the resolution is already down to 1x.
  const [plain, setPlain] = useState(false);
  const drops = useRef(0);
  const focus = useRef<DepthOfFieldEffect>(null);

  const decline = () => {
    if (dpr > 1) setDpr(Math.max(1, dpr - 0.25));
    // One bad stretch is often just shaders compiling, so it takes a few. Never in dev, where stills are shot.
    else if (++drops.current >= 3 && !import.meta.env.DEV) setPlain(true);
  };

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  return (
    <Canvas
      dpr={dpr}
      frameloop={paused || hidden ? 'never' : 'always'}
      shadows={{ type: THREE.PCFShadowMap }}
      camera={{ fov: 27, near: 4, far: 400, position: [5, 13, 47] }}
      gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.0 }}
      onCreated={({ gl }) => gl.setClearColor('#5c6b3a')}
      aria-hidden="true"
    >
      <PerformanceMonitor onDecline={decline} />
      <Rig focus={focus} />
      <Suspense fallback={null}>
        <Scene
          onReady={() => {
            journey.started = true;
            onReady();
          }}
        />
        {quality === 'high' && (
          <EffectComposer multisampling={window.devicePixelRatio < 1.5 ? 4 : 0}>
            <>{!plain && <N8AO aoRadius={1.6} distanceFalloff={1} intensity={2.6} quality="medium" halfRes color="#1a0b05" />}</>
            <>{!plain && <DepthOfField ref={focus} worldFocusDistance={40} worldFocusRange={14} bokehScale={4} resolutionScale={0.5} />}</>
            <Bloom mipmapBlur luminanceThreshold={1.1} luminanceSmoothing={0.3} intensity={0.35} />
            <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
            <Vignette offset={0.28} darkness={0.42} />
            <SMAA />
          </EffectComposer>
        )}
      </Suspense>
    </Canvas>
  );
};

export default Stage;
