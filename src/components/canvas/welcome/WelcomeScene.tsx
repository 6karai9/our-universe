import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { LiquidWaves } from './LiquidWaves';
import { GlassHeart } from './GlassHeart';
import { OrbitLines } from './OrbitLines';

export function WelcomeScene() {
  const groupRef = useRef<THREE.Group>(null);
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  useFrame(() => {
    if (!groupRef.current || document.hidden) return;
    const { pointer } = motionState;
    const parallaxStrength = isMobile ? 0.12 : 0.24;
    groupRef.current.position.x = THREE.MathUtils.lerp(
      groupRef.current.position.x,
      -pointer.x * parallaxStrength,
      0.04,
    );
    groupRef.current.position.y = THREE.MathUtils.lerp(
      groupRef.current.position.y,
      -pointer.y * parallaxStrength * 0.5,
      0.04,
    );
  });

  if (sceneState === 'universe') return null;

  const isTransitioning = sceneState === 'transitioning';

  return (
    <group ref={groupRef}>
      <ambientLight intensity={0.75} color="#B9A1D5" />
      <directionalLight position={[2, 4, 3]} intensity={1.8} color="#FFD6B5" />
      <directionalLight position={[-3, 2, 2]} intensity={1.1} color="#F1B6D0" />

      <LiquidWaves opacity={isTransitioning ? 0.2 : 1} />
      <OrbitLines visible={sceneState === 'welcome'} dissolving={isTransitioning} />
      <GlassHeart />
    </group>
  );
}
