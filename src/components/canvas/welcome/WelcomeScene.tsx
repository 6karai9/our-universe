import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { LiquidWaves } from './LiquidWaves';
import { GlassHeart } from './GlassHeart';
import { OrbitLines } from './OrbitLines';

const welcomeSkyVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const welcomeSkyFrag = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vec3 topCol = vec3(0.063, 0.102, 0.220);      // #101A38
    vec3 midCol = vec3(0.180, 0.205, 0.380);      // deep lavender navy
    vec3 horizonCol = vec3(0.945, 0.714, 0.816);  // #F1B6D0
    vec3 glowCol = vec3(1.000, 0.839, 0.710);     // #FFD6B5

    float h = clamp(vUv.y, 0.0, 1.0);
    vec3 col = mix(horizonCol * 0.85, midCol, smoothstep(0.16, 0.55, h));
    col = mix(col, topCol, smoothstep(0.52, 0.96, h));

    float sunDist = length((vUv - vec2(0.5, 0.36)) * vec2(1.1, 1.8));
    col += glowCol * exp(-sunDist * 3.8) * 0.52;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export function WelcomeScene() {
  const groupRef = useRef<THREE.Group>(null);
  const sceneState = useUniverseStore((s) => s.sceneState);
  const pointer = useUniverseStore((s) => s.pointer);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const skyShaderArgs = useMemo(
    () => ({
      vertexShader: welcomeSkyVert,
      fragmentShader: welcomeSkyFrag,
      depthWrite: false,
    }),
    [],
  );

  useFrame(() => {
    if (!groupRef.current) return;
    const parallaxStrength = isMobile ? 0.15 : 0.35;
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
      {/* Atmospheric warm dusk-violet gradient sky */}
      <mesh position={[0, 1.5, -18]}>
        <planeGeometry args={[56, 34]} />
        <shaderMaterial args={[skyShaderArgs]} />
      </mesh>

      {/* Soft horizon radial glow behind heart */}
      <mesh position={[0, -0.25, -14]}>
        <circleGeometry args={[8.5, 48]} />
        <meshBasicMaterial
          color="#FFD6B5"
          transparent
          opacity={isTransitioning ? 0.42 : 0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <ambientLight intensity={0.75} color="#B9A1D5" />
      <directionalLight position={[2, 4, 3]} intensity={1.8} color="#FFD6B5" />
      <directionalLight position={[-3, 2, 2]} intensity={1.1} color="#F1B6D0" />

      <LiquidWaves opacity={isTransitioning ? 0.35 : 1} />
      <OrbitLines visible={sceneState === 'welcome'} dissolving={isTransitioning} />
      <GlassHeart />
    </group>
  );
}
