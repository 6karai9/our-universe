import { useEffect, useRef, useState } from 'react';
import { ImageOff } from 'lucide-react';
import type { MemoryItem } from '../../types/memory';
import { acquireMemoryBitmap } from '../../utils/photoVault';
import { registerProtectedCanvas } from '../../utils/securityShield';

interface ProtectedPhotoProps {
  memory: MemoryItem;
  fit: 'cover' | 'contain';
  lazy?: boolean;
  compactModal?: boolean;
  className?: string;
  onReady?: () => void;
}

export function ProtectedPhoto({
  memory,
  fit,
  lazy = false,
  compactModal = false,
  className = '',
  onReady,
}: ProtectedPhotoProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const [inView, setInView] = useState(!lazy);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!lazy) {
      setInView(true);
      return;
    }
    const el = wrapperRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const scrollRoot = el.closest('.section-panel__scroll');
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          setInView(entry.isIntersecting);
        }
      },
      { root: scrollRoot, rootMargin: '520px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [lazy]);

  useEffect(() => {
    setFailed(false);
    if (!inView) return;

    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    registerProtectedCanvas(canvas, ctx);
    if (!ctx) return;

    const controller = new AbortController();
    let cancelled = false;
    let lastW = 0;
    let lastH = 0;
    let readyFired = false;

    const renderPhoto = async () => {
      try {
        const { bitmap, release } = await acquireMemoryBitmap(memory, controller.signal);
        try {
          if (cancelled || bitmap.width === 0 || bitmap.height === 0) return;
          const dpr = Math.min(window.devicePixelRatio || 1, 2);

          if (fit === 'contain') {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const mobile = vw <= 640;
            const maxW = mobile ? vw * 0.92 : Math.min(880, vw * 0.9);
            const maxHRatio = compactModal ? (mobile ? 0.62 : 0.68) : mobile ? 0.8 : 0.84;
            const maxH = vh * maxHRatio;
            const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
            const cssW = Math.max(1, Math.round(bitmap.width * scale));
            const cssH = Math.max(1, Math.round(bitmap.height * scale));

            wrapper.style.width = `${cssW}px`;
            wrapper.style.height = `${cssH}px`;
            canvas.width = Math.max(1, Math.round(cssW * dpr));
            canvas.height = Math.max(1, Math.round(cssH * dpr));
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          } else {
            const rect = wrapper.getBoundingClientRect();
            const cssW = rect.width || wrapper.clientWidth;
            const cssH = rect.height || wrapper.clientHeight;
            if (cssW < 2 || cssH < 2) return;
            lastW = cssW;
            lastH = cssH;

            canvas.width = Math.max(1, Math.round(cssW * dpr));
            canvas.height = Math.max(1, Math.round(cssH * dpr));

            const srcRatio = bitmap.width / bitmap.height;
            const dstRatio = cssW / cssH;
            let sx = 0;
            let sy = 0;
            let sw = bitmap.width;
            let sh = bitmap.height;

            if (srcRatio > dstRatio) {
              sw = bitmap.height * dstRatio;
              sx = (bitmap.width - sw) * 0.5;
            } else if (srcRatio < dstRatio) {
              sh = bitmap.width / dstRatio;
              sy = (bitmap.height - sh) * 0.5;
            }

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          }

          if (!readyFired) {
            readyFired = true;
            onReadyRef.current?.();
          }
        } finally {
          release();
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) return;
        setFailed(true);
        if (!readyFired) {
          readyFired = true;
          onReadyRef.current?.();
        }
      }
    };

    void renderPhoto();

    const observer =
      fit === 'cover' && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            const w = wrapper.clientWidth;
            const h = wrapper.clientHeight;
            if (Math.abs(w - lastW) >= 2 || Math.abs(h - lastH) >= 2) {
              void renderPhoto();
            }
          })
        : null;
    observer?.observe(wrapper);

    const onResize = () => {
      if (fit === 'contain') void renderPhoto();
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelled = true;
      controller.abort();
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [memory, fit, inView, compactModal]);

  return (
    <div ref={wrapperRef} className={`protected-photo protected-photo--${fit} ${className}`}>
      {inView && !failed && (
        <canvas ref={canvasRef} className="protected-photo__canvas" aria-hidden="true" />
      )}
      {failed && (
        <div className="protected-photo__fallback" aria-label="Не удалось загрузить фото">
          <ImageOff size={20} strokeWidth={1.5} />
        </div>
      )}
      <div className="protected-photo__veil" aria-hidden="true" />
    </div>
  );
}
