import { ArrowDown } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';

export function WelcomeOverlay() {
  const sceneState = useUniverseStore((s) => s.sceneState);
  const enterUniverse = useUniverseStore((s) => s.enterUniverse);

  if (sceneState === 'universe') return null;

  const fading = sceneState === 'transitioning';

  return (
    <div
      className={`welcome-overlay ${fading ? 'welcome-overlay--fading' : ''}`}
      onClick={enterUniverse}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          enterUniverse();
        }
      }}
      aria-label="Нажмите, чтобы войти в Our Universe"
    >
      <div className="welcome-brand">OUR UNIVERSE</div>

      <div className="welcome-cta">
        <span className="welcome-line" />
        <p className="welcome-text">Нажмите, чтобы войти</p>
        <ArrowDown className="welcome-arrow" size={18} strokeWidth={1.3} />
      </div>
    </div>
  );
}
