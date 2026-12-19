import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useUniverseStore } from '../../store/useUniverseStore';
import { WelcomeScene } from './welcome/WelcomeScene';
import { UniverseScene } from './universe/UniverseScene';
import { PostProcessing } from './PostProcessing';
import { resolveEnvAssetUrl } from '../../utils/envPaths';

// Preload both environment plates immediately for zero-hitch transitions
useTexture.preload(resolveEnvAssetUrl('welcome-waves.webp'));
useTexture.preload(resolveEnvAssetUrl('universe-plate.webp'));

function CameraController() {
  const { camera } = useThree();
  const sceneState = useUniverseStore((s) => s.sceneState);
  const pointer = useUniverseStore((s) => s.pointer);
  const scrollOffset = useUniverseStore((s) => s.scrollOffset);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const transitionCamZ = useRef(5.8);

  useFrame((_, delta) => {
    const targetLook = new THREE.Vector3(0, 0.3, 0);

    if (sceneState === 'welcome') {
      const targetX = pointer.x * (isMobile ? 0.08 : 0.16);
      const targetY = 0.25 + pointer.y * (isMobile ? 0.06 : 0.11);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, 0.045);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.045);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, 5.8, 0.045);
      camera.lookAt(targetLook);
    } else if (sceneState === 'transitioning') {
      transitionCamZ.current = THREE.MathUtils.lerp(transitionCamZ.current, 8.2, delta * 1.4);
      camera.position.z = transitionCamZ.current;
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.05, delta * 1.5);
      camera.lookAt(0, 1.0, -10);
    } else {
      const px = pointer.x * (isMobile ? 0.1 : 0.24);
      const py = 1.05 + pointer.y * (isMobile ? 0.06 : 0.14) - scrollOffset * 0.35;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, px, 0.045);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, py, 0.045);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, isMobile ? 9.4 : 8.2, 0.045);
      camera.lookAt(px * 0.2, 0.95 - scrollOffset * 0.25, -14);
    }
  });

  return null;
}

export function Experience() {
  const setPointer = useUniverseStore((s) => s.setPointer);
  const setScrollOffset = useUniverseStore((s) => s.setScrollOffset);
  const setIsMobile = useUniverseStore((s) => s.setIsMobile);
  const setHoveredMemory = useUniverseStore((s) => s.setHoveredMemory);
  const scrollTargetRef = useRef(0);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768 || 'ontouchstart' in window);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = -(e.clientY / window.innerHeight) * 2 + 1;
      setPointer(nx, ny);
    };

    const onWheel = (e: WheelEvent) => {
      scrollTargetRef.current = THREE.MathUtils.clamp(
        scrollTargetRef.current + e.deltaY * 0.0008,
        -0.5,
        0.8,
      );
      setScrollOffset(scrollTargetRef.current);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });

    return () => {
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('wheel', onWheel);
    };
  }, [setIsMobile, setPointer, setScrollOffset]);

  return (
    <div className="canvas-wrapper">
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0.25, 5.8], fov: 48, near: 0.1, far: 120 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
        }}
        onPointerMissed={() => setHoveredMemory(null)}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
          });
        }}
      >
        <color attach="background" args={['#101A38']} />
        <CameraController />
        <Suspense fallback={null}>
          <WelcomeScene />
          <UniverseScene />
        </Suspense>
        <PostProcessing />
      </Canvas>
    </div>
  );
}
