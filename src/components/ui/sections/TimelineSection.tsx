import { CalendarHeart, Sparkles } from 'lucide-react';
import { useUniverseStore } from '../../../store/useUniverseStore';

export function TimelineSection() {
  const memories = useUniverseStore((s) => s.memories);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);

  return (
    <div className="section-content section-content--narrow">
      <div className="section-eyebrow">
        <CalendarHeart size={14} />
        <span>Our Timeline &amp; Special Moments</span>
      </div>
      <h2 className="section-title">Хронология моментов</h2>
      {memories.length === 0 ? (
        <p className="section-empty">
          Хронология заполнится автоматически после добавления фотографий в{' '}
          <code>public/images/memories/</code>.
        </p>
      ) : (
        <div className="timeline-list">
          {memories.map((mem) => (
            <button
              key={mem.id}
              type="button"
              className="timeline-item"
              onClick={() => {
                setActiveSection('universe');
                setSelectedMemory(mem.id);
              }}
            >
              <Sparkles size={14} className="timeline-item__dot" />
              <div className="timeline-item__body">
                {mem.date && <span className="timeline-item__date">{mem.date}</span>}
                <strong>{mem.title}</strong>
                <p>{mem.description}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
