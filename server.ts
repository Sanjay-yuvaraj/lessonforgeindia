import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isProduction = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Serve locally bundled @ffmpeg/core single-threaded WASM files
const ffmpegSourceDir = path.resolve(__dirname, 'node_modules/@ffmpeg/core/dist/esm');
const ffmpegDistDir = path.resolve(__dirname, 'dist/ffmpeg');

app.get('/ffmpeg/:file', (req: Request, res: Response) => {
  const filename = path.basename(String(req.params.file || ''));
  if (!['ffmpeg-core.js', 'ffmpeg-core.wasm'].includes(filename)) {
    res.status(404).end();
    return;
  }
  const candidate = fs.existsSync(path.join(ffmpegDistDir, filename))
    ? path.join(ffmpegDistDir, filename)
    : path.join(ffmpegSourceDir, filename);
  const resolved = path.resolve(candidate);
  const allowedBase =
    resolved.startsWith(ffmpegDistDir + path.sep) || resolved.startsWith(ffmpegSourceDir + path.sep);
  if (!allowedBase || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'FFmpeg asset not available' });
    return;
  }
  if (filename.endsWith('.wasm')) {
    res.setHeader('Content-Type', 'application/wasm');
  } else {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  }
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.sendFile(resolved);
});

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'LessonForge AI (Browser-Only Local PWA)',
    externalAiRequired: false,
    ffmpegCoreAvailable:
      fs.existsSync(path.join(ffmpegDistDir, 'ffmpeg-core.wasm')) ||
      fs.existsSync(path.join(ffmpegSourceDir, 'ffmpeg-core.wasm')),
    timestamp: new Date().toISOString(),
  });
});

async function startServer() {
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`LessonForge AI PWA host running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start host server:', err);
  process.exit(1);
});
