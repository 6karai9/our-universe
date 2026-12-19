import { vaultKeyShareA, vaultKeyShareB } from 'virtual:memories-manifest';
import type { MemoryItem, MemoryMeta } from '../types/memory';

const MAX_CACHED_BITMAPS = 32;
const MAX_CONCURRENT_LOADS = 4;

const bitmapCache = new Map<string, ImageBitmap>();
const bitmapPins = new Map<string, number>();
const inflight = new Map<string, Promise<ImageBitmap>>();
const metaCache = new Map<string, MemoryMeta | null>();
const metaInflight = new Map<string, Promise<MemoryMeta | null>>();

let keyPromise: Promise<CryptoKey> | null = null;
let preloadCancelFn: (() => void) | null = null;
let activeWorkers = 0;

interface QueuedTask {
  run: () => void;
  cancel: () => void;
}
const loadQueue: QueuedTask[] = [];

function pumpQueue(): void {
  while (activeWorkers < MAX_CONCURRENT_LOADS && loadQueue.length > 0) {
    const next = loadQueue.shift();
    next?.run();
  }
}

function enqueueTask<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise<T>((resolve, reject) => {
    let started = false;
    const onAbort = () => {
      if (!started) {
        const idx = loadQueue.indexOf(entry);
        if (idx !== -1) loadQueue.splice(idx, 1);
        reject(new DOMException('Aborted', 'AbortError'));
      }
    };
    const entry: QueuedTask = {
      run: () => {
        started = true;
        signal?.removeEventListener('abort', onAbort);
        activeWorkers += 1;
        fn()
          .then(resolve, reject)
          .finally(() => {
            activeWorkers -= 1;
            pumpQueue();
          });
      },
      cancel: onAbort,
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    loadQueue.push(entry);
    pumpQueue();
  });
}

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

function evictUnpinnedBitmaps(): void {
  if (bitmapCache.size <= MAX_CACHED_BITMAPS) return;
  for (const [key, bmp] of bitmapCache.entries()) {
    if (bitmapCache.size <= MAX_CACHED_BITMAPS) break;
    if ((bitmapPins.get(key) ?? 0) > 0) continue;
    bitmapCache.delete(key);
    bmp.close();
  }
}

function cacheBitmap(id: string, bitmap: ImageBitmap): void {
  if (bitmapCache.has(id)) {
    bitmapCache.delete(id);
  }
  bitmapCache.set(id, bitmap);
  evictUnpinnedBitmaps();
}

export function hasCachedBitmap(id: string): boolean {
  const bmp = bitmapCache.get(id);
  return Boolean(bmp && bmp.width > 0 && bmp.height > 0);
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
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBytes);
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

export async function loadAllMemoryMeta(
  memories: MemoryItem[],
): Promise<Record<string, MemoryMeta>> {
  const entries = await Promise.all(
    memories
      .filter((m) => m.metaCipherHex && m.metaIvHex)
      .map(async (m) => [m.id, await loadMemoryMeta(m)] as const),
  );
  const out: Record<string, MemoryMeta> = {};
  for (const [id, meta] of entries) {
    if (meta) out[id] = meta;
  }
  return out;
}

async function fetchAndDecodeBitmap(
  memory: Pick<MemoryItem, 'id' | 'vaultFile' | 'ivHex'>,
): Promise<ImageBitmap> {
  const url = resolveVaultAssetUrl(memory.vaultFile);
  let response: Response;
  try {
    response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Vault HTTP ${response.status}`);
  } catch {
    await new Promise((r) => window.setTimeout(r, 320));
    response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Vault fetch failed: ${response.status}`);
  }

  const [key, cipherBuf] = await Promise.all([getVaultCryptoKey(), response.arrayBuffer()]);
  const iv = hexToBytes(memory.ivHex);
  const decryptedBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipherBuf);

  const blob = new Blob([decryptedBuf], { type: 'image/webp' });
  try {
    const bitmap = await createImageBitmap(blob);
    cacheBitmap(memory.id, bitmap);
    return bitmap;
  } finally {
    new Uint8Array(decryptedBuf).fill(0);
  }
}

export async function loadMemoryBitmap(
  memory: Pick<MemoryItem, 'id' | 'vaultFile' | 'ivHex'>,
  signal?: AbortSignal,
): Promise<ImageBitmap> {
  const existing = bitmapCache.get(memory.id);
  if (existing && existing.width > 0 && existing.height > 0) {
    bitmapCache.delete(memory.id);
    bitmapCache.set(memory.id, existing);
    return existing;
  }
  if (existing) {
    bitmapCache.delete(memory.id);
  }

  const pending = inflight.get(memory.id);
  if (pending) {
    return pending;
  }

  const task = enqueueTask(() => fetchAndDecodeBitmap(memory), signal).finally(() => {
    inflight.delete(memory.id);
  });

  inflight.set(memory.id, task);
  return task;
}

export async function acquireMemoryBitmap(
  memory: Pick<MemoryItem, 'id' | 'vaultFile' | 'ivHex'>,
  signal?: AbortSignal,
): Promise<{ bitmap: ImageBitmap; release: () => void }> {
  bitmapPins.set(memory.id, (bitmapPins.get(memory.id) ?? 0) + 1);
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    const next = Math.max(0, (bitmapPins.get(memory.id) ?? 1) - 1);
    if (next === 0) bitmapPins.delete(memory.id);
    else bitmapPins.set(memory.id, next);
    evictUnpinnedBitmaps();
  };

  try {
    const bitmap = await loadMemoryBitmap(memory, signal);
    return { bitmap, release };
  } catch (err) {
    release();
    throw err;
  }
}

export function preloadMemories(memories: MemoryItem[]): void {
  preloadCancelFn?.();
  const queue = memories.filter((m) => !hasCachedBitmap(m.id)).slice(0, 16);
  if (queue.length === 0) return;

  const controller = new AbortController();
  let timerId: number | null = null;
  let index = 0;

  const step = () => {
    if (controller.signal.aborted || index >= queue.length) return;
    const batch = queue.slice(index, index + 2);
    index += batch.length;
    void Promise.allSettled(batch.map((m) => loadMemoryBitmap(m, controller.signal))).then(() => {
      if (!controller.signal.aborted && index < queue.length) {
        timerId = window.setTimeout(step, 120);
      }
    });
  };

  timerId = window.setTimeout(step, 600);
  preloadCancelFn = () => {
    controller.abort();
    if (timerId !== null) window.clearTimeout(timerId);
  };
}
