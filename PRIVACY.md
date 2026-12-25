# Privacy & Local-First Guarantee — LessonForge AI

- **Zero Cloud Uploads**: Original lesson recordings, extracted audio, waveforms, transcripts, subtitles, overlays, edit decisions, and exported MP4 videos never leave the teacher's browser.
- **Zero External AI APIs**: LessonForge AI does not call paid or external AI inference APIs and never asks for API keys.
- **Browser-Managed Storage**: Projects and video blobs live in local IndexedDB (`lessonforge_db`). Whisper ONNX weights downloaded by the user live in browser-managed Cache Storage (`transformers-cache`) and can be deleted at any time from **Settings**.
- **One-Time Network Requirement for Models**: Downloading a Whisper ONNX speech model (~75 MB–250 MB) requires an internet connection the first time. After caching completes, speech recognition runs locally inside a Web Worker with no network requests.
- **Teacher Control**: AI analysis and silence detection only *propose* edits (`approvalState: "suggested"`). Nothing is deleted or cut until the teacher explicitly approves it.
- **Data Removal**: Teachers can delete individual recordings/projects, remove cached Whisper models, or wipe all local browser data from **Settings**.
