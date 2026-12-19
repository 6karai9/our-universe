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
  userMuted: boolean;
  menuOpen: boolean;
  isMobile: boolean;

  enterUniverse: () => void;
  setSceneState: (state: SceneState) => void;
  setActiveSection: (section: ActiveSection) => void;
  setHoveredMemory: (
    id: string | null,
    projection?: ScreenProjection | null,
    manualClose?: boolean,
  ) => void;
  setHoveredProjection: (projection: ScreenProjection | null) => void;
  setPopupHovered: (hovered: boolean) => void;
  setSelectedMemory: (id: string | null) => void;
  navigateSelectedMemory: (direction: 'prev' | 'next') => void;
  toggleSound: () => void;
  setMenuOpen: (open: boolean) => void;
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
  userMuted: false,
  menuOpen: false,
  isMobile: false,

  enterUniverse: () => {
    const { sceneState, userMuted } = get();
    if (sceneState !== 'welcome') return;

    let soundEnabled = get().soundEnabled;
    if (!userMuted) {
      soundEngine.start();
      soundEngine.playSfx('enter');
      soundEnabled = true;
    }

    set({ sceneState: 'transitioning', soundEnabled });
  },

  setSceneState: (sceneState) => set({ sceneState }),

  setActiveSection: (activeSection) =>
    set((state) => {
      if (activeSection !== state.activeSection) {
        if (state.activeSection === 'universe' && activeSection !== 'universe') {
          soundEngine.playSfx('open');
        } else if (state.activeSection !== 'universe' && activeSection === 'universe') {
          soundEngine.playSfx('close');
        } else {
          soundEngine.playSfx('click');
        }
      }
      return { activeSection, menuOpen: false };
    }),

  setHoveredMemory: (hoveredMemoryId, projection = null, manualClose = false) =>
    set((state) => {
      if (hoveredMemoryId && hoveredMemoryId !== state.hoveredMemoryId) {
        soundEngine.playSfx('hover');
      } else if (manualClose && state.hoveredMemoryId) {
        soundEngine.playSfx('close');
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
      if (selectedMemoryId && selectedMemoryId !== state.selectedMemoryId) {
        soundEngine.playSfx('open');
      } else if (!selectedMemoryId && state.selectedMemoryId) {
        soundEngine.playSfx('close');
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
    soundEngine.playSfx(direction === 'next' ? 'stepNext' : 'stepPrev');
    const nextIndex =
      direction === 'next'
        ? (currentIndex + 1) % memories.length
        : (currentIndex - 1 + memories.length) % memories.length;
    set({ selectedMemoryId: memories[nextIndex].id });
  },

  toggleSound: () => {
    const next = soundEngine.toggle();
    set({ soundEnabled: next, userMuted: !next });
  },

  setMenuOpen: (menuOpen) =>
    set((state) => {
      if (menuOpen !== state.menuOpen) {
        soundEngine.playSfx('click');
      }
      return { menuOpen };
    }),

  setIsMobile: (isMobile) => set({ isMobile }),
}));
