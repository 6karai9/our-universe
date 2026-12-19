import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { SkyDome } from './SkyDome';
import { CloudLayers } from './CloudLayers';
import { BackgroundStars } from './BackgroundStars';
import { MemoryStars } from './MemoryStars';
import { ShootingStars } from './ShootingStars';
import { Ocean } from './Ocean';

export function UniverseScene() {
  const groupRef = useRef<THREE.Group>(null);
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  useFrame((_, delta) => {
    if (!groupRef.current || document.hidden || sceneState === 'welcome') return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const parallax = isMobile ? 0.12 : 0.25;
    groupRef.current.rotation.y = THREE.MathUtils.damp(
      groupRef.current.rotation.y,
      -pointer.x * 0.025 * parallax * 4,
      2.5,
      dt,
    );
  });

  return (
    <group ref={groupRef} name="universe-scene-root" visible={sceneState !== 'welcome'}>
      {/* Layer 1: Deep space sky & Milky Way nebula */}
      <SkyDome />

      {/* Layer 2, 3, 5: Multi-depth twinkling background stars & foreground dust */}
      <BackgroundStars />

      {/* Layer 3b: Volumetric FBM twilight clouds */}
      <CloudLayers />

      {/* Layer 4: Classic shining interactive memory stars (dynamic from folder) */}
      <MemoryStars />

      {/* Layer 4b: Occasional delicate shooting stars */}
      <ShootingStars />

      {/* Layer 6 & 7: Realistic animated GLSL ocean & sky/star reflections */}
      <Ocean />
    </group>
  );
}
