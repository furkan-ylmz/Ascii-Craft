import { ArrayBufferTarget as Mp4ArrayBufferTarget, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmArrayBufferTarget, Muxer as WebmMuxer } from 'webm-muxer';
import { EXPORT_RESOLUTIONS } from './presets';
import type {
  ExportFormat,
  ExportJobInput,
  ExportQualityId,
  ExportResolutionId,
  ExportResult,
  MediaAsset,
} from './types';
import { WebGLAsciiEngine } from './WebGLAsciiEngine';

interface PreparedExportSource {
  sourceVideo: HTMLVideoElement | null;
  loadedImg: HTMLImageElement | null;
}

function makeEven(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

/** Resolve pixel dimensions for an export resolution & quality tier, ensuring even dimensions for video codecs. */
export function resolveExportDimensions(
  resolutionId: ExportResolutionId,
  media: MediaAsset,
  qualityId: ExportQualityId = 'standard',
  format: ExportFormat = 'png',
  fallbackWidth = 1280,
  fallbackHeight = 720
): { width: number; height: number } {
  const preset = EXPORT_RESOLUTIONS.find((r) => r.id === resolutionId);
  const baseW =
    preset && preset.width && preset.height
      ? preset.width
      : media.width && media.width > 0
        ? media.width
        : fallbackWidth;
  const baseH =
    preset && preset.width && preset.height
      ? preset.height
      : media.height && media.height > 0
        ? media.height
        : fallbackHeight;

  const longEdge = Math.max(baseW, baseH, 1);
  let targetScale = 1;
  if (qualityId === 'high-2k') {
    targetScale = Math.max(1, 2560 / longEdge);
  } else if (qualityId === 'ultra-4k') {
    targetScale = Math.max(1, 3840 / longEdge);
  } else if (qualityId === 'max-5k') {
    targetScale = Math.max(1, (format === 'png' ? 5120 : 3840) / longEdge);
  }

  let w = baseW * targetScale;
  let h = baseH * targetScale;

  // Keep video inside H.264 Level 5.1/5.2 & VP9 Level 5.1 area limits; allow up to 16 MP for PNG
  const maxEdge = format === 'png' ? 5120 : 3840;
  const maxPixels = format === 'png' ? 16_777_216 : 8_847_360;

  const curLong = Math.max(w, h);
  if (curLong > maxEdge) {
    const k = maxEdge / curLong;
    w *= k;
    h *= k;
  }

  const area = w * h;
  if (area > maxPixels) {
    const k = Math.sqrt(maxPixels / area);
    w *= k;
    h *= k;
  }

  return { width: makeEven(w), height: makeEven(h) };
}

/** Recommend an appropriate video bitrate (Mbps) based on output pixel area and FPS. */
export function getRecommendedBitrateMbps(
  width: number,
  height: number,
  fps: number
): number {
  const pixels = width * height;
  const highFps = fps >= 50;
  if (pixels <= 1_200_000) return highFps ? 12 : 8;
  if (pixels <= 2_500_000) return highFps ? 18 : 12;
  if (pixels <= 5_500_000) return highFps ? 28 : 20;
  return highFps ? 38 : 30;
}

function computeExportAtlasFontSize(width: number, cols: number): number {
  const cellPx = width / Math.max(cols, 8);
  return Math.min(144, Math.max(64, Math.ceil(cellPx * 2.5)));
}

function buildOutputFilename(
  media: MediaAsset,
  ext: string,
  width: number,
  height: number
): string {
  const rawBase = media.name.replace(/\.[^/.]+$/, '').trim() || 'ascii-studio';
  const safeBase =
    rawBase
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'ascii-studio';
  return `${safeBase}-ascii-${width}x${height}.${ext}`;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Dışa aktarma iptal edildi.', 'AbortError');
  }
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

async function readMediaArrayBuffer(media: MediaAsset): Promise<ArrayBuffer | null> {
  if (media.file) {
    return media.file.arrayBuffer();
  }
  if (media.url) {
    const response = await fetch(media.url);
    return response.arrayBuffer();
  }
  return null;
}

function disposeHiddenVideo(video: HTMLVideoElement | null): void {
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
}

async function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Dışa aktarma için fotoğraf yüklenemedi.'));
    img.src = url;
  });
}

