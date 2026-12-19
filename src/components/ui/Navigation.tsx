import {
  ChevronDown,
  Heart,
  Home,
  Image,
  Menu,
  Mouse,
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
  { id: 'timeline', label: 'Special Moments', Icon: Sparkles },
];

export function Navigation() {
  const sceneState = useUniverseStore((s) => s.sceneState);
  const activeSection = useUniverseStore((s) => s.activeSection);
  const soundEnabled = useUniverseStore((s) => s.soundEnabled);
  const menuOpen = useUniverseStore((s) => s.menuOpen);
  const memories = useUniverseStore((s) => s.memories);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);
  const toggleSound = useUniverseStore((s) => s.toggleSound);
  const setMenuOpen = useUniverseStore((s) => s.setMenuOpen);

  if (sceneState !== 'universe') return null;

  return (
    <>
      {/* Top bar: brand & audio / menu controls */}
      <header className="top-bar">
        <button
          type="button"
          className="brand-title"
          onClick={() => setActiveSection('universe')}
        >
          OUR UNIVERSE
        </button>

        <div className="top-controls">
          <button
            type="button"
            className={`icon-btn ${soundEnabled ? 'icon-btn--active' : ''}`}
            onClick={toggleSound}
            aria-label={soundEnabled ? 'Выключить звук' : 'Включить звук'}
            title={soundEnabled ? 'Выключить звук' : 'Включить эмбиент-звук'}
          >
            {soundEnabled ? <Volume2 size={18} strokeWidth={1.5} /> : <VolumeX size={18} strokeWidth={1.5} />}
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Меню разделов"
          >
            {menuOpen ? <X size={18} strokeWidth={1.5} /> : <Menu size={18} strokeWidth={1.5} />}
          </button>
        </div>
      </header>

      {/* Compact menu dropdown */}
      {menuOpen && (
        <nav className="compact-menu" aria-label="Разделы сайта">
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
            Звёзд с фото: <strong>{memories.length}</strong>
          </div>
        </nav>
      )}

      {/* Left vertical floating icon dock matching reference */}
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
            <Icon size={17} strokeWidth={1.5} />
          </button>
        ))}
      </aside>

      {/* Bottom subtle scroll/parallax hint */}
      {activeSection === 'universe' && (
        <div className="bottom-hint" aria-hidden="true">
          <Mouse size={16} strokeWidth={1.4} />
          <ChevronDown size={13} strokeWidth={1.5} className="bottom-hint__chevron" />
        </div>
      )}
    </>
  );
}
