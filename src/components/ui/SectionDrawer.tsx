import { useCallback, useEffect, useRef, useState } from 'react';
import { Home, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';
import { MemoriesSection } from './sections/MemoriesSection';
import { LetterSection } from './sections/LetterSection';

export function SectionDrawer() {
  const activeSection = useUniverseStore((s) => s.activeSection);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);
  const [closing, setClosing] = useState(false);
  const closeTimerRef = useRef<number | null>(null);

  const requestClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setActiveSection('universe');
    }, 180);
  }, [closing, setActiveSection]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setClosing(false);
    if (activeSection === 'universe') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeSection, requestClose]);

  if (activeSection === 'universe') return null;

  return (
    <div
      className={`section-backdrop ${closing ? 'section-backdrop--closing' : ''}`}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`section-panel ${closing ? 'section-panel--closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="section-panel__close"
          onClick={requestClose}
          aria-label="Вернуться во вселенную"
        >
          <X size={18} strokeWidth={1.6} />
        </button>

        <div className="section-panel__scroll">
          {activeSection === 'memories' && <MemoriesSection />}
          {activeSection === 'letter' && <LetterSection />}

          <div className="section-footer">
            <button
              type="button"
              className="section-back-btn"
              onClick={requestClose}
            >
              <Home size={14} />
              <span>Вернуться к небу</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SectionDrawer;
