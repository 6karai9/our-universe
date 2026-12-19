import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { LiquidWaves } from './LiquidWaves';
import { GlassHeart } from './GlassHeart';
import { OrbitLines } from './OrbitLines';

export function WelcomeScene() {
  const groupRef = useRef<THREE.Group>(null);
  const heartWrapRef = useRef<THREE.Group>(null);
  const orbitWrapRef = useRef<THREE.Group>(null);
  const dropletsGroupRef = useRef<THREE.Group>(null);
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const { gl, scene, camera, size } = useThree();

  const refractFbo = useMemo(
    () =>
      new THREE.WebGLRenderTarget(
        Math.max(2, Math.floor(size.width * 0.5)),
        Math.max(2, Math.floor(size.height * 0.5)),
        {
          type: THREE.HalfFloatType,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
          depthBuffer: true,
          stencilBuffer: false,
        },
      ),
    // Created once per WelcomeScene mount; resized via useEffect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    refractFbo.setSize(
      Math.max(2, Math.floor(size.width * 0.5)),
      Math.max(2, Math.floor(size.height * 0.5)),
    );
  }, [refractFbo, size.width, size.height]);

  useEffect(() => {
    return () => {
      refractFbo.dispose();
    };
  }, [refractFbo]);

  useFrame((_, delta) => {
    if (sceneState === 'universe' || document.hidden) return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const parallaxStrength = isMobile ? 0.12 : 0.24;

    if (groupRef.current) {
      groupRef.current.position.x = THREE.MathUtils.damp(
        groupRef.current.position.x,
        -pointer.x * parallaxStrength,
        2.5,
        dt,
      );
      groupRef.current.position.y = THREE.MathUtils.damp(
        groupRef.current.position.y,
        -pointer.y * parallaxStrength * 0.5,
        2.5,
        dt,
      );
    }

    // Live half-resolution refraction pass excluding the crystal heart, orbit ring & droplets
    const heartGroup = heartWrapRef.current;
    const orbitGroup = orbitWrapRef.current;
    const dropletsGroup = dropletsGroupRef.current;
    const prevHeartVis = heartGroup?.visible ?? true;
    const prevOrbitVis = orbitGroup?.visible ?? true;
    const prevDropletsVis = dropletsGroup?.visible ?? true;

    if (heartGroup) heartGroup.visible = false;
    if (orbitGroup) orbitGroup.visible = false;
    if (dropletsGroup) dropletsGroup.visible = false;

    const prevTarget = gl.getRenderTarget();
    const prevAutoClear = gl.autoClear;
    gl.autoClear = true;
    gl.setRenderTarget(refractFbo);
    gl.clear();
    gl.render(scene, camera);
    gl.setRenderTarget(prevTarget);
    gl.autoClear = prevAutoClear;

    if (heartGroup) heartGroup.visible = prevHeartVis;
    if (orbitGroup) orbitGroup.visible = prevOrbitVis;
    if (dropletsGroup) dropletsGroup.visible = prevDropletsVis;
  });

  if (sceneState === 'universe') return null;

  const isTransitioning = sceneState === 'transitioning';

  return (
    <group ref={groupRef}>
      <LiquidWaves opacity={isTransitioning ? 0 : 1} />
      <group ref={orbitWrapRef}>
        <OrbitLines
          visible={sceneState === 'welcome'}
          dissolving={isTransitioning}
          refractTexture={refractFbo.texture}
          dropletsGroupRef={dropletsGroupRef}
        />
      </group>
      <GlassHeart refractTexture={refractFbo.texture} heartWrapRef={heartWrapRef} />
    </group>
  );
}
