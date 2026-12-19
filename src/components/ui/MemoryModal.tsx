import { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';
import { loadMemoryBitmap } from '../../utils/photoVault';
import { ProtectedPhoto } from './ProtectedPhoto';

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
      void loadMemoryBitmap(memories[(idx - 1 + memories.length) % memories.length]).catch(() => {});
      void loadMemoryBitmap(memories[(idx + 1) % memories.length]).catch(() => {});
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
      aria-label={`Фото ${currentIdx + 1} из ${memories.length}`}
    >
      <div className="memory-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="memory-modal__close"
          onClick={() => setSelectedMemory(null)}
          aria-label="Закрыть фото"
        >
          <X size={20} strokeWidth={1.6} />
        </button>

        <div className="memory-modal__media">
          <ProtectedPhoto
            key={memory.id}
            memory={memory}
            fit="contain"
            className="memory-modal__img"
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
              <span className="memory-modal__counter">
                {currentIdx + 1} / {memories.length}
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
