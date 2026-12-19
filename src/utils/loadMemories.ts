import { memoryFiles } from 'virtual:memories-manifest';
import metadataList from '../data/memories.json';
import type { MemoryItem, MemoryMetadata, MemoryPosition } from '../types/memory';

const GLOW_PALETTE = ['#FFD6B5', '#F1B6D0', '#FFF5F8', '#B9A1D5'];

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

function formatTitleFromFilename(filename: string): string {
  const base = filename.replace(/\.[^.]+$/, '');
  const cleaned = base.replace(/^[\d_-]+/, '').replace(/[_-]+/g, ' ').trim();
  if (!cleaned) return 'Наше воспоминание';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function generateNaturalPosition(file: string, index: number, total: number): MemoryPosition {
  const seed = hashString(file);
  const spread = total > 1 ? index / (total - 1) : 0.5;
  // Distribute across the upper sky arc (-7.5 to +7.5 X, 1.4 to 4.9 Y)
  const baseX = (spread - 0.5) * 14.5 + (seededRandom(seed + 1) - 0.5) * 1.8;
  const arcLift = Math.sin(spread * Math.PI) * 1.6;
  const baseY = 1.6 + arcLift + seededRandom(seed + 2) * 2.2;
  // Varying depth for distinct 3D parallax per star
  const baseZ = -2.2 - seededRandom(seed + 3) * 4.8;

  return {
    x: Number(baseX.toFixed(2)),
    y: Number(baseY.toFixed(2)),
    z: Number(baseZ.toFixed(2)),
  };
}

export function resolveMemoryImageUrl(filename: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}images/memories/${encodeURIComponent(filename)}`;
}

/**
 * Dynamically builds the interactive stars list purely from files currently
 * present in `public/images/memories/`.
 * If the folder is empty, returns [] so zero interactive stars appear.
 */
export function loadMemories(): MemoryItem[] {
  if (!memoryFiles || memoryFiles.length === 0) {
    return [];
  }

  const typedMetadata = metadataList as MemoryMetadata[];
  const byFile = new Map<string, MemoryMetadata>();
  for (const item of typedMetadata) {
    if (item.file) {
      byFile.set(item.file.toLowerCase(), item);
    }
  }

  return memoryFiles.map((file, index) => {
    const meta = byFile.get(file.toLowerCase());
    const seed = hashString(file);
    const position = meta?.position ?? generateNaturalPosition(file, index, memoryFiles.length);
    const size = meta?.size ?? 0.92 + seededRandom(seed + 4) * 0.36;
    const glowColor = meta?.glowColor ?? GLOW_PALETTE[seed % GLOW_PALETTE.length];

    // Parallax factor scales inversely with depth (closer stars move slightly more)
    const normalizedDepth = Math.min(1, Math.max(0, (Math.abs(position.z) - 2) / 6));
    const parallaxFactor = 1.25 - normalizedDepth * 0.55;

    return {
      id: meta?.id ?? `memory-${String(index + 1).padStart(3, '0')}`,
      file,
      image: resolveMemoryImageUrl(file),
      date: meta?.date ?? '',
      title: meta?.title ?? formatTitleFromFilename(file),
      description: meta?.description ?? 'Особенный момент нашей вселенной.',
      position,
      size,
      glowColor,
      twinkleSpeed: 1.4 + seededRandom(seed + 5) * 2.1,
      twinklePhase: seededRandom(seed + 6) * Math.PI * 2,
      parallaxFactor,
    };
  });
}