async function createHiddenExportVideo(url: string): Promise<HTMLVideoElement> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';

    const onReady = () => {
      cleanup();
      resolve(video);
    };
    const onError = () => {
      cleanup();
      reject(new Error('Dışa aktarma için video kaynağı yüklenemedi.'));
    };
    const cleanup = () => {
      video.removeEventListener('loadeddata', onReady);
      video.removeEventListener('error', onError);
    };

    video.addEventListener('loadeddata', onReady);
    video.addEventListener('error', onError);
    video.src = url;
    video.load();
  });
}

async function seekVideoFrame(
  video: HTMLVideoElement,
  targetTimeSec: number,
  signal?: AbortSignal
): Promise<void> {
  checkAborted(signal);
  const clamped = Math.max(0, targetTimeSec);
  if (Math.abs(video.currentTime - clamped) < 0.0005 && video.readyState >= 2) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const onSeeked = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };
    const onError = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error('Video karesine atlanırken hata oluştu.'));
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new DOMException('Dışa aktarma iptal edildi.', 'AbortError'));
    };
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      signal?.removeEventListener('abort', onAbort);
    };

    video.addEventListener('seeked', onSeeked);
    video.addEventListener('error', onError);
    signal?.addEventListener('abort', onAbort, { once: true });
    video.currentTime = clamped;
  });
}

async function prepareSourceForEngine(
  engine: WebGLAsciiEngine,
  media: MediaAsset,
  liveVideoElement: HTMLVideoElement | null,
  existingVideo: HTMLVideoElement | null = null,
  existingImg: HTMLImageElement | null = null
): Promise<PreparedExportSource> {
  if (media.kind === 'webcam') {
    if (!liveVideoElement || liveVideoElement.readyState < 2) {
      throw new Error('Canlı kamera akışı dışa aktarma için hazır değil.');
    }
    return { sourceVideo: null, loadedImg: null };
  }

  if (media.kind === 'image' && media.url) {
    const loadedImg = existingImg ?? (await loadImageFromUrl(media.url));
    engine.updateSourceFromElement(loadedImg, 'image');
    return { sourceVideo: null, loadedImg };
  }

  if (media.kind === 'video' && media.url) {
    const sourceVideo = existingVideo ?? (await createHiddenExportVideo(media.url));
    return { sourceVideo, loadedImg: null };
  }

  engine.useTestPattern();
  return { sourceVideo: null, loadedImg: null };
}

async function renderFrameForExport(
  engine: WebGLAsciiEngine,
  media: MediaAsset,
  source: PreparedExportSource,
  liveVideoElement: HTMLVideoElement | null,
  frameIndex: number,
  fps: number,
  totalDurationSec: number,
  startPerfMs: number,
  signal?: AbortSignal
): Promise<void> {
  const timeSec = Math.min(frameIndex / fps, Math.max(0, totalDurationSec - 0.001));

  if (media.kind === 'webcam' && liveVideoElement) {
    const targetWallMs = startPerfMs + (frameIndex * 1000) / fps;
    const waitMs = targetWallMs - performance.now();
    if (waitMs > 4) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, waitMs));
    }
    checkAborted(signal);
    engine.updateSourceFromElement(liveVideoElement, 'webcam');
  } else if (source.sourceVideo) {
    await seekVideoFrame(source.sourceVideo, timeSec, signal);
    engine.updateSourceFromElement(source.sourceVideo, 'video');
  } else if (source.loadedImg) {
    engine.updateSourceFromElement(source.loadedImg, 'image');
  }

  engine.render(timeSec * 1000);
}

async function decodeVideoAudioBuffer(media: MediaAsset): Promise<AudioBuffer | null> {
  if (media.kind !== 'video') return null;
  try {
    const arrayBuffer = await readMediaArrayBuffer(media);
    if (!arrayBuffer) return null;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const audioCtx = new AudioCtx();
    try {
      return await audioCtx.decodeAudioData(arrayBuffer);
    } finally {
      await audioCtx.close().catch(() => {});
    }
  } catch {
    // Video has no audio stream or audio codec cannot be decoded by Web Audio
    return null;
  }
}

