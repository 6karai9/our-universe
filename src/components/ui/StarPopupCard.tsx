import { useEffect, useState } from 'react';
import { Heart, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';
import type { MemoryItem } from '../../types/memory';

const preloadedUrls = new Set<string>();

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
  const [coords, setCoords] = useState<{ left: number; top: number }>({ left: 0, top: 0 });
  const [imgReady, setImgReady] = useState(false);

  // Preload & decode all star photos once in universe so hover reveal is instant and silky
  useEffect(() => {
    if (sceneState !== 'universe') return;
    memories.forEach((m) => {
      if (preloadedUrls.has(m.image)) return;
      const img = new window.Image();
      img.src = m.image;
      const markReady = () => {
        preloadedUrls.add(m.image);
      };
      if (typeof img.decode === 'function') {
        img.decode().then(markReady).catch(markReady);
      } else {
        img.onload = markReady;
      }
    });
  }, [sceneState, memories]);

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
      setImgReady(preloadedUrls.has(activeMemory.image));
      setDisplayedMemory(activeMemory);
    }
  }, [activeMemory, hoveredProjection, displayedMemory?.id]);

  if (sceneState !== 'universe' || !displayedMemory) {
    return null;
  }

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
        <img
          key={displayedMemory.id}
          src={displayedMemory.image}
          alt=""
          className={`star-popup__image ${imgReady ? 'star-popup__image--ready' : ''}`}
          loading="eager"
          decoding="async"
          draggable={false}
          onLoad={() => {
            preloadedUrls.add(displayedMemory.image);
            setImgReady(true);
          }}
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

        <span className="star-popup__heart" aria-hidden="true">
          <Heart size={16} fill="#FFF5F8" color="#FFF5F8" />
        </span>
      </div>
    </div>
  );
}
