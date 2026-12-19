import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import {
  crystalHeartVert,
  crystalHeartFrag,
  crystalHeartBackFrag,
  flareVert,
  flareFrag,
  burstVert,
  burstFrag,
} from '../../../shaders/crystalHeartShader';

function evalCrystalHeartPoint(theta: number, phi: number, target: THREE.Vector3): THREE.Vector3 {
  const cp = Math.cos(phi);
  const sp = Math.sin(phi);
  const s = cp;
  const s2 = s * s;
  const scale = 1.18;

  const x = scale * (0.785 * s * Math.sin(theta) - 0.215 * s2 * Math.sin(3 * theta));
  const yRaw =
    0.81 * s * Math.cos(theta) -
    s2 * (0.305 * Math.cos(2 * theta) + 0.125 * Math.cos(3 * theta) + 0.052 * Math.cos(4 * theta));
  const yCenterShift = -0.175 * s2;
  const y = scale * (yRaw - yCenterShift);
  const z = 0.58 * sp * (1.0 + 0.18 * cp * cp);

  return target.set(x, y, z);
}

/**
 * Generates a watertight, C-infinity smooth parametric crystal heart manifold
 * with analytical differential-geometry normals, cleft/tip theta concentration,
 * and clamped poles to avoid degenerate zero-area cap triangles.
 */
