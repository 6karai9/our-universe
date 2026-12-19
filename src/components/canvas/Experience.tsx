import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useUniverseStore } from '../../store/useUniverseStore';
import { WelcomeScene } from './welcome/WelcomeScene';
import { UniverseScene } from './universe/UniverseScene';
import { PostProcessing } from './PostProcessing';
import { resolveEnvAssetUrl } from '../../utils/envPaths';
import { motionState } from '../../utils/motionState';
import type { ShieldEventDetail } from '../../utils/securityShield';

// Preload environment & crystal plates immediately for zero-hitch transitions
useTexture.preload(resolveEnvAssetUrl('welcome-waves.webp'));
useTexture.preload(resolveEnvAssetUrl('crystal-heart.png'));
useTexture.preload(resolveEnvAssetUrl('universe-plate.webp'));

const _desiredLook = new THREE.Vector3();

function AdaptiveQualityGuard({
  maxDpr,
  onDowngrade,
}: {
  maxDpr: number;
  onDowngrade: () => void;
}) {
  const { setDpr } = useThree();
  const accDelta = useRef(0);
  const frameCount = useRef(0);
  const downgraded = useRef(false);

  useFrame((_, delta) => {
    if (document.hidden || downgraded.current) return;
    const dt = Math.min(delta, 0.1);
    accDelta.current += dt;
    frameCount.current += 1;

    if (frameCount.current >= 90) {
      const avgDelta = accDelta.current / frameCount.current;
      accDelta.current = 0;
      frameCount.current = 0;
      if (avgDelta > 1 / 42 && maxDpr > 1.25) {
        downgraded.current = true;
        setDpr(1.25);
        onDowngrade();
      }
    }
  });

  return null;
}

function ShaderPrewarmer() {
  const { gl, scene, camera } = useThree();
  const prewarmedRef = useRef(false);

  useEffect(() => {
    if (prewarmedRef.current) return;
    const timer = window.setTimeout(() => {
      if (prewarmedRef.current) return;
      const universeRoot = scene.getObjectByName('universe-scene-root');
      if (!universeRoot) return;
      prewarmedRef.current = true;
      const wasVisible = universeRoot.visible;
      universeRoot.visible = true;
      try {
        gl.compile(scene, camera);
      } finally {
        universeRoot.visible =
          useUniverseStore.getState().sceneState !== 'welcome' || wasVisible;
      }
    }, 150);

    return () => window.clearTimeout(timer);
  }, [gl, scene, camera]);

  return null;
}

function CameraController() {
  const { camera } = useThree();
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const transitionCamZ = useRef(5.8);
  const lookAtCurrent = useRef(new THREE.Vector3(0, 0.3, 0));

  useFrame((_, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.1);
    const { pointer, scrollOffset } = motionState;

    if (sceneState === 'welcome') {
      transitionCamZ.current = 5.8;
      const targetX = pointer.x * (isMobile ? 0.08 : 0.16);
      const targetY = 0.25 + pointer.y * (isMobile ? 0.06 : 0.11);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetX, 2.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 2.8, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, 5.8, 2.8, dt);
      _desiredLook.set(0, 0.3, 0);
    } else if (sceneState === 'transitioning') {
      transitionCamZ.current = THREE.MathUtils.damp(transitionCamZ.current, 8.2, 1.8, dt);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, 0, 2.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 1.05, 2.0, dt);
      camera.position.z = transitionCamZ.current;
      _desiredLook.set(0, 1.0, -10);
    } else {
      const { focusTarget } = motionState;
      const mobilePanLookX = isMobile ? pointer.x * 7.5 : pointer.x * 0.28;
      const biasCamX = focusTarget.active ? focusTarget.x * 1.3 : 0;
      const biasLookX = focusTarget.active ? focusTarget.x * 10.4 : 0;
      const biasY = focusTarget.active ? focusTarget.y * 0.42 : 0;
      const px = pointer.x * (isMobile ? 0.85 : 0.24) + biasCamX;
      const py = 1.05 + pointer.y * (isMobile ? 0.08 : 0.14) - scrollOffset * 0.35 + biasY;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, px, 2.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, py, 2.8, dt);
      camera.position.z = THREE.MathUtils.damp(
        camera.position.z,
        isMobile ? 9.4 : 8.2,
        2.8,
        dt,
      );
      _desiredLook.set(
        THREE.MathUtils.clamp(mobilePanLookX + biasLookX, -13.5, 13.5),
        0.95 - scrollOffset * 0.25 + biasY * 0.85,
        -14,
      );
    }

    lookAtCurrent.current.x = THREE.MathUtils.damp(
      lookAtCurrent.current.x,
      _desiredLook.x,
      2.8,
      dt,
    );
    lookAtCurrent.current.y = THREE.MathUtils.damp(
      lookAtCurrent.current.y,
      _desiredLook.y,
      2.8,
      dt,
    );
    lookAtCurrent.current.z = THREE.MathUtils.damp(
      lookAtCurrent.current.z,
      _desiredLook.z,
      2.8,
      dt,
    );
    camera.lookAt(lookAtCurrent.current);
  });

  return null;
}

