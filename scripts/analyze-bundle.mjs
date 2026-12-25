import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const DIST_DIR = path.resolve(process.cwd(), 'dist');

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else {
      const buf = fs.readFileSync(full);
      const ext = path.extname(entry.name);
      const compressible = ['.js', '.css', '.html', '.svg', '.webmanifest', '.json'].includes(ext);
      out.push({
        file: path.relative(DIST_DIR, full).replace(/\\/g, '/'),
        bytes: buf.length,
        gzipBytes: compressible ? zlib.gzipSync(buf).length : null,
      });
    }
  }
  return out;
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function mb(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error('dist/ not found. Run npm run build first.');
  process.exit(1);
}

const files = walk(DIST_DIR).sort((a, b) => b.bytes - a.bytes);
const totalBytes = files.reduce((s, f) => s + f.bytes, 0);

// Inspect index.html initial synchronous script/style tags
const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
const initialRefs = new Set();
for (const m of indexHtml.matchAll(/(?:src|href)="\/([^"]+)"/g)) {
  const ref = m[1];
  if (ref.endsWith('.js') || ref.endsWith('.css')) {
    initialRefs.add(ref);
  }
}
const initialAssets = files.filter((f) => initialRefs.has(f.file));
const initialRaw = initialAssets.reduce((s, f) => s + f.bytes, 0);
const initialGzip = initialAssets.reduce((s, f) => s + (f.gzipBytes ?? f.bytes), 0);

// Inspect Workbox precache list in sw.js
const swPath = path.join(DIST_DIR, 'sw.js');
const precachedUrls = new Set();
if (fs.existsSync(swPath)) {
  const swText = fs.readFileSync(swPath, 'utf8');
  for (const m of swText.matchAll(/url:\s*["']([^"']+)["']/g)) {
    precachedUrls.add(m[1]);
  }
}
const precachedAssets = files.filter((f) => precachedUrls.has(f.file));
const precacheBytes = precachedAssets.reduce((s, f) => s + f.bytes, 0);

// Check forbidden server-only modules in browser JS chunks
const jsFiles = files.filter((f) => f.file.endsWith('.js') && !f.file.startsWith('ffmpeg/'));
const leakMatches = [];
for (const jf of jsFiles) {
  const text = fs.readFileSync(path.join(DIST_DIR, jf.file), 'utf8');
  if (/onnxruntime-node/.test(text)) leakMatches.push(`${jf.file}: contains onnxruntime-node`);
  if (/require\(["']sharp["']\)/.test(text)) leakMatches.push(`${jf.file}: requires sharp`);
}

// Verify main entry bundle does not statically pull ffmpeg/whisper/onnxruntime
const mainChunk = initialAssets.find((f) => f.file.startsWith('assets/index-') && f.file.endsWith('.js'));
const mainText = mainChunk ? fs.readFileSync(path.join(DIST_DIR, mainChunk.file), 'utf8') : '';
const mainChecks = {
  hasStaticFFmpegWasm: /ffmpeg-core\.wasm/.test(mainText),
  hasStaticOrtWasm: /ort-wasm/.test(mainText),
  hasStaticWhisperWorkerRef: /whisperWorker-/.test(mainText),
  hasStaticTransformers: /@huggingface\/transformers/.test(mainText),
};

console.log('=== LESSONFORGE AI PRODUCTION BUNDLE REPORT ===');
console.log(`Total dist/ size: ${mb(totalBytes)} (${files.length} files)`);
console.log(`Initial app shell (index.html linked JS/CSS): ${kb(initialRaw)} raw / ${kb(initialGzip)} gzip`);
console.log(`Workbox precached on install: ${kb(precacheBytes)} (${precachedAssets.length} files)`);
console.log('\nInitial HTML Assets:');
for (const f of initialAssets) {
  console.log(`  - ${f.file}: ${kb(f.bytes)} (gz ${kb(f.gzipBytes ?? f.bytes)})`);
}
console.log('\nLargest Individual Files:');
for (const f of files.slice(0, 12)) {
  const gz = f.gzipBytes !== null ? ` (gz ${kb(f.gzipBytes)})` : '';
  const tag = precachedUrls.has(f.file) ? '[precached]' : '[lazy / runtime]';
  console.log(`  - ${f.file}: ${kb(f.bytes)}${gz} ${tag}`);
}
console.log('\nStatic Isolation Checks (Main Entry Chunk):', JSON.stringify(mainChecks));
console.log('Node-only Leaks:', leakMatches.length === 0 ? 'NONE' : leakMatches.join(', '));
console.log('Precached Files:', Array.from(precachedUrls).sort().join(', '));
