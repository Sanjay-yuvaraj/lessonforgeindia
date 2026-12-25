# Project Status — LessonForge AI (Browser-Only PWA)

## Implemented
- Valid Web App Manifest (`id: "/"`, `short_name: "LessonForge"`, `display: "standalone"`, separate `any`/`maskable` 192/512 PNG icons, PNG `apple-touch-icon`).
- Workbox service worker (`vite-plugin-pwa`) precaching the app shell and runtime-caching local FFmpeg WASM assets (`/ffmpeg/*`).
- In-app `Install LessonForge` button (`beforeinstallprompt` + standalone suppression + Chrome/Edge/iOS/Firefox guided instructions) and offline status banner.
- Hardware & storage capability detection (`WebGPU`, `WebAssembly`, `Web Workers`, `IndexedDB`, `OPFS`, `Service Worker`, `Cache API`, `navigator.storage.persist()`).
- Local Whisper ONNX Model Manager (`Xenova/whisper-tiny`, `Xenova/whisper-base`, `Xenova/whisper-small`) backed by real Cache API inspection, download progress/cancel, and delete controls.
- Dedicated ES module Web Worker (`whisperWorker.ts`) running `@huggingface/transformers` with WebGPU → WASM/CPU fallback.
- Pure client-side local analyzer (`localAnalyzer.ts`) for topics, concepts, repetitions, restarts, edit cut proposals, chapters, titles, descriptions, revision questions, and glossary entries.
- Non-destructive multitrack timeline, Web Audio silence detection, subtitle & educational overlay editors, IndexedDB persistence, and local single-threaded FFmpeg WASM MP4 export.

## Known Limitations (Honest Scope)
- **First-run Whisper weight download**: Model weights (~75 MB–250 MB) are not bundled inside the app shell; they must be downloaded once by the teacher into browser storage while online.
- **Offline Whisper inference not yet live-verified on real human speech in this sandbox**: Downloading 75–250 MB ONNX model weights from the remote model host and testing with real spoken classroom audio require a real user browser with internet access for the initial cache step.
- **Long high-resolution exports**: Single-threaded FFmpeg WASM is bounded by browser RAM; long 1080p/4K recordings have not been stress-tested and are not claimed as production-ready.
- **Local analyzer accuracy**: On-device deterministic heuristics (keyword frequency, Jaccard overlap, regex patterns) replace cloud LLMs for zero-API privacy; generated questions, titles, and cut suggestions should always be reviewed by the teacher.
