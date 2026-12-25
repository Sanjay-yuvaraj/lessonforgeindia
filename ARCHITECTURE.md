# Architecture — LessonForge AI (Browser-Only PWA)

## Overview
LessonForge AI is a local-first Progressive Web App designed so no separate desktop installers, Python environments, native binaries, or external AI APIs are required.

- **UI Shell**: React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Lucide icons (`src/App.tsx`, `src/components/*`).
- **PWA Layer**: `vite-plugin-pwa` (Workbox `generateSW`) generates `manifest.webmanifest` (`display: "standalone"`, separate `any` and `maskable` icons) and `sw.js` (precaches app shell assets and applies `CacheFirst` runtime caching to `/ffmpeg/ffmpeg-core.(js|wasm)`). Registered via `virtual:pwa-register` in `src/main.tsx`.
- **Storage Layer**:
  - IndexedDB (`src/services/storage.ts`, `lessonforge_db` v1) stores projects, workspaces, and uploaded video blobs locally.
  - Hardware & quota inspector (`src/services/capabilities.ts`) detects WebGPU (`navigator.gpu.requestAdapter()`), WebAssembly, Web Workers, IndexedDB, OPFS, Service Worker, Cache API, persistent storage (`persisted()` / `persist()`), and standalone mode.
  - Small UI preference (`selectedModelId`) persists in `localStorage`.
- **Local AI Layer (Zero External APIs)**:
  - **Speech Recognition**: Dedicated ES module Web Worker (`src/workers/whisperWorker.ts`) backed by `@huggingface/transformers` / ONNX Runtime Web with `env.useBrowserCache = true`. Attempts WebGPU (`fp32`) when available and automatically falls back to WASM/CPU (`q8`).
  - **Model Manager**: `src/services/modelCatalog.ts` lists `Xenova/whisper-tiny`, `Xenova/whisper-base`, and `Xenova/whisper-small` and inspects/deletes real entries in browser Cache Storage.
  - **Lesson Analyzer**: `src/services/localAnalyzer.ts` performs pure client-side deterministic extraction of topics, terminology, definitions, repetitions, filler restarts, cut proposals, chapters, titles, descriptions, revision questions, and glossary items.
- **Media Processing Layer**:
  - **Metadata & Waveform**: HTML5 Video API + Canvas frame extraction (`src/services/mediaMetadata.ts`) and Web Audio API RMS/dB silence detection (`src/services/audioAnalysis.ts`, `src/utils/silence.ts`).
  - **Export Engine**: Single-threaded `@ffmpeg/ffmpeg` core served locally from `/ffmpeg/*` (`src/services/mediaProcessor.ts`, `src/utils/ffmpegArgs.ts`).
- **Static Host (`server.ts`)**: Express server serving the SPA and local `/ffmpeg/*` WASM files (plus `/api/health`). Zero cloud AI endpoints and zero file-upload routes.
