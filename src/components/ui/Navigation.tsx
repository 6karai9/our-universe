import { useEffect, useRef, useState } from 'react';
import {
  Heart,
  Home,
  Image,
  Menu,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';
import type { ActiveSection } from '../../types/memory';

const NAV_ITEMS: { id: ActiveSection; label: string; Icon: typeof Home }[] = [
  { id: 'universe', label: 'Our Universe', Icon: Home },
  { id: 'letter', label: 'Love Letter', Icon: Heart },
  { id: 'memories', label: 'Memories', Icon: Image },
];

export function Navigation() {
  const sceneState = useUniverseStore((s) => s.sceneState);
  const activeSection = useUniverseStore((s) => s.activeSection);
  const soundEnabled = useUniverseStore((s) => s.soundEnabled);
  const menuOpen = useUniverseStore((s) => s.menuOpen);
  const memories = useUniverseStore((s) => s.memories);
  const viewedMemoryIds = useUniverseStore((s) => s.viewedMemoryIds);
  const isMobile = useUniverseStore((s) => s.isMobile);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);
  const toggleSound = useUniverseStore((s) => s.toggleSound);
  const setMenuOpen = useUniverseStore((s) => s.setMenuOpen);

  const menuRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const [onboardingActive, setOnboardingActive] = useState(true);

  useEffect(() => {
    if (sceneState !== 'universe') {
      setOnboardingActive(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setOnboardingActive(false);
    }, 6500);
    return () => window.clearTimeout(timer);
  }, [sceneState]);

  useEffect(() => {
    if (!menuOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (menuRef.current?.contains(target) || menuBtnRef.current?.contains(target)) {
        return;
      }
      setMenuOpen(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [menuOpen, setMenuOpen]);

  if (sceneState !== 'universe') return null;

  const allViewed = memories.length > 0 && viewedMemoryIds.length >= memories.length;
  const showOnboarding = onboardingActive && viewedMemoryIds.length === 0;

  return (
    <>
      <header className="top-bar">
        <div className="top-controls">
          <button
            type="button"
            className={`icon-btn ${soundEnabled ? 'icon-btn--active' : ''}`}
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'}
            title={soundEnabled ? 'Выключить звук' : 'Включить музыку и звук'}
          >
            {soundEnabled ? <Volume2 size={20} strokeWidth={1.5} /> : <VolumeX size={20} strokeWidth={1.5} />}
          </button>

          <button
            ref={menuBtnRef}
            type="button"
            className="icon-btn"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Меню разделов"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={20} strokeWidth={1.5} /> : <Menu size={20} strokeWidth={1.5} />}
          </button>
        </div>
      </header>

      {menuOpen && (
        <nav ref={menuRef} className="compact-menu" aria-label="Разделы сайта">
          <div className="compact-menu__brand">OUR UNIVERSE</div>
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`compact-menu__item ${activeSection === id ? 'compact-menu__item--active' : ''}`}
              onClick={() => setActiveSection(id)}
            >
              <Icon size={15} strokeWidth={1.5} />
              <span>{label}</span>
            </button>
          ))}
          <div className="compact-menu__hint">
            Открыто звёзд: <strong>{viewedMemoryIds.length}</strong> / {memories.length}
          </div>
        </nav>
      )}

      <aside className="side-dock" aria-label="Навигация">
        <span className="side-dock__line" />
        {NAV_ITEMS.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`side-dock__btn ${activeSection === id ? 'side-dock__btn--active' : ''}`}
            onClick={() => setActiveSection(id)}
            title={label}
            aria-label={label}
          >
            <Icon size={18} strokeWidth={1.5} />
          </button>
        ))}
      </aside>

      {activeSection === 'universe' && memories.length > 0 && (
        <div
          className={`bottom-status-pill ${allViewed ? 'bottom-status-pill--complete' : ''}`}
          aria-live="polite"
        >
          <Sparkles size={13} strokeWidth={1.6} />
          <span>
            {showOnboarding
              ? isMobile
                ? 'Коснитесь сияющей звезды'
                : 'Наведите на сияющую звезду'
              : allViewed
                ? 'Все созвездия открыты'
                : `Открыто ${viewedMemoryIds.length} из ${memories.length}`}
          </span>
        </div>
      )}
    </>
  );
}