export function Experience() {
  const isMobile = useUniverseStore((s) => s.isMobile);
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const activeSection = useUniverseStore((s) => s.activeSection);
  const setIsMobile = useUniverseStore((s) => s.setIsMobile);
  const setHoveredMemory = useUniverseStore((s) => s.setHoveredMemory);
  const [shieldActive, setShieldActive] = useState(false);
  const [maxDpr, setMaxDpr] = useState(() => (isMobile ? 1.75 : 2));

  useEffect(() => {
    setMaxDpr((prev) => (prev <= 1.25 ? prev : isMobile ? 1.75 : 2));
  }, [isMobile]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 640 || 'ontouchstart' in window);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile);

    let activeTouchId: number | null = null;
    let lastTouchX = 0;
    let lastTouchY = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') return;
      const state = useUniverseStore.getState();
      if (state.selectedMemoryId || state.activeSection !== 'universe') return;
      activeTouchId = e.pointerId;
      lastTouchX = e.clientX;
      lastTouchY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (activeTouchId !== e.pointerId) return;
        const state = useUniverseStore.getState();
        if (state.selectedMemoryId || state.activeSection !== 'universe') return;
        const dx = (e.clientX - lastTouchX) / Math.max(1, window.innerWidth);
        const dy = (e.clientY - lastTouchY) / Math.max(1, window.innerHeight);
        lastTouchX = e.clientX;
        lastTouchY = e.clientY;
        if (performance.now() > motionState.focusTarget.lockUntil) {
          motionState.focusTarget.active = false;
        }
        motionState.pointer.x = THREE.MathUtils.clamp(
          motionState.pointer.x - dx * 2.6,
          -1.55,
          1.55,
        );
        motionState.pointer.y = THREE.MathUtils.clamp(
          motionState.pointer.y + dy * 1.6,
          -1,
          1,
        );
        motionState.scrollOffset = THREE.MathUtils.clamp(
          motionState.scrollOffset - dy * 0.85,
          -0.5,
          0.8,
        );
        return;
      }

      if (performance.now() > motionState.focusTarget.lockUntil) {
        motionState.focusTarget.active = false;
      }
      motionState.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      motionState.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === activeTouchId) {
        activeTouchId = null;
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (performance.now() > motionState.focusTarget.lockUntil) {
        motionState.focusTarget.active = false;
      }
      motionState.scrollOffset = THREE.MathUtils.clamp(
        motionState.scrollOffset + e.deltaY * 0.0008,
        -0.5,
        0.8,
      );
    };

    const onShieldEvent = (e: Event) => {
      const detail = (e as CustomEvent<ShieldEventDetail>).detail;
      if (detail) {
        setShieldActive(detail.active);
      }
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('universe:shield', onShieldEvent);

    return () => {
      window.removeEventListener('resize', checkMobile);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('universe:shield', onShieldEvent);
    };
  }, [setIsMobile]);

  const paused = Boolean(selectedMemoryId || activeSection !== 'universe' || shieldActive);

  return (
    <div className="canvas-wrapper">
      <Canvas
        frameloop={paused ? 'demand' : 'always'}
        dpr={[1, maxDpr]}
        camera={{ position: [0, 0.25, 5.8], fov: 48, near: 0.1, far: 120 }}
        gl={{
          antialias: false,
          alpha: false,
          stencil: false,
          depth: true,
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance',
          outputColorSpace: THREE.SRGBColorSpace,
          toneMapping: THREE.NeutralToneMapping,
          toneMappingExposure: 1.02,
        }}
        onPointerMissed={() => setHoveredMemory(null)}
        onCreated={({ gl }) => {
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
          });
        }}
      >
        <color attach="background" args={['#101A38']} />
        <AdaptiveQualityGuard maxDpr={maxDpr} onDowngrade={() => setMaxDpr(1.25)} />
        <CameraController />
        <Suspense fallback={null}>
          <WelcomeScene />
          <UniverseScene />
          <ShaderPrewarmer />
        </Suspense>
        <PostProcessing />
      </Canvas>
    </div>
  );
}
