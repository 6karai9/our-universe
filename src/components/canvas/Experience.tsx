import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../store/useUniverseStore';
import { WelcomeScene } from './welcome/WelcomeScene';
import { UniverseScene } from './universe/UniverseScene';
import { PostProcessing } from './PostProcessing';

function CameraController() {
  const { camera } = useThree();
  const sceneState = useUniverseStore((s) => s.sceneState);
  const pointer = useUniverseStore((s) => s.pointer);
  const scrollOffset = useUniverseStore((s) => s.scrollOffset);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const transitionCamZ = useRef(5.8);

  useFrame((_, delta) => {
    const targetLook = new THREE.Vector3(0, 0.35, 0);

    if (sceneState === 'welcome') {
      const targetX = pointer.x * (isMobile ? 0.1 : 0.22);
      const targetY = 0.35 + pointer.y * (isMobile ? 0.08 : 0.14);
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, 0.04);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.04);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, 5.8, 0.04);
      camera.lookAt(targetLook);
    } else if (sceneState === 'transitioning') {
      transitionCamZ.current = THREE.MathUtils.lerp(transitionCamZ.current, 8.2, delta * 1.4);
      camera.position.z = transitionCamZ.current;
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.35, delta * 1.5);
      camera.lookAt(0, 1.2, -6);
    } else {
      // Universe view: balanced view of both star sky & animated ocean
      const px = pointer.x * (isMobile ? 0.12 : 0.32);
      const py = 1.25 + pointer.y * (isMobile ? 0.08 : 0.18) - scrollOffset * 0.45;
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, px, 0.045);
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, py, 0.045);
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, isMobile ? 9.6 : 8.2, 0.045);
      camera.lookAt(px * 0.25, 1.05 - scrollOffset * 0.3, -10);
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
        -0.6,
        0.9,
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
        camera={{ position: [0, 0.35, 5.8], fov: 48, near: 0.1, far: 120 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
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
        <WelcomeScene />
        <UniverseScene />
        <PostProcessing />
      </Canvas>
    </div>
  );
}
