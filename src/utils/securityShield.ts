export type ShieldReason = 'blur' | 'shortcut';

export interface ShieldEventDetail {
  active: boolean;
  reason: ShieldReason;
}

const protectedCanvases = new WeakSet<HTMLCanvasElement>();
const protectedContexts = new WeakSet<CanvasRenderingContext2D>();

let apisPatched = false;
let shieldInstalled = false;
let lockUntil = 0;
let currentReason: ShieldReason = 'blur';
let releaseTimer: number | null = null;

export function registerProtectedCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D | null,
): void {
  protectedCanvases.add(canvas);
  if (ctx) {
    protectedContexts.add(ctx);
  }
}

function patchBrowserCaptureApis(): void {
  if (apisPatched || typeof window === 'undefined') return;
  apisPatched = true;

  const canvasProto = HTMLCanvasElement.prototype as HTMLCanvasElement & {
    captureStream?: (frameRate?: number) => MediaStream;
  };
  const origToDataURL = canvasProto.toDataURL;
  const origToBlob = canvasProto.toBlob;
  const origCaptureStream = canvasProto.captureStream;

  canvasProto.toDataURL = function toDataURL(...args: Parameters<HTMLCanvasElement['toDataURL']>) {
    if (protectedCanvases.has(this)) {
      throw new DOMException('Protected photo export is disabled.', 'SecurityError');
    }
    return origToDataURL.apply(this, args);
  };

  canvasProto.toBlob = function toBlob(...args: Parameters<HTMLCanvasElement['toBlob']>) {
    if (protectedCanvases.has(this)) {
      throw new DOMException('Protected photo export is disabled.', 'SecurityError');
    }
    return origToBlob.apply(this, args);
  };

  if (typeof origCaptureStream === 'function') {
    canvasProto.captureStream = function captureStream(frameRate?: number) {
      if (protectedCanvases.has(this)) {
        throw new DOMException('Protected photo capture is disabled.', 'SecurityError');
      }
      return origCaptureStream.call(this, frameRate);
    };
  }

  const ctxProto = CanvasRenderingContext2D.prototype;
  const origGetImageData = ctxProto.getImageData;
  ctxProto.getImageData = function getImageData(
    ...args: Parameters<CanvasRenderingContext2D['getImageData']>
  ) {
    if (protectedContexts.has(this)) {
      throw new DOMException('Protected photo pixel read is disabled.', 'SecurityError');
    }
    return origGetImageData.apply(this, args);
  };

  if (navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === 'function') {
    const blockedDisplayMedia = () =>
      Promise.reject(new DOMException('Screen capture is disabled.', 'NotAllowedError'));
    try {
      Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', {
        value: blockedDisplayMedia,
        configurable: true,
      });
    } catch {
      try {
        navigator.mediaDevices.getDisplayMedia = blockedDisplayMedia;
      } catch {
        // Ignore read-only mediaDevices in restricted environments
      }
    }
  }
}

function dispatchShieldState(active: boolean, reason: ShieldReason): void {
  window.dispatchEvent(
    new CustomEvent<ShieldEventDetail>('universe:shield', {
      detail: { active, reason },
    }),
  );
}

function releaseShield(force = false): void {
  if (document.hidden || Date.now() < lockUntil) return;
  if (!force && !document.hasFocus()) return;
  document.documentElement.classList.remove('privacy-shield-active');
  currentReason = 'blur';
  dispatchShieldState(false, 'blur');
}

function engageShield(reason: ShieldReason, durationMs = 0): void {
  document.documentElement.classList.add('privacy-shield-active');
  if (reason === 'shortcut') {
    currentReason = 'shortcut';
  }
  if (durationMs > 0) {
    lockUntil = Math.max(lockUntil, Date.now() + durationMs);
    if (releaseTimer !== null) {
      window.clearTimeout(releaseTimer);
    }
    releaseTimer = window.setTimeout(() => {
      releaseTimer = null;
      releaseShield(false);
    }, durationMs + 40);
  }
  dispatchShieldState(true, currentReason);
}

function scrubClipboard(): void {
  try {
    void navigator.clipboard?.writeText?.('').catch(() => {});
  } catch {
    // Clipboard access may require user gesture or permission
  }
}

export function requestShieldDismiss(): void {
  releaseShield(true);
}

export function installSecurityShield(): void {
  if (shieldInstalled || typeof window === 'undefined') return;
  shieldInstalled = true;
  patchBrowserCaptureApis();

  const blockEvent = (e: Event) => {
    e.preventDefault();
  };

  const handleKey = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    const isPrintScreen =
      e.key === 'PrintScreen' || e.code === 'PrintScreen' || e.keyCode === 44;

    if (isPrintScreen) {
      e.preventDefault();
      e.stopPropagation();
      scrubClipboard();
      engageShield('shortcut', 2200);
      return;
    }

    if (e.metaKey && e.shiftKey) {
      engageShield('shortcut', 900);
    }

    const mod = e.ctrlKey || e.metaKey;
    const isDevTools =
      e.key === 'F12' || (mod && e.shiftKey && ['i', 'j', 'c', 's', '3', '4', '5'].includes(key));
    const isExtraction = mod && ['s', 'p', 'u', 'c'].includes(key);

    if (isDevTools || isExtraction) {
      e.preventDefault();
      e.stopPropagation();
      if (isDevTools || key === 'p' || key === 's') {
        engageShield('shortcut', 1500);
      }
    }
  };

  window.addEventListener('blur', () => engageShield('blur', 0));
  window.addEventListener('focus', () => releaseShield(false));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) engageShield('blur', 0);
    else releaseShield(false);
  });
  window.addEventListener('beforeprint', () => engageShield('shortcut', 2200));

  window.addEventListener('keydown', handleKey, true);
  window.addEventListener('keyup', handleKey, true);
  document.addEventListener('contextmenu', blockEvent, true);
  document.addEventListener('dragstart', blockEvent, true);
  document.addEventListener('copy', blockEvent, true);
  document.addEventListener('cut', blockEvent, true);
}
