# Host Routes — LessonForge AI (Browser-Only PWA)

LessonForge AI requires **no external AI APIs**, **no API keys**, and **no cloud upload endpoints**. All video processing, audio analysis, speech recognition, content analysis, project storage, and MP4 export happen locally inside the user's browser.

When served by `server.ts` (for initial app delivery and local dev preview), only static hosting routes exist:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Returns `{ ok: true, service: "LessonForge AI (Browser-Only Local PWA)", externalAiRequired: false, ffmpegCoreAvailable: boolean, timestamp: string }`. |
| `GET` | `/ffmpeg/*` | Serves local single-threaded `@ffmpeg/core` JS/WASM assets (`ffmpeg-core.js`, `ffmpeg-core.wasm`) so the browser caches them for offline export. |
| `GET` | `/*` | Serves the Vite SPA / built `dist/` app shell, `manifest.webmanifest`, `sw.js`, and PWA icons. |

All former server-side AI proxy routes (`POST /api/ai/*`), `server/gemini.ts`, and `server/schemas.ts` have been removed.
