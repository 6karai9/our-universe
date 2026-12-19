import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { motionState } from '../../../utils/motionState';

function createSoftMistTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 64, 8, 128, 64, 118);
    grad.addColorStop(0, 'rgba(241, 182, 208, 0.22)');
    grad.addColorStop(0.5, 'rgba(185, 161, 213, 0.10)');
    grad.addColorStop(1, 'rgba(23, 38, 77, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function CloudLayers() {
  const groupRef = useRef<THREE.Group>(null);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const texture = useMemo(() => createSoftMistTexture(), []);

  const mistSpecs = useMemo(
    () => [
      { pos: [-11.5, 0.4, -14] as [number, number, number], scale: [14, 5.5, 1] as [number, number, number], p: 0.75, s: 0.09 },
      { pos: [11.5, 0.6, -15] as [number, number, number], scale: [14, 5.5, 1] as [number, number, number], p: 0.72, s: -0.08 },
      { pos: [1.5, -0.4, -13] as [number, number, number], scale: [20, 4.2, 1] as [number, number, number], p: 0.52, s: 0.05 },
    ],
    [],
  );

  useFrame(({ clock }) => {
    if (!groupRef.current || document.hidden) return;
    const { pointer } = motionState;
    const t = clock.getElapsedTime();
    const mobileScale = isMobile ? 0.35 : 1.0;

    groupRef.current.children.forEach((child, idx) => {
      const m = mistSpecs[idx];
      if (!m) return;
      const tx = m.pos[0] + Math.sin(t * m.s) * 0.75 - pointer.x * m.p * mobileScale;
      const ty = m.pos[1] + Math.cos(t * m.s * 0.8) * 0.14 - pointer.y * m.p * 0.35 * mobileScale;
      child.position.x = THREE.MathUtils.lerp(child.position.x, tx, 0.04);
      child.position.y = THREE.MathUtils.lerp(child.position.y, ty, 0.04);
    });
  });

  return (
    <group ref={groupRef}>
      {mistSpecs.map((m, idx) => (
        <mesh key={idx} position={m.pos} scale={m.scale}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={texture}
            transparent
            opacity={0.42}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
