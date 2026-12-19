export interface StarLightSlot {
  x: number;
  y: number;
  z: number;
  r: number;
  g: number;
  b: number;
  intensity: number;
}

const STAR_LIGHT_SLOTS = 12;

/**
 * Mutable high-frequency input & frame state updated on pointer/wheel/useFrame.
 * Read directly inside R3F `useFrame` loops so 60-120 FPS motion
 * never triggers React or Zustand selector re-renders.
 */
export const motionState = {
  pointer: { x: 0, y: 0 },
  scrollOffset: 0,
  transitionFlash: 0,
  universeReveal: 0,
  focusTarget: { active: false, x: 0, y: 0, lockUntil: 0 },
  starLights: Array.from({ length: STAR_LIGHT_SLOTS }, (): StarLightSlot => ({
    x: 0,
    y: 10,
    z: -10,
    r: 1,
    g: 0.95,
    b: 0.9,
    intensity: 0,
  })),
};
