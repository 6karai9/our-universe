import { useEffect } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Heart, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';

export function MemoryModal() {
  const memories = useUniverseStore((s) => s.memories);
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);
  const navigateSelectedMemory = useUniverseStore((s) => s.navigateSelectedMemory);

  const memory = memories.find((m) => m.id === selectedMemoryId);

  useEffect(() => {
    if (!memory) return;
    if (memories.length > 1) {
      const idx = memories.findIndex((m) => m.id === memory.id);
      const prevImg = new window.Image();
      prevImg.src = memories[(idx - 1 + memories.length) % memories.length].image;
      const nextImg = new window.Image();
      nextImg.src = memories[(idx + 1) % memories.length].image;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedMemory(null);
      if (e.key === 'ArrowRight') navigateSelectedMemory('next');
      if (e.key === 'ArrowLeft') navigateSelectedMemory('prev');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [memory, memories, setSelectedMemory, navigateSelectedMemory]);

  if (!memory) return null;

  const currentIdx = memories.findIndex((m) => m.id === memory.id);

  return (
    <div
      className="memory-modal-backdrop"
      onClick={() => setSelectedMemory(null)}
      role="dialog"
      aria-modal="true"
      aria-label={memory.title}
    >
      <div className="memory-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="memory-modal__close"
          onClick={() => setSelectedMemory(null)}
          aria-label="Закрыть воспоминание"
        >
          <X size={20} strokeWidth={1.6} />
        </button>

        <div className="memory-modal__media">
          <img
            src={memory.image}
            alt={memory.title}
            className="memory-modal__img"
            decoding="sync"
            draggable={false}
          />
          {memories.length > 1 && (
            <>
              <button
                type="button"
                className="memory-modal__nav memory-modal__nav--prev"
                onClick={() => navigateSelectedMemory('prev')}
                aria-label="Предыдущее фото"
              >
                <ChevronLeft size={22} strokeWidth={1.6} />
              </button>
              <button
                type="button"
                className="memory-modal__nav memory-modal__nav--next"
                onClick={() => navigateSelectedMemory('next')}
                aria-label="Следующее фото"
              >
                <ChevronRight size={22} strokeWidth={1.6} />
              </button>
            </>
          )}
        </div>

        <div className="memory-modal__body">
          <div className="memory-modal__header">
            {memory.date && (
              <span className="memory-modal__date">
                <Calendar size={13} strokeWidth={1.6} />
                {memory.date}
              </span>
            )}
            <span className="memory-modal__counter">
              {currentIdx + 1} / {memories.length}
            </span>
          </div>

          <h2 className="memory-modal__title">{memory.title}</h2>
          <p className="memory-modal__desc">{memory.description}</p>

          <div className="memory-modal__footer">
            <Heart size={14} fill="#F1B6D0" color="#F1B6D0" />
            <span>Our Universe</span>
          </div>
        </div>
      </div>
    </div>
  );
}
