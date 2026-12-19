import { vaultKeyShareA, vaultKeyShareB } from 'virtual:memories-manifest';
import type { MemoryItem, MemoryMeta } from '../types/memory';

const MAX_CACHED_BITMAPS = 24;
const bitmapCache = new Map<string, ImageBitmap>();
const inflight = new Map<string, Promise<ImageBitmap>>();
const metaCache = new Map<string, MemoryMeta | null>();
const metaInflight = new Map<string, Promise<MemoryMeta | null>>();
let keyPromise: Promise<CryptoKey> | null = null;
let preloadCancelFn: (() => void) | null = null;

function getVaultCryptoKey(): Promise<CryptoKey> {
  if (!keyPromise) {
    const rawKey = new Uint8Array(new ArrayBuffer(32));
    for (let i = 0; i < 32; i += 1) {
      rawKey[i] = (vaultKeyShareA[i] ?? 0) ^ (vaultKeyShareB[i] ?? 0);
    }
    vaultKeyShareA.fill(0);
    vaultKeyShareB.fill(0);

    keyPromise = crypto.subtle
      .importKey('raw', rawKey, { name: 'AES-GCM' }, false, ['decrypt'])
      .finally(() => {
        rawKey.fill(0);
      });
  }
  return keyPromise;
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const len = Math.floor(hex.length / 2);
  const bytes = new Uint8Array(new ArrayBuffer(len));
  for (let i = 0; i < len; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function resolveVaultAssetUrl(vaultFile: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}assets/vault/${encodeURIComponent(vaultFile)}`;
}

function cacheBitmap(id: string, bitmap: ImageBitmap): void {
  if (bitmapCache.has(id)) {
    bitmapCache.delete(id);
  }
  bitmapCache.set(id, bitmap);
  while (bitmapCache.size > MAX_CACHED_BITMAPS) {
    const oldestKey = bitmapCache.keys().next().value;
    if (!oldestKey) break;
    const oldestBitmap = bitmapCache.get(oldestKey);
    bitmapCache.delete(oldestKey);
    oldestBitmap?.close();
  }
}

export function hasCachedBitmap(id: string): boolean {
  return bitmapCache.has(id);
}

export async function loadMemoryMeta(
  memory: Pick<MemoryItem, 'id' | 'metaCipherHex' | 'metaIvHex'>,
): Promise<MemoryMeta | null> {
  if (!memory.metaCipherHex || !memory.metaIvHex) {
    return null;
  }
  if (metaCache.has(memory.id)) {
    return metaCache.get(memory.id) ?? null;
  }
  const pending = metaInflight.get(memory.id);
  if (pending) {
    return pending;
  }

  const task = (async () => {
    const key = await getVaultCryptoKey();
    const cipherBytes = hexToBytes(memory.metaCipherHex!);
    const iv = hexToBytes(memory.metaIvHex!);
    const plainBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes,
    );
    const jsonText = new TextDecoder().decode(plainBuf);
    new Uint8Array(plainBuf).fill(0);
    const parsed = JSON.parse(jsonText) as MemoryMeta;
    metaCache.set(memory.id, parsed);
    return parsed;
  })()
    .catch(() => {
      metaCache.set(memory.id, null);
      return null;
    })
    .finally(() => {
      metaInflight.delete(memory.id);
    });

  metaInflight.set(memory.id, task);
  return task;
}

export async function loadMemoryBitmap(
  memory: Pick<MemoryItem, 'id' | 'vaultFile' | 'ivHex'>,
): Promise<ImageBitmap> {
  const existing = bitmapCache.get(memory.id);
  if (existing) {
    // Refresh LRU position
    bitmapCache.delete(memory.id);
    bitmapCache.set(memory.id, existing);
    return existing;
  }

  const pending = inflight.get(memory.id);
  if (pending) {
    return pending;
  }

  const task = (async () => {
    const [key, response] = await Promise.all([
      getVaultCryptoKey(),
      fetch(resolveVaultAssetUrl(memory.vaultFile), { credentials: 'same-origin' }),
    ]);

    if (!response.ok) {
      throw new Error(`Vault fetch failed: ${response.status}`);
    }

    const cipherBuf = await response.arrayBuffer();
    const iv = hexToBytes(memory.ivHex);
    const decryptedBuf = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBuf,
    );

    const blob = new Blob([decryptedBuf], { type: 'image/webp' });
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(blob);
    } finally {
      new Uint8Array(decryptedBuf).fill(0);
    }

    cacheBitmap(memory.id, bitmap);
    return bitmap;
  })().finally(() => {
    inflight.delete(memory.id);
  });

  inflight.set(memory.id, task);
  return task;
}

export function preloadMemories(memories: MemoryItem[]): void {
  preloadCancelFn?.();
  const queue = memories.filter((m) => !bitmapCache.has(m.id)).slice(0, MAX_CACHED_BITMAPS);
  if (queue.length === 0) return;

  let cancelled = false;
  let timerId: number | null = null;
  let idleId: number | null = null;
  let index = 0;

  const win = window as Window & {
    requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    cancelIdleCallback?: (id: number) => void;
  };

  const scheduleNext = (delayMs: number) => {
    if (cancelled || index >= queue.length) return;
    timerId = window.setTimeout(() => {
      timerId = null;
      if (cancelled || index >= queue.length) return;
      const runBatch = () => {
        if (cancelled || index >= queue.length) return;
        const batch = queue.slice(index, index + 2);
        index += batch.length;
        void Promise.allSettled(batch.map((m) => loadMemoryBitmap(m))).then(() => {
          scheduleNext(80);
        });
      };
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(runBatch, { timeout: 600 });
      } else {
        runBatch();
      }
    }, delayMs);
  };

  scheduleNext(500);

  preloadCancelFn = () => {
    cancelled = true;
    if (timerId !== null) window.clearTimeout(timerId);
    if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
      win.cancelIdleCallback(idleId);
    }
  };
}
