import { Image } from 'lucide-react';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { ProtectedPhoto } from '../ProtectedPhoto';

export function MemoriesSection() {
  const memories = useUniverseStore((s) => s.memories);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);

  return (
    <div className="section-content">
      <div className="section-eyebrow">
        <Image size={14} />
        <span>Memories</span>
      </div>
      <h2 className="section-title">Наши звёздные воспоминания</h2>
      {memories.length === 0 ? (
        <p className="section-empty">
          Добавьте фотографии в папку <code>public/images/memories/</code>, чтобы на небе появились
          интерактивные звёзды.
        </p>
      ) : (
        <div className="memories-grid">
          {memories.map((mem, idx) => (
            <button
              key={mem.id}
              type="button"
              className="memories-grid__card"
              aria-label={`Фото ${idx + 1}`}
              onClick={() => {
                setActiveSection('universe');
                setSelectedMemory(mem.id);
              }}
            >
              <ProtectedPhoto memory={mem} fit="cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
