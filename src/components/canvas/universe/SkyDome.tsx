import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { skyVertexShader, skyFragmentShader } from '../../../shaders/skyShader';
import { useUniverseStore } from '../../../store/useUniverseStore';

export function SkyDome() {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const pointer = useUniverseStore((s) => s.pointer);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    }),
    [],
  );

  useFrame(({ clock }) => {
    if (!matRef.current) return;
    matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    const factor = isMobile ? 0.35 : 1.0;
    matRef.current.uniforms.uParallax.value.lerp(
      new THREE.Vector2(pointer.x * factor, pointer.y * factor),
      0.04,
    );
  });

  return (
    <mesh position={[0, 4.5, -34]}>
      <planeGeometry args={[92, 52]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={skyVertexShader}
        fragmentShader={skyFragmentShader}
        uniforms={uniforms}
        depthWrite={false}
      />
    </mesh>
  );
}