async function findSupportedVideoConfig(
  format: 'mp4' | 'webm',
  width: number,
  height: number,
  fps: number,
  bitrateBps: number
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }

  const isHighRes = width * height > 2_073_600;
  const candidates =
    format === 'mp4'
      ? isHighRes
        ? [
            'avc1.640034',
            'avc1.640033',
            'avc1.640032',
            'avc1.4d0034',
            'avc1.4d0033',
            'avc1.64002a',
            'avc1.640028',
            'avc1.4d002a',
            'avc1.42002a',
          ]
        : [
            'avc1.64002a',
            'avc1.640028',
            'avc1.640033',
            'avc1.4d002a',
            'avc1.4d0028',
            'avc1.42002a',
            'avc1.420028',
            'avc1.42001f',
          ]
      : isHighRes
        ? [
            'vp09.00.51.08',
            'vp09.00.50.08',
            'vp09.00.41.08',
            'vp09.00.10.08',
            'vp8',
          ]
        : [
            'vp09.00.41.08',
            'vp09.00.31.08',
            'vp09.00.10.08',
            'vp8',
          ];

  for (const codec of candidates) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate: bitrateBps,
      framerate: fps,
      ...(format === 'mp4' ? { avc: { format: 'avc' as const } } : {}),
    };
    try {
      const support = await VideoEncoder.isConfigSupported(config);
      if (support.supported && support.config) {
        return support.config;
      }
    } catch {
      // Try next codec string
    }
  }
  return null;
}

async function findSupportedAudioConfig(
  format: 'mp4' | 'webm',
  audioBuffer: AudioBuffer
): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') {
    return null;
  }

  const channels = Math.min(Math.max(audioBuffer.numberOfChannels, 1), 2);
  const config: AudioEncoderConfig = {
    codec: format === 'mp4' ? 'mp4a.40.2' : 'opus',
    sampleRate: audioBuffer.sampleRate,
    numberOfChannels: channels,
    bitrate: 128_000,
  };

  try {
    const support = await AudioEncoder.isConfigSupported(config);
    return support.supported && support.config ? support.config : null;
  } catch {
    return null;
  }
}

async function encodeAudioBuffer(
  audioEncoder: AudioEncoder,
  audioBuffer: AudioBuffer,
  maxDurationSec: number,
  signal?: AbortSignal
): Promise<void> {
  const sampleRate = audioBuffer.sampleRate;
  const channels = Math.min(Math.max(audioBuffer.numberOfChannels, 1), 2);
  const totalSamples = Math.min(
    audioBuffer.length,
    Math.floor(maxDurationSec * sampleRate)
  );
  const chunkSize = 1024;

  const channelData: Float32Array[] = [];
  for (let ch = 0; ch < channels; ch++) {
    channelData.push(audioBuffer.getChannelData(ch));
  }

  for (let offset = 0; offset < totalSamples; offset += chunkSize) {
    checkAborted(signal);
    const frameCount = Math.min(chunkSize, totalSamples - offset);
    const planar = new Float32Array(frameCount * channels);
    for (let ch = 0; ch < channels; ch++) {
      planar.set(
        channelData[ch].subarray(offset, offset + frameCount),
        ch * frameCount
      );
    }

    const audioData = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: frameCount,
      numberOfChannels: channels,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: planar,
    });

    try {
      audioEncoder.encode(audioData);
    } finally {
      audioData.close();
    }

    while (audioEncoder.encodeQueueSize > 16) {
      checkAborted(signal);
      await yieldToUi();
    }
  }
}

async function createLoadedFFmpeg(signal?: AbortSignal) {
  const [{ FFmpeg }, { toBlobURL }] = await Promise.all([
    import('@ffmpeg/ffmpeg'),
    import('@ffmpeg/util'),
  ]);

  const ffmpeg = new FFmpeg();
  const baseURL = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';

  const [coreURL, wasmURL] = await Promise.all([
    toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
    toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
  ]);

  checkAborted(signal);
  await ffmpeg.load({ coreURL, wasmURL }, { signal });
  return ffmpeg;
}

async function muxAudioWithFFmpeg(
  silentMp4Bytes: Uint8Array,
  media: MediaAsset,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const origBuffer = await readMediaArrayBuffer(media);
  if (!origBuffer) {
    return silentMp4Bytes;
  }

  const ffmpeg = await createLoadedFFmpeg(signal);
  const origBytes = new Uint8Array(origBuffer);

  try {
    await ffmpeg.writeFile('video_only.mp4', silentMp4Bytes);
    await ffmpeg.writeFile('original_input', origBytes);

    const code = await ffmpeg.exec(
      [
        '-i',
        'video_only.mp4',
        '-i',
        'original_input',
        '-map',
        '0:v:0',
        '-map',
        '1:a:0?',
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-shortest',
        '-movflags',
        '+faststart',
        'output.mp4',
      ],
      undefined,
      { signal }
    );

    if (code !== 0) {
      return silentMp4Bytes;
    }

    const out = await ffmpeg.readFile('output.mp4');
    return out instanceof Uint8Array ? new Uint8Array(out) : silentMp4Bytes;
  } finally {
    await ffmpeg.deleteFile('video_only.mp4').catch(() => {});
    await ffmpeg.deleteFile('original_input').catch(() => {});
    await ffmpeg.deleteFile('output.mp4').catch(() => {});
    ffmpeg.terminate();
  }
}

