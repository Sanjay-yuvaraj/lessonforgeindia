# Test Report — LessonForge AI (Browser-Only PWA)

## Automated Checks (Passed)
- **Unit tests** (`npx tsx --test src/utils/studio.test.ts`): **12/12 passed**
  - Timeline range merging, non-destructive cut subtraction, bidirectional source↔timeline time mapping, clip splitting, undo/redo history.
  - Local Web Audio silence detection (`RMS → dB`, padding, waveform peak downsampling).
  - Subtitle cue generation, cut synchronization, SRT and VTT exports.
  - Video upload validation, timestamp bounds validation, filename sanitization, and timecode formatting.
  - Safe FFmpeg argument builder (`-filter_complex` trim/concat, no shell strings).
  - Local deterministic analyzer (`localAnalyzer.ts`): topic/terminology extraction, definition detection, repetition/overlap flagging, verbal restart/filler detection, non-destructive cut suggestions, chaptering, and content pack generation.
- **TypeScript strict check** (`npm run lint` / `tsc --noEmit`): **0 errors**.
- **Production build** (`npm run build` / Vite + `vite-plugin-pwa`): **Succeeded**, generated `dist/manifest.webmanifest`, `dist/sw.js`, `dist/workbox-*.js`, `dist/ffmpeg/*`, and PWA icons (`192×192`, `512×512`, `maskable`, `apple-touch-icon`).
- **Residual external AI audit**: `grep` confirmed zero leftover references to `gemini`, `aiClient`, `ConsentModal`, `fetchServerHealth`, or `GEMINI_API_KEY` across `src/`, `server/`, `server.ts`, `index.html`, and `vite.config.ts`.

## Live Endpoint & Headless Chromium Verification (`1440×900`)
- `GET /api/health`: `200 OK`, returned `{ ok: true, externalAiRequired: false, ffmpegCoreAvailable: true }`.
- `GET /manifest.webmanifest`: `200 OK`, valid JSON with `display: "standalone"`, `short_name: "LessonForge"`, separate `any` and `maskable` icons.
- `GET /ffmpeg/ffmpeg-core.wasm`: `200 OK`.
- **Dashboard (`r3-pwa-dashboard.png`)**: Rendered cleanly with `0` console errors (`1` expected warning in headless Chromium: `No available adapters.` before automatic fallback to `WASM · 0 cached`). Verified active service worker registration (`swCount: 1`, scope `http://localhost:3000/`).
- **Install Guide Modal (`r3-pwa-install-modal.png`)**: Verified `Install App` opens guided Chrome/Edge Windows installation instructions with no layout issues.
- **Settings & Model Manager (`r3-pwa-settings.png`)**: Verified On-Device Hardware & Runtime card (`WebGPU: Fallback to WASM`, `WebAssembly/Workers: Supported`, `OPFS Large Files: Supported`, `Persistent Storage: Best-effort`), `Request Persistent Storage` button, and Whisper Tiny/Base/Small model cards with honest Cache API status.
- **Video Editor & Local Silence Detection (`r3-pwa-editor.png`)**: Created project (`PWA Smoke Lesson`, confirming required teacher-name validation works), generated 10s synthetic WebM recording (`960×540`, `00:09.96`, `704 KB`), clicked `AI Tools` → `Detect Long Pauses`, confirmed `1. Local Whisper Transcription` (`Transcribe Offline (Whisper)`), zero Gemini/API references, and `Detected Pauses (2)` highlighted over the waveform.

## Earlier Initial Build Verification (Unchanged Media Engine)
- IndexedDB persistence across page reload and real single-threaded FFmpeg WASM MP4 export (`1280×720 · 00:08.33 · 352 KB`) were verified live prior to the PWA refactor; the export engine (`mediaProcessor.ts`, `ffmpegArgs.ts`) was kept intact.

## Not Live-Tested in This Sandbox (Honest Disclosures)
- **Full Whisper ONNX model download & offline human-speech transcription**: Downloading ~75 MB–250 MB model weights into Cache Storage and running inference on real human classroom audio require an internet-connected user browser for the one-time download. Do not treat offline Whisper speech accuracy as verified until tested in a target Chrome/Edge browser.
- **Windows Chrome/Edge native `beforeinstallprompt` install flow & airplane-mode reload**: Headless Linux Chromium does not expose the desktop Windows install dialog; the manifest, SW registration, and fallback instructions were verified.
- **Long 1080p/4K MP4 exports**: Bounded by browser RAM; not stress-tested.
