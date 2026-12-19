import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { oceanVertexShader, oceanFragmentShader } from '../../../shaders/oceanShader';
import { useUniverseStore } from '../../../store/useUniverseStore';

export function Ocean() {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { camera } = useThree();
  const pointer = useUniverseStore((s) => s.pointer);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uCameraPos: { value: new THREE.Vector3() },
      uQuality: { value: isMobile ? 0.0 : 1.0 },
    }),
    [isMobile],
  );

  useFrame(({ clock }) => {
    const mat = matRef.current;
    if (!mat) return;
    mat.uniforms.uTime.value = clock.getElapsedTime();
    mat.uniforms.uPointer.value.lerp(new THREE.Vector2(pointer.x, pointer.y), 0.06);
    mat.uniforms.uCameraPos.value.copy(camera.position);
    mat.uniforms.uQuality.value = isMobile ? 0.0 : 1.0;
  });

  const segments = isMobile ? 96 : 160;

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.75, -7.5]}>
      <planeGeometry args={[68, 36, segments, segments]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={oceanVertexShader}
        fragmentShader={oceanFragmentShader}
        uniforms={uniforms}
      />
    </mesh>
  );
}
