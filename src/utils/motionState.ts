/**
 * Mutable high-frequency input state updated on pointermove / wheel events.
 * Read directly inside R3F `useFrame` loops so 60 FPS cursor parallax and scroll
 * never trigger React or Zustand selector re-renders.
 */
export const motionState = {
  pointer: { x: 0, y: 0 },
  scrollOffset: 0,
};
