import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg']);

function memoriesManifestPlugin(): Plugin {
  const virtualModuleId = 'virtual:memories-manifest';
  const resolvedVirtualModuleId = '\0' + virtualModuleId;
  const memoriesDir = path.resolve(__dirname, 'public/images/memories');

  const scanMemoriesDir = (): string[] => {
    if (!fs.existsSync(memoriesDir)) {
      return [];
    }
    return fs
      .readdirSync(memoriesDir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  };

  return {
    name: 'vite-plugin-memories-manifest',
    resolveId(id) {
      if (id === virtualModuleId) {
        return resolvedVirtualModuleId;
      }
      return undefined;
    },
    load(id) {
      if (id === resolvedVirtualModuleId) {
        const files = scanMemoriesDir();
        return `export const memoryFiles = ${JSON.stringify(files)};`;
      }
      return undefined;
    },
    configureServer(server: ViteDevServer) {
      if (!fs.existsSync(memoriesDir)) {
        fs.mkdirSync(memoriesDir, { recursive: true });
      }
      server.watcher.add(memoriesDir);

      const invalidate = (filePath: string) => {
        const normalized = path.resolve(filePath);
        if (normalized.startsWith(memoriesDir)) {
          const mod = server.moduleGraph.getModuleById(resolvedVirtualModuleId);
          if (mod) {
            server.moduleGraph.invalidateModule(mod);
          }
          server.ws.send({ type: 'full-reload' });
        }
      };

      server.watcher.on('add', invalidate);
      server.watcher.on('unlink', invalidate);
      server.watcher.on('change', invalidate);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), memoriesManifestPlugin()],
  build: {
    chunkSizeWarningLimit: 750,
    rollupOptions: {
      output: {
        manualChunks: {
          'three-core': ['three'],
          'r3f-core': [
            '@react-three/fiber',
            '@react-three/drei',
            '@react-three/postprocessing',
            'postprocessing',
          ],
          vendor: ['react', 'react-dom', 'zustand', 'gsap', 'lucide-react'],
        },
      },
    },
  },
});