async function exportPngInternal({
  recipe,
  media,
  options,
  snapshotTimeSec = 0,
  liveVideoElement = null,
  mirrorHorizontal = false,
  onProgress,
  signal,
}: ExportJobInput): Promise<ExportResult> {
  checkAborted(signal);
  const { width, height } = resolveExportDimensions(
    options.resolutionId,
    media,
    options.qualityId,
    'png'
  );

  onProgress?.({
    phase: 'rendering',
    currentFrame: 0,
    totalFrames: 1,
    percent: 25,
    etaSeconds: null,
    message: `${width}×${height} PNG karesi işleniyor...`,
    encoderUsed: 'png',
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const engine = new WebGLAsciiEngine(canvas, recipe, {
    fontSize: computeExportAtlasFontSize(width, recipe.cols),
  });
  let sourceVideo: HTMLVideoElement | null = null;

  try {
    engine.resize(width, height);
    engine.setFitMode(options.fitMode);
    engine.setMirrorHorizontal(mirrorHorizontal);

    if (media.kind === 'webcam') {
      if (!liveVideoElement || liveVideoElement.readyState < 2) {
        throw new Error('Canlı kamera görüntüsü henüz hazır değil.');
      }
      engine.updateSourceFromElement(liveVideoElement, 'webcam');
      engine.render(performance.now());
    } else if (media.kind === 'image' && media.url) {
      const img = await loadImageFromUrl(media.url);
      checkAborted(signal);
      engine.updateSourceFromElement(img, 'image');
      engine.render(0);
    } else if (media.kind === 'video' && media.url) {
      sourceVideo = await createHiddenExportVideo(media.url);
      await seekVideoFrame(sourceVideo, snapshotTimeSec, signal);
      engine.updateSourceFromElement(sourceVideo, 'video');
      engine.render(snapshotTimeSec * 1000);
    } else {
      engine.useTestPattern();
      engine.render(snapshotTimeSec * 1000);
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error('PNG görüntüsü oluşturulamadı.'));
        },
        'image/png',
        1.0
      );
    });

    onProgress?.({
      phase: 'done',
      currentFrame: 1,
      totalFrames: 1,
      percent: 100,
      etaSeconds: 0,
      message: 'PNG dışa aktarma tamamlandı.',
      encoderUsed: 'png',
    });

    return {
      blob,
      filename: buildOutputFilename(media, 'png', width, height),
      width,
      height,
      mimeType: 'image/png',
      encoderUsed: 'png',
    };
  } finally {
    disposeHiddenVideo(sourceVideo);
    engine.dispose();
  }
}

