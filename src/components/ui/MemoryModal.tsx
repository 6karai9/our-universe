import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';
import { loadMemoryBitmap, loadMemoryMeta } from '../../utils/photoVault';
import { ProtectedPhoto } from './ProtectedPhoto';
import type { MemoryMeta } from '../../types/memory';

export function MemoryModal() {
  const memories = useUniverseStore((s) => s.memories);
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);
  const navigateSelectedMemory = useUniverseStore((s) => s.navigateSelectedMemory);

  const [closing, setClosing] = useState(false);
  const [meta, setMeta] = useState<MemoryMeta | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const swipeRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });

  const memory = memories.find((m) => m.id === selectedMemoryId);

  const requestClose = useCallback(() => {
    if (closing) return;
    setClosing(true);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setSelectedMemory(null);
    }, 180);
  }, [closing, setSelectedMemory]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setClosing(false);
  }, [selectedMemoryId]);

  useEffect(() => {
    if (!memory) {
      setMeta(null);
      return;
    }
    let cancelled = false;
    setMeta(null);
    void loadMemoryMeta(memory).then((loaded) => {
      if (!cancelled) setMeta(loaded);
    });

    if (memories.length > 1) {
      const idx = memories.findIndex((m) => m.id === memory.id);
      void loadMemoryBitmap(memories[(idx - 1 + memories.length) % memories.length]).catch(() => {});
      void loadMemoryBitmap(memories[(idx + 1) % memories.length]).catch(() => {});
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
      if (e.key === 'ArrowRight') navigateSelectedMemory('next');
      if (e.key === 'ArrowLeft') navigateSelectedMemory('prev');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [memory, memories, requestClose, navigateSelectedMemory]);

  if (!memory) return null;

  const currentIdx = memories.findIndex((m) => m.id === memory.id);
  const hasStory = Boolean(meta?.title || meta?.date || meta?.description);

  return (
    <div
      className={`memory-modal-backdrop ${closing ? 'memory-modal-backdrop--closing' : ''}`}
      onClick={requestClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Фото ${currentIdx + 1} из ${memories.length}`}
    >
      <div
        className={`memory-modal ${closing ? 'memory-modal--closing' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="memory-modal__close"
          onClick={requestClose}
          aria-label="Закрыть фото"
        >
          <X size={20} strokeWidth={1.6} />
        </button>

        <div
          className="memory-modal__media"
          onPointerDown={(e) => {
            swipeRef.current = { x: e.clientX, y: e.clientY, active: true };
          }}
          onPointerUp={(e) => {
            if (!swipeRef.current.active) return;
            swipeRef.current.active = false;
            const dx = e.clientX - swipeRef.current.x;
            const dy = e.clientY - swipeRef.current.y;
            if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.3 && memories.length > 1) {
              navigateSelectedMemory(dx < 0 ? 'next' : 'prev');
            } else if (dy > 72 && dy > Math.abs(dx) * 1.4) {
              requestClose();
            }
          }}
          onPointerCancel={() => {
            swipeRef.current.active = false;
          }}
        >
          <ProtectedPhoto
            memory={memory}
            fit="contain"
            compactModal={hasStory}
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

        {hasStory && (
          <div className="memory-modal__story">
            {(meta?.date || meta?.title) && (
              <div className="memory-modal__story-head">
                {meta?.title && <h3 className="memory-modal__story-title">{meta.title}</h3>}
                {meta?.date && <span className="memory-modal__story-date">{meta.date}</span>}
              </div>
            )}
            {meta?.description && (
              <p className="memory-modal__story-desc">{meta.description}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
