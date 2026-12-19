import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac', '.webm', '.opus']);

function publicFolderManifestPlugin(options: {
  name: string;
  virtualId: string;
  exportName: string;
  relativeDir: string;
  extensions: Set<string>;
}): Plugin {
  const resolvedVirtualId = '\0' + options.virtualId;
  const targetDir = path.resolve(__dirname, options.relativeDir);

  const scanDir = (): string[] => {
    if (!fs.existsSync(targetDir)) {
      return [];
    }
    return fs
      .readdirSync(targetDir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => options.extensions.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  };

  return {
    name: options.name,
    resolveId(id) {
      if (id === options.virtualId) {
        return resolvedVirtualId;
      }
      return undefined;
    },
    load(id) {
      if (id === resolvedVirtualId) {
        const files = scanDir();
        return `export const ${options.exportName} = ${JSON.stringify(files)};`;
      }
      return undefined;
    },
    configureServer(server: ViteDevServer) {
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      server.watcher.add(targetDir);

      const invalidate = (filePath: string) => {
        const normalized = path.resolve(filePath);
        if (normalized.startsWith(targetDir)) {
          const mod = server.moduleGraph.getModuleById(resolvedVirtualId);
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
  plugins: [
    react(),
    publicFolderManifestPlugin({
      name: 'vite-plugin-memories-manifest',
      virtualId: 'virtual:memories-manifest',
      exportName: 'memoryFiles',
      relativeDir: 'public/images/memories',
      extensions: IMAGE_EXTENSIONS,
    }),
    publicFolderManifestPlugin({
      name: 'vite-plugin-music-manifest',
      virtualId: 'virtual:music-manifest',
      exportName: 'musicFiles',
      relativeDir: 'public/music',
      extensions: AUDIO_EXTENSIONS,
    }),
  ],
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
