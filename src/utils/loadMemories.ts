import { vaultEntries } from 'virtual:memories-manifest';
import type { MemoryItem, MemoryPosition } from '../types/memory';

const GLOW_PALETTE = ['#FFD6B5', '#F1B6D0', '#FFF5F8', '#B9A1D5'];
const CAM_Z = 8.2;
const CAM_Y = 1.05;
const GOLDEN_ANGLE = 2.399963229728653;

function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function seededRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function buildSkyPositions(
  entries: typeof vaultEntries,
): MemoryPosition[] {
  const total = entries.length;
  if (total === 0) return [];

  // Preserve classic intimate sky arc for small collections (<= 12)
  if (total <= 12) {
    return entries.map((entry, index) => {
      if (entry.position) return entry.position;
      const seed = hashString(`${entry.id}:${entry.vaultFile}`);
      const spread = total > 1 ? index / (total - 1) : 0.5;
      const baseX = (spread - 0.5) * 14.5 + (seededRandom(seed + 1) - 0.5) * 1.8;
      const arcLift = Math.sin(spread * Math.PI) * 1.6;
      const baseY = 1.6 + arcLift + seededRandom(seed + 2) * 2.2;
      const baseZ = -2.2 - seededRandom(seed + 3) * 4.8;
      return {
        x: Number(baseX.toFixed(2)),
        y: Number(baseY.toFixed(2)),
        z: Number(baseZ.toFixed(2)),
      };
    });
  }

  // Stratified perspective dome + angular relaxation for 13..200+ stars
  const tanXMax = total > 40 ? 0.66 : 0.61;
  const tyMinBase = 0.038;
  const tyMaxBase = 0.365;

  interface SkyNode {
    tx: number;
    ty: number;
    z: number;
    dist: number;
    fixed: boolean;
  }

  const nodes: SkyNode[] = entries.map((entry, index) => {
    const seed = hashString(`${entry.id}:${entry.vaultFile}`);
    if (entry.position) {
      const dist = Math.max(4, CAM_Z - entry.position.z);
      return {
        tx: entry.position.x / dist,
        ty: (entry.position.y - CAM_Y) / dist,
        z: entry.position.z,
        dist,
        fixed: true,
      };
    }

    const zSpan = total > 60 ? 7.2 : 5.8;
    const z = -2.4 - seededRandom(seed + 3) * zSpan;
    const dist = CAM_Z - z;

    // Low-discrepancy stratified sky coordinates so stars spread evenly across dome
    const u = ((index + 0.5) / total + (seededRandom(seed + 1) - 0.5) * (0.65 / total));
    const clampedU = Math.min(0.98, Math.max(0.02, u));
    const vRaw = ((index * GOLDEN_ANGLE) / (Math.PI * 2)) % 1;
    const v = Math.min(0.97, Math.max(0.03, vRaw * 0.78 + seededRandom(seed + 2) * 0.22));

    const tx = (clampedU - 0.5) * 2 * tanXMax;
    const arch = Math.sin(clampedU * Math.PI) * 0.055;
    const ty = tyMinBase + arch * 0.35 + v * (tyMaxBase - tyMinBase - arch * 0.25);

    return { tx, ty, z, dist, fixed: false };
  });

  const minSep = Math.min(0.105, 0.56 / Math.sqrt(total + 4));
  for (let iter = 0; iter < 14; iter += 1) {
    for (let i = 0; i < total; i += 1) {
      const a = nodes[i];
      if (a.fixed) continue;
      let pushX = 0;
      let pushY = 0;
      for (let j = 0; j < total; j += 1) {
        if (i === j) continue;
        const b = nodes[j];
        const dx = a.tx - b.tx;
        const dy = (a.ty - b.ty) * 1.25;
        const d = Math.hypot(dx, dy);
        if (d < minSep) {
          const overlap = (minSep - d) * 0.42;
          const inv = d > 1e-4 ? 1 / d : 1;
          pushX += (d > 1e-4 ? dx * inv : Math.cos(i + j)) * overlap;
          pushY += (d > 1e-4 ? dy * inv : Math.sin(i + j)) * overlap * 0.8;
        }
      }
      a.tx = Math.min(tanXMax, Math.max(-tanXMax, a.tx + pushX));
      const normU = a.tx / (2 * tanXMax) + 0.5;
      const archFloor = tyMinBase + Math.sin(Math.min(1, Math.max(0, normU)) * Math.PI) * 0.018;
      a.ty = Math.min(tyMaxBase, Math.max(archFloor, a.ty + pushY));
    }
  }

  return nodes.map((n, idx) => {
    if (entries[idx].position) return entries[idx].position!;
    return {
      x: Number((n.tx * n.dist).toFixed(2)),
      y: Number((CAM_Y + n.ty * n.dist).toFixed(2)),
      z: Number(n.z.toFixed(2)),
    };
  });
}

export function loadMemories(): MemoryItem[] {
  if (!vaultEntries || vaultEntries.length === 0) {
    return [];
  }

  const total = vaultEntries.length;
  const positions = buildSkyPositions(vaultEntries);
  const densityScale = total <= 12 ? 1 : Math.max(0.46, Math.pow(12 / total, 0.32));

  return vaultEntries.map((entry, index) => {
    const seedKey = `${entry.id}:${entry.vaultFile}`;
    const seed = hashString(seedKey);
    const position = positions[index];
    const rawSize = entry.size ?? 0.92 + seededRandom(seed + 4) * 0.36;
    const size =
      entry.size !== undefined && total > 16
        ? rawSize * Math.max(0.56, densityScale * 1.08)
        : rawSize * densityScale;
    const glowColor = entry.glowColor ?? GLOW_PALETTE[seed % GLOW_PALETTE.length];

    const normalizedDepth = Math.min(1, Math.max(0, (Math.abs(position.z) - 2) / 7));
    const parallaxFactor = 1.25 - normalizedDepth * 0.55;

    return {
      id: entry.id,
      vaultFile: entry.vaultFile,
      ivHex: entry.ivHex,
      ...(entry.metaCipherHex && entry.metaIvHex
        ? { metaCipherHex: entry.metaCipherHex, metaIvHex: entry.metaIvHex }
        : {}),
      position,
      size,
      glowColor,
      twinkleSpeed: 1.4 + seededRandom(seed + 5) * 2.1,
      twinklePhase: seededRandom(seed + 6) * Math.PI * 2,
      parallaxFactor,
    };
  });
}
