import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.svg']);
const AUDIO_EXTENSIONS = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac', '.webm', '.opus']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

interface RawMemoryMetadata {
  id?: unknown;
  file?: unknown;
  title?: unknown;
  date?: unknown;
  description?: unknown;
  position?: unknown;
  size?: unknown;
  glowColor?: unknown;
}

interface SanitizedPosition {
  x: number;
  y: number;
  z: number;
}

interface VaultRecord {
  id: string;
  sourcePath: string;
  vaultFile: string;
  iv: Buffer;
  ivHex: string;
  metaCipherHex?: string;
  metaIvHex?: string;
  position?: SanitizedPosition;
  size?: number;
  glowColor?: string;
}

function isWithinDir(filePath: string, targetDir: string): boolean {
  const normalized = path.resolve(filePath);
  const resolvedTarget = path.resolve(targetDir);
  const prefix = resolvedTarget.endsWith(path.sep) ? resolvedTarget : resolvedTarget + path.sep;
  return normalized === resolvedTarget || normalized.startsWith(prefix);
}

function sanitizePosition(pos: unknown): SanitizedPosition | undefined {
  if (!pos || typeof pos !== 'object') return undefined;
  const p = pos as Record<string, unknown>;
  if (Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z)) {
    return { x: Number(p.x), y: Number(p.y), z: Number(p.z) };
  }
  return undefined;
}

function sanitizeSize(size: unknown): number | undefined {
  if (typeof size !== 'number' || !Number.isFinite(size)) return undefined;
  return Math.min(2.5, Math.max(0.5, size));
}

function sanitizeGlowColor(color: unknown): string | undefined {
  if (typeof color === 'string' && HEX_COLOR_RE.test(color)) {
    return color;
  }
  return undefined;
}