async function exportWithFFmpegFallback(
  input: ExportJobInput,
  width: number,
  height: number,
  totalDurationSec: number
): Promise<ExportResult> {
  const {
    recipe,
    media,
    options,
    liveVideoElement = null,
    mirrorHorizontal = false,
    onProgress,
    signal,
  } = input;
  const fps = Math.max(1, Math.round(options.fps));
  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));
  const format = options.format === 'webm' ? 'webm' : 'mp4';

  onProgress?.({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames,
    percent: 2,
    etaSeconds: null,
    message: 'FFmpeg.wasm motoru hazırlanıyor...',
    encoderUsed: 'ffmpeg',
  });

  const ffmpeg = await createLoadedFFmpeg(signal);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const engine = new WebGLAsciiEngine(canvas, recipe, {
    fontSize: computeExportAtlasFontSize(width, recipe.cols),
  });

  let prepared: PreparedExportSource = { sourceVideo: null, loadedImg: null };
  const writtenFiles: string[] = [];

  try {
    engine.resize(width, height);
    engine.setFitMode(options.fitMode);
    engine.setMirrorHorizontal(mirrorHorizontal);
    prepared = await prepareSourceForEngine(engine, media, liveVideoElement);

    const startTime = performance.now();
    for (let i = 0; i < totalFrames; i++) {
      checkAborted(signal);
      await renderFrameForExport(
        engine,
        media,
        prepared,
        liveVideoElement,
        i,
        fps,
        totalDurationSec,
        startTime,
        signal
      );

      const frameBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Kare yakalanamadı.'))),
          'image/png'
        );
      });
      const frameName = `f_${String(i).padStart(5, '0')}.png`;
      await ffmpeg.writeFile(frameName, new Uint8Array(await frameBlob.arrayBuffer()));
      writtenFiles.push(frameName);

      const elapsedSec = (performance.now() - startTime) / 1000;
      const avgPerFrame = elapsedSec / (i + 1);
      const etaSeconds = Math.max(0, Math.round(avgPerFrame * (totalFrames - i - 1)));
      const percent = Math.min(75, Math.round(((i + 1) / totalFrames) * 75));

      onProgress?.({
        phase: 'rendering',
        currentFrame: i + 1,
        totalFrames,
        percent,
        etaSeconds,
        message: `Kare ${i + 1} / ${totalFrames} render ediliyor (FFmpeg)...`,
        encoderUsed: 'ffmpeg',
      });

      if (i % 4 === 0) await yieldToUi();
    }

    onProgress?.({
      phase: 'muxing',
      currentFrame: totalFrames,
      totalFrames,
      percent: 82,
      etaSeconds: null,
      message: 'FFmpeg ile video kodlanıyor ve ses birleştiriliyor...',
      encoderUsed: 'ffmpeg',
    });

    const args: string[] = ['-framerate', String(fps), '-i', 'f_%05d.png'];
    let hasOrigInput = false;
    if (options.includeAudio && media.kind === 'video') {
      const origBuffer = await readMediaArrayBuffer(media);
      if (origBuffer) {
        await ffmpeg.writeFile('orig_media', new Uint8Array(origBuffer));
        writtenFiles.push('orig_media');
        hasOrigInput = true;
        args.push('-i', 'orig_media');
      }
    }

    const bitrateStr = `${Math.round(options.bitrateMbps * 1000)}k`;
    if (format === 'mp4') {
      args.push(
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-preset',
        'medium',
        '-b:v',
        bitrateStr
      );
      if (hasOrigInput) {
        args.push('-map', '0:v:0', '-map', '1:a:0?', '-c:a', 'aac', '-b:a', '128k', '-shortest');
      }
      args.push('-movflags', '+faststart', 'out.mp4');
    } else {
      args.push('-c:v', 'libvpx', '-b:v', bitrateStr);
      if (hasOrigInput) {
        args.push('-map', '0:v:0', '-map', '1:a:0?', '-c:a', 'libopus', '-shortest');
      }
      args.push('out.webm');
    }

    const outName = format === 'mp4' ? 'out.mp4' : 'out.webm';
    const exitCode = await ffmpeg.exec(args, undefined, { signal });
    if (exitCode !== 0) {
      throw new Error(`FFmpeg kodlama hatası (kod: ${exitCode}).`);
    }

    const data = await ffmpeg.readFile(outName);
    writtenFiles.push(outName);
    const bytes = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array();
    const mimeType = format === 'mp4' ? 'video/mp4' : 'video/webm';

    onProgress?.({
      phase: 'done',
      currentFrame: totalFrames,
      totalFrames,
      percent: 100,
      etaSeconds: 0,
      message: 'Dışa aktarma tamamlandı.',
      encoderUsed: 'ffmpeg',
    });

    return {
      blob: new Blob([bytes], { type: mimeType }),
      filename: buildOutputFilename(media, format, width, height),
      width,
      height,
      mimeType,
      encoderUsed: 'ffmpeg',
    };
  } finally {
    disposeHiddenVideo(prepared.sourceVideo);
    engine.dispose();
    for (const f of writtenFiles) {
      await ffmpeg.deleteFile(f).catch(() => {});
    }
    ffmpeg.terminate();
  }
}

