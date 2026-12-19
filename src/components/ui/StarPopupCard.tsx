import { Heart, X } from 'lucide-react';
import { useUniverseStore } from '../../store/useUniverseStore';

export function StarPopupCard() {
  const sceneState = useUniverseStore((s) => s.sceneState);
  const memories = useUniverseStore((s) => s.memories);
  const hoveredMemoryId = useUniverseStore((s) => s.hoveredMemoryId);
  const hoveredProjection = useUniverseStore((s) => s.hoveredProjection);
  const selectedMemoryId = useUniverseStore((s) => s.selectedMemoryId);
  const setHoveredMemory = useUniverseStore((s) => s.setHoveredMemory);
  const setPopupHovered = useUniverseStore((s) => s.setPopupHovered);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);

  if (sceneState !== 'universe' || !hoveredMemoryId || selectedMemoryId || !hoveredProjection?.visible) {
    return null;
  }

  const memory = memories.find((m) => m.id === hoveredMemoryId);
  if (!memory) return null;

  const cardWidth = 228;
  const cardHeight = 256;
  const padding = 20;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;

  // Prefer placing card to the right/slightly below the star; flip if near screen edges
  let left = hoveredProjection.x + 28;
  if (left + cardWidth + padding > vw) {
    left = hoveredProjection.x - cardWidth - 28;
  }
  left = Math.max(padding, Math.min(vw - cardWidth - padding, left));

  let top = hoveredProjection.y - 36;
  if (top + cardHeight + padding > vh) {
    top = vh - cardHeight - padding;
  }
  top = Math.max(padding + 52, top);

  return (
    <div
      className="star-popup"
      style={{
        transform: `translate3d(${left}px, ${top}px, 0)`,
      }}
      onMouseEnter={() => setPopupHovered(true)}
      onMouseLeave={() => {
        setPopupHovered(false);
        setHoveredMemory(null);
      }}
      onClick={() => setSelectedMemory(memory.id)}
      role="dialog"
      aria-label={memory.title}
    >
      <div className="star-popup__frame">
        <img
          src={memory.image}
          alt={memory.title}
          className="star-popup__image"
          loading="eager"
        />
        <div className="star-popup__scrim" />

        <button
          type="button"
          className="star-popup__close"
          onClick={(e) => {
            e.stopPropagation();
            setPopupHovered(false);
            setHoveredMemory(null);
          }}
          aria-label="Закрыть предпросмотр"
        >
          <X size={13} strokeWidth={1.8} />
        </button>

        <div className="star-popup__meta">
          {memory.date && <span className="star-popup__date">{memory.date}</span>}
          <h4 className="star-popup__title">{memory.title}</h4>
        </div>

        <span className="star-popup__heart" aria-hidden="true">
          <Heart size={15} fill="#FFF5F8" color="#FFF5F8" />
        </span>
      </div>
    </div>
  );
}
