import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';

interface OrbitLinesProps {
  visible?: boolean;
  dissolving?: boolean;
}

export function OrbitLines({ visible = true, dissolving = false }: OrbitLinesProps) {
  const groupRef = useRef<THREE.Group>(null);
  const node1Ref = useRef<THREE.Mesh>(null);
  const node2Ref = useRef<THREE.Mesh>(null);
  const dropletsRef = useRef<THREE.Group>(null);
  const pointer = useUniverseStore((s) => s.pointer);

  const { curve, tubeGeo } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 96;
    const rx = 2.45;
    const rz = 0.85;
    for (let i = 0; i <= segments; i += 1) {
      const t = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(t) * rx, Math.sin(t) * 0.22, Math.sin(t) * rz));
    }
    const c = new THREE.CatmullRomCurve3(pts, true);
    const geo = new THREE.TubeGeometry(c, 120, 0.0085, 8, true);
    return { curve: c, tubeGeo: geo };
  }, []);

  const droplets = useMemo(
    () => [
      { pos: [-2.1, -0.45, 1.4] as [number, number, number], r: 0.085, speed: 0.9, phase: 0.3 },
      { pos: [1.95, -0.65, 1.8] as [number, number, number], r: 0.11, speed: 0.7, phase: 1.5 },
      { pos: [-1.15, 0.85, 0.9] as [number, number, number], r: 0.06, speed: 1.1, phase: 2.4 },
      { pos: [2.4, 0.6, 0.3] as [number, number, number], r: 0.075, speed: 0.85, phase: 3.7 },
      { pos: [0.85, -1.05, 2.2] as [number, number, number], r: 0.095, speed: 0.65, phase: 4.9 },
      { pos: [-2.8, 0.25, 0.2] as [number, number, number], r: 0.055, speed: 1.2, phase: 5.5 },
    ],
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (groupRef.current) {
      const targetScale = dissolving ? 1.8 : visible ? 1 : 0.01;
      groupRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.05);
      groupRef.current.rotation.z = THREE.MathUtils.lerp(
        groupRef.current.rotation.z,
        0.24 + pointer.x * 0.05,
        0.04,
      );
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        0.16 + pointer.y * 0.05,
        0.04,
      );
    }

    if (node1Ref.current) {
      const p1 = curve.getPointAt((t * 0.11) % 1);
      node1Ref.current.position.copy(p1);
    }
    if (node2Ref.current) {
      const p2 = curve.getPointAt((t * 0.11 + 0.5) % 1);
      node2Ref.current.position.copy(p2);
    }

    if (dropletsRef.current) {
      dropletsRef.current.children.forEach((child, idx) => {
        const d = droplets[idx];
        if (!d) return;
        child.position.y = d.pos[1] + Math.sin(t * d.speed + d.phase) * 0.16;
        child.position.x = d.pos[0] + pointer.x * 0.18 * (idx % 2 === 0 ? 1 : -1);
      });
    }
  });

  if (!visible && !dissolving) return null;

  return (
    <group>
      {/* Tilted luminous orbit ring around the crystal heart */}
      <group ref={groupRef} position={[0, 0.35, 0]} rotation={[0.16, 0.12, 0.24]}>
        <mesh geometry={tubeGeo}>
          <meshBasicMaterial
            color="#FFD6B5"
            transparent
            opacity={dissolving ? 0.1 : 0.55}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>

        <mesh ref={node1Ref}>
          <sphereGeometry args={[0.045, 16, 16]} />
          <meshBasicMaterial color="#FFF5F8" transparent opacity={dissolving ? 0.1 : 0.95} />
        </mesh>
        <mesh ref={node2Ref}>
          <sphereGeometry args={[0.032, 16, 16]} />
          <meshBasicMaterial color="#F1B6D0" transparent opacity={dissolving ? 0.1 : 0.85} />
        </mesh>
      </group>

      {/* Floating translucent glass bokeh droplets */}
      <group ref={dropletsRef}>
        {droplets.map((d, idx) => (
          <mesh key={idx} position={d.pos}>
            <sphereGeometry args={[d.r, 24, 24]} />
            <meshPhysicalMaterial
              color="#FFF5F8"
              transmission={0.92}
              roughness={0.08}
              thickness={0.4}
              ior={1.45}
              transparent
              opacity={dissolving ? 0.15 : 0.85}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
