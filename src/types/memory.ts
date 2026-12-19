export interface MemoryPosition {
  x: number;
  y: number;
  z: number;
}

export interface MemoryMeta {
  title?: string;
  date?: string;
  description?: string;
}

export interface VaultManifestEntry {
  id: string;
  vaultFile: string;
  ivHex: string;
  metaCipherHex?: string;
  metaIvHex?: string;
  position?: MemoryPosition;
  size?: number;
  glowColor?: string;
}

export interface MemoryItem {
  id: string;
  vaultFile: string;
  ivHex: string;
  metaCipherHex?: string;
  metaIvHex?: string;
  position: MemoryPosition;
  size: number;
  glowColor: string;
  twinkleSpeed: number;
  twinklePhase: number;
  parallaxFactor: number;
}

export type SceneState = 'welcome' | 'transitioning' | 'universe';
export type ActiveSection = 'universe' | 'memories' | 'letter';

export interface ScreenProjection {
  x: number;
  y: number;
  visible: boolean;
}
