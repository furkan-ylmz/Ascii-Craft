import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import {
  AlertTriangle,
  Eye,
  FlipHorizontal2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { WebGLAsciiEngine } from '../engine/WebGLAsciiEngine';
import type {
  AsciiRecipe,
  EngineMetrics,
  MediaAsset,
  MediaFitMode,
  WebcamDeviceInfo,
} from '../engine/types';
import { createMediaAssetFromFile } from '../utils/media';

/** Attach a requestVideoFrameCallback loop (with rAF fallback) to drive frame uploads. */
function startVideoFrameLoop(
  video: HTMLVideoElement,
  onTick: (now: number) => void
): () => void {
  let active = true;
  let rvfcId: number | null = null;
  let rafId = 0;

  if (typeof video.requestVideoFrameCallback === 'function') {
    const onFrame = (now: number) => {
      if (!active) return;
      onTick(now);
      rvfcId = video.requestVideoFrameCallback(onFrame);
    };
    rvfcId = video.requestVideoFrameCallback(onFrame);
  } else {
    const onRaf = (now: number) => {
      if (!active) return;
      onTick(now);
      rafId = window.requestAnimationFrame(onRaf);
    };
    rafId = window.requestAnimationFrame(onRaf);
  }

  return () => {
    active = false;
    if (rvfcId !== null && typeof video.cancelVideoFrameCallback === 'function') {
      video.cancelVideoFrameCallback(rvfcId);
    }
    if (rafId) {
      window.cancelAnimationFrame(rafId);
    }
  };
}

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface StudioCanvasProps {
  recipe: AsciiRecipe;
  media: MediaAsset;
  webcamStream: MediaStream | null;
  webcamDevices: WebcamDeviceInfo[];
  mirrorWebcam: boolean;
  fitMode: MediaFitMode;
  isPlaying: boolean;
  externalError?: string | null;
  onDismissExternalError?: () => void;
  onTogglePlay: () => void;
  onToggleFitMode: () => void;
  onToggleMirrorWebcam: () => void;
  onSelectWebcamDevice: (deviceId: string) => void;
  onResetToTestPattern: () => void;
  onSelectMedia: (asset: MediaAsset) => void;
  onMetricsChange?: (metrics: EngineMetrics) => void;
  onTimeChange?: (timeSec: number) => void;
  onLiveVideoRef?: (video: HTMLVideoElement | null) => void;
}

export function StudioCanvas({
  recipe,
  media,
  webcamStream,
  webcamDevices,
  mirrorWebcam,
  fitMode,
  isPlaying,
  externalError,
  onDismissExternalError,
  onTogglePlay,
  onToggleFitMode,
  onToggleMirrorWebcam,
  onSelectWebcamDevice,
  onResetToTestPattern,
  onSelectMedia,
  onMetricsChange,
  onTimeChange,
  onLiveVideoRef,
}: StudioCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const engineRef = useRef<WebGLAsciiEngine | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const recipeRef = useRef(recipe);
  const mediaRef = useRef(media);
  const fitModeRef = useRef(fitMode);
  const mirrorWebcamRef = useRef(mirrorWebcam);
  const onTimeChangeRef = useRef(onTimeChange);
  const animTimeRef = useRef(0);
  const lastRafRef = useRef<number | null>(null);
  const lastMetricsPushRef = useRef(0);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [dropError, setDropError] = useState<string | null>(null);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [videoTime, setVideoTime] = useState(0);
  const [videoDuration, setVideoDuration] = useState(0);
  const [metrics, setMetrics] = useState<EngineMetrics>({
    fps: 0,
    frameTimeMs: 0,
    cols: recipe.cols,
    rows: 0,
    width: 0,
    height: 0,
  });

  isPlayingRef.current = isPlaying;
  recipeRef.current = recipe;
  mediaRef.current = media;
  fitModeRef.current = fitMode;
  mirrorWebcamRef.current = mirrorWebcam;
  onTimeChangeRef.current = onTimeChange;

  useEffect(() => {
    setShowOriginal(false);
  }, [media.kind, media.url]);

  useEffect(() => {
    onLiveVideoRef?.(videoRef.current);
    return () => onLiveVideoRef?.(null);
  }, [onLiveVideoRef]);

  // Initialize WebGL2 engine + ResizeObserver + test-pattern loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let engine: WebGLAsciiEngine;
    try {
      engine = new WebGLAsciiEngine(canvas, recipeRef.current);
      engine.setFitMode(fitModeRef.current);
      engine.setMirrorHorizontal(
        mediaRef.current.kind === 'webcam' && mirrorWebcamRef.current
      );
      engineRef.current = engine;
      setErrorMessage(null);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'WebGL2 motoru başlatılırken beklenmeyen bir hata oluştu.';
      setErrorMessage(msg);
      return;
    }

    const pushMetrics = (snapshot: EngineMetrics) => {
      setMetrics(snapshot);
      onMetricsChange?.(snapshot);
    };

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(320, Math.floor(rect.width * dpr));
      const targetHeight = Math.max(240, Math.floor(rect.height * dpr));
      engine.resize(targetWidth, targetHeight);
      if (
        mediaRef.current.kind !== 'test-pattern' ||
        !isPlayingRef.current
      ) {
        pushMetrics(engine.render(animTimeRef.current));
      }
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);

    let rafId = 0;
    const tick = (now: number) => {
      if (mediaRef.current.kind === 'test-pattern') {
        if (lastRafRef.current !== null && isPlayingRef.current) {
          animTimeRef.current += Math.min(now - lastRafRef.current, 100);
        }
        lastRafRef.current = now;

        if (isPlayingRef.current) {
          onTimeChangeRef.current?.(animTimeRef.current * 0.001);
          const nextMetrics = engine.render(animTimeRef.current);
          if (now - lastMetricsPushRef.current >= 200) {
            lastMetricsPushRef.current = now;
            pushMetrics(nextMetrics);
          }
        }
      } else {
        lastRafRef.current = now;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    pushMetrics(engine.render(animTimeRef.current));
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
      lastRafRef.current = null;
    };
  }, [onMetricsChange]);

  // Sync recipe, fitMode, and webcam mirror immediately
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setRecipe(recipe);
    engine.setFitMode(fitMode);
    engine.setMirrorHorizontal(media.kind === 'webcam' && mirrorWebcam);

    if (
      media.kind !== 'test-pattern' ||
      !isPlayingRef.current
    ) {
      const nextMetrics = engine.render(animTimeRef.current);
      setMetrics(nextMetrics);
      onMetricsChange?.(nextMetrics);
    }
  }, [recipe, fitMode, mirrorWebcam, media.kind, onMetricsChange]);

  // Handle media source switching (test-pattern / image / video / webcam)
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (media.kind === 'test-pattern') {
      engine.useTestPattern();
      setVideoTime(0);
      setVideoDuration(0);
      const snapshot = engine.render(animTimeRef.current);
      setMetrics(snapshot);
      onMetricsChange?.(snapshot);
      return;
    }

    if (media.kind === 'image' && media.url) {
      let cancelled = false;
      const img = new Image();
      img.onload = () => {
        if (cancelled) return;
        engine.updateSourceFromElement(img, 'image');
        const snapshot = engine.render(performance.now());
        setMetrics(snapshot);
        onMetricsChange?.(snapshot);
      };
      img.onerror = () => {
        if (!cancelled) {
          setDropError('Fotoğraf görüntüsü yüklenemedi.');
        }
      };
      img.src = media.url;
      return () => {
        cancelled = true;
      };
    }

    if (media.kind === 'webcam' && webcamStream) {
      const video = videoRef.current;
      if (!video) return;

      let disposed = false;

      const pushWebcamMetrics = (snapshot: EngineMetrics, now: number) => {
        if (now - lastMetricsPushRef.current >= 150) {
          lastMetricsPushRef.current = now;
          setMetrics(snapshot);
          onMetricsChange?.(snapshot);
        }
      };

      video.srcObject = webcamStream;
      video.muted = true;
      video.loop = false;
      void video.play().catch(() => {});

      const handleLoadedData = () => {
        if (disposed || video.readyState < 2) return;
        engine.updateSourceFromElement(video, 'webcam');
        const snapshot = engine.render(performance.now());
        setMetrics(snapshot);
        onMetricsChange?.(snapshot);
      };
      video.addEventListener('loadeddata', handleLoadedData);

      const stopLoop = startVideoFrameLoop(video, (now) => {
        if (isPlayingRef.current && video.readyState >= 2) {
          engine.updateSourceFromElement(video, 'webcam');
          const snapshot = engine.render(now);
          pushWebcamMetrics(snapshot, now);
        }
      });

      return () => {
        disposed = true;
        stopLoop();
        video.removeEventListener('loadeddata', handleLoadedData);
        video.pause();
        video.srcObject = null;
      };
    }

    if (media.kind === 'video' && media.url) {
      const video = videoRef.current;
      if (!video) return;

      let disposed = false;
      const usesRvfc = typeof video.requestVideoFrameCallback === 'function';

      const pushVideoMetrics = (snapshot: EngineMetrics, now: number) => {
        if (now - lastMetricsPushRef.current >= 150) {
          lastMetricsPushRef.current = now;
          setMetrics(snapshot);
          onMetricsChange?.(snapshot);
          setVideoTime(video.currentTime || 0);
        }
      };

      const renderCurrentVideoFrame = (now = performance.now()) => {
        if (disposed || video.readyState < 2) return;
        engine.updateSourceFromElement(video, 'video');
        const snapshot = engine.render(now);
        setMetrics(snapshot);
        onMetricsChange?.(snapshot);
      };

      const handleLoadedMetadata = () => {
        if (disposed) return;
        setVideoDuration(Number.isFinite(video.duration) ? video.duration : 0);
        setVideoTime(0);
      };

      const handleLoadedData = () => {
        if (disposed) return;
        renderCurrentVideoFrame();
        if (isPlayingRef.current) {
          void video.play().catch(() => {
            video.muted = true;
            setIsMuted(true);
            void video.play().catch(() => {});
          });
        }
      };

      const handleSeeked = () => {
        if (disposed) return;
        const t = video.currentTime || 0;
        setVideoTime(t);
        onTimeChangeRef.current?.(t);
        renderCurrentVideoFrame();
      };

      const handleTimeUpdate = () => {
        if (disposed) return;
        const t = video.currentTime || 0;
        setVideoTime(t);
        onTimeChangeRef.current?.(t);
      };

      video.loop = true;
      video.srcObject = null;
      video.addEventListener('loadedmetadata', handleLoadedMetadata);
      video.addEventListener('loadeddata', handleLoadedData);
      video.addEventListener('seeked', handleSeeked);
      video.addEventListener('timeupdate', handleTimeUpdate);

      video.src = media.url;
      video.currentTime = 0;
      video.load();

      const stopLoop = startVideoFrameLoop(video, (now) => {
        if (video.readyState >= 2 && (usesRvfc || !video.paused)) {
          engine.updateSourceFromElement(video, 'video');
          const snapshot = engine.render(now);
          pushVideoMetrics(snapshot, now);
        }
      });

      return () => {
        disposed = true;
        stopLoop();
        video.removeEventListener('loadedmetadata', handleLoadedMetadata);
        video.removeEventListener('loadeddata', handleLoadedData);
        video.removeEventListener('seeked', handleSeeked);
        video.removeEventListener('timeupdate', handleTimeUpdate);
        video.pause();
        video.removeAttribute('src');
        video.load();
      };
    }
  }, [media, webcamStream, onMetricsChange]);

  // Sync play/pause & mute state for video element
  useEffect(() => {
    const video = videoRef.current;
    if (!video || media.kind !== 'video') return;
    video.muted = isMuted;
    if (isPlaying) {
      if (video.readyState >= 2) {
        void video.play().catch(() => {
          video.muted = true;
          setIsMuted(true);
          void video.play().catch(() => {});
        });
      }
    } else {
      video.pause();
    }
  }, [isPlaying, isMuted, media.kind]);

  const handleSeek = (nextTime: number) => {
    const video = videoRef.current;
    if (!video || media.kind !== 'video') return;
    video.currentTime = nextTime;
    setVideoTime(nextTime);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingOver(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
  };

  const handleDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    setDropError(null);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    try {
      const asset = await createMediaAssetFromFile(file);
      onSelectMedia(asset);
    } catch (err) {
      setDropError(
        err instanceof Error ? err.message : 'Dosya yüklenemedi.'
      );
    }
  };

  const showTransportPlay = media.kind !== 'image';
  const toastError = dropError ?? externalError ?? null;
  const videoSafeMax = Math.max(videoDuration, 0.01);
  const videoPct = Math.min(100, Math.max(0, (videoTime / videoSafeMax) * 100));
  const fitClass = fitMode === 'cover' ? 'object-cover' : 'object-contain';
  const showOriginalVideo =
    showOriginal && (media.kind === 'video' || media.kind === 'webcam');

  const dismissToast = () => {
    setDropError(null);
    onDismissExternalError?.();
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
      className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0B0B0D]"
    >
      <div
        ref={containerRef}
        className="relative min-h-[340px] flex-1 overflow-hidden lg:min-h-0"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-label="ASCII Motion Studio WebGL2 Önizleme Tuvali"
        />

        <video
          ref={videoRef}
          playsInline
          loop
          muted={isMuted}
          crossOrigin="anonymous"
          className={`pointer-events-none absolute inset-0 h-full w-full bg-[#0B0B0D] transition-opacity duration-150 ${fitClass} ${
            media.kind === 'webcam' && mirrorWebcam ? '-scale-x-100' : ''
          } ${showOriginalVideo ? 'opacity-100' : 'opacity-0'}`}
        />

        {showOriginal && media.kind === 'image' && media.url && (
          <img
            src={media.url}
            alt={media.name}
            className={`pointer-events-none absolute inset-0 h-full w-full bg-[#0B0B0D] ${fitClass}`}
          />
        )}

        {showOriginal && media.kind !== 'test-pattern' && (
          <div className="pointer-events-none absolute top-3 left-3 rounded-md border border-white/15 bg-black/70 px-2 py-0.5 text-[11px] font-medium text-zinc-200 backdrop-blur-sm">
            Orijinal Görünüm
          </div>
        )}

        {isDraggingOver && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-white/30 bg-[#070709]/85 backdrop-blur-sm">
            <Upload className="h-8 w-8 text-zinc-200" />
            <p className="text-sm font-medium text-zinc-100">
              Medyayı Yüklemek İçin Bırakın
            </p>
            <p className="text-xs text-zinc-400">
              PNG, JPG, WebP · MP4, WebM, MOV
            </p>
          </div>
        )}

        {toastError && (
          <div className="absolute top-3 left-1/2 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-lg border border-rose-500/35 bg-[#111114]/95 px-3 py-1.5 text-xs text-rose-200 shadow-lg backdrop-blur-sm">
            <span className="truncate">{toastError}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Hatayı kapat"
              className="text-zinc-400 transition hover:text-zinc-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#0B0B0D]/95 p-6 text-center">
            <AlertTriangle className="h-9 w-9 text-amber-400" />
            <p className="text-sm font-medium text-zinc-100">
              WebGL2 Başlatılamadı
            </p>
            <p className="max-w-md text-xs text-zinc-400">{errorMessage}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/[0.06] bg-[#0F0F12] px-3.5 py-2.5 text-xs">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {showTransportPlay && (
            <button
              type="button"
              onClick={onTogglePlay}
              title={
                isPlaying
                  ? media.kind === 'webcam'
                    ? 'Dondur'
                    : 'Duraklat (Space)'
                  : media.kind === 'webcam'
                    ? 'Sürdür'
                    : 'Oynat (Space)'
              }
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-zinc-100 transition hover:border-white/[0.2] hover:bg-white/[0.08]"
            >
              {isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
            </button>
          )}

          {media.kind === 'webcam' && (
            <>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-rose-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
                CANLI
              </span>

              <button
                type="button"
                onClick={onToggleMirrorWebcam}
                title="Yatay ayna görünümünü aç/kapat"
                className={`inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition ${
                  mirrorWebcam
                    ? 'border-white/25 bg-white/[0.1] text-zinc-100'
                    : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200'
                }`}
              >
                <FlipHorizontal2 className="h-3 w-3" />
                <span>Ayna</span>
              </button>

              {webcamDevices.length > 1 && (
                <select
                  value={media.deviceId ?? ''}
                  onChange={(e) => onSelectWebcamDevice(e.target.value)}
                  aria-label="Kamera cihazı seç"
                  className="h-7 max-w-[140px] rounded-lg border border-white/[0.08] bg-[#0B0B0D] px-2 text-[11px] text-zinc-200 outline-none focus:border-white/25"
                >
                  {webcamDevices.map((dev) => (
                    <option key={dev.deviceId} value={dev.deviceId}>
                      {dev.label}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}

          {media.kind === 'video' && (
            <>
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                title={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-300 transition hover:border-white/[0.18] hover:text-zinc-100"
              >
                {isMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-zinc-500" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-zinc-200" />
                )}
              </button>

              <div className="flex min-w-[130px] max-w-[220px] flex-1 items-center gap-2">
                <input
                  type="range"
                  min={0}
                  max={videoSafeMax}
                  step={0.01}
                  value={Math.min(videoTime, videoSafeMax)}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Video zaman çubuğu"
                  style={{ '--slider-pct': `${videoPct}%` } as CSSProperties}
                  className="studio-slider"
                />
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-zinc-400">
                  {formatSeconds(videoTime)} / {formatSeconds(videoDuration)}
                </span>
              </div>
            </>
          )}

          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className="max-w-[140px] truncate text-[11px] text-zinc-400"
              title={media.name}
            >
              {media.name}
            </span>
            {media.kind !== 'test-pattern' && (
              <button
                type="button"
                onClick={onResetToTestPattern}
                title="Dahili test sahnesine dön"
                className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-1.5 text-[10px] text-zinc-400 transition hover:border-white/[0.16] hover:text-zinc-200"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>Test</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {media.kind !== 'test-pattern' && (
            <>
              <button
                type="button"
                onClick={() => setShowOriginal((prev) => !prev)}
                title="Orijinal medyayı göster/gizle"
                className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[11px] font-medium transition ${
                  showOriginal
                    ? 'border-white/25 bg-white/[0.12] text-zinc-100'
                    : 'border-white/[0.08] bg-white/[0.02] text-zinc-400 hover:border-white/[0.16] hover:text-zinc-200'
                }`}
              >
                <Eye className="h-3 w-3" />
                <span>Orijinal</span>
              </button>

              <button
                type="button"
                onClick={onToggleFitMode}
                title={
                  fitMode === 'contain'
                    ? 'Tam kareyi sığdır (Contain)'
                    : 'Tuvali doldur (Cover)'
                }
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2 text-[11px] font-medium text-zinc-300 transition hover:border-white/[0.16] hover:text-zinc-100"
              >
                {fitMode === 'contain' ? (
                  <>
                    <Minimize2 className="h-3 w-3 text-zinc-400" />
                    <span>Sığdır</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="h-3 w-3 text-zinc-400" />
                    <span>Doldur</span>
                  </>
                )}
              </button>
            </>
          )}

          <span className="hidden font-mono text-[11px] tabular-nums text-zinc-500 sm:inline">
            {metrics.cols}×{metrics.rows} · {metrics.fps} fps
          </span>
        </div>
      </div>
    </div>
  );
}
