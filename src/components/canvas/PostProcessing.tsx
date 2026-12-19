import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing';
import { useUniverseStore } from '../../store/useUniverseStore';

export function PostProcessing() {
  const sceneState = useUniverseStore((s) => s.sceneState);
  const isMobile = useUniverseStore((s) => s.isMobile);

  return (
    <EffectComposer multisampling={isMobile ? 0 : 2}>
      <Bloom
        intensity={sceneState === 'welcome' ? 0.45 : 0.38}
        luminanceThreshold={0.76}
        luminanceSmoothing={0.65}
        mipmapBlur
      />
      <Vignette eskil={false} offset={0.2} darkness={0.34} />
    </EffectComposer>
  );
}
