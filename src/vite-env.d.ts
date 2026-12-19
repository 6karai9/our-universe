/// <reference types="vite/client" />

declare module 'virtual:memories-manifest' {
  export const vaultEntries: import('./types/memory').VaultManifestEntry[];
  export const vaultKeyShareA: number[];
  export const vaultKeyShareB: number[];
}

declare module 'virtual:music-manifest' {
  export const musicFiles: string[];
}
