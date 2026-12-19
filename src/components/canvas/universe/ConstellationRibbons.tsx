import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { getSoftParticleTexture } from '../../../utils/textureQuality';
import type { MemoryItem } from '../../../types/memory';

const ARC_SEGMENTS = 48;
const BEADS_PER_ARC = 5;

const ribbonVertexShader = /* glsl */ `
  attribute float aHighlight;

  varying vec2 vUv;
  varying float vHighlight;

  void main() {
    vUv = uv;
    vHighlight = aHighlight;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ribbonFragmentShader = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;

  varying vec2 vUv;
  varying float vHighlight;

  void main() {
    // Smooth cross-sectional feathering and soft fade near star cores
    float crossProfile = pow(sin(vUv.y * 3.14159265), 1.6);
    float endFade = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
    float wave = 0.82 + 0.18 * sin(vUv.x * 10.0 - uTime * 2.2);

    vec3 baseCol = vec3(1.0, 0.84, 0.72);
    vec3 hotCol = vec3(1.38, 1.08, 1.18);
    vec3 col = mix(baseCol, hotCol, vHighlight);

    float alpha = crossProfile * endFade * mix(0.28, 0.66, vHighlight) * wave * uReveal;
    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
  }
`;

interface ConstellationRibbonsProps {
  sortedMemories: MemoryItem[];
  worldPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
  hoveredMemoryId: string | null;
  universeRevealRef: React.MutableRefObject<number>;
}

