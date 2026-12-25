/**
 * Synthesizes a real, playable 12-second WebM test lesson recording in the browser
 * with clean chalkboard visuals and real speech-cadence audio tones + deliberate silent pauses
 * so educators can verify upload, playback, waveform, silence detection, cutting, overlays, and export
 * immediately without supplying a personal file.
 */
export async function createSyntheticTestRecording(): Promise<File> {
  const width = 960;
  const height = 540;
  const durationSec = 10;
  const fps = 24;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available.');

  const videoStream = canvas.captureStream(fps);

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  // Create clean voiced segments with deliberate pauses so silence detection has real targets
  const segments: Array<{ start: number; end: number; freq: number }> = [
    { start: 0.2, end: 2.3, freq: 240 },
    // Deliberate 1.8s pause from 2.3 to 4.1
    { start: 4.1, end: 6.4, freq: 280 },
    // Deliberate 1.6s pause from 6.4 to 8.0
    { start: 8.0, end: 9.7, freq: 220 },
  ];

  const now = audioCtx.currentTime;
  for (const seg of segments) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(seg.freq, now + seg.start);
    gain.gain.setValueAtTime(0.0001, now + seg.start);
    gain.gain.linearRampToValueAtTime(0.18, now + seg.start + 0.08);
    gain.gain.setValueAtTime(0.14, now + seg.end - 0.1);
    gain.gain.linearRampToValueAtTime(0.0001, now + seg.end);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now + seg.start);
    osc.stop(now + seg.end + 0.05);
  }

  const combined = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
    ? 'video/webm;codecs=vp8,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(combined, { mimeType, videoBitsPerSecond: 1_200_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
  });

  recorder.start(100);
  const startMs = performance.now();

  await new Promise<void>((resolve) => {
    const drawFrame = () => {
      const elapsed = (performance.now() - startMs) / 1000;
      const inPause = (elapsed >= 2.3 && elapsed < 4.1) || (elapsed >= 6.4 && elapsed < 8.0);

      // Clean dark studio chalkboard background
      ctx.fillStyle = '#13181E';
      ctx.fillRect(0, 0, width, height);

      // Subtle ruled board border
      ctx.strokeStyle = '#2A3340';
      ctx.lineWidth = 2;
      ctx.strokeRect(32, 32, width - 64, height - 64);

      // Title
      ctx.fillStyle = '#E09F3E';
      ctx.font = '600 18px sans-serif';
      ctx.fillText('TEST RECORDING  ·  NEWTON’S SECOND LAW', 64, 88);

      ctx.fillStyle = '#E8ECF2';
      ctx.font = '700 44px sans-serif';
      ctx.fillText('F = m · a', 64, 175);

      ctx.fillStyle = '#9BA4B2';
      ctx.font = '400 22px sans-serif';
      const label =
        elapsed < 2.3
          ? 'Segment 1: Defining Net Force'
          : elapsed < 4.1
          ? '[Intentional silent pause — 1.8s]'
          : elapsed < 6.4
          ? 'Segment 2: Mass and Acceleration Relationship'
          : elapsed < 8.0
          ? '[Intentional silent pause — 1.6s]'
          : 'Segment 3: Sample Problem Walkthrough';
      ctx.fillText(label, 64, 232);

      // Simple animated force arrow diagram
      const arrowLen = 120 + Math.sin(elapsed * 2.2) * 32;
      ctx.fillStyle = '#242C36';
      ctx.fillRect(140, 320, 120, 80);
      ctx.strokeStyle = '#E8ECF2';
      ctx.lineWidth = 2;
      ctx.strokeRect(140, 320, 120, 80);
      ctx.fillStyle = '#E8ECF2';
      ctx.font = '600 24px sans-serif';
      ctx.fillText('m', 190, 368);

      ctx.strokeStyle = inPause ? '#6F7887' : '#E09F3E';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(260, 360);
      ctx.lineTo(260 + arrowLen, 360);
      ctx.stroke();

      ctx.fillStyle = '#6F7887';
      ctx.font = '500 18px monospace';
      ctx.fillText(`t = ${elapsed.toFixed(2)}s / ${durationSec.toFixed(2)}s`, 64, height - 64);

      if (elapsed >= durationSec) {
        recorder.stop();
        resolve();
        return;
      }
      window.setTimeout(drawFrame, Math.round(1000 / fps));
    };
    drawFrame();
  });

  const blob = await donePromise;
  await audioCtx.close().catch(() => {});
  return new File([blob], 'lessonforge-test-recording.webm', { type: 'video/webm' });
}
