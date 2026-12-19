import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { useUniverseStore } from '../../store/useUniverseStore';

export function PostProcessing() {
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  return (
    <EffectComposer multisampling={isMobile ? 0 : 2}>
      <Bloom
        intensity={sceneState === 'welcome' ? 0.85 : 0.72}
        luminanceThreshold={0.42}
        luminanceSmoothing={0.85}
        mipmapBlur
      />
      <Vignette eskil={false} offset={0.18} darkness={0.42} />
    </EffectComposer>
  );
}
