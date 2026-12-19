import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { oceanVertexShader, oceanFragmentShader } from '../../../shaders/oceanShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';
import { configureHighQualityTexture } from '../../../utils/textureQuality';
import { getCoverPlaneDimensions } from './SkyDome';

export function Ocean() {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { size, camera, gl } = useThree();
  const isMobile = useUniverseStore((s) => s.isMobile);

  // Used strictly for physical 3D sky/cloud/nebula reflections above the horizon (never painted waves)
  const skyTexture = useTexture(resolveEnvAssetUrl('universe-plate.webp'));

  useEffect(() => {
    configureHighQualityTexture(skyTexture, gl);
  }, [skyTexture, gl]);

  const sceneMetrics = useMemo(() => {
    const camZ = isMobile ? 9.4 : 8.2;
    const skyZ = -26.0;
    const fov = (camera as THREE.PerspectiveCamera).fov || 48;
    const aspect = size.width / Math.max(1, size.height);
    const skyDims = getCoverPlaneDimensions(fov, aspect, camZ, skyZ, 1.18);
    // Exact Y coordinate of horizon line (image uv.y = 0.340) on SkyDome
    const horizonY = 1.0 + ((0.340 - 0.5) / 0.94) * skyDims.height;
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));

    return {
      camZ,
      aspect,
      tanHalfFov,
      skyWidth: skyDims.width,
      skyHeight: skyDims.height,
      horizonY,
    };
  }, [size.width, size.height, camera, isMobile]);

  const uniforms = useMemo(
    () => ({
      uSkyTexture: { value: skyTexture },
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uParallax: { value: new THREE.Vector2(0, 0) },
      uHorizonY: { value: sceneMetrics.horizonY },
      uSkyWidth: { value: sceneMetrics.skyWidth },
      uSkyHeight: { value: sceneMetrics.skyHeight },
      uCamZ: { value: sceneMetrics.camZ },
      uAspect: { value: sceneMetrics.aspect },
      uTanHalfFov: { value: sceneMetrics.tanHalfFov },
      uReveal: { value: 0 },
      uStarPositions: {
        value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 10, -10, 0)),
      },
      uStarColors: {
        value: Array.from({ length: 12 }, () => new THREE.Color()),
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [skyTexture],
  );

  useEffect(() => {
    const mat = matRef.current;
    if (!mat) return;
    mat.uniforms.uHorizonY.value = sceneMetrics.horizonY;
    mat.uniforms.uSkyWidth.value = sceneMetrics.skyWidth;
    mat.uniforms.uSkyHeight.value = sceneMetrics.skyHeight;
    mat.uniforms.uCamZ.value = sceneMetrics.camZ;
    mat.uniforms.uAspect.value = sceneMetrics.aspect;
    mat.uniforms.uTanHalfFov.value = sceneMetrics.tanHalfFov;
  }, [sceneMetrics]);

  useFrame(({ clock }, delta) => {
    const mat = matRef.current;
    const sceneState = useUniverseStore.getState().sceneState;
    if (!mat || document.hidden || sceneState === 'welcome') return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    mat.uniforms.uTime.value = clock.getElapsedTime();
    mat.uniforms.uReveal.value = sceneState === 'universe' ? 1 : motionState.universeReveal;

    const ptr = mat.uniforms.uPointer.value as THREE.Vector2;
    ptr.x = THREE.MathUtils.damp(ptr.x, pointer.x, 3.8, dt);
    ptr.y = THREE.MathUtils.damp(ptr.y, pointer.y, 3.8, dt);

    const pScale = isMobile ? 0.35 : 1.0;
    const par = mat.uniforms.uParallax.value as THREE.Vector2;
    par.x = THREE.MathUtils.damp(par.x, pointer.x * pScale, 2.6, dt);
    par.y = THREE.MathUtils.damp(par.y, pointer.y * pScale, 2.6, dt);

    const starPosArr = mat.uniforms.uStarPositions.value as THREE.Vector4[];
    const starColArr = mat.uniforms.uStarColors.value as THREE.Color[];
    for (let i = 0; i < 12; i += 1) {
      const slot = motionState.starLights[i];
      starPosArr[i].set(slot.x, slot.y, slot.z, slot.intensity);
      starColArr[i].setRGB(slot.r, slot.g, slot.b);
    }
  });

  const segmentsX = isMobile ? 112 : 176;
  const segmentsY = isMobile ? 80 : 124;

  return (
    <mesh frustumCulled={false} raycast={() => null}>
      <planeGeometry args={[1, 1, segmentsX, segmentsY]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={oceanVertexShader}
        fragmentShader={oceanFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite
      />
    </mesh>
  );
}
