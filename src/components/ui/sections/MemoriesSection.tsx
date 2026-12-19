import { useEffect, useState } from 'react';
import { Image, Sparkles } from 'lucide-react';
import { useUniverseStore } from '../../../store/useUniverseStore';
import { loadAllMemoryMeta } from '../../../utils/photoVault';
import { ProtectedPhoto } from '../ProtectedPhoto';
import type { MemoryMeta } from '../../../types/memory';

export function MemoriesSection() {
  const memories = useUniverseStore((s) => s.memories);
  const viewedMemoryIds = useUniverseStore((s) => s.viewedMemoryIds);
  const setActiveSection = useUniverseStore((s) => s.setActiveSection);
  const setSelectedMemory = useUniverseStore((s) => s.setSelectedMemory);
  const focusStar = useUniverseStore((s) => s.focusStar);
  const [metaById, setMetaById] = useState<Record<string, MemoryMeta>>({});

  useEffect(() => {
    let cancelled = false;
    void loadAllMemoryMeta(memories).then((loaded) => {
      if (!cancelled) {
        setMetaById(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [memories]);

  const viewedSet = new Set(viewedMemoryIds);

  return (
    <div className="section-content">
      <div className="section-eyebrow">
        <Image size={14} />
        <span>Memories{memories.length > 0 ? ` · ${memories.length}` : ''}</span>
      </div>
      <div className="section-head-row">
        <h2 className="section-title">Наши звёздные воспоминания</h2>
        {memories.length > 0 && (
          <span className="section-count-pill">
            Открыто {viewedMemoryIds.length} / {memories.length}
          </span>
        )}
      </div>
      {memories.length === 0 ? (
        <p className="section-empty">
          Добавьте фотографии в папку <code>public/images/memories/</code>, чтобы на небе появились
          интерактивные звёзды.
        </p>
      ) : (
        <div className="memories-grid">
          {memories.map((mem, idx) => {
            const meta = metaById[mem.id];
            const isViewed = viewedSet.has(mem.id);
            return (
              <div
                key={mem.id}
                className={`memories-grid__card ${isViewed ? 'memories-grid__card--viewed' : ''}`}
              >
                <button
                  type="button"
                  className="memories-grid__open"
                  aria-label={meta?.title ? `${meta.title}` : `Фото ${idx + 1}`}
                  onClick={() => {
                    setActiveSection('universe');
                    setSelectedMemory(mem.id);
                  }}
                >
                  <ProtectedPhoto memory={mem} fit="cover" lazy />
                  {(meta?.title || meta?.date) && (
                    <div className="memories-grid__caption">
                      {meta?.date && <span className="memories-grid__date">{meta.date}</span>}
                      {meta?.title && <span className="memories-grid__title">{meta.title}</span>}
                    </div>
                  )}
                </button>

                <button
                  type="button"
                  className="memories-grid__locate"
                  title="Показать звезду на небе"
                  aria-label="Показать звезду на небе"
                  onClick={(e) => {
                    e.stopPropagation();
                    focusStar(mem.id);
                  }}
                >
                  <Sparkles size={13} strokeWidth={1.7} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
