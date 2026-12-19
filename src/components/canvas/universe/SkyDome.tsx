import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { skyVertexShader, skyFragmentShader } from '../../../shaders/skyShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';
import { configureHighQualityTexture } from '../../../utils/textureQuality';

const sharedSkyPlaneGeo = new THREE.PlaneGeometry(1, 1);

export function getCoverPlaneDimensions(
  fovDeg: number,
  aspect: number,
  camZ: number,
  planeZ: number,
  overscan = 1.16,
) {
  const dist = Math.abs(camZ - planeZ);
  const vFovRad = THREE.MathUtils.degToRad(fovDeg);
  const viewH = 2 * Math.tan(vFovRad * 0.5) * dist * overscan;
  const viewW = viewH * aspect;
  const imgAspect = 16 / 9;

  if (aspect > imgAspect) {
    return { width: viewW, height: viewW / imgAspect };
  }
  return { width: viewH * imgAspect, height: viewH };
}

export function SkyDome() {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { size, camera, gl } = useThree();
  const isMobile = useUniverseStore((s) => s.isMobile);

  const plateTexture = useTexture(resolveEnvAssetUrl('universe-plate.webp'));

  useEffect(() => {
    configureHighQualityTexture(plateTexture, gl);
  }, [plateTexture, gl]);

  const uniforms = useMemo(
    () => ({
      uTexture: { value: plateTexture },
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    }),
    [plateTexture],
  );

  const planeScale = useMemo(() => {
    const camZ = isMobile ? 9.4 : 8.2;
    const fov = (camera as THREE.PerspectiveCamera).fov || 48;
    const aspect = size.width / Math.max(1, size.height);
    const { width, height } = getCoverPlaneDimensions(fov, aspect, camZ, -26, 1.18);
    return [width, height, 1] as [number, number, number];
  }, [size.width, size.height, camera, isMobile]);

  useFrame(({ clock }, delta) => {
    const sceneState = useUniverseStore.getState().sceneState;
    if (!matRef.current || document.hidden || sceneState === 'welcome') return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    matRef.current.uniforms.uTime.value = clock.getElapsedTime();
    matRef.current.uniforms.uReveal.value =
      sceneState === 'universe' ? 1 : motionState.universeReveal;
    const factor = isMobile ? 0.35 : 1.0;
    const par = matRef.current.uniforms.uParallax.value as THREE.Vector2;
    par.x = THREE.MathUtils.damp(par.x, pointer.x * factor, 2.5, dt);
    par.y = THREE.MathUtils.damp(par.y, pointer.y * factor, 2.5, dt);
  });

  return (
    <mesh position={[0, 1.0, -26]} scale={planeScale} geometry={sharedSkyPlaneGeo} raycast={() => null}>
      <shaderMaterial
        ref={matRef}
        vertexShader={skyVertexShader}
        fragmentShader={skyFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
