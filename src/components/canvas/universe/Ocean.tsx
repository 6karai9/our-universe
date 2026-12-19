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

  useFrame(({ clock }) => {
    const mat = matRef.current;
    if (!mat || document.hidden) return;
    const { pointer } = motionState;
    mat.uniforms.uTime.value = clock.getElapsedTime();

    const ptr = mat.uniforms.uPointer.value as THREE.Vector2;
    ptr.x = THREE.MathUtils.lerp(ptr.x, pointer.x, 0.06);
    ptr.y = THREE.MathUtils.lerp(ptr.y, pointer.y, 0.06);

    const pScale = isMobile ? 0.35 : 1.0;
    const par = mat.uniforms.uParallax.value as THREE.Vector2;
    par.x = THREE.MathUtils.lerp(par.x, pointer.x * pScale, 0.04);
    par.y = THREE.MathUtils.lerp(par.y, pointer.y * pScale, 0.04);
  });

  const segmentsX = isMobile ? 136 : 240;
  const segmentsY = isMobile ? 96 : 170;

  return (
    <mesh frustumCulled={false}>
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