function sanitizeTextField(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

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
        if (isWithinDir(filePath, targetDir)) {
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

function memoriesVaultPlugin(): Plugin {
  const virtualId = 'virtual:memories-manifest';
  const resolvedVirtualId = '\0' + virtualId;
  const memoriesDir = path.resolve(__dirname, 'public/images/memories');
  const metadataPath = path.resolve(__dirname, 'src/data/memories.json');

  const buildKey = crypto.randomBytes(32);
  const buildSalt = crypto.randomBytes(16);
  const shareA = crypto.randomBytes(32);
  const shareB = Buffer.alloc(32);
  for (let i = 0; i < 32; i += 1) {
    shareB[i] = buildKey[i] ^ shareA[i];
  }

  const encryptedCache = new Map<string, { mtimeMs: number; payload: Buffer }>();

  const readMetadataMap = (): Map<string, RawMemoryMetadata> => {
    const byFile = new Map<string, RawMemoryMetadata>();
    if (!fs.existsSync(metadataPath)) return byFile;
    try {
      const raw = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
      if (Array.isArray(raw)) {
        for (const item of raw) {
          if (item && typeof item === 'object' && typeof (item as RawMemoryMetadata).file === 'string') {
            byFile.set(((item as RawMemoryMetadata).file as string).toLowerCase(), item as RawMemoryMetadata);
          }
        }
      }
    } catch {
      // Ignore malformed optional metadata overrides
    }
    return byFile;
  };

  const buildVaultRecords = (): VaultRecord[] => {
    if (!fs.existsSync(memoriesDir)) {
      return [];
    }
    const files = fs
      .readdirSync(memoriesDir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => IMAGE_EXTENSIONS.has(path.extname(name).toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const metaMap = readMetadataMap();
    return files.map((filename, index) => {
      const meta = metaMap.get(filename.toLowerCase());
      const hmacName = crypto
        .createHmac('sha256', buildSalt)
        .update(filename)
        .digest('hex')
        .slice(0, 20);
      const iv = crypto
        .createHmac('sha256', buildSalt)
        .update(`iv:${filename}`)
        .digest()
        .subarray(0, 12);

      const safeId =
        typeof meta?.id === 'string' && meta.id.trim()
          ? meta.id.trim()
          : `memory-${String(index + 1).padStart(3, '0')}`;

      const title = sanitizeTextField(meta?.title, 120);
      const date = sanitizeTextField(meta?.date, 80);
      const description = sanitizeTextField(meta?.description, 600);

      let metaCipherHex: string | undefined;
      let metaIvHex: string | undefined;
      if (title || date || description) {
        const metaIv = crypto
          .createHmac('sha256', buildSalt)
          .update(`meta-iv:${filename}`)
          .digest()
          .subarray(0, 12);
        const metaPayload = JSON.stringify({
          ...(title ? { title } : {}),
          ...(date ? { date } : {}),
          ...(description ? { description } : {}),
        });
        const metaCipher = crypto.createCipheriv('aes-256-gcm', buildKey, metaIv);
        const metaEncrypted = Buffer.concat([
          metaCipher.update(Buffer.from(metaPayload, 'utf8')),
          metaCipher.final(),
          metaCipher.getAuthTag(),
        ]);
        metaCipherHex = metaEncrypted.toString('hex');
        metaIvHex = metaIv.toString('hex');
      }

      return {
        id: safeId,
        sourcePath: path.join(memoriesDir, filename),
        vaultFile: `${hmacName}.bin`,
        iv,
        ivHex: iv.toString('hex'),
        metaCipherHex,
        metaIvHex,
        position: sanitizePosition(meta?.position),
        size: sanitizeSize(meta?.size),
        glowColor: sanitizeGlowColor(meta?.glowColor),
      };
    });
  };

  const encryptPhotoBuffer = async (record: VaultRecord): Promise<Buffer> => {
    const stat = fs.statSync(record.sourcePath);
    const cached = encryptedCache.get(record.sourcePath);
    if (cached && cached.mtimeMs === stat.mtimeMs) {
      return cached.payload;
    }

    // Re-encode to clean WebP without calling withMetadata() so EXIF/GPS/XMP/IPTC are stripped
    // and SVG inputs are safely rasterized before encryption.
    const cleanWebp = await sharp(record.sourcePath)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 90 })
      .toBuffer();

    const cipher = crypto.createCipheriv('aes-256-gcm', buildKey, record.iv);
    const encrypted = Buffer.concat([cipher.update(cleanWebp), cipher.final(), cipher.getAuthTag()]);
    encryptedCache.set(record.sourcePath, { mtimeMs: stat.mtimeMs, payload: encrypted });
    return encrypted;
  };

  return {
    name: 'vite-plugin-memories-vault',
    resolveId(id) {
      if (id === virtualId) {
        return resolvedVirtualId;
      }
      return undefined;
    },
    load(id) {
      if (id !== resolvedVirtualId) return undefined;
      const records = buildVaultRecords();
      const entries = records.map(
        ({
          id: entryId,
          vaultFile,
          ivHex,
          metaCipherHex,
          metaIvHex,
          position,
          size,
          glowColor,
        }) => ({
          id: entryId,
          vaultFile,
          ivHex,
          ...(metaCipherHex && metaIvHex ? { metaCipherHex, metaIvHex } : {}),
          ...(position ? { position } : {}),
          ...(size !== undefined ? { size } : {}),
          ...(glowColor ? { glowColor } : {}),
        }),
      );
      return [
        `export const vaultEntries = ${JSON.stringify(entries)};`,
        `export const vaultKeyShareA = ${JSON.stringify(Array.from(shareA))};`,
        `export const vaultKeyShareB = ${JSON.stringify(Array.from(shareB))};`,
      ].join('\n');
    },
    configureServer(server: ViteDevServer) {
      if (!fs.existsSync(memoriesDir)) {
        fs.mkdirSync(memoriesDir, { recursive: true });
      }
      server.watcher.add(memoriesDir);
      server.watcher.add(metadataPath);

      const invalidate = (filePath: string) => {
        const normalized = path.resolve(filePath);
        if (isWithinDir(normalized, memoriesDir) || normalized === path.resolve(metadataPath)) {
          encryptedCache.delete(normalized);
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

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        const pathname = rawUrl.split('?')[0];

        if (pathname.includes('/images/memories/')) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }

        const vaultPrefix = '/assets/vault/';
        const idx = pathname.indexOf(vaultPrefix);
        if (idx === -1) {
          next();
          return;
        }

        const requestedFile = decodeURIComponent(pathname.slice(idx + vaultPrefix.length));
        const record = buildVaultRecords().find((r) => r.vaultFile === requestedFile);
        if (!record) {
          res.statusCode = 404;
          res.end('Not found');
          return;
        }

        try {
          const payload = await encryptPhotoBuffer(record);
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.end(payload);
        } catch (err) {
          next(err as Error);
        }
      });
    },
    async generateBundle() {
      const records = buildVaultRecords();
      for (const record of records) {
        const payload = await encryptPhotoBuffer(record);
        this.emitFile({
          type: 'asset',
          fileName: `assets/vault/${record.vaultFile}`,
          source: payload,
        });
      }
    },
    closeBundle() {
      const distMemoriesDir = path.resolve(__dirname, 'dist/images/memories');
      if (fs.existsSync(distMemoriesDir)) {
        fs.rmSync(distMemoriesDir, { recursive: true, force: true });
      }
    },
  };
}

function securityHeadersBuildPlugin(): Plugin {
  const cspValue = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "media-src 'self'",
    "connect-src 'self'",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; ');

  return {
    name: 'vite-plugin-security-csp',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html;
        const cspMeta = `    <meta http-equiv="Content-Security-Policy" content="${cspValue}" />\n`;
        return html.replace('  </head>', `${cspMeta}  </head>`);
      },
    },
  };
}

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    cors: false,
    fs: {
      strict: true,
    },
  },
  preview: {
    host: '127.0.0.1',
    cors: false,
  },
  plugins: [
    react(),
    memoriesVaultPlugin(),
    publicFolderManifestPlugin({
      name: 'vite-plugin-music-manifest',
      virtualId: 'virtual:music-manifest',
      exportName: 'musicFiles',
      relativeDir: 'public/music',
      extensions: AUDIO_EXTENSIONS,
    }),
    securityHeadersBuildPlugin(),
  ],
  build: {
    sourcemap: false,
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
          vendor: ['react', 'react-dom', 'zustand', 'lucide-react'],
        },
      },
    },
  },
});
