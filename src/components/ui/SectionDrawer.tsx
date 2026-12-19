import { Home, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';
import { MemoriesSection } from './sections/MemoriesSection';
import { LetterSection } from './sections/LetterSection';
import { TimelineSection } from './sections/TimelineSection';

export function SectionDrawer() {
  const activeSection = useUniverseStore((s) => s.activeSection);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);

  if (activeSection === 'universe') return null;

  return (
    <div
      className="section-backdrop"
      onClick={() => setActiveSection('universe')}
      role="dialog"
      aria-modal="true"
    >
      <div className="section-panel" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="section-panel__close"
          onClick={() => setActiveSection('universe')}
          aria-label="Вернуться во вселенную"
        >
          <X size={18} strokeWidth={1.6} />
        </button>

        {activeSection === 'memories' && <MemoriesSection />}
        {activeSection === 'letter' && <LetterSection />}
        {activeSection === 'timeline' && <TimelineSection />}

        <div className="section-footer">
          <button
            type="button"
            className="section-back-btn"
            onClick={() => setActiveSection('universe')}
          >
            <Home size={14} />
            <span>Вернуться к небу</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default SectionDrawer;
