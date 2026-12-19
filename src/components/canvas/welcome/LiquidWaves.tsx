import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { liquidWavesVertexShader, liquidWavesFragmentShader } from '../../../shaders/liquidWavesShader';
import { useUniverseStore } from '../../../store/useUniverseStore';

interface LiquidWavesProps {
  opacity?: number;
}

export function LiquidWaves({ opacity = 1 }: LiquidWavesProps) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const { camera } = useThree();
  const pointer = useUniverseStore((s) => s.pointer);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uCameraPos: { value: new THREE.Vector3() },
    }),
    [],
  );

  useFrame(({ clock }) => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.uniforms.uTime.value = clock.getElapsedTime();
    mat.uniforms.uOpacity.value = THREE.MathUtils.lerp(mat.uniforms.uOpacity.value, opacity, 0.08);
    mat.uniforms.uPointer.value.lerp(new THREE.Vector2(pointer.x, pointer.y), 0.06);
    mat.uniforms.uCameraPos.value.copy(camera.position);
  });

  return (
    <group position={[0, -1.65, -2]}>
      {/* Main foreground liquid glass ocean */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[36, 28, 128, 128]} />
        <shaderMaterial
          ref={materialRef}
          vertexShader={liquidWavesVertexShader}
          fragmentShader={liquidWavesFragmentShader}
          uniforms={uniforms}
          transparent
          depthWrite
        />
      </mesh>
    </group>
  );
}
