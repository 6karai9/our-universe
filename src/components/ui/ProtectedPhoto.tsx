import { useEffect, useRef } from 'react';
import type { MemoryItem } from '../../types/memory';
import { loadMemoryBitmap } from '../../utils/photoVault';
import { registerProtectedCanvas } from '../../utils/securityShield';

interface ProtectedPhotoProps {
  memory: MemoryItem;
  fit: 'cover' | 'contain';
  className?: string;
  onReady?: () => void;
}

export function ProtectedPhoto({ memory, fit, className = '', onReady }: ProtectedPhotoProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const wrapper = wrapperRef.current;
    const canvas = canvasRef.current;
    if (!wrapper || !canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    registerProtectedCanvas(canvas, ctx);
    if (!ctx) return;

    let cancelled = false;
    let activeBitmap: ImageBitmap | null = null;

    const drawBitmap = () => {
      if (cancelled || !activeBitmap) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (fit === 'contain') {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const mobile = vw <= 640;
        const maxW = mobile ? vw * 0.94 : Math.min(880, vw * 0.92);
        const maxH = vh * (mobile ? 0.84 : 0.86);
        const scale = Math.min(1, maxW / activeBitmap.width, maxH / activeBitmap.height);
        const cssW = Math.max(1, Math.round(activeBitmap.width * scale));
        const cssH = Math.max(1, Math.round(activeBitmap.height * scale));

        wrapper.style.width = `${cssW}px`;
        wrapper.style.height = `${cssH}px`;
        canvas.width = Math.max(1, Math.round(cssW * dpr));
        canvas.height = Math.max(1, Math.round(cssH * dpr));
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(activeBitmap, 0, 0, canvas.width, canvas.height);
        return;
      }

      const rect = wrapper.getBoundingClientRect();
      const cssW = rect.width || wrapper.clientWidth;
      const cssH = rect.height || wrapper.clientHeight;
      if (cssW < 2 || cssH < 2) return;

      canvas.width = Math.max(1, Math.round(cssW * dpr));
      canvas.height = Math.max(1, Math.round(cssH * dpr));

      const srcRatio = activeBitmap.width / activeBitmap.height;
      const dstRatio = cssW / cssH;
      let sx = 0;
      let sy = 0;
      let sw = activeBitmap.width;
      let sh = activeBitmap.height;

      if (srcRatio > dstRatio) {
        sw = activeBitmap.height * dstRatio;
        sx = (activeBitmap.width - sw) * 0.5;
      } else if (srcRatio < dstRatio) {
        sh = activeBitmap.width / dstRatio;
        sy = (activeBitmap.height - sh) * 0.5;
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(activeBitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    };

    const observer =
      fit === 'cover' && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => drawBitmap())
        : null;
    observer?.observe(wrapper);

    const onResize = () => drawBitmap();
    window.addEventListener('resize', onResize);

    void loadMemoryBitmap(memory)
      .then((bitmap) => {
        if (cancelled) return;
        activeBitmap = bitmap;
        drawBitmap();
        onReadyRef.current?.();
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [memory, fit]);

  return (
    <div ref={wrapperRef} className={`protected-photo protected-photo--${fit} ${className}`}>
      <canvas ref={canvasRef} className="protected-photo__canvas" aria-hidden="true" />
      <div className="protected-photo__veil" aria-hidden="true" />
    </div>
  );
}
