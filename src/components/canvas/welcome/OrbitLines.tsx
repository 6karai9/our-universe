import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';
import {
  orbitTubeVert,
  orbitTubeFrag,
  starSparkVert,
  starSparkFrag,
  dropletVert,
  dropletFrag,
} from '../../../shaders/orbitDropletShader';

interface OrbitLinesProps {
  visible?: boolean;
  dissolving?: boolean;
  refractTexture: THREE.Texture;
  dropletsGroupRef?: RefObject<THREE.Group>;
}

const sharedDropletSphereGeo = new THREE.SphereGeometry(1, 32, 24);
const sharedSparkPlaneGeo = new THREE.PlaneGeometry(1, 1);
const _orbitPt = new THREE.Vector3();

const ORBIT_BEADS = [
  { offset: 0.49, speed: 0.022, scale: 0.26, color: '#FFD8B0', baseOpacity: 1.0 },
  { offset: 0.93, speed: -0.018, scale: 0.25, color: '#FFE8CE', baseOpacity: 0.96 },
  { offset: 0.83, speed: 0.026, scale: 0.19, color: '#FFD4AC', baseOpacity: 0.88 },
] as const;

const DROPLETS = [
  { pos: [-0.88, 1.18, 0.95] as [number, number, number], r: 0.042, speed: 0.85, phase: 0.3, softness: 0.05 },
  { pos: [-0.86, 0.24, 1.05] as [number, number, number], r: 0.072, speed: 0.72, phase: 1.5, softness: 0.35 },
  { pos: [1.46, -0.04, 1.25] as [number, number, number], r: 0.082, speed: 0.80, phase: 2.4, softness: 0.0 },
  { pos: [2.72, 0.78, 1.15] as [number, number, number], r: 0.056, speed: 0.95, phase: 3.7, softness: 0.05 },
  { pos: [1.14, 0.34, 1.05] as [number, number, number], r: 0.028, speed: 1.05, phase: 4.4, softness: 0.12 },
  { pos: [1.68, 0.94, 0.95] as [number, number, number], r: 0.026, speed: 0.92, phase: 5.2, softness: 0.12 },
] as const;

