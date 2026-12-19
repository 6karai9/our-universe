import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { getSoftParticleTexture } from '../../../utils/textureQuality';
import type { MemoryItem } from '../../../types/memory';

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
    float crossProfile = pow(sin(vUv.y * 3.14159265), 1.6);
    float endFade = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
    float wave = 0.82 + 0.18 * sin(vUv.x * 10.0 - uTime * 2.2);

    vec3 baseCol = vec3(1.0, 0.84, 0.72);
    vec3 hotCol = vec3(1.38, 1.08, 1.18);
    vec3 col = mix(baseCol, hotCol, vHighlight);

    float alpha = crossProfile * endFade * mix(0.26, 0.66, vHighlight) * wave * uReveal;
    gl_FragColor = vec4(col * alpha, clamp(alpha, 0.0, 1.0));
  }
`;

function buildConstellationEdges(memories: MemoryItem[]): [MemoryItem, MemoryItem][] {
  const n = memories.length;
  if (n < 2) return [];

  // Classic left-to-right arc for intimate collections
  if (n <= 14) {
    const sorted = [...memories].sort((a, b) => a.position.x - b.position.x);
    const pairs: [MemoryItem, MemoryItem][] = [];
    for (let i = 0; i < sorted.length - 1; i += 1) {
      pairs.push([sorted[i], sorted[i + 1]]);
    }
    return pairs;
  }

  // Natural astronomical mini-constellations (chains of 2..5 nearby stars) for 15..200+ photos
  const proj = memories.map((m) => {
    const d = Math.max(4, 8.2 - m.position.z);
    return { nx: m.position.x / d, ny: (m.position.y - 1.05) / d, z: m.position.z };
  });

  const maxAngDist = Math.min(0.24, 1.05 / Math.sqrt(n));
  const candidates: { i: number; j: number; cost: number }[] = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const dz = Math.abs(proj[i].z - proj[j].z);
      if (dz > 3.6) continue;
      const dAng = Math.hypot(proj[i].nx - proj[j].nx, proj[i].ny - proj[j].ny);
      if (dAng <= maxAngDist) {
        candidates.push({ i, j, cost: dAng + dz * 0.012 });
      }
    }
  }
  candidates.sort((a, b) => a.cost - b.cost);

  const parent = Array.from({ length: n }, (_, idx) => idx);
  const compSize = new Int32Array(n).fill(1);
  const degree = new Uint8Array(n);
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    while (parent[x] !== r) {
      const nxt = parent[x];
      parent[x] = r;
      x = nxt;
    }
    return r;
  };

  const edges: [MemoryItem, MemoryItem][] = [];
  for (const { i, j } of candidates) {
    if (degree[i] >= 2 || degree[j] >= 2) continue;
    const ri = find(i);
    const rj = find(j);
    if (ri === rj || compSize[ri] + compSize[rj] > 5) continue;
    parent[rj] = ri;
    compSize[ri] += compSize[rj];
    degree[i] += 1;
    degree[j] += 1;
    edges.push([memories[i], memories[j]]);
  }
  return edges;
}

interface ConstellationRibbonsProps {
  memories: MemoryItem[];
  worldPositionsRef: React.MutableRefObject<Map<string, THREE.Vector3>>;
  hoveredMemoryId: string | null;
  universeRevealRef: React.MutableRefObject<number>;
}

export function ConstellationRibbons({
  memories,
  worldPositionsRef,
  hoveredMemoryId,
  universeRevealRef,
}: ConstellationRibbonsProps) {
  const ribbonGeoRef = useRef<THREE.BufferGeometry>(null);
  const ribbonMatRef = useRef<THREE.ShaderMaterial>(null);
  const beadGeoRef = useRef<THREE.BufferGeometry>(null);
  const beadMatRef = useRef<THREE.PointsMaterial>(null);
  const { camera } = useThree();

  const edges = useMemo(() => buildConstellationEdges(memories), [memories]);
  const pairCount = edges.length;
  const arcSegments = pairCount > 24 ? 24 : 48;
  const beadsPerArc = pairCount > 24 ? 3 : 5;
  const widthScale = memories.length > 20 ? 0.72 : 1.0;

  const softParticleTex = useMemo(() => getSoftParticleTexture(), []);
  const arcHighlightsRef = useRef<Float32Array>(new Float32Array(Math.max(1, pairCount)));

  const { positions, uvs, highlights, indices, beadPositions } = useMemo(() => {
    const vertsPerArc = (arcSegments + 1) * 2;
    const totalVerts = pairCount * vertsPerArc;
    const pos = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const hl = new Float32Array(totalVerts);
    const idx =
      totalVerts > 65535
        ? new Uint32Array(pairCount * arcSegments * 6)
        : new Uint16Array(pairCount * arcSegments * 6);
    const bPos = new Float32Array(pairCount * beadsPerArc * 3);

    let uvOffset = 0;
    let idxOffset = 0;
    for (let i = 0; i < pairCount; i += 1) {
      const baseVertex = i * vertsPerArc;
      for (let s = 0; s <= arcSegments; s += 1) {
        const u = s / arcSegments;
        uv[uvOffset++] = u;
        uv[uvOffset++] = 0;
        uv[uvOffset++] = u;
        uv[uvOffset++] = 1;
      }
      for (let s = 0; s < arcSegments; s += 1) {
        const v0 = baseVertex + s * 2;
        idx[idxOffset++] = v0;
        idx[idxOffset++] = v0 + 2;
        idx[idxOffset++] = v0 + 1;
        idx[idxOffset++] = v0 + 1;
        idx[idxOffset++] = v0 + 2;
        idx[idxOffset++] = v0 + 3;
      }
    }

    return { positions: pos, uvs: uv, highlights: hl, indices: idx, beadPositions: bPos };
  }, [pairCount, arcSegments, beadsPerArc]);

  useEffect(() => {
    if (arcHighlightsRef.current.length !== Math.max(1, pairCount)) {
      arcHighlightsRef.current = new Float32Array(Math.max(1, pairCount));
    }
  }, [pairCount]);

  const ribbonUniforms = useMemo(() => ({ uTime: { value: 0 }, uReveal: { value: 0 } }), []);

  useFrame(({ clock }, delta) => {
    if (
      document.hidden ||
      useUniverseStore.getState().sceneState === 'welcome' ||
      pairCount === 0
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

    for (let i = 0; i < pairCount; i += 1) {
      const [mA, mB] = edges[i];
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

      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 + Math.min(0.85, dist * 0.15) * (i % 2 === 0 ? 1 : -0.6);
      const mz = (a.z + b.z) * 0.5;
      const halfWidth = (0.015 + hl * 0.016) * widthScale;

      for (let s = 0; s <= arcSegments; s += 1) {
        const u = s / arcSegments;
        const inv = 1 - u;

        const px = inv * inv * a.x + 2 * inv * u * mx + u * u * b.x;
        const py = inv * inv * a.y + 2 * inv * u * my + u * u * b.y;
        const pz = inv * inv * a.z + 2 * inv * u * mz + u * u * b.z;

        const tx = 2 * inv * (mx - a.x) + 2 * u * (b.x - mx);
        const ty = 2 * inv * (my - a.y) + 2 * u * (b.y - my);
        const tz = 2 * inv * (mz - a.z) + 2 * u * (b.z - mz);

        const vx = camX - px;
        const vy = camY - py;
        const vz = camZ - pz;

        let sx = ty * vz - tz * vy;
        let sy = tz * vx - tx * vz;
        let sz = tx * vy - ty * vx;
        const scale = halfWidth / (Math.hypot(sx, sy, sz) || 1);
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
      for (let bIdx = 0; bIdx < beadsPerArc; bIdx += 1) {
        let u = ((bIdx + 0.5) / beadsPerArc + t * speed * dir) % 1;
        if (u < 0) u += 1;
        const inv = 1 - u;
        beadAttr.array[beadOffset++] = inv * inv * a.x + 2 * inv * u * mx + u * u * b.x;
        beadAttr.array[beadOffset++] = inv * inv * a.y + 2 * inv * u * my + u * u * b.y;
        beadAttr.array[beadOffset++] = inv * inv * a.z + 2 * inv * u * mz + u * u * b.z;
      }
    }

    posAttr.needsUpdate = true;
    hlAttr.needsUpdate = true;
    beadAttr.needsUpdate = true;
  });

  if (pairCount === 0) {
    return null;
  }

  const geoKey = `${pairCount}-${arcSegments}`;

  return (
    <>
      <mesh frustumCulled={false} raycast={() => null}>
        <bufferGeometry key={`rib-${geoKey}`} ref={ribbonGeoRef}>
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
        <bufferGeometry key={`bead-${geoKey}`} ref={beadGeoRef}>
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
          size={memories.length > 20 ? 0.085 : 0.11}
          transparent
          opacity={0.84}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </points>
    </>
  );
}
