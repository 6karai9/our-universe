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
      <div className="welcome-cta">
        <span className="welcome-line" />
        <p className="welcome-text">Нажмите, чтобы войти</p>
        <svg
          className="welcome-arrow"
          width="16"
          height="24"
          viewBox="0 0 16 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M8 1v20M2.5 15.5L8 21l5.5-5.5"
            stroke="currentColor"
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}
