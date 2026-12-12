import { ArrayBufferTarget as Mp4ArrayBufferTarget, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmArrayBufferTarget, Muxer as WebmMuxer } from 'webm-muxer';
import { WebGLAsciiEngine } from './WebGLAsciiEngine';
import type {
  AsciiRecipe,
  ExportOptions,
  ExportProgress,
  ExportResolutionId,
  ExportResolutionPreset,
  MediaAsset,
} from './types';

export const EXPORT_RESOLUTIONS: ExportResolutionPreset[] = [
  {
    id: 'original',
    label: 'Orijinal Boyut',
    aspectLabel: 'Kaynak',
    width: null,
    height: null,
  },
  {
    id: 'reels-9-16',
    label: 'Instagram Reels',
    aspectLabel: '9:16',
    width: 1080,
    height: 1920,
  },
  {
    id: 'post-4-5',
    label: 'Instagram Post',
    aspectLabel: '4:5',
    width: 1080,
    height: 1350,
  },
  {
    id: 'square-1-1',
    label: 'Kare',
    aspectLabel: '1:1',
    width: 1080,
    height: 1080,
  },
];

export interface ExportResult {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  mimeType: string;
  encoderUsed: 'webcodecs' | 'ffmpeg' | 'png';
}

export interface ExportJobInput {
  recipe: AsciiRecipe;
  media: MediaAsset;
  options: ExportOptions;
  snapshotTimeSec?: number;
  liveVideoElement?: HTMLVideoElement | null;
  mirrorHorizontal?: boolean;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}

function makeEven(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

export function resolveExportDimensions(
  resolutionId: ExportResolutionId,
  media: MediaAsset,
  fallbackWidth = 1280,
  fallbackHeight = 720
): { width: number; height: number } {
  const preset = EXPORT_RESOLUTIONS.find((r) => r.id === resolutionId);
  if (preset && preset.width && preset.height) {
    return { width: preset.width, height: preset.height };
  }
  const rawW = media.width && media.width > 0 ? media.width : fallbackWidth;
  const rawH = media.height && media.height > 0 ? media.height : fallbackHeight;
  return { width: makeEven(rawW), height: makeEven(rawH) };
}

function buildOutputFilename(media: MediaAsset, ext: string): string {
  const rawBase = media.name.replace(/\.[^/.]+$/, '').trim() || 'ascii-studio';
  const safeBase = rawBase
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'ascii-studio';
  return `${safeBase}-ascii.${ext}`;
}

function checkAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Dışa aktarma iptal edildi.', 'AbortError');
  }
}

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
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

