import { create } from 'zustand';
import * as THREE from 'three';
import type { ActiveSection, MemoryItem, SceneState, ScreenProjection } from '../types/memory';
import { loadMemories } from '../utils/loadMemories';
import { motionState } from '../utils/motionState';
import { soundEngine } from '../utils/soundEngine';

interface UniverseStore {
  sceneState: SceneState;
  activeSection: ActiveSection;
  memories: MemoryItem[];
  viewedMemoryIds: string[];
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
  focusStar: (id: string) => void;
  toggleSound: () => void;
  setMenuOpen: (open: boolean) => void;
  setIsMobile: (mobile: boolean) => void;
}

export const useUniverseStore = create<UniverseStore>((set, get) => ({
  sceneState: 'welcome',
  activeSection: 'universe',
  memories: loadMemories(),
  viewedMemoryIds: [],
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
      const viewedMemoryIds =
        selectedMemoryId && !state.viewedMemoryIds.includes(selectedMemoryId)
          ? [...state.viewedMemoryIds, selectedMemoryId]
          : state.viewedMemoryIds;
      return {
        selectedMemoryId,
        viewedMemoryIds,
        hoveredMemoryId: selectedMemoryId ? null : state.hoveredMemoryId,
      };
    }),

  navigateSelectedMemory: (direction) => {
    const { memories, selectedMemoryId, viewedMemoryIds } = get();
    if (!memories.length || !selectedMemoryId) return;
    const currentIndex = memories.findIndex((m) => m.id === selectedMemoryId);
    if (currentIndex === -1) return;
    soundEngine.playSfx(direction === 'next' ? 'stepNext' : 'stepPrev');
    const nextIndex =
      direction === 'next'
        ? (currentIndex + 1) % memories.length
        : (currentIndex - 1 + memories.length) % memories.length;
    const nextId = memories[nextIndex].id;
    const nextViewed = viewedMemoryIds.includes(nextId)
      ? viewedMemoryIds
      : [...viewedMemoryIds, nextId];
    set({ selectedMemoryId: nextId, viewedMemoryIds: nextViewed });
  },

  focusStar: (id) => {
    const { memories, isMobile } = get();
    const mem = memories.find((m) => m.id === id);
    if (!mem) return;
    const dist = Math.max(4, (isMobile ? 9.4 : 8.2) - mem.position.z);
    const tanX = mem.position.x / dist;
    const tanY = (mem.position.y - 1.05) / dist;
    if (isMobile) {
      motionState.pointer.x = 0;
      motionState.pointer.y = 0;
    }
    motionState.focusTarget.active = true;
    motionState.focusTarget.x = THREE.MathUtils.clamp(tanX / 0.56, -1.2, 1.2);
    motionState.focusTarget.y = THREE.MathUtils.clamp((tanY - 0.16) / 0.22, -1, 1);
    motionState.focusTarget.lockUntil = performance.now() + 1400;
    soundEngine.playSfx('click');
    set({
      activeSection: 'universe',
      menuOpen: false,
      selectedMemoryId: null,
      hoveredMemoryId: id,
    });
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
