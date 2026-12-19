import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';

function createCloudTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 512, 256);
    const puffs = [
      { x: 160, y: 155, r: 95, a: 0.32 },
      { x: 255, y: 120, r: 115, a: 0.38 },
      { x: 350, y: 150, r: 90, a: 0.30 },
      { x: 210, y: 175, r: 85, a: 0.25 },
      { x: 310, y: 172, r: 80, a: 0.25 },
    ];
    for (const p of puffs) {
      const grad = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, p.r);
      grad.addColorStop(0, `rgba(255, 214, 181, ${p.a})`);
      grad.addColorStop(0.45, `rgba(241, 182, 208, ${p.a * 0.65})`);
      grad.addColorStop(0.8, `rgba(118, 100, 159, ${p.a * 0.28})`);
      grad.addColorStop(1, 'rgba(23, 38, 77, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

interface CloudSpec {
  basePos: [number, number, number];
  scale: [number, number, number];
  parallax: number;
  driftSpeed: number;
  opacity: number;
}

export function CloudLayers() {
  const groupRef = useRef<THREE.Group>(null);
  const pointer = useUniverseStore((s) => s.pointer);
  const isMobile = useUniverseStore((s) => s.isMobile);

  const texture = useMemo(() => createCloudTexture(), []);

  const clouds = useMemo<CloudSpec[]>(
    () => [
      // Left twilight cloud bank
      { basePos: [-14, 1.2, -20], scale: [18, 9, 1], parallax: 0.55, driftSpeed: 0.08, opacity: 0.65 },
      { basePos: [-9.5, 0.2, -14], scale: [14, 7.5, 1], parallax: 0.85, driftSpeed: 0.11, opacity: 0.55 },
      { basePos: [-16, 3.8, -24], scale: [20, 10, 1], parallax: 0.4, driftSpeed: 0.06, opacity: 0.45 },
      // Right twilight cloud bank
      { basePos: [14.5, 1.4, -21], scale: [19, 9.5, 1], parallax: 0.52, driftSpeed: -0.07, opacity: 0.62 },
      { basePos: [10.2, 0.3, -15], scale: [14, 7, 1], parallax: 0.88, driftSpeed: -0.1, opacity: 0.5 },
      { basePos: [16, 4.2, -25], scale: [22, 10, 1], parallax: 0.38, driftSpeed: -0.05, opacity: 0.42 },
      // Subtle horizon haze
      { basePos: [1.2, -0.3, -22], scale: [26, 6.5, 1], parallax: 0.45, driftSpeed: 0.04, opacity: 0.35 },
    ],
    [],
  );

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (!groupRef.current) return;
    const mobileScale = isMobile ? 0.4 : 1.0;

    groupRef.current.children.forEach((child, idx) => {
      const c = clouds[idx];
      if (!c) return;
      const targetX = c.basePos[0] + Math.sin(t * c.driftSpeed) * 0.65 - pointer.x * c.parallax * mobileScale;
      const targetY = c.basePos[1] + Math.cos(t * c.driftSpeed * 0.7) * 0.18 - pointer.y * c.parallax * 0.4 * mobileScale;
      child.position.x = THREE.MathUtils.lerp(child.position.x, targetX, 0.04);
      child.position.y = THREE.MathUtils.lerp(child.position.y, targetY, 0.04);
    });
  });

  return (
    <group ref={groupRef}>
      {clouds.map((c, i) => (
        <mesh key={i} position={c.basePos} scale={c.scale}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial
            map={texture}
            transparent
            opacity={c.opacity}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
