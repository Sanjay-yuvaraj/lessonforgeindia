import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'LessonForge AI',
          short_name: 'LessonForge',
          description:
            'Installable browser-only educational video editing studio with local Whisper transcription, pause detection, subtitles, overlays, and FFmpeg WebAssembly export.',
          theme_color: '#0E1013',
          background_color: '#0E1013',
          display: 'standalone',
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['education', 'multimedia', 'productivity'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          // Precache ONLY the essential offline app shell & icons (no heavy AI worker, ORT WASM, or FFmpeg WASM)
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2}'],
          globIgnores: [
            '**/ffmpeg/**',
            '**/ort-wasm-*.wasm',
            '**/whisperWorker-*.js',
            '**/worker-*.js',
          ],
          navigateFallback: '/index.html',
          runtimeCaching: [
            {
              // Cache local FFmpeg WASM core (33 MB) only after first export
              urlPattern: /\/ffmpeg\/ffmpeg-core\.(js|wasm)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'lessonforge-ffmpeg-core-v1',
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Cache lazy Whisper worker + ONNX Runtime WASM only after first local transcription/model action
              urlPattern: /\/assets\/(whisperWorker|worker|ort-wasm).*\.(js|wasm)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'lessonforge-local-ai-runtime-v1',
                expiration: {
                  maxEntries: 8,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets and @ffmpeg/core single-threaded ESM WASM assets into dist/
      // (excludes umd/ and jspi variants so only the required 34 MB build ships).
      {
        name: 'copy-unbundled-assets',
        apply: 'build' as const,
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }

          const ffmpegSrc = path.resolve(import.meta.dirname, 'node_modules/@ffmpeg/core/dist/esm');
          const ffmpegDist = path.resolve(distDir, 'ffmpeg');
          if (fs.existsSync(distDir) && fs.existsSync(ffmpegSrc)) {
            fs.mkdirSync(ffmpegDist, { recursive: true });
            for (const file of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) {
              const from = path.join(ffmpegSrc, file);
              if (fs.existsSync(from)) {
                fs.copyFileSync(from, path.join(ffmpegDist, file));
              }
            }
          }
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
      exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util', '@huggingface/transformers', 'onnxruntime-web'],
    },
    worker: {
      format: 'es' as const,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
              return 'react-vendor';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'ui-icons';
            }
            if (id.includes('node_modules/@ffmpeg/')) {
              return 'ffmpeg-vendor';
            }
          },
        },
      },
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
        'onnxruntime-node': path.resolve(import.meta.dirname, 'src/shims/emptyNodeModule.ts'),
        sharp: path.resolve(import.meta.dirname, 'src/shims/emptyNodeModule.ts'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
