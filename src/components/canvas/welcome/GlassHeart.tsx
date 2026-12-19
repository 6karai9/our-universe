import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshTransmissionMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';

function createHeartGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Smooth upright heart curve
  shape.moveTo(0, -0.82);
  shape.bezierCurveTo(0.18, -0.68, 0.98, -0.18, 0.98, 0.36);
  shape.bezierCurveTo(0.98, 0.78, 0.52, 0.95, 0.0, 0.52);
  shape.bezierCurveTo(-0.52, 0.95, -0.98, 0.78, -0.98, 0.36);
  shape.bezierCurveTo(-0.98, -0.18, -0.18, -0.68, 0, -0.82);

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.28,
    bevelEnabled: true,
    bevelSegments: 16,
    steps: 2,
    bevelSize: 0.22,
    bevelThickness: 0.24,
    curveSegments: 48,
  };

  const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
  geo.center();
  return geo;
}

const BURST_PARTICLES = 180;

export function GlassHeart() {
  const heartGroupRef = useRef<THREE.Group>(null);
  const coreLightRef = useRef<THREE.PointLight>(null);
  const innerGlowRef = useRef<THREE.Mesh>(null);
  const burstPointsRef = useRef<THREE.Points>(null);

  const [hovered, setHovered] = useState(false);
  const hoverProgress = useRef(0);
  const dissolveProgress = useRef(0);
  const transitionDoneRef = useRef(false);

  const sceneState = useUniverseStore((s) => s.sceneState);
  const enterUniverse = useUniverseStore((s) => s.enterUniverse);
  const setSceneState = useUniverseStore((s) => s.setSceneState);
  const pointer = useUniverseStore((s) => s.pointer);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const heartGeometry = useMemo(() => createHeartGeometry(), []);

  // Pre-compute particle velocities for heart dissolution
  const { burstPositions, burstVelocities } = useMemo(() => {
    const pos = new Float32Array(BURST_PARTICLES * 3);
    const vel = new Float32Array(BURST_PARTICLES * 3);
    for (let i = 0; i < BURST_PARTICLES; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 0.2 + Math.random() * 0.65;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r + 0.35;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r * 0.5;

      vel[i * 3] = (Math.random() - 0.5) * 3.8;
      vel[i * 3 + 1] = Math.random() * 3.4 + 0.8;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 3.2;
    }
    return { burstPositions: pos, burstVelocities: vel };
  }, []);

  useEffect(() => {
    document.body.style.cursor = hovered && sceneState === 'welcome' ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, sceneState]);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();
    const isTransitioning = sceneState === 'transitioning';

    hoverProgress.current = THREE.MathUtils.lerp(hoverProgress.current, hovered ? 1 : 0, 0.08);

    if (isTransitioning) {
      dissolveProgress.current = Math.min(1, dissolveProgress.current + delta * 0.72);
      if (dissolveProgress.current >= 1 && !transitionDoneRef.current) {
        transitionDoneRef.current = true;
        setSceneState('universe');
      }
    }

    if (heartGroupRef.current) {
      const heartbeat = 1 + Math.sin(t * 2.1) * 0.025 + Math.sin(t * 4.2) * 0.012;
      const hoverScale = 1 + hoverProgress.current * 0.13;
      const dissolveScale = isTransitioning
        ? 1 + dissolveProgress.current * 1.15
        : 1;
      const finalScale = heartbeat * hoverScale * dissolveScale * (isMobile ? 0.78 : 0.92);

      heartGroupRef.current.scale.setScalar(finalScale);
      heartGroupRef.current.position.y =
        0.38 + Math.sin(t * 1.3) * 0.08 + (isTransitioning ? dissolveProgress.current * 1.6 : 0);

      // Gentle tilt toward cursor
      heartGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        heartGroupRef.current.rotation.y,
        pointer.x * 0.28 + Math.sin(t * 0.6) * 0.08,
        0.05,
      );
      heartGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        heartGroupRef.current.rotation.x,
        -pointer.y * 0.16,
        0.05,
      );

      // Fade out heart mesh during second half of dissolve
      if (isTransitioning && dissolveProgress.current > 0.45) {
        const fade = 1 - (dissolveProgress.current - 0.45) / 0.55;
        heartGroupRef.current.scale.multiplyScalar(Math.max(0.001, fade));
      }
    }

    if (coreLightRef.current) {
      coreLightRef.current.intensity =
        2.4 + hoverProgress.current * 2.2 + (isTransitioning ? dissolveProgress.current * 6.0 : 0);
    }

    if (innerGlowRef.current) {
      const mat = innerGlowRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity =
        0.34 + hoverProgress.current * 0.24 + (isTransitioning ? dissolveProgress.current * 0.4 : 0);
    }

    if (burstPointsRef.current && isTransitioning) {
      const posAttr = burstPointsRef.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < BURST_PARTICLES; i += 1) {
        const ix = i * 3;
        posAttr.array[ix] += burstVelocities[ix] * delta * 1.4;
        posAttr.array[ix + 1] += burstVelocities[ix + 1] * delta * 1.5;
        posAttr.array[ix + 2] += burstVelocities[ix + 2] * delta * 1.4;
      }
      posAttr.needsUpdate = true;
      const pMat = burstPointsRef.current.material as THREE.PointsMaterial;
      pMat.opacity = Math.max(0, 1 - dissolveProgress.current * 0.95);
    }
  });

  if (sceneState === 'universe') return null;

  return (
    <group>
      <group
        ref={heartGroupRef}
        position={[0, 0.38, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={(e) => {
          e.stopPropagation();
          enterUniverse();
        }}
      >
        {/* Inner warm pink-pearl core glow */}
        <pointLight ref={coreLightRef} color="#F1B6D0" intensity={2.5} distance={6} />
        <mesh ref={innerGlowRef} scale={0.58}>
          <sphereGeometry args={[0.72, 24, 24]} />
          <meshBasicMaterial
            color="#FFD6B5"
            transparent
            opacity={0.35}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {/* Crystal Glass Heart */}
        <mesh geometry={heartGeometry}>
          <MeshTransmissionMaterial
            backside
            samples={6}
            resolution={512}
            transmission={0.96}
            roughness={0.07}
            thickness={1.45}
            ior={1.48}
            chromaticAberration={0.04}
            anisotropy={0.2}
            distortion={0.12}
            distortionScale={0.25}
            temporalDistortion={0.08}
            attenuationDistance={1.6}
            attenuationColor="#F1B6D0"
            color="#FFF5F8"
          />
        </mesh>
      </group>

      {/* Dissolution burst particles */}
      {sceneState === 'transitioning' && (
        <points ref={burstPointsRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={BURST_PARTICLES}
              array={burstPositions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            color="#FFD6B5"
            size={0.09}
            transparent
            opacity={0.95}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      )}
    </group>
  );
}
