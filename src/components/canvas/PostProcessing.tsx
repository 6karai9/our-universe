import { useEffect, useRef } from 'react';
import { EffectComposer, Bloom, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import {
  EdgeDetectionMode,
  SMAAPreset,
  ToneMappingMode,
  type EffectComposer as EffectComposerImpl,
} from 'postprocessing';
import * as THREE from 'three';
import { useUniverseStore } from '../../store/useUniverseStore';

export function PostProcessing() {
  const composerRef = useRef<EffectComposerImpl>(null);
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
  });

  return (
    <EffectComposer
      ref={composerRef}
      multisampling={isMobile ? 4 : 8}
      frameBufferType={THREE.HalfFloatType}
      stencilBuffer={false}
    >
      <Bloom
        intensity={sceneState === 'welcome' ? 0.36 : 0.32}
        luminanceThreshold={0.85}
        luminanceSmoothing={0.35}
        mipmapBlur
        radius={0.68}
      />
      <Vignette eskil={false} offset={0.22} darkness={0.3} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA
        preset={isMobile ? SMAAPreset.HIGH : SMAAPreset.ULTRA}
        edgeDetectionMode={EdgeDetectionMode.COLOR}
      />
    </EffectComposer>
  );
}
