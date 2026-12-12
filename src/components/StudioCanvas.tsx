import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  FlipHorizontal2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { WebGLAsciiEngine } from '../engine/WebGLAsciiEngine';
import type {
  AsciiRecipe,
  EngineMetrics,
  MediaAsset,
  MediaFitMode,
} from '../engine/types';
import { createMediaAssetFromFile } from './MediaUploader';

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
  mirrorWebcam: boolean;
  fitMode: MediaFitMode;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onToggleFitMode: () => void;
  onToggleMirrorWebcam: () => void;
  onSelectMedia: (asset: MediaAsset) => void;
  onMetricsChange?: (metrics: EngineMetrics) => void;
  onTimeChange?: (timeSec: number) => void;
  onLiveVideoRef?: (video: HTMLVideoElement | null) => void;
}

export function StudioCanvas({
  recipe,
  media,
  webcamStream,
  mirrorWebcam,
  fitMode,
  isPlaying,
  onTogglePlay,
  onToggleFitMode,
  onToggleMirrorWebcam,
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
      let rvfcId: number | null = null;
      let fallbackRafId = 0;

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

      if (typeof video.requestVideoFrameCallback === 'function') {
        const onFrame = (now: number) => {
          if (disposed) return;
          if (isPlayingRef.current && video.readyState >= 2) {
            engine.updateSourceFromElement(video, 'webcam');
            const snapshot = engine.render(now);
            pushWebcamMetrics(snapshot, now);
          }
          rvfcId = video.requestVideoFrameCallback(onFrame);
        };
        rvfcId = video.requestVideoFrameCallback(onFrame);
      } else {
        const onRaf = (now: number) => {
          if (disposed) return;
          if (isPlayingRef.current && video.readyState >= 2) {
            engine.updateSourceFromElement(video, 'webcam');
            const snapshot = engine.render(now);
            pushWebcamMetrics(snapshot, now);
          }
          fallbackRafId = window.requestAnimationFrame(onRaf);
        };
        fallbackRafId = window.requestAnimationFrame(onRaf);
      }

      return () => {
        disposed = true;
        if (rvfcId !== null && typeof video.cancelVideoFrameCallback === 'function') {
          video.cancelVideoFrameCallback(rvfcId);
        }
        if (fallbackRafId) {
          window.cancelAnimationFrame(fallbackRafId);
        }
        video.removeEventListener('loadeddata', handleLoadedData);
        video.pause();
        video.srcObject = null;
      };
    }

    if (media.kind === 'video' && media.url) {
      const video = videoRef.current;
      if (!video) return;

      let disposed = false;
      let rvfcId: number | null = null;
      let fallbackRafId = 0;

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

      if (typeof video.requestVideoFrameCallback === 'function') {
        const onFrame = (now: number) => {
          if (disposed) return;
          if (video.readyState >= 2) {
            engine.updateSourceFromElement(video, 'video');
            const snapshot = engine.render(now);
            pushVideoMetrics(snapshot, now);
          }
          rvfcId = video.requestVideoFrameCallback(onFrame);
        };
        rvfcId = video.requestVideoFrameCallback(onFrame);
      } else {
        const onRaf = (now: number) => {
          if (disposed) return;
          if (video.readyState >= 2 && !video.paused) {
            engine.updateSourceFromElement(video, 'video');
            const snapshot = engine.render(now);
            pushVideoMetrics(snapshot, now);
          }
          fallbackRafId = window.requestAnimationFrame(onRaf);
        };
        fallbackRafId = window.requestAnimationFrame(onRaf);
      }

      return () => {
        disposed = true;
        if (rvfcId !== null && typeof video.cancelVideoFrameCallback === 'function') {
          video.cancelVideoFrameCallback(rvfcId);
        }
        if (fallbackRafId) {
          window.cancelAnimationFrame(fallbackRafId);
        }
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

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
      className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-950 shadow-2xl"
    >
      <video
        ref={videoRef}
        className="hidden"
        playsInline
        loop
        muted={isMuted}
        crossOrigin="anonymous"
      />

      <div ref={containerRef} className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-label="ASCII Motion Studio WebGL2 Önizleme Tuvali"
        />

        {isDraggingOver && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 border-2 border-dashed border-cyan-400 bg-zinc-950/80 backdrop-blur-sm">
            <Upload className="h-10 w-10 text-cyan-400" />
            <p className="text-sm font-medium text-cyan-100">
              Medyayı Yüklemek İçin Bırakın
            </p>
            <p className="text-xs text-zinc-400">
              PNG, JPG, WebP · MP4, WebM, MOV
            </p>
          </div>
        )}

        {dropError && (
          <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-rose-500/40 bg-zinc-950/95 px-3 py-1.5 text-xs text-rose-300 shadow-lg">
            <span>{dropError}</span>
            <button
              type="button"
              onClick={() => setDropError(null)}
              className="text-zinc-400 hover:text-zinc-200"
            >
              ×
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950/95 p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400" />
            <p className="text-base font-medium text-zinc-100">WebGL2 Başlatılamadı</p>
            <p className="max-w-md text-sm text-zinc-400">{errorMessage}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 bg-zinc-900/85 px-4 py-2.5 text-xs backdrop-blur-md">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {showTransportPlay && (
            <button
              type="button"
              onClick={onTogglePlay}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/90 px-3 py-1.5 font-medium text-zinc-100 transition hover:border-cyan-500/60 hover:bg-zinc-800"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-cyan-400" />
                  <span>{media.kind === 'webcam' ? 'Dondur' : 'Duraklat'}</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-emerald-400" />
                  <span>{media.kind === 'webcam' ? 'Sürdür' : 'Oynat'}</span>
                </>
              )}
            </button>
          )}

          {media.kind === 'webcam' && (
            <>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-rose-300">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
                CANLI
              </span>

              <button
                type="button"
                onClick={onToggleMirrorWebcam}
                title="Yatay ayna görünümünü aç/kapat"
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[11px] transition ${
                  mirrorWebcam
                    ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-100'
                    : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                <FlipHorizontal2 className="h-3 w-3" />
                <span>Ayna</span>
              </button>
            </>
          )}

          {media.kind === 'video' && (
            <>
              <button
                type="button"
                onClick={() => setIsMuted((prev) => !prev)}
                title={isMuted ? 'Sesi Aç' : 'Sesi Kapat'}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-800/80 text-zinc-300 transition hover:border-cyan-500/50 hover:text-zinc-100"
              >
                {isMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-zinc-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                )}
              </button>

              <div className="flex min-w-[140px] max-w-xs flex-1 items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-400">
                  {formatSeconds(videoTime)}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(videoDuration, 0.01)}
                  step={0.01}
                  value={Math.min(videoTime, Math.max(videoDuration, 0.01))}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  aria-label="Video zaman çubuğu"
                  className="w-full accent-cyan-400"
                />
                <span className="font-mono text-[11px] text-zinc-500">
                  {formatSeconds(videoDuration)}
                </span>
              </div>
            </>
          )}

          {media.kind !== 'test-pattern' ? (
            <button
              type="button"
              onClick={onToggleFitMode}
              title={
                fitMode === 'contain'
                  ? 'Tam kareyi sığdır (Contain)'
                  : 'Tuvali doldur (Cover)'
              }
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950/70 px-2.5 py-1.5 font-mono text-[11px] text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
            >
              {fitMode === 'contain' ? (
                <>
                  <Minimize2 className="h-3 w-3 text-cyan-400" />
                  <span>Contain</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3 w-3 text-cyan-400" />
                  <span>Cover</span>
                </>
              )}
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950/70 px-2.5 py-1 font-mono text-[11px] text-zinc-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Dahili WebGL2 Test Sahnesi
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-zinc-300">
          <span className="rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-1">
            {metrics.fps} FPS
          </span>
          <span className="rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-1 text-zinc-400">
            {metrics.frameTimeMs.toFixed(2)} ms
          </span>
          <span className="rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-1 text-cyan-300">
            {metrics.cols} × {metrics.rows} ızgara
          </span>
          <span className="hidden rounded-md border border-zinc-800 bg-zinc-950/70 px-2 py-1 text-zinc-400 sm:inline-block">
            {metrics.width} × {metrics.height} px
          </span>
        </div>
      </div>
    </div>
  );
}
