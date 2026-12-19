import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { liquidWavesVertexShader, liquidWavesFragmentShader } from '../../../shaders/liquidWavesShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';
import { getCoverPlaneDimensions } from '../universe/SkyDome';

interface LiquidWavesProps {
  opacity?: number;
}

export function LiquidWaves({ opacity = 1 }: LiquidWavesProps) {
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const { size, camera } = useThree();
  const isMobile = useUniverseStore((s) => s.isMobile);

  const bgTexture = useTexture(resolveEnvAssetUrl('welcome-waves.webp'));
  bgTexture.colorSpace = THREE.SRGBColorSpace;
  bgTexture.minFilter = THREE.LinearFilter;
  bgTexture.magFilter = THREE.LinearFilter;

  const uniforms = useMemo(
    () => ({
      uTexture: { value: bgTexture },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uParallax: { value: new THREE.Vector2(0, 0) },
    }),
    [bgTexture],
  );

  const planeScale = useMemo(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov || 48;
    const aspect = size.width / Math.max(1, size.height);
    const { width, height } = getCoverPlaneDimensions(fov, aspect, 5.8, -4.0, 1.16);
    return [width, height, 1] as [number, number, number];
  }, [size.width, size.height, camera]);

  useFrame(({ clock }) => {
    const mat = materialRef.current;
    if (!mat || document.hidden) return;
    const { pointer } = motionState;
    mat.uniforms.uTime.value = clock.getElapsedTime();
    mat.uniforms.uOpacity.value = THREE.MathUtils.lerp(mat.uniforms.uOpacity.value, opacity, 0.08);
    mat.uniforms.uPointer.value.lerp(new THREE.Vector2(pointer.x, pointer.y), 0.06);
    const pScale = isMobile ? 0.35 : 1.0;
    mat.uniforms.uParallax.value.lerp(new THREE.Vector2(pointer.x * pScale, pointer.y * pScale), 0.045);
  });

  return (
    <mesh position={[0, 0.2, -4]} scale={planeScale}>
      <planeGeometry args={[1, 1, 96, 64]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={liquidWavesVertexShader}
        fragmentShader={liquidWavesFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
