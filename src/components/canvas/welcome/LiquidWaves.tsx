import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import {
  welcomeSkyVertexShader,
  welcomeSkyFragmentShader,
  liquidWavesVertexShader,
  liquidWavesFragmentShader,
} from '../../../shaders/liquidWavesShader';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { getCoverPlaneDimensions } from '../universe/SkyDome';

interface LiquidWavesProps {
  opacity?: number;
}

export function LiquidWaves({ opacity = 1 }: LiquidWavesProps) {
  const skyMatRef = useRef<THREE.ShaderMaterial>(null);
  const wavesMatRef = useRef<THREE.ShaderMaterial>(null);
  const { size, camera } = useThree();
  const isMobile = useUniverseStore((s) => s.isMobile);

  const metrics = useMemo(() => {
    const fov = (camera as THREE.PerspectiveCamera).fov || 48;
    const aspect = size.width / Math.max(1, size.height);
    const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    const skyDims = getCoverPlaneDimensions(fov, aspect, 5.8, -14.5, 1.24);
    return {
      aspect,
      tanHalfFov,
      skyScale: [skyDims.width, skyDims.height, 1] as [number, number, number],
    };
  }, [size.width, size.height, camera]);

  const skyUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uParallax: { value: new THREE.Vector2(0, 0) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const waveUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uOpacity: { value: opacity },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uAspect: { value: metrics.aspect },
      uTanHalfFov: { value: metrics.tanHalfFov },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    if (!wavesMatRef.current) return;
    wavesMatRef.current.uniforms.uAspect.value = metrics.aspect;
    wavesMatRef.current.uniforms.uTanHalfFov.value = metrics.tanHalfFov;
  }, [metrics]);

  useFrame(({ clock }, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const t = clock.getElapsedTime();
    const pScale = isMobile ? 0.35 : 1.0;

    if (skyMatRef.current) {
      skyMatRef.current.uniforms.uTime.value = t;
      skyMatRef.current.uniforms.uOpacity.value = THREE.MathUtils.damp(
        skyMatRef.current.uniforms.uOpacity.value,
        opacity,
        4.5,
        dt,
      );
      const par = skyMatRef.current.uniforms.uParallax.value as THREE.Vector2;
      par.x = THREE.MathUtils.damp(par.x, pointer.x * pScale, 2.8, dt);
      par.y = THREE.MathUtils.damp(par.y, pointer.y * pScale, 2.8, dt);
    }

    if (wavesMatRef.current) {
      wavesMatRef.current.uniforms.uTime.value = t;
      wavesMatRef.current.uniforms.uOpacity.value = THREE.MathUtils.damp(
        wavesMatRef.current.uniforms.uOpacity.value,
        opacity,
        4.5,
        dt,
      );
      const ptr = wavesMatRef.current.uniforms.uPointer.value as THREE.Vector2;
      ptr.x = THREE.MathUtils.damp(ptr.x, pointer.x, 3.8, dt);
      ptr.y = THREE.MathUtils.damp(ptr.y, pointer.y, 3.8, dt);
    }
  });

  const segmentsX = isMobile ? 100 : 160;
  const segmentsY = isMobile ? 70 : 110;

  return (
    <group>
      {/* Clean atmospheric twilight sky backdrop (no static painted waves) */}
      <mesh position={[0, 0.3, -14.5]} scale={metrics.skyScale} raycast={() => null}>
        <planeGeometry args={[1, 1]} />
        <shaderMaterial
          ref={skyMatRef}
          vertexShader={welcomeSkyVertexShader}
          fragmentShader={welcomeSkyFragmentShader}
          uniforms={skyUniforms}
          transparent
          depthWrite={false}
        />
      </mesh>

      {/* True 3D sculptural Gerstner liquid-crystal surface */}
      <mesh frustumCulled={false} raycast={() => null}>
        <planeGeometry args={[1, 1, segmentsX, segmentsY]} />
        <shaderMaterial
          ref={wavesMatRef}
          vertexShader={liquidWavesVertexShader}
          fragmentShader={liquidWavesFragmentShader}
          uniforms={waveUniforms}
          transparent
          depthWrite={opacity > 0.95}
        />
      </mesh>
    </group>
  );
}
