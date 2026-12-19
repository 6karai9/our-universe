import { CalendarHeart, Heart, Home, Image, Sparkles, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';

export function SectionDrawer() {
  const activeSection = useUniverseStore((s) => s.activeSection);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);
  const memories = useUniverseStore((s) => s.memories);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);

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

        {activeSection === 'memories' && (
          <div className="section-content">
            <div className="section-eyebrow">
              <Image size={14} />
              <span>Memories</span>
            </div>
            <h2 className="section-title">Наши звёздные воспоминания</h2>
            {memories.length === 0 ? (
              <p className="section-empty">
                Добавьте фотографии в папку <code>public/images/memories/</code>, чтобы на небе
                появились интерактивные звёзды.
              </p>
            ) : (
              <div className="memories-grid">
                {memories.map((mem) => (
                  <button
                    key={mem.id}
                    type="button"
                    className="memories-grid__card"
                    onClick={() => {
                      setActiveSection('universe');
                      setSelectedMemory(mem.id);
                    }}
                  >
                    <img src={mem.image} alt={mem.title} loading="lazy" />
                    <div className="memories-grid__info">
                      {mem.date && <span>{mem.date}</span>}
                      <strong>{mem.title}</strong>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {activeSection === 'letter' && (
          <div className="section-content section-content--narrow">
            <div className="section-eyebrow">
              <Heart size={14} />
              <span>Love Letter</span>
            </div>
            <h2 className="section-title">Письмо сквозь время</h2>
            <div className="letter-paper">
              <p>
                Среди миллиардов звёзд на небе есть созвездие, которое принадлежит только нам.
                Каждый момент, каждая улыбка и каждый закат у океана становятся новой звездой в
                нашей маленькой вселенной.
              </p>
              <p>
                Наведи на любую сияющую звезду на небе — и она напомнит, с чего всё начиналось и
                как красиво продолжается наша история.
              </p>
              <span className="letter-signature">С любовью, навсегда ❤️</span>
            </div>
          </div>
        )}

        {activeSection === 'timeline' && (
          <div className="section-content section-content--narrow">
            <div className="section-eyebrow">
              <CalendarHeart size={14} />
              <span>Our Timeline & Special Moments</span>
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
        )}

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