export function ConstellationRibbons({
  sortedMemories,
  worldPositionsRef,
  hoveredMemoryId,
  universeRevealRef,
}: ConstellationRibbonsProps) {
  const ribbonGeoRef = useRef<THREE.BufferGeometry>(null);
  const ribbonMatRef = useRef<THREE.ShaderMaterial>(null);
  const beadGeoRef = useRef<THREE.BufferGeometry>(null);
  const beadMatRef = useRef<THREE.PointsMaterial>(null);
  const { camera } = useThree();

  const pairCount = Math.max(0, sortedMemories.length - 1);
  const softParticleTex = useMemo(() => getSoftParticleTexture(), []);
  const arcHighlightsRef = useRef<Float32Array>(new Float32Array(Math.max(1, pairCount)));

  const { positions, uvs, highlights, indices, beadPositions } = useMemo(() => {
    const vertsPerArc = (ARC_SEGMENTS + 1) * 2;
    const pos = new Float32Array(pairCount * vertsPerArc * 3);
    const uv = new Float32Array(pairCount * vertsPerArc * 2);
    const hl = new Float32Array(pairCount * vertsPerArc);
    const idx = new Uint16Array(pairCount * ARC_SEGMENTS * 6);
    const bPos = new Float32Array(pairCount * BEADS_PER_ARC * 3);

    let uvOffset = 0;
    let idxOffset = 0;
    for (let i = 0; i < pairCount; i += 1) {
      const baseVertex = i * vertsPerArc;
      for (let s = 0; s <= ARC_SEGMENTS; s += 1) {
        const u = s / ARC_SEGMENTS;
        uv[uvOffset++] = u;
        uv[uvOffset++] = 0;
        uv[uvOffset++] = u;
        uv[uvOffset++] = 1;
      }
      for (let s = 0; s < ARC_SEGMENTS; s += 1) {
        const v0 = baseVertex + s * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        idx[idxOffset++] = v0;
        idx[idxOffset++] = v2;
        idx[idxOffset++] = v1;
        idx[idxOffset++] = v1;
        idx[idxOffset++] = v2;
        idx[idxOffset++] = v3;
      }
    }

    return { positions: pos, uvs: uv, highlights: hl, indices: idx, beadPositions: bPos };
  }, [pairCount]);

  useEffect(() => {
    if (arcHighlightsRef.current.length !== Math.max(1, pairCount)) {
      arcHighlightsRef.current = new Float32Array(Math.max(1, pairCount));
    }
  }, [pairCount]);

  const ribbonUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uReveal: { value: 0 },
    }),
    [],
  );

  useFrame(({ clock }, delta) => {
    if (
      document.hidden ||
      useUniverseStore.getState().sceneState === 'welcome' ||
      sortedMemories.length < 2
    ) {
      return;
    }
    const dt = Math.min(delta, 0.1);
    const t = clock.getElapsedTime();
    const reveal = universeRevealRef.current;

    if (ribbonMatRef.current) {
      ribbonMatRef.current.uniforms.uTime.value = t;
      ribbonMatRef.current.uniforms.uReveal.value = reveal;
    }
    if (beadMatRef.current) {
      beadMatRef.current.opacity = 0.84 * reveal;
    }

    const posAttr = ribbonGeoRef.current?.attributes.position as THREE.BufferAttribute | undefined;
    const hlAttr = ribbonGeoRef.current?.attributes.aHighlight as THREE.BufferAttribute | undefined;
    const beadAttr = beadGeoRef.current?.attributes.position as THREE.BufferAttribute | undefined;
    if (!posAttr || !hlAttr || !beadAttr) return;

    const camX = camera.position.x;
    const camY = camera.position.y;
    const camZ = camera.position.z;

    let posOffset = 0;
    let hlOffset = 0;
    let beadOffset = 0;

    for (let i = 0; i < sortedMemories.length - 1; i += 1) {
      const mA = sortedMemories[i];
      const mB = sortedMemories[i + 1];
      const a = worldPositionsRef.current.get(mA.id);
      const b = worldPositionsRef.current.get(mB.id);
      if (!a || !b) continue;

      const isArcHovered = hoveredMemoryId === mA.id || hoveredMemoryId === mB.id;
      const hl = THREE.MathUtils.damp(
        arcHighlightsRef.current[i] ?? 0,
        isArcHovered ? 1 : 0,
        6.0,
        dt,
      );
      arcHighlightsRef.current[i] = hl;

      const ax = a.x;
      const ay = a.y;
      const az = a.z;
      const bx = b.x;
      const by = b.y;
      const bz = b.z;

      const dx = bx - ax;
      const dy = by - ay;
      const dz = bz - az;
      const dist = Math.hypot(dx, dy, dz);

      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5 + Math.min(0.95, dist * 0.16) * (i % 2 === 0 ? 1 : -0.6);
      const mz = (az + bz) * 0.5;

      const halfWidth = 0.015 + hl * 0.016;

      for (let s = 0; s <= ARC_SEGMENTS; s += 1) {
        const u = s / ARC_SEGMENTS;
        const inv = 1 - u;

        const px = inv * inv * ax + 2 * inv * u * mx + u * u * bx;
        const py = inv * inv * ay + 2 * inv * u * my + u * u * by;
        const pz = inv * inv * az + 2 * inv * u * mz + u * u * bz;

        const tx = 2 * inv * (mx - ax) + 2 * u * (bx - mx);
        const ty = 2 * inv * (my - ay) + 2 * u * (by - my);
        const tz = 2 * inv * (mz - az) + 2 * u * (bz - mz);

        const vx = camX - px;
        const vy = camY - py;
        const vz = camZ - pz;

        // Side vector perpendicular to ribbon tangent & camera view ray
        let sx = ty * vz - tz * vy;
        let sy = tz * vx - tx * vz;
        let sz = tx * vy - ty * vx;
        const sLen = Math.hypot(sx, sy, sz) || 1;
        const scale = halfWidth / sLen;
        sx *= scale;
        sy *= scale;
        sz *= scale;

        posAttr.array[posOffset++] = px - sx;
        posAttr.array[posOffset++] = py - sy;
        posAttr.array[posOffset++] = pz - sz;

        posAttr.array[posOffset++] = px + sx;
        posAttr.array[posOffset++] = py + sy;
        posAttr.array[posOffset++] = pz + sz;

        hlAttr.array[hlOffset++] = hl;
        hlAttr.array[hlOffset++] = hl;
      }

      const speed = 0.035 + hl * 0.055;
      const dir = i % 2 === 0 ? 1 : -1;
      for (let bIdx = 0; bIdx < BEADS_PER_ARC; bIdx += 1) {
        let u = ((bIdx + 0.5) / BEADS_PER_ARC + t * speed * dir) % 1;
        if (u < 0) u += 1;
        const inv = 1 - u;
        beadAttr.array[beadOffset++] = inv * inv * ax + 2 * inv * u * mx + u * u * bx;
        beadAttr.array[beadOffset++] = inv * inv * ay + 2 * inv * u * my + u * u * by;
        beadAttr.array[beadOffset++] = inv * inv * az + 2 * inv * u * mz + u * u * bz;
      }
    }

    posAttr.needsUpdate = true;
    hlAttr.needsUpdate = true;
    beadAttr.needsUpdate = true;
  });

  if (sortedMemories.length < 2) {
    return null;
  }

  return (
    <>
      <mesh frustumCulled={false} raycast={() => null}>
        <bufferGeometry ref={ribbonGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            count={positions.length / 3}
            array={positions}
            itemSize={3}
          />
          <bufferAttribute
            attach="attributes-uv"
            count={uvs.length / 2}
            array={uvs}
            itemSize={2}
          />
          <bufferAttribute
            attach="attributes-aHighlight"
            count={highlights.length}
            array={highlights}
            itemSize={1}
          />
          <bufferAttribute
            attach="index"
            count={indices.length}
            array={indices}
            itemSize={1}
          />
        </bufferGeometry>
        <shaderMaterial
          ref={ribbonMatRef}
          vertexShader={ribbonVertexShader}
          fragmentShader={ribbonFragmentShader}
          uniforms={ribbonUniforms}
          transparent
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <points frustumCulled={false} raycast={() => null}>
        <bufferGeometry ref={beadGeoRef}>
          <bufferAttribute
            attach="attributes-position"
            count={beadPositions.length / 3}
            array={beadPositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          ref={beadMatRef}
          map={softParticleTex}
          color="#FFF5F8"
          size={0.11}
          transparent
          opacity={0.84}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </>
  );
}
