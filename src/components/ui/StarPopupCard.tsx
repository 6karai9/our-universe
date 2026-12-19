import { useEffect, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';
import { hasCachedBitmap, loadMemoryMeta, preloadMemories } from '../../utils/photoVault';
import { ProtectedPhoto } from './ProtectedPhoto';
import type { MemoryItem, MemoryMeta } from '../../types/memory';

export function StarPopupCard() {
  const sceneState = useUniverseStore((s) => s.sceneState);
  const memories = useUniverseStore((s) => s.memories);
  const hoveredMemoryId = useUniverseStore((s) => s.hoveredMemoryId);
  const hoveredProjection = useUniverseStore((s) => s.hoveredProjection);
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const setHoveredMemory = useUniverseStore((s) => s.setHoveredMemory);
  const setPopupHovered = useUniverseStore((s) => s.setPopupHovered);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);

  const [displayedMemory, setDisplayedMemory] = useState<MemoryItem | null>(null);
  const [meta, setMeta] = useState<MemoryMeta | null>(null);
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [imgReady, setImgReady] = useState(false);

  // Preload & decrypt star photos into in-memory bitmaps once in universe
  useEffect(() => {
    if (sceneState !== 'universe') return;
    preloadMemories(memories);
  }, [sceneState, memories]);

  useEffect(() => {
    if (!displayedMemory) {
      setMeta(null);
      return;
    }
    let cancelled = false;
    setMeta(null);
    void loadMemoryMeta(displayedMemory).then((loaded) => {
      if (!cancelled) setMeta(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, [displayedMemory]);

  const activeMemory = hoveredMemoryId ? memories.find((m) => m.id === hoveredMemoryId) ?? null : null;
  const isOpen = Boolean(
    sceneState === 'universe' && activeMemory && !selectedMemoryId && hoveredProjection?.visible,
  );

  useEffect(() => {
    if (!activeMemory || !hoveredProjection?.visible) return;

    const cardSize = 236;
    const padding = 20;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

    let left = hoveredProjection.x + 26;
    if (left + cardSize + padding > vw) {
      left = hoveredProjection.x - cardSize - 26;
    }
    left = Math.round(Math.max(padding, Math.min(vw - cardSize - padding, left)));

    let top = hoveredProjection.y - 18;
    if (top + cardSize + padding > vh) {
      top = vh - cardSize - padding;
    }
    top = Math.round(Math.max(padding + 44, top));

    setCoords({ left, top });

    if (displayedMemory?.id !== activeMemory.id) {
      setImgReady(hasCachedBitmap(activeMemory.id));
      setDisplayedMemory(activeMemory);
    }
  }, [activeMemory, hoveredProjection, displayedMemory?.id]);

  if (sceneState !== 'universe' || !displayedMemory) {
    return null;
  }

  const hasCaption = Boolean(meta?.title || meta?.date);

  return (
    <div
      className={`star-popup ${isOpen ? 'star-popup--open' : ''}`}
      style={{
        transform: `translate3d(${coords.left}px, ${coords.top}px, 0)`,
      }}
      onMouseEnter={() => {
        if (isOpen) setPopupHovered(true);
      }}
      onMouseLeave={() => {
        setPopupHovered(false);
        setHoveredMemory(null);
      }}
      onClick={() => {
        if (isOpen) setSelectedMemory(displayedMemory.id);
      }}
      role="dialog"
      aria-hidden={!isOpen}
      aria-label="Предпросмотр фото"
    >
      <div className="star-popup__frame">
        <ProtectedPhoto
          key={displayedMemory.id}
          memory={displayedMemory}
          fit="cover"
          className={`star-popup__image ${imgReady ? 'star-popup__image--ready' : ''}`}
          onReady={() => setImgReady(true)}
        />
        <div className="star-popup__scrim" />

        <button
          type="button"
          className="star-popup__close"
          tabIndex={isOpen ? 0 : -1}
          onClick={(e) => {
            e.stopPropagation();
            setPopupHovered(false);
            setHoveredMemory(null, null, true);
          }}
          aria-label="Закрыть предпросмотр"
        >
          <X size={13} strokeWidth={2} />
        </button>

        {hasCaption && (
          <div className="star-popup__caption">
            {meta?.date && <span className="star-popup__date">{meta.date}</span>}
            {meta?.title && <p className="star-popup__title">{meta.title}</p>}
          </div>
        )}

        <span className="star-popup__heart" aria-hidden="true">
          <Heart size={16} fill="#FFF5F8" color="#FFF5F8" />
        </span>
      </div>
    </div>
  );
}
