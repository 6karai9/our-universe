import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { liquidWavesVertexShader, liquidWavesFragmentShader } from '../../../shaders/liquidWavesShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';
import { configureHighQualityTexture } from '../../../utils/textureQuality';
import { getCoverPlaneDimensions } from '../universe/SkyDome';

const sharedWavesPlaneGeo = new THREE.PlaneGeometry(1, 1, 112, 72);

interface LiquidWavesProps {
  opacity?: number;
}

export function LiquidWaves({ opacity = 1 }: LiquidWavesProps) {
  const wavesMatRef = useRef<THREE.ShaderMaterial>(null);
  const { size, camera, gl } = useThree();
  const isMobile = useUniverseStore((s) => s.isMobile);

  const bgTexture = useTexture(resolveEnvAssetUrl('welcome-waves.webp'));

  useEffect(() => {
    configureHighQualityTexture(bgTexture, gl);
  }, [bgTexture, gl]);

  const planeScale = useMemo(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov || 48;
    const aspect = size.width / Math.max(1, size.height);
    const { width, height } = getCoverPlaneDimensions(fov, aspect, 5.8, -4.0, 1.06);
    return [width, height, 1] as [number, number, number];
  }, [size.width, size.height, camera]);

  const uniforms = useMemo(
    () => ({
      uTexture: { value: bgTexture },
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uParallax: { value: new THREE.Vector2(0, 0) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bgTexture],
  );

  useFrame(({ clock }, delta) => {
    if (document.hidden || !wavesMatRef.current) return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const pScale = isMobile ? 0.35 : 1.0;

    wavesMatRef.current.uniforms.uTime.value = clock.getElapsedTime();
    wavesMatRef.current.uniforms.uOpacity.value = THREE.MathUtils.damp(
      wavesMatRef.current.uniforms.uOpacity.value,
      opacity,
      3.0,
      dt,
    );

    const ptr = wavesMatRef.current.uniforms.uPointer.value as THREE.Vector2;
    ptr.x = THREE.MathUtils.damp(ptr.x, pointer.x, 3.8, dt);
    ptr.y = THREE.MathUtils.damp(ptr.y, pointer.y, 3.8, dt);

    const par = wavesMatRef.current.uniforms.uParallax.value as THREE.Vector2;
    par.x = THREE.MathUtils.damp(par.x, pointer.x * pScale, 2.8, dt);
    par.y = THREE.MathUtils.damp(par.y, pointer.y * pScale, 2.8, dt);
  });

  return (
    <mesh
      position={[0, 0.335, -4.0]}
      scale={planeScale}
      geometry={sharedWavesPlaneGeo}
      frustumCulled={false}
      raycast={() => null}
    >
      <shaderMaterial
        ref={wavesMatRef}
        vertexShader={liquidWavesVertexShader}
        fragmentShader={liquidWavesFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
