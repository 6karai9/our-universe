import { useEffect, useRef, type Ref } from 'react';
import { useFrame } from '@react-three/fiber';
import { EffectComposer, Bloom, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import {
  EdgeDetectionMode,
  SMAAPreset,
  ToneMappingMode,
  type BloomEffect,
  type EffectComposer as EffectComposerImpl,
} from 'postprocessing';
import * as THREE from 'three';
import { useUniverseStore } from '../../store/useUniverseStore';
import { motionState } from '../../utils/motionState';

export function PostProcessing() {
  const composerRef = useRef<EffectComposerImpl>(null);
  const bloomRef = useRef<BloomEffect>(null);
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  useEffect(() => {
    const composer = composerRef.current;
    if (!composer) return;
    for (const pass of composer.passes) {
      if (pass.fullscreenMaterial) {
        pass.fullscreenMaterial.dithering = true;
        pass.fullscreenMaterial.needsUpdate = true;
      }
    }
  }, [sceneState, isMobile]);

  useFrame((_, delta) => {
    if (document.hidden || !bloomRef.current) return;
    const dt = Math.min(delta, 0.1);
    const base = sceneState === 'welcome' ? 0.42 : 0.38;
    const target = base + motionState.transitionFlash * 0.75;
    bloomRef.current.intensity = THREE.MathUtils.damp(bloomRef.current.intensity, target, 8.0, dt);
  });

  return (
    <EffectComposer
      ref={composerRef}
      multisampling={0}
      frameBufferType={THREE.HalfFloatType}
      stencilBuffer={false}
    >
      <Bloom
        ref={bloomRef as unknown as Ref<typeof BloomEffect>}
        intensity={0.42}
        luminanceThreshold={0.98}
        luminanceSmoothing={0.26}
        mipmapBlur
        radius={0.72}
      />
      <Vignette eskil={false} offset={0.22} darkness={0.3} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA
        preset={isMobile ? SMAAPreset.MEDIUM : SMAAPreset.HIGH}
        edgeDetectionMode={EdgeDetectionMode.LUMA}
      />
    </EffectComposer>
  );
}
