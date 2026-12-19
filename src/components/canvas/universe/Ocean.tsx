import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { oceanVertexShader, oceanFragmentShader } from '../../../shaders/oceanShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';
import { getCoverPlaneDimensions } from './SkyDome';

export function Ocean() {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const { size, camera } = useThree();
  const isMobile = useUniverseStore((s) => s.isMobile);

  const plateTexture = useTexture(resolveEnvAssetUrl('universe-plate.webp'));
  plateTexture.colorSpace = THREE.SRGBColorSpace;
  plateTexture.minFilter = THREE.LinearFilter;
  plateTexture.magFilter = THREE.LinearFilter;

  const uniforms = useMemo(
    () => ({
      uTexture: { value: plateTexture },
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uParallax: { value: new THREE.Vector2(0, 0) },
    }),
    [plateTexture],
  );

  // Align ocean plane cleanly with SkyDome's bottom 41.2% ocean band
  const { scale, posY } = useMemo(() => {
    const camZ = isMobile ? 9.4 : 8.2;
    const skyZ = -26.0;
    const oceanZ = -22.0;
    const fov = (camera as THREE.PerspectiveCamera).fov || 48;
    const aspect = size.width / Math.max(1, size.height);
    const skyDims = getCoverPlaneDimensions(fov, aspect, camZ, skyZ, 1.18);

    const depthRatio = (camZ - oceanZ) / (camZ - skyZ);
    const oceanW = skyDims.width * depthRatio;
    const oceanH = skyDims.height * 0.412 * depthRatio;

    const skyBottomY = 1.0 - skyDims.height * 0.5;
    const camLookY = 1.0;
    const oceanBottomY = camLookY + (skyBottomY - camLookY) * depthRatio;
    const oceanCenterY = oceanBottomY + oceanH * 0.5;

    return {
      scale: [oceanW, oceanH, 1] as [number, number, number],
      posY: oceanCenterY,
    };
  }, [size.width, size.height, camera, isMobile]);

  useFrame(({ clock }) => {
    const mat = matRef.current;
    if (!mat || document.hidden) return;
    const { pointer } = motionState;
    mat.uniforms.uTime.value = clock.getElapsedTime();
    mat.uniforms.uPointer.value.lerp(new THREE.Vector2(pointer.x, pointer.y), 0.06);
    const pScale = isMobile ? 0.35 : 1.0;
    mat.uniforms.uParallax.value.lerp(
      new THREE.Vector2(pointer.x * pScale, pointer.y * pScale),
      0.045,
    );
  });

  const segmentsX = isMobile ? 80 : 140;
  const segmentsY = isMobile ? 44 : 72;

  return (
    <mesh position={[0, posY, -22]} scale={scale}>
      <planeGeometry args={[1, 1, segmentsX, segmentsY]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={oceanVertexShader}
        fragmentShader={oceanFragmentShader}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