/** Export the current ASCII studio composition as PNG, MP4 (H.264), or WebM with audio preservation. */
export async function exportAsciiMedia(input: ExportJobInput): Promise<ExportResult> {
  const {
    recipe,
    media,
    options,
    liveVideoElement = null,
    mirrorHorizontal = false,
    onProgress,
    signal,
  } = input;
  checkAborted(signal);

  if (options.format === 'png') {
    return exportPngInternal(input);
  }

  const format = options.format;
  const { width, height } = resolveExportDimensions(
    options.resolutionId,
    media,
    options.qualityId,
    format
  );
  const fps = Math.max(1, Math.round(options.fps));
  const bitrateBps = Math.round(options.bitrateMbps * 1_000_000);

  let sourceVideo: HTMLVideoElement | null = null;
  let loadedImg: HTMLImageElement | null = null;

  onProgress?.({
    phase: 'preparing',
    currentFrame: 0,
    totalFrames: 1,
    percent: 2,
    etaSeconds: null,
    message: 'Video kaynağı ve kodlayıcı hazırlanıyor...',
  });

  let totalDurationSec = Math.max(1, options.durationSeconds);
  if (media.kind === 'webcam') {
    if (!liveVideoElement || liveVideoElement.readyState < 2) {
      throw new Error('Canlı kamera akışı dışa aktarma için hazır değil.');
    }
  } else if (media.kind === 'video' && media.url) {
    sourceVideo = await createHiddenExportVideo(media.url);
    if (Number.isFinite(sourceVideo.duration) && sourceVideo.duration > 0) {
      totalDurationSec = sourceVideo.duration;
    }
  } else if (media.kind === 'image' && media.url) {
    loadedImg = await loadImageFromUrl(media.url);
  }

  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));
  const videoConfig = await findSupportedVideoConfig(
    format,
    width,
    height,
    fps,
    bitrateBps
  );

  if (!videoConfig) {
    disposeHiddenVideo(sourceVideo);
    return exportWithFFmpegFallback(input, width, height, totalDurationSec);
  }

  const audioBuffer =
    options.includeAudio && media.kind === 'video'
      ? await decodeVideoAudioBuffer(media)
      : null;

  checkAborted(signal);

  const audioConfig = audioBuffer
    ? await findSupportedAudioConfig(format, audioBuffer)
    : null;

  const needsFFmpegAudioMux =
    format === 'mp4' && Boolean(audioBuffer) && !audioConfig;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const engine = new WebGLAsciiEngine(canvas, recipe, {
    fontSize: computeExportAtlasFontSize(width, recipe.cols),
  });

  let encoderError: Error | null = null;
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;

  try {
    engine.resize(width, height);
    engine.setFitMode(options.fitMode);
    engine.setMirrorHorizontal(mirrorHorizontal);
    const prepared = await prepareSourceForEngine(
      engine,
      media,
      liveVideoElement,
      sourceVideo,
      loadedImg
    );
    sourceVideo = prepared.sourceVideo;
    loadedImg = prepared.loadedImg;

    const mp4Target = format === 'mp4' ? new Mp4ArrayBufferTarget() : null;
    const webmTarget = format === 'webm' ? new WebmArrayBufferTarget() : null;

    const mp4Muxer =
      mp4Target !== null
        ? new Mp4Muxer({
            target: mp4Target,
            video: { codec: 'avc', width, height, frameRate: fps },
            audio: audioConfig
              ? {
                  codec: 'aac',
                  numberOfChannels: audioConfig.numberOfChannels,
                  sampleRate: audioConfig.sampleRate,
                }
              : undefined,
            fastStart: 'in-memory',
            firstTimestampBehavior: 'offset',
          })
        : null;

    const webmMuxer =
      webmTarget !== null
        ? new WebmMuxer({
            target: webmTarget,
            video: {
              codec: videoConfig.codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8',
              width,
              height,
              frameRate: fps,
            },
            audio: audioConfig
              ? {
                  codec: 'A_OPUS',
                  numberOfChannels: audioConfig.numberOfChannels,
                  sampleRate: audioConfig.sampleRate,
                }
              : undefined,
            firstTimestampBehavior: 'offset',
          })
        : null;

    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        if (mp4Muxer) mp4Muxer.addVideoChunk(chunk, meta);
        if (webmMuxer) webmMuxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error(String(err));
      },
    });
    videoEncoder.configure(videoConfig);

    if (audioConfig) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          if (mp4Muxer) mp4Muxer.addAudioChunk(chunk, meta);
          if (webmMuxer) webmMuxer.addAudioChunk(chunk, meta);
        },
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure(audioConfig);
    }

    const frameDurationUs = Math.round(1_000_000 / fps);
    const startPerf = performance.now();

    for (let i = 0; i < totalFrames; i++) {
      checkAborted(signal);
      if (encoderError) throw encoderError;

      await renderFrameForExport(
        engine,
        media,
        prepared,
        liveVideoElement,
        i,
        fps,
        totalDurationSec,
        startPerf,
        signal
      );

      const frame = new VideoFrame(canvas, {
        timestamp: i * frameDurationUs,
        duration: frameDurationUs,
      });

      try {
        videoEncoder.encode(frame, { keyFrame: i % (fps * 2) === 0 });
      } finally {
        frame.close();
      }

      while (videoEncoder.encodeQueueSize > 8) {
        checkAborted(signal);
        if (encoderError) throw encoderError;
        await yieldToUi();
      }

      const elapsedSec = (performance.now() - startPerf) / 1000;
      const avgPerFrame = elapsedSec / (i + 1);
      const etaSeconds = Math.max(0, Math.round(avgPerFrame * (totalFrames - i - 1)));
      const maxRenderPct = audioEncoder || needsFFmpegAudioMux ? 85 : 95;
      const percent = Math.min(
        maxRenderPct,
        Math.max(3, Math.round(((i + 1) / totalFrames) * maxRenderPct))
      );

      onProgress?.({
        phase: 'rendering',
        currentFrame: i + 1,
        totalFrames,
        percent,
        etaSeconds,
        message: `Kare ${i + 1} / ${totalFrames} WebGL2 ile işleniyor...`,
        encoderUsed: 'webcodecs',
      });

      if (i % 3 === 0) {
        await yieldToUi();
      }
    }

    if (audioEncoder && audioBuffer) {
      onProgress?.({
        phase: 'encoding-audio',
        currentFrame: totalFrames,
        totalFrames,
        percent: 90,
        etaSeconds: 1,
        message: 'Orijinal ses kanalı (AAC/Opus) kodlanıyor...',
        encoderUsed: 'webcodecs',
      });
      await encodeAudioBuffer(audioEncoder, audioBuffer, totalDurationSec, signal);
      await audioEncoder.flush();
    }

    onProgress?.({
      phase: 'muxing',
      currentFrame: totalFrames,
      totalFrames,
      percent: 95,
      etaSeconds: 0,
      message: 'MP4/WebM kapsayıcısı tamamlanıyor...',
      encoderUsed: 'webcodecs',
    });

    await videoEncoder.flush();
    if (encoderError) throw encoderError;

    let finalBytes: Uint8Array;
    if (mp4Muxer && mp4Target) {
      mp4Muxer.finalize();
      finalBytes = new Uint8Array(mp4Target.buffer);
      if (needsFFmpegAudioMux) {
        onProgress?.({
          phase: 'encoding-audio',
          currentFrame: totalFrames,
          totalFrames,
          percent: 96,
          etaSeconds: 2,
          message: 'Orijinal ses kanalı FFmpeg ile birleştiriliyor...',
          encoderUsed: 'ffmpeg',
        });
        finalBytes = await muxAudioWithFFmpeg(finalBytes, media, signal);
      }
    } else if (webmMuxer && webmTarget) {
      webmMuxer.finalize();
      finalBytes = new Uint8Array(webmTarget.buffer);
    } else {
      throw new Error('Çıktı tamponu oluşturulamadı.');
    }

    const mimeType = format === 'mp4' ? 'video/mp4' : 'video/webm';
    onProgress?.({
      phase: 'done',
      currentFrame: totalFrames,
      totalFrames,
      percent: 100,
      etaSeconds: 0,
      message: 'Dışa aktarma tamamlandı.',
      encoderUsed: needsFFmpegAudioMux ? 'ffmpeg' : 'webcodecs',
    });

    return {
      blob: new Blob([new Uint8Array(finalBytes)], { type: mimeType }),
      filename: buildOutputFilename(media, format, width, height),
      width,
      height,
      mimeType,
      encoderUsed: needsFFmpegAudioMux ? 'ffmpeg' : 'webcodecs',
    };
  } finally {
    if (videoEncoder && videoEncoder.state !== 'closed') {
      videoEncoder.close();
    }
    if (audioEncoder && audioEncoder.state !== 'closed') {
      audioEncoder.close();
    }
    disposeHiddenVideo(sourceVideo);
    engine.dispose();
  }
}
