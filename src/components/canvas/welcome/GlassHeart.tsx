import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import { resolveEnvAssetUrl } from '../../../utils/envPaths';
import { configureHighQualityTexture } from '../../../utils/textureQuality';
import { evalCrystalHeartPoint, sharedHeartGeometry } from '../../../utils/heartGeometry';
import {
  crystalHeartVert,
  crystalHeartFrag,
  flareVert,
  haloFrag,
  flareFrag,
  burstVert,
  burstFrag,
} from '../../../shaders/crystalHeartShader';

const sharedFlarePlaneGeo = new THREE.PlaneGeometry(1, 1);
const sharedHitSphereGeo = new THREE.SphereGeometry(0.66, 16, 12);

const BURST_PARTICLES = 220;

const RIM_GLINTS = [
  { baseTheta: -0.66, amp: 0.16, speed: 0.85, scale: 0.25, color: '#FFE8D2', baseIntensity: 0.62, phase: 0.2 },
  { baseTheta: 1.98, amp: 0.16, speed: 0.75, scale: 0.30, color: '#FFE0BA', baseIntensity: 0.72, phase: 1.4 },
] as const;

interface GlassHeartProps {
  refractTexture: THREE.Texture;
  heartWrapRef?: RefObject<THREE.Group>;
}

export function GlassHeart({ refractTexture, heartWrapRef }: GlassHeartProps) {
  const heartGroupRef = useRef<THREE.Group>(null);
  const frontShaderRef = useRef<THREE.ShaderMaterial>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const glintRefs = useRef<(THREE.Mesh | null)[]>([]);
  const burstPointsRef = useRef<THREE.Points>(null);

  const [hovered, setHovered] = useState(false);
  const hoverProgress = useRef(0);
  const dissolveProgress = useRef(0);
  const transitionDoneRef = useRef(false);

  const { camera, gl } = useThree();
  const sceneState = useUniverseStore((s) => s.sceneState);
  const enterUniverse = useUniverseStore((s) => s.enterUniverse);
  const setSceneState = useUniverseStore((s) => s.setSceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const heartTexture = useTexture(resolveEnvAssetUrl('crystal-heart.png'));

  useEffect(() => {
    configureHighQualityTexture(heartTexture, gl);
  }, [heartTexture, gl]);

  const uniforms = useMemo(
    () => ({
      uHeartTexture: { value: heartTexture },
      uBgTexture: { value: refractTexture },
      uTime: { value: 0 },
      uHover: { value: 0 },
      uDissolve: { value: 0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heartTexture],
  );

  useEffect(() => {
    if (frontShaderRef.current) {
      frontShaderRef.current.uniforms.uBgTexture.value = refractTexture;
      frontShaderRef.current.uniforms.uHeartTexture.value = heartTexture;
    }
  }, [refractTexture, heartTexture]);

  const haloUniforms = useMemo(
    () => ({
      uColorInner: { value: new THREE.Color('#FFD2B8') },
      uColorOuter: { value: new THREE.Color('#E88EB8') },
      uIntensity: { value: 0.26 },
    }),
    [],
  );

  const glintUniforms = useMemo(
    () =>
      RIM_GLINTS.map((g) => ({
        uColor: { value: new THREE.Color(g.color) },
        uIntensity: { value: g.baseIntensity as number },
      })),
    [],
  );

  const burstShaderRef = useRef<THREE.ShaderMaterial>(null);

  const burstUniforms = useMemo(
    () => ({
      uProgress: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
    }),
    [],
  );

  const { burstPositions, burstVelocities, burstSeeds } = useMemo(() => {
    const pos = new Float32Array(BURST_PARTICLES * 3);
    const vel = new Float32Array(BURST_PARTICLES * 3);
    const seeds = new Float32Array(BURST_PARTICLES);
    for (let i = 0; i < BURST_PARTICLES; i += 1) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 0.15 + Math.random() * 0.65;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r + 0.55;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r * 0.5;

      vel[i * 3] = (Math.random() - 0.5) * 3.6;
      vel[i * 3 + 1] = Math.random() * 2.8 + 0.6;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 2.8;
      seeds[i] = Math.random();
    }
    return { burstPositions: pos, burstVelocities: vel, burstSeeds: seeds };
  }, []);

  useEffect(() => {
    document.body.style.cursor = hovered && sceneState === 'welcome' ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered, sceneState]);

  useFrame(({ clock }, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const t = clock.getElapsedTime();
    const isTransitioning = sceneState === 'transitioning';
    hoverProgress.current = THREE.MathUtils.damp(
      hoverProgress.current,
      hovered ? 1 : 0,
      5.0,
      dt,
    );

    if (isTransitioning) {
      dissolveProgress.current = Math.min(1, dissolveProgress.current + dt * 0.65);
      motionState.transitionFlash = Math.sin(dissolveProgress.current * Math.PI);
      motionState.universeReveal = THREE.MathUtils.smoothstep(
        dissolveProgress.current,
        0.08,
        0.92,
      );
      if (dissolveProgress.current >= 1 && !transitionDoneRef.current) {
        transitionDoneRef.current = true;
        motionState.transitionFlash = 0;
        motionState.universeReveal = 1;
        setSceneState('universe');
      }
    }

    if (frontShaderRef.current) {
      frontShaderRef.current.uniforms.uTime.value = t;
      frontShaderRef.current.uniforms.uHover.value = hoverProgress.current;
      frontShaderRef.current.uniforms.uDissolve.value = dissolveProgress.current;
      frontShaderRef.current.uniforms.uPointer.value.set(pointer.x, pointer.y);
    }

    if (heartGroupRef.current) {
      const heartbeat = 1 + Math.sin(t * 2.0) * 0.016 + Math.sin(t * 4.0) * 0.007;
      const hoverScale = 1 + hoverProgress.current * 0.08;
      const dissolveScale = isTransitioning ? 1 + dissolveProgress.current * 1.15 : 1;
      const baseScale = isMobile ? 0.78 : 1.0;
      heartGroupRef.current.scale.setScalar(baseScale * heartbeat * hoverScale * dissolveScale);

      heartGroupRef.current.position.y =
        0.788 + Math.sin(t * 1.2) * 0.025 + (isTransitioning ? dissolveProgress.current * 1.4 : 0);

      heartGroupRef.current.rotation.y = THREE.MathUtils.damp(
        heartGroupRef.current.rotation.y,
        pointer.x * 0.16,
        3.2,
        dt,
      );
      heartGroupRef.current.rotation.x = THREE.MathUtils.damp(
        heartGroupRef.current.rotation.x,
        -pointer.y * 0.12,
        3.2,
        dt,
      );
    }

    const pulseBeat = 0.90 + 0.10 * Math.sin(t * 2.0) + hoverProgress.current * 0.28;
    const dissolveFade = 1 - THREE.MathUtils.smoothstep(dissolveProgress.current, 0.25, 0.9);

    if (haloRef.current) {
      haloRef.current.quaternion.copy(camera.quaternion);
      haloUniforms.uIntensity.value = 0.26 * pulseBeat * dissolveFade;
    }

    for (let i = 0; i < RIM_GLINTS.length; i += 1) {
      const g = RIM_GLINTS[i];
      const theta = g.baseTheta + Math.sin(t * g.speed + g.phase) * g.amp + pointer.x * 0.15;
      const twinkle = 0.72 + 0.28 * Math.sin(t * 2.2 + g.phase);
      const mesh = glintRefs.current[i];
      if (mesh) {
        evalCrystalHeartPoint(theta, 0, mesh.position);
        mesh.scale.setScalar(g.scale * twinkle);
        mesh.quaternion.copy(camera.quaternion);
      }
      glintUniforms[i].uIntensity.value = g.baseIntensity * twinkle * pulseBeat * dissolveFade;
    }

    if (burstShaderRef.current && isTransitioning) {
      burstShaderRef.current.uniforms.uProgress.value = dissolveProgress.current;
      burstShaderRef.current.uniforms.uPixelRatio.value = gl.getPixelRatio();
    }
  });

  if (sceneState === 'universe') return null;

  return (
    <group>
      <group ref={heartWrapRef}>
        <group ref={heartGroupRef} position={[0, 0.788, 0]}>
          <mesh
            position={[0, 0.02, 0.05]}
            scale={[1.05, 0.96, 0.55]}
            geometry={sharedHitSphereGeo}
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
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>

          {/* Subtle warm rose-champagne atmospheric back-glow */}
          <mesh
            ref={haloRef}
            position={[0, 0.02, -0.08]}
            scale={[1.85, 1.65, 1]}
            geometry={sharedFlarePlaneGeo}
            renderOrder={1}
            raycast={() => null}
          >
            <shaderMaterial
              vertexShader={flareVert}
              fragmentShader={haloFrag}
              uniforms={haloUniforms}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>

          {/* 3D Sculpted Reference Optical-Plate Crystal Heart */}
          <mesh geometry={sharedHeartGeometry} renderOrder={2} raycast={() => null}>
            <shaderMaterial
              ref={frontShaderRef}
              vertexShader={crystalHeartVert}
              fragmentShader={crystalHeartFrag}
              uniforms={uniforms}
              transparent
              depthWrite
            />
          </mesh>

          {/* Delicate dynamic rim star-glints */}
          {RIM_GLINTS.map((g, idx) => (
            <mesh
              key={idx}
              ref={(el) => {
                glintRefs.current[idx] = el;
              }}
              scale={g.scale}
              geometry={sharedFlarePlaneGeo}
              renderOrder={3}
              raycast={() => null}
            >
              <shaderMaterial
                vertexShader={flareVert}
                fragmentShader={flareFrag}
                uniforms={glintUniforms[idx]}
                transparent
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          ))}
        </group>
      </group>

      {sceneState === 'transitioning' && (
        <points ref={burstPointsRef} raycast={() => null}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={BURST_PARTICLES}
              array={burstPositions}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-aVelocity"
              count={BURST_PARTICLES}
              array={burstVelocities}
              itemSize={3}
            />
            <bufferAttribute
              attach="attributes-aSeed"
              count={BURST_PARTICLES}
              array={burstSeeds}
              itemSize={1}
            />
          </bufferGeometry>
          <shaderMaterial
            ref={burstShaderRef}
            vertexShader={burstVert}
            fragmentShader={burstFrag}
            uniforms={burstUniforms}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </points>
      )}
    </group>
  );
}