async function decodeVideoAudioBuffer(media: MediaAsset): Promise<AudioBuffer | null> {
  if (media.kind !== 'video') return null;
  try {
    let arrayBuffer: ArrayBuffer;
    if (media.file) {
      arrayBuffer = await media.file.arrayBuffer();
    } else if (media.url) {
      const response = await fetch(media.url);
      arrayBuffer = await response.arrayBuffer();
    } else {
      return null;
    }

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

  const candidates =
    format === 'mp4'
      ? [
          'avc1.64002a',
          'avc1.640028',
          'avc1.4d002a',
          'avc1.4d0028',
          'avc1.42002a',
          'avc1.420028',
          'avc1.42001f',
        ]
      : ['vp09.00.10.08', 'vp8'];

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
  if (!media.file && !media.url) {
    return silentMp4Bytes;
  }

  const ffmpeg = await createLoadedFFmpeg(signal);
  const origBytes = media.file
    ? new Uint8Array(await media.file.arrayBuffer())
    : new Uint8Array(await (await fetch(media.url!)).arrayBuffer());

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
  const { width, height } = resolveExportDimensions(options.resolutionId, media);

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

  const engine = new WebGLAsciiEngine(canvas, recipe);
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
      filename: buildOutputFilename(media, 'png'),
      width,
      height,
      mimeType: 'image/png',
      encoderUsed: 'png',
    };
  } finally {
    if (sourceVideo) {
      sourceVideo.pause();
      sourceVideo.removeAttribute('src');
      sourceVideo.load();
    }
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
  const engine = new WebGLAsciiEngine(canvas, recipe);

  let sourceVideo: HTMLVideoElement | null = null;
  let loadedImg: HTMLImageElement | null = null;
  const writtenFiles: string[] = [];

  try {
    engine.resize(width, height);
    engine.setFitMode(options.fitMode);
    engine.setMirrorHorizontal(mirrorHorizontal);

    if (media.kind === 'webcam') {
      if (!liveVideoElement || liveVideoElement.readyState < 2) {
        throw new Error('Canlı kamera akışı dışa aktarma için hazır değil.');
      }
    } else if (media.kind === 'image' && media.url) {
      loadedImg = await loadImageFromUrl(media.url);
      engine.updateSourceFromElement(loadedImg, 'image');
    } else if (media.kind === 'video' && media.url) {
      sourceVideo = await createHiddenExportVideo(media.url);
    } else {
      engine.useTestPattern();
    }

    const startTime = performance.now();
    for (let i = 0; i < totalFrames; i++) {
      checkAborted(signal);
      const t = Math.min(i / fps, Math.max(0, totalDurationSec - 0.001));

      if (media.kind === 'webcam' && liveVideoElement) {
        const targetWallMs = startTime + (i * 1000) / fps;
        const waitMs = targetWallMs - performance.now();
        if (waitMs > 4) {
          await new Promise<void>((r) => window.setTimeout(r, waitMs));
        }
        checkAborted(signal);
        engine.updateSourceFromElement(liveVideoElement, 'webcam');
      } else if (sourceVideo) {
        await seekVideoFrame(sourceVideo, t, signal);
        engine.updateSourceFromElement(sourceVideo, 'video');
      } else if (loadedImg) {
        engine.updateSourceFromElement(loadedImg, 'image');
      }

      engine.render(t * 1000);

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
    if (options.includeAudio && media.kind === 'video' && (media.file || media.url)) {
      const origBytes = media.file
        ? new Uint8Array(await media.file.arrayBuffer())
        : new Uint8Array(await (await fetch(media.url!)).arrayBuffer());
      await ffmpeg.writeFile('orig_media', origBytes);
      writtenFiles.push('orig_media');
      hasOrigInput = true;
      args.push('-i', 'orig_media');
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
      filename: buildOutputFilename(media, format),
      width,
      height,
      mimeType,
      encoderUsed: 'ffmpeg',
    };
  } finally {
    if (sourceVideo) {
      sourceVideo.pause();
      sourceVideo.removeAttribute('src');
      sourceVideo.load();
    }
    engine.dispose();
    for (const f of writtenFiles) {
      await ffmpeg.deleteFile(f).catch(() => {});
    }
    ffmpeg.terminate();
  }
}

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
  const { width, height } = resolveExportDimensions(options.resolutionId, media);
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
    if (sourceVideo) {
      sourceVideo.pause();
      sourceVideo.removeAttribute('src');
      sourceVideo.load();
    }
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
  const engine = new WebGLAsciiEngine(canvas, recipe);

  let encoderError: Error | null = null;
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;

  try {
    engine.resize(width, height);
    engine.setFitMode(options.fitMode);
    engine.setMirrorHorizontal(mirrorHorizontal);
    if (media.kind === 'test-pattern') {
      engine.useTestPattern();
    } else if (loadedImg) {
      engine.updateSourceFromElement(loadedImg, 'image');
    }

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

      const t = Math.min(i / fps, Math.max(0, totalDurationSec - 0.001));
      if (media.kind === 'webcam' && liveVideoElement) {
        const targetWallMs = startPerf + (i * 1000) / fps;
        const waitMs = targetWallMs - performance.now();
        if (waitMs > 4) {
          await new Promise<void>((r) => window.setTimeout(r, waitMs));
        }
        checkAborted(signal);
        engine.updateSourceFromElement(liveVideoElement, 'webcam');
      } else if (sourceVideo) {
        await seekVideoFrame(sourceVideo, t, signal);
        engine.updateSourceFromElement(sourceVideo, 'video');
      } else if (loadedImg) {
        engine.updateSourceFromElement(loadedImg, 'image');
      }

      engine.render(t * 1000);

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
      filename: buildOutputFilename(media, format),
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
    if (sourceVideo) {
      sourceVideo.pause();
      sourceVideo.removeAttribute('src');
      sourceVideo.load();
    }
    engine.dispose();
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
