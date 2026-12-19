import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { SkyDome } from './SkyDome';
import { CloudLayers } from './CloudLayers';
import { BackgroundStars } from './BackgroundStars';
import { MemoryStars } from './MemoryStars';
import { Ocean } from './Ocean';

export function UniverseScene() {
  const groupRef = useRef<THREE.Group>(null);
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  useFrame(() => {
    if (!groupRef.current || document.hidden) return;
    const { pointer } = motionState;
    const parallax = isMobile ? 0.12 : 0.25;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      -pointer.x * 0.025 * parallax * 4,
      0.04,
    );
  });

  if (sceneState === 'welcome') return null;

  return (
    <group ref={groupRef}>
      {/* Layer 1: Deep space sky & Milky Way nebula */}
      <SkyDome />

      {/* Layer 2, 3, 5: Multi-depth twinkling background stars & foreground dust */}
      <BackgroundStars />

      {/* Layer 3b: Volumetric twilight clouds */}
      <CloudLayers />

      {/* Layer 4: Classic shining interactive memory stars (dynamic from folder) */}
      <MemoryStars />

      {/* Layer 6 & 7: Realistic animated GLSL ocean & sky reflections */}
      <Ocean />
    </group>
  );
}
