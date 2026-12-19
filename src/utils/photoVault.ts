import { vaultKeyShareA, vaultKeyShareB } from 'virtual:memories-manifest';
import type { MemoryItem } from '../types/memory';

const bitmapCache = new Map<string, ImageBitmap>();
const inflight = new Map<string, Promise<ImageBitmap>>();
let keyPromise: Promise<CryptoKey> | null = null;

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

export function hasCachedBitmap(id: string): boolean {
  return bitmapCache.has(id);
}

export async function loadMemoryBitmap(
  memory: Pick<MemoryItem, 'id' | 'vaultFile' | 'ivHex'>,
): Promise<ImageBitmap> {
  const existing = bitmapCache.get(memory.id);
  if (existing) {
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

    bitmapCache.set(memory.id, bitmap);
    return bitmap;
  })().finally(() => {
    inflight.delete(memory.id);
  });

  inflight.set(memory.id, task);
  return task;
}

export function preloadMemories(memories: MemoryItem[]): void {
  for (const memory of memories) {
    if (!bitmapCache.has(memory.id)) {
      void loadMemoryBitmap(memory).catch(() => {});
    }
  }
}