function createSculptedHeartGeometry(): THREE.BufferGeometry {
  const uSegs = 224;
  const vSegs = 112;
  const cols = uSegs + 1;
  const rows = vSegs + 1;
  const vertexCount = cols * rows;

  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = new Uint32Array(uSegs * vSegs * 6);

  const p = new THREE.Vector3();
  const ptPlus = new THREE.Vector3();
  const ptMinus = new THREE.Vector3();
  const ppPlus = new THREE.Vector3();
  const ppMinus = new THREE.Vector3();
  const dTheta = new THREE.Vector3();
  const dPhi = new THREE.Vector3();
  const nVec = new THREE.Vector3();
  const eps = 1e-4;
  const poleMargin = 1.5e-3;
  const phiSpan = Math.PI - poleMargin * 2;

  let vIdx = 0;
  let uvIdx = 0;

  for (let iv = 0; iv <= vSegs; iv += 1) {
    const v = iv / vSegs;
    const phi = -Math.PI * 0.5 + poleMargin + v * phiSpan;

    for (let iu = 0; iu <= uSegs; iu += 1) {
      const u = iu / uSegs;
      const rawTheta = (iu === uSegs ? 0 : u) * Math.PI * 2;
      // Concentrate angular samples smoothly near top cleft (0) and bottom tip (pi)
      const theta = rawTheta - 0.14 * Math.sin(2 * rawTheta);

      evalCrystalHeartPoint(theta, phi, p);
      positions[vIdx] = p.x;
      positions[vIdx + 1] = p.y;
      positions[vIdx + 2] = p.z;

      evalCrystalHeartPoint(theta + eps, phi, ptPlus);
      evalCrystalHeartPoint(theta - eps, phi, ptMinus);
      dTheta.subVectors(ptPlus, ptMinus);

      evalCrystalHeartPoint(theta, Math.min(Math.PI * 0.5 - 1e-4, phi + eps), ppPlus);
      evalCrystalHeartPoint(theta, Math.max(-Math.PI * 0.5 + 1e-4, phi - eps), ppMinus);
      dPhi.subVectors(ppPlus, ppMinus);

      nVec.crossVectors(dPhi, dTheta);
      if (nVec.lengthSq() < 1e-12) {
        nVec.set(0, 0, phi >= 0 ? 1 : -1);
      } else {
        nVec.normalize();
      }

      normals[vIdx] = nVec.x;
      normals[vIdx + 1] = nVec.y;
      normals[vIdx + 2] = nVec.z;
      vIdx += 3;

      uvs[uvIdx] = u;
      uvs[uvIdx + 1] = v;
      uvIdx += 2;
    }
  }

  let idx = 0;
  for (let iv = 0; iv < vSegs; iv += 1) {
    for (let iu = 0; iu < uSegs; iu += 1) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = (iv + 1) * cols + iu;
      const d = c + 1;

      indices[idx++] = a;
      indices[idx++] = c;
      indices[idx++] = b;

      indices[idx++] = b;
      indices[idx++] = c;
      indices[idx++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeBoundingSphere();
  return geo;
}

const sharedHeartGeometry = createSculptedHeartGeometry();
const sharedFlarePlaneGeo = new THREE.PlaneGeometry(1, 1);
const sharedHitSphereGeo = new THREE.SphereGeometry(1.05, 16, 12);

const BURST_PARTICLES = 220;

interface GlassHeartProps {
  refractTexture: THREE.Texture;
  heartWrapRef?: RefObject<THREE.Group>;
}

export function GlassHeart({ refractTexture, heartWrapRef }: GlassHeartProps) {
  const heartGroupRef = useRef<THREE.Group>(null);
  const backShaderRef = useRef<THREE.ShaderMaterial>(null);
  const frontShaderRef = useRef<THREE.ShaderMaterial>(null);
  const flare1Ref = useRef<THREE.Mesh>(null);
  const flare2Ref = useRef<THREE.Mesh>(null);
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

  const uniforms = useMemo(
    () => ({
      uBgTexture: { value: refractTexture },
      uTime: { value: 0 },
      uHover: { value: 0 },
      uDissolve: { value: 0 },
    }),
    [refractTexture],
  );

  const backUniforms = useMemo(
    () => ({
      uBgTexture: { value: refractTexture },
      uTime: { value: 0 },
      uHover: { value: 0 },
      uDissolve: { value: 0 },
    }),
    [refractTexture],
  );

  useEffect(() => {
    if (frontShaderRef.current) {
      frontShaderRef.current.uniforms.uBgTexture.value = refractTexture;
    }
    if (backShaderRef.current) {
      backShaderRef.current.uniforms.uBgTexture.value = refractTexture;
    }
  }, [refractTexture]);

  const flareUniforms1 = useMemo(
    () => ({ uColor: { value: new THREE.Color('#FFF5F8') }, uIntensity: { value: 1.05 } }),
    [],
  );
  const flareUniforms2 = useMemo(
    () => ({ uColor: { value: new THREE.Color('#FFD6B5') }, uIntensity: { value: 0.9 } }),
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
    }
    if (backShaderRef.current) {
      backShaderRef.current.uniforms.uTime.value = t;
      backShaderRef.current.uniforms.uHover.value = hoverProgress.current;
      backShaderRef.current.uniforms.uDissolve.value = dissolveProgress.current;
    }

    if (heartGroupRef.current) {
      const heartbeat = 1 + Math.sin(t * 2.1) * 0.022 + Math.sin(t * 4.2) * 0.01;
      const hoverScale = 1 + hoverProgress.current * 0.12;
      const dissolveScale = isTransitioning ? 1 + dissolveProgress.current * 1.15 : 1;
      const baseScale = isMobile ? 0.54 : 0.63;
      heartGroupRef.current.scale.setScalar(baseScale * heartbeat * hoverScale * dissolveScale);

      heartGroupRef.current.position.y =
        0.74 + Math.sin(t * 1.3) * 0.05 + (isTransitioning ? dissolveProgress.current * 1.4 : 0);

      heartGroupRef.current.rotation.y = THREE.MathUtils.damp(
        heartGroupRef.current.rotation.y,
        pointer.x * 0.22 + Math.sin(t * 0.55) * 0.06,
        3.2,
        dt,
      );
      heartGroupRef.current.rotation.x = THREE.MathUtils.damp(
        heartGroupRef.current.rotation.x,
        -pointer.y * 0.14,
        3.2,
        dt,
      );
    }

    const pulseBeat = 0.85 + 0.15 * Math.sin(t * 2.1) + hoverProgress.current * 0.35;
    const dissolveFade = 1 - THREE.MathUtils.smoothstep(dissolveProgress.current, 0.25, 0.9);
    if (flare1Ref.current) {
      flare1Ref.current.quaternion.copy(camera.quaternion);
      flareUniforms1.uIntensity.value =
        (1.0 + Math.max(0, -pointer.x) * 0.35) * pulseBeat * dissolveFade;
    }
    if (flare2Ref.current) {
      flare2Ref.current.quaternion.copy(camera.quaternion);
      flareUniforms2.uIntensity.value =
        (0.86 + Math.max(0, pointer.x) * 0.35) * pulseBeat * dissolveFade;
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
        <group ref={heartGroupRef} position={[0, 0.58, 0]}>
          <mesh
            position={[0, 0.05, 0]}
            scale={[1.05, 0.98, 0.68]}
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

          {/* Internal crystal back-facet depth */}
          <mesh geometry={sharedHeartGeometry} renderOrder={1} raycast={() => null}>
            <shaderMaterial
              ref={backShaderRef}
              vertexShader={crystalHeartVert}
              fragmentShader={crystalHeartBackFrag}
              uniforms={backUniforms}
              side={THREE.BackSide}
              transparent
              depthWrite={false}
            />
          </mesh>

          {/* C-infinity Sculpted Crystal Heart Front Shell */}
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

          {/* Optical crystal rim star-flares */}
          <mesh
            ref={flare1Ref}
            position={[0.68, 0.44, 0.48]}
            scale={0.54}
            geometry={sharedFlarePlaneGeo}
            renderOrder={3}
            raycast={() => null}
          >
            <shaderMaterial
              vertexShader={flareVert}
              fragmentShader={flareFrag}
              uniforms={flareUniforms1}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
          <mesh
            ref={flare2Ref}
            position={[-0.78, 0.25, 0.42]}
            scale={0.42}
            geometry={sharedFlarePlaneGeo}
            renderOrder={3}
            raycast={() => null}
          >
            <shaderMaterial
              vertexShader={flareVert}
              fragmentShader={flareFrag}
              uniforms={flareUniforms2}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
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