export function OrbitLines({
  visible = true,
  dissolving = false,
  refractTexture,
  dropletsGroupRef,
}: OrbitLinesProps) {
  const groupRef = useRef<THREE.Group>(null);
  const beadRefs = useRef<(THREE.Mesh | null)[]>([]);
  const { camera } = useThree();
  const isMobile = useUniverseStore((s) => s.isMobile);

  const { curve, tubeGeo } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 256;
    const rx = 2.04;
    const rz = 0.88;
    for (let i = 0; i < segments; i += 1) {
      const t = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(t) * rx, 0, Math.sin(t) * rz));
    }
    const c = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
    const geo = new THREE.TubeGeometry(c, 320, 0.0068, 12, true);
    return { curve: c, tubeGeo: geo };
  }, []);

  useEffect(() => () => tubeGeo.dispose(), [tubeGeo]);

  const orbitTubeUniforms = useMemo(
    () => ({
      uColor: { value: new THREE.Color('#FFD6B2') },
      uOpacity: { value: 0.78 },
      uTime: { value: 0 },
    }),
    [],
  );

  const beadUniforms = useMemo(
    () =>
      ORBIT_BEADS.map((b) => ({
        uOpacity: { value: b.baseOpacity as number },
        uColor: { value: new THREE.Color(b.color) },
      })),
    [],
  );

  const dropletUniformsList = useMemo(
    () =>
      DROPLETS.map((d) => ({
        uBgTexture: { value: refractTexture },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
        uPhase: { value: d.phase },
        uSoftness: { value: d.softness },
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    for (const u of dropletUniformsList) u.uBgTexture.value = refractTexture;
  }, [dropletUniformsList, refractTexture]);

  useFrame(({ clock }, delta) => {
    if (document.hidden) return;
    const dt = Math.min(delta, 0.1);
    const { pointer } = motionState;
    const t = clock.getElapsedTime();

    if (groupRef.current) {
      const restScale = isMobile ? 0.56 : 1.0;
      const targetScale = dissolving ? 1.75 : visible ? restScale : 0.01;
      groupRef.current.scale.setScalar(THREE.MathUtils.damp(groupRef.current.scale.x, targetScale, 3.0, dt));
      groupRef.current.rotation.z = THREE.MathUtils.damp(groupRef.current.rotation.z, 0.30 + pointer.x * 0.035, 2.5, dt);
      groupRef.current.rotation.x = THREE.MathUtils.damp(groupRef.current.rotation.x, 0.62 + pointer.y * 0.035, 2.5, dt);
    }

    for (let i = 0; i < ORBIT_BEADS.length; i += 1) {
      const b = ORBIT_BEADS[i];
      const u = (((t * b.speed + b.offset) % 1) + 1) % 1;
      const twinkle = 0.55 + 0.65 * Math.pow(Math.sin(t * 3.1 + i * 1.7), 2);
      const mesh = beadRefs.current[i];
      if (mesh) {
        curve.getPointAt(u, _orbitPt);
        mesh.position.copy(_orbitPt);
        mesh.scale.setScalar(b.scale * (0.82 + 0.36 * twinkle));
        mesh.quaternion.copy(camera.quaternion);
      }
      beadUniforms[i].uOpacity.value = dissolving ? 0.1 : b.baseOpacity * twinkle;
    }

    orbitTubeUniforms.uTime.value = t;
    orbitTubeUniforms.uOpacity.value = dissolving ? 0.12 : 0.78;
    const dropletOpacity = dissolving ? 0.15 : 0.96;
    for (let i = 0; i < dropletUniformsList.length; i += 1) {
      dropletUniformsList[i].uTime.value = t;
      dropletUniformsList[i].uOpacity.value = dropletOpacity;
    }

    if (dropletsGroupRef?.current) {
      const xScale = isMobile ? 0.46 : 1.0;
      dropletsGroupRef.current.children.forEach((child, idx) => {
        const d = DROPLETS[idx];
        if (!d) return;
        child.position.y = d.pos[1] + Math.sin(t * d.speed + d.phase) * 0.09;
        child.position.x = d.pos[0] * xScale + pointer.x * 0.14 * (idx % 2 === 0 ? 1 : -1);
      });
    }
  });

  if (!visible && !dissolving) return null;

  const orbitPos: [number, number, number] = isMobile ? [0.05, 1.00, -0.05] : [0.11, 1.06, -0.05];

  return (
    <group>
      <group ref={groupRef} position={orbitPos} rotation={[0.62, 0, 0.30, 'ZYX']}>
        <mesh geometry={tubeGeo} raycast={() => null}>
          <shaderMaterial
            vertexShader={orbitTubeVert}
            fragmentShader={orbitTubeFrag}
            uniforms={orbitTubeUniforms}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        {ORBIT_BEADS.map((b, i) => (
          <mesh
            key={i}
            ref={(el) => {
              beadRefs.current[i] = el;
            }}
            scale={b.scale}
            geometry={sharedSparkPlaneGeo}
            raycast={() => null}
          >
            <shaderMaterial
              vertexShader={starSparkVert}
              fragmentShader={starSparkFrag}
              uniforms={beadUniforms[i]}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      <group ref={dropletsGroupRef}>
        {DROPLETS.map((d, idx) => (
          <mesh
            key={idx}
            position={[d.pos[0] * (isMobile ? 0.46 : 1.0), d.pos[1], d.pos[2]]}
            scale={d.r}
            geometry={sharedDropletSphereGeo}
            raycast={() => null}
          >
            <shaderMaterial
              vertexShader={dropletVert}
              fragmentShader={dropletFrag}
              uniforms={dropletUniformsList[idx]}
              transparent
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
