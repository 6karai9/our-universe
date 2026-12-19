import { create } from 'zustand';
import type { ActiveSection, MemoryItem, SceneState, ScreenProjection } from '../types/memory';
import { loadMemories } from '../utils/loadMemories';
import { soundEngine } from '../utils/soundEngine';

interface UniverseStore {
  sceneState: SceneState;
  activeSection: ActiveSection;
  memories: MemoryItem[];
  hoveredMemoryId: string | null;
  hoveredProjection: ScreenProjection | null;
  isPopupHovered: boolean;
  selectedMemoryId: string | null;
  soundEnabled: boolean;
  menuOpen: boolean;
  pointer: { x: number; y: number };
  scrollOffset: number;
  isMobile: boolean;

  enterUniverse: () => void;
  setSceneState: (state: SceneState) => void;
  setActiveSection: (section: ActiveSection) => void;
  setHoveredMemory: (id: string | null, projection?: ScreenProjection | null) => void;
  setHoveredProjection: (projection: ScreenProjection | null) => void;
  setPopupHovered: (hovered: boolean) => void;
  setSelectedMemory: (id: string | null) => void;
  navigateSelectedMemory: (direction: 'prev' | 'next') => void;
  toggleSound: () => void;
  setMenuOpen: (open: boolean) => void;
  setPointer: (x: number, y: number) => void;
  setScrollOffset: (offset: number) => void;
  setIsMobile: (mobile: boolean) => void;
}

export const useUniverseStore = create<UniverseStore>((set, get) => ({
  sceneState: 'welcome',
  activeSection: 'universe',
  memories: loadMemories(),
  hoveredMemoryId: null,
  hoveredProjection: null,
  isPopupHovered: false,
  selectedMemoryId: null,
  soundEnabled: false,
  menuOpen: false,
  pointer: { x: 0, y: 0 },
  scrollOffset: 0,
  isMobile: false,

  enterUniverse: () => {
    const { sceneState, soundEnabled } = get();
    if (sceneState !== 'welcome') return;
    if (soundEnabled) {
      soundEngine.playChime(523.25);
    }
    set({ sceneState: 'transitioning' });
  },

  setSceneState: (sceneState) => set({ sceneState }),

  setActiveSection: (activeSection) => set({ activeSection, menuOpen: false }),

  setHoveredMemory: (hoveredMemoryId, projection = null) =>
    set((state) => {
      if (hoveredMemoryId && hoveredMemoryId !== state.hoveredMemoryId && state.soundEnabled) {
        soundEngine.playChime(784);
      }
      return {
        hoveredMemoryId,
        hoveredProjection: hoveredMemoryId ? projection ?? state.hoveredProjection : null,
      };
    }),

  setHoveredProjection: (hoveredProjection) => set({ hoveredProjection }),

  setPopupHovered: (isPopupHovered) => set({ isPopupHovered }),

  setSelectedMemory: (selectedMemoryId) =>
    set((state) => {
      if (selectedMemoryId && state.soundEnabled) {
        soundEngine.playChime(659.25);
      }
      return {
        selectedMemoryId,
        hoveredMemoryId: selectedMemoryId ? null : state.hoveredMemoryId,
      };
    }),

  navigateSelectedMemory: (direction) => {
    const { memories, selectedMemoryId } = get();
    if (!memories.length || !selectedMemoryId) return;
    const currentIndex = memories.findIndex((m) => m.id === selectedMemoryId);
    if (currentIndex === -1) return;
    const nextIndex =
      direction === 'next'
        ? (currentIndex + 1) % memories.length
        : (currentIndex - 1 + memories.length) % memories.length;
    set({ selectedMemoryId: memories[nextIndex].id });
  },

  toggleSound: () => {
    const next = soundEngine.toggle();
    set({ soundEnabled: next });
  },

  setMenuOpen: (menuOpen) => set({ menuOpen }),

  setPointer: (x, y) => set({ pointer: { x, y } }),

  setScrollOffset: (scrollOffset) => set({ scrollOffset }),

  setIsMobile: (isMobile) => set({ isMobile }),
}));
