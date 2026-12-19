export interface MemoryPosition {
  x: number;
  y: number;
  z: number;
}

export interface MemoryMetadata {
  id?: string;
  file: string;
  date?: string;
  title?: string;
  description?: string;
  position?: MemoryPosition;
  size?: number;
  glowColor?: string;
}

export interface MemoryItem {
  id: string;
  file: string;
  image: string;
  date: string;
  title: string;
  description: string;
  position: MemoryPosition;
  size: number;
  glowColor: string;
  twinkleSpeed: number;
  twinklePhase: number;
  parallaxFactor: number;
}

export type SceneState = 'welcome' | 'transitioning' | 'universe';
export type ActiveSection = 'universe' | 'memories' | 'timeline' | 'letter';

export interface ScreenProjection {
  x: number;
  y: number;
  visible: boolean;
}
