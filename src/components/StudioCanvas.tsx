import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Pause, Play } from 'lucide-react';
import { WebGLAsciiEngine } from '../engine/WebGLAsciiEngine';
import type { AsciiRecipe, EngineMetrics } from '../engine/types';

interface StudioCanvasProps {
  recipe: AsciiRecipe;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onMetricsChange?: (metrics: EngineMetrics) => void;
}

export function StudioCanvas({
  recipe,
  isPlaying,
  onTogglePlay,
  onMetricsChange,
}: StudioCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WebGLAsciiEngine | null>(null);

  const isPlayingRef = useRef(isPlaying);
  const recipeRef = useRef(recipe);
  const animTimeRef = useRef(0);
  const lastRafRef = useRef<number | null>(null);
  const lastMetricsPushRef = useRef(0);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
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

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let engine: WebGLAsciiEngine;
    try {
      engine = new WebGLAsciiEngine(canvas, recipeRef.current);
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

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(320, Math.floor(rect.width * dpr));
      const targetHeight = Math.max(240, Math.floor(rect.height * dpr));
      engine.resize(targetWidth, targetHeight);
      if (!isPlayingRef.current) {
        const snapshot = engine.render(animTimeRef.current);
        setMetrics(snapshot);
        onMetricsChange?.(snapshot);
      }
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);

    let rafId = 0;
    const tick = (now: number) => {
      if (lastRafRef.current !== null && isPlayingRef.current) {
        animTimeRef.current += Math.min(now - lastRafRef.current, 100);
      }
      lastRafRef.current = now;

      if (isPlayingRef.current) {
        const nextMetrics = engine.render(animTimeRef.current);
        if (now - lastMetricsPushRef.current >= 200) {
          lastMetricsPushRef.current = now;
          setMetrics(nextMetrics);
          onMetricsChange?.(nextMetrics);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    // Initial immediate frame so first paint is never blank
    const initialMetrics = engine.render(animTimeRef.current);
    setMetrics(initialMetrics);
    onMetricsChange?.(initialMetrics);

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
      lastRafRef.current = null;
    };
  }, [onMetricsChange]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setRecipe(recipe);
    if (!isPlayingRef.current) {
      const nextMetrics = engine.render(animTimeRef.current);
      setMetrics(nextMetrics);
      onMetricsChange?.(nextMetrics);
    }
  }, [recipe, onMetricsChange]);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-2xl border border-zinc-800/80 bg-zinc-950 shadow-2xl">
      <div ref={containerRef} className="relative flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          className="block h-full w-full"
          aria-label="ASCII Motion Studio WebGL2 Önizleme Tuvali"
        />

        {errorMessage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-zinc-950/95 p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400" />
            <p className="text-base font-medium text-zinc-100">WebGL2 Başlatılamadı</p>
            <p className="max-w-md text-sm text-zinc-400">{errorMessage}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800/80 bg-zinc-900/85 px-4 py-2.5 text-xs backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700/80 bg-zinc-800/90 px-3 py-1.5 font-medium text-zinc-100 transition hover:border-cyan-500/60 hover:bg-zinc-800"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 text-cyan-400" />
                <span>Duraklat</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                <span>Oynat</span>
              </>
            )}
          </button>

          <span className="inline-flex items-center gap-1.5 rounded-md bg-zinc-950/70 px-2.5 py-1 font-mono text-[11px] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Dahili WebGL2 Test Sahnesi
          </span>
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
