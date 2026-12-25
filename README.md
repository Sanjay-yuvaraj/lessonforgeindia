# LessonForge AI — Installable Browser-Only PWA

**Tagline:** Teach better. Create smarter. Publish professionally.

LessonForge AI is a **100% browser-only, installable Progressive Web Application (PWA)** for teachers and educators. Install it directly from **Google Chrome** or **Microsoft Edge**—no Windows EXE/MSI installer, no Python, no native FFmpeg/Whisper installation, no browser extensions, and no mandatory external AI API keys.

## What Runs Locally in Your Browser
- **Standalone PWA & Offline App Shell**: Web App Manifest (`display: "standalone"`), separate `any` and `maskable` icons, PNG `apple-touch-icon`, Workbox precache + runtime CacheFirst caching for the local FFmpeg WASM core.
- **In-App Installation & Offline Status**: `Install LessonForge` button (`beforeinstallprompt`), guided Chrome/Edge/iOS/Firefox instructions when automatic prompting is unavailable, and an offline status banner.
- **Local Project & Media Storage**: IndexedDB (`lessonforge_db`) persistence for projects, transcripts, edit decisions, overlays, and media blobs; OPFS support detection; storage quota monitoring; and `navigator.storage.persist()` request UI.
- **Local Whisper Speech Recognition (Web Worker)**: Uses `@huggingface/transformers` (ONNX Runtime Web) with **WebGPU acceleration** where supported and automatic **WebAssembly/CPU fallback**. Models (`Whisper Tiny`, `Whisper Base`, `Whisper Small`) download once into browser-managed Cache Storage and can be reused offline.
- **Local Deterministic Content Tools**: Zero-network analysis for topics, key terminology, definitions, repetitions, speaking slips, edit cut proposals, chapter markers, titles, descriptions, revision questions, and glossary entries.
- **Web Audio Silence Detection**: Local RMS/dB scanning for long pauses with waveform peaks and editable cut boundaries.
- **FFmpeg WebAssembly MP4 Export**: Single-threaded `@ffmpeg/ffmpeg` core served locally from `/ffmpeg/*` (no COOP/COEP headers required) for cut-concatenated H.264/AAC MP4 export and SRT/VTT caption downloads.

## Development
```bash
npm install
npm run dev       # Serves app + local /ffmpeg WASM assets on port 3000
npm run build     # Builds dist/ including manifest.webmanifest and sw.js
npm run lint      # Runs TypeScript type-check (tsc --noEmit)
npx tsx --test src/utils/studio.test.ts
```

## Browser & Offline Caveats
- **First-time model download requires internet**: Whisper ONNX weights (~75 MB–250 MB) are fetched directly into browser Cache Storage once from the model manager in **Settings**. After caching, transcription runs locally without external AI APIs.
- **Long high-resolution exports**: Single-threaded FFmpeg WASM runs inside browser memory. Short-to-medium clips (720p/1080p) work reliably; long high-bitrate recordings remain bounded by device RAM.
- **Recommended browsers**: Desktop Google Chrome or Microsoft Edge on Windows over HTTPS (or `localhost`).
