# Production Bundle Analysis Report — LessonForge AI

Generated via `npm run build` (`NODE_ENV=production vite build`) and `npm run analyze` (`scripts/analyze-bundle.mjs`).

## Before vs After Optimization

| Metric | Baseline | Optimized | Change |
| --- | --- | --- | --- |
| Main entry JS chunk (`assets/index-*.js`) | 881.5 KB (gz 170.8 KB) | **54.0 KB (gz 17.1 KB)** | **-93.9% raw / -90.0% gzip** |
| Initial app shell (`index.html` linked JS + CSS) | 923.1 KB (gz 178.2 KB) | **310.9 KB (gz 94.4 KB)** | **-66.3% raw / -47.0% gzip** |
| Studio images (`src/assets/images/*.jpg`) | 2,194.7 KB | **145.3 KB** | **-93.4%** |
| Workbox precache on initial PWA install | ~4.2 MB (included Whisper worker + uncompressed JPGs + FFmpeg JS) | **599.6 KB (26 files)** | **Essential shell only** |
| Total `dist/` production assets | 63.03 MB | **59.97 MB** | **-3.06 MB** (retains full local Whisper + FFmpeg WASM) |

## Initial HTML App Shell (Loaded Immediately on `/`)

- `assets/react-vendor-Cx08365x.js`: 212.4 KB (gz 65.7 KB) — React 19 + ReactDOM production build
- `assets/index-Dgs7WZZw.js`: 54.0 KB (gz 17.1 KB) — app shell, `DashboardView`, `PWAInstallButton`, `OfflineIndicator`, IndexedDB adapter
- `assets/index-DLsGjLwN.css`: 32.4 KB (gz 7.0 KB) — Tailwind CSS v4 studio theme
- `assets/ui-icons-e4-2wvw9.js`: 11.2 KB (gz 4.2 KB) — tree-shaken Lucide icons
- `assets/rolldown-runtime-BLXQ4ufn.js`: 0.8 KB (gz 0.4 KB) — module loader runtime

## Dynamically Loaded Assets (Fetched Only on User Action)

### Route & Modal Chunks (`React.lazy` + `Suspense`)
- `assets/VideoEditor-CpMnEvY8.js`: 56.1 KB (gz 11.9 KB) — when opening the Video Editor
- `assets/ExportModal-BpUuirTw.js`: 15.1 KB (gz 5.5 KB) — when opening Export MP4 modal
- `assets/SettingsView-BmF7Z6Jb.js`: 14.1 KB (gz 3.9 KB) — when opening Settings / Model Manager
- `assets/AiToolsView-Lrn4qCBO.js`: 12.6 KB (gz 2.9 KB) — when opening Local Content Tools
- `assets/ProjectsView-h4MN7xr4.js`: 5.3 KB (gz 1.7 KB) — when opening My Projects
- `assets/ProjectModal-DeWXdiLO.js`: 5.2 KB (gz 1.6 KB) — when creating/editing a project
- `assets/localAnalyzer-BOXifX6N.js`: 6.7 KB (gz 3.1 KB) — when running local lesson analysis/suggestions/chapters/content generation
- `assets/sampleGenerator-DNa_q0gM.js`: 2.5 KB (gz 1.3 KB) — when clicking `Create 10s Test Recording`

### Heavy Local Media & AI Engines (Excluded from Initial PWA Precache; Runtime `CacheFirst`)
- **FFmpeg WebAssembly (loaded only on first MP4 export)**:
  - `assets/ffmpeg-vendor-uiCFvsTo.js`: 7.0 KB (gz 2.9 KB)
  - `ffmpeg/ffmpeg-core.js`: 111.6 KB (gz 28.3 KB)
  - `ffmpeg/ffmpeg-core.wasm`: 33,902.5 KB (~33.1 MB) — single-threaded ESM build only (`umd/` and `jspi` excluded)
- **Local Whisper & ONNX Runtime Web (loaded only when downloading a model or transcribing)**:
  - `assets/localAiClient-lxOh4dXv.js`: 1.7 KB (gz 0.8 KB)
  - `assets/whisperWorker-ClpTk-Ei.js`: 534.7 KB (gz 152.4 KB) — dedicated ES module Web Worker
  - `assets/ort-wasm-simd-threaded.asyncify-CxOG5pUO.wasm`: 26,232.2 KB (~25.6 MB, gz 6.45 MB)

## Largest Individual Files in `dist/`

1. `ffmpeg/ffmpeg-core.wasm` — 33,902.5 KB `[lazy / runtime CacheFirst]`
2. `assets/ort-wasm-simd-threaded.asyncify-CxOG5pUO.wasm` — 26,232.2 KB `[lazy / runtime CacheFirst]`
3. `assets/whisperWorker-ClpTk-Ei.js` — 534.7 KB (gz 152.4 KB) `[lazy / runtime CacheFirst]`
4. `assets/react-vendor-Cx08365x.js` — 212.4 KB (gz 65.7 KB) `[precached]`
5. `ffmpeg/ffmpeg-core.js` — 111.6 KB (gz 28.3 KB) `[lazy / runtime CacheFirst]`
6. `src/assets/images/studio_hero_desk_1798223765568.jpg` — 68.8 KB `[precached]`
7. `assets/VideoEditor-CpMnEvY8.js` — 56.1 KB (gz 11.9 KB) `[precached]`
8. `assets/index-Dgs7WZZw.js` — 54.0 KB (gz 17.1 KB) `[precached]`
9. `src/assets/images/lesson_thumb_physics_1798223766357.jpg` — 45.3 KB `[precached]`
10. `assets/index-DLsGjLwN.css` — 32.4 KB (gz 7.0 KB) `[precached]`

## Separate Downloadable AI Models (NOT Bundled in `dist/`)

Stored on demand in browser-managed Cache Storage (`transformers-cache`) with live download progress, cancellation, quota monitoring, and per-model deletion in **Settings**:

| Model | Approximate Download Size | Runtime Backend |
| --- | --- | --- |
| `Xenova/whisper-tiny` (Multilingual) | ~75 MB | WebGPU (`fp32`) → WASM (`q8`) fallback |
| `Xenova/whisper-base` (Multilingual) | ~145 MB | WebGPU (`fp32`) → WASM (`q8`) fallback |
| `Xenova/whisper-small` (Multilingual) | ~250 MB | WebGPU (`fp32`) → WASM (`q8`) fallback |

## Isolation Verification

- Main entry chunk (`assets/index-Dgs7WZZw.js`):
  - `hasStaticFFmpegWasm: false`
  - `hasStaticOrtWasm: false`
  - `hasStaticWhisperWorkerRef: false`
  - `hasStaticTransformers: false`
- `onnxruntime-node` and `sharp`: explicitly aliased to `src/shims/emptyNodeModule.ts` for browser builds; **0 Node-only leaks** detected across `dist/assets/*.js`.
- Only single-threaded `esm/ffmpeg-core.{js,wasm}` is copied to `dist/ffmpeg/`.
