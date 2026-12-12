import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  Volume2,
  X,
} from 'lucide-react';
import {
  exportAsciiMedia,
  resolveExportDimensions,
} from '../engine/MediaExporter';
import { EXPORT_RESOLUTIONS } from '../engine/presets';
import type {
  AsciiRecipe,
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ExportResolutionId,
  ExportResult,
  MediaAsset,
  MediaFitMode,
} from '../engine/types';
import { triggerBlobDownload } from '../utils/media';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return 'Hesaplanıyor...';
  if (seconds <= 1) return '< 1 sn';
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return mins > 0 ? `${mins} dk ${secs} sn` : `~${secs} sn`;
}

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  recipe: AsciiRecipe;
  media: MediaAsset;
  initialFitMode: MediaFitMode;
  snapshotTimeSec: number;
  liveVideoElement: HTMLVideoElement | null;
  mirrorHorizontal: boolean;
}

export function ExportModal({
  isOpen,
  onClose,
  recipe,
  media,
  initialFitMode,
  snapshotTimeSec,
  liveVideoElement,
  mirrorHorizontal,
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>(() =>
    media.kind === 'image' ? 'png' : 'mp4'
  );
  const [resolutionId, setResolutionId] = useState<ExportResolutionId>('original');
  const [fps, setFps] = useState<number>(30);
  const [bitrateMbps, setBitrateMbps] = useState<number>(6.5);
  const [durationSeconds, setDurationSeconds] = useState<number>(5);
  const [includeAudio, setIncludeAudio] = useState<boolean>(true);
  const [fitMode, setFitMode] = useState<MediaFitMode>(initialFitMode);

  const [isExporting, setIsExporting] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setFormat(media.kind === 'image' ? 'png' : 'mp4');
    setFitMode(initialFitMode);
    setProgress(null);
    setResult(null);
    setErrorMsg(null);
  }, [isOpen, media.kind, initialFitMode]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const targetDims = resolveExportDimensions(resolutionId, media);
  const isVideoOutput = format !== 'png';

  const resetFeedback = () => {
    if (!isExporting) {
      setProgress(null);
      setResult(null);
      setErrorMsg(null);
    }
  };

  const handleStartExport = async () => {
    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsExporting(true);
    setErrorMsg(null);
    setResult(null);
    setProgress({
      phase: 'preparing',
      currentFrame: 0,
      totalFrames: 1,
      percent: 0,
      etaSeconds: null,
      message: 'Dışa aktarma başlatılıyor...',
    });

    const options: ExportOptions = {
      format,
      resolutionId,
      fps,
      bitrateMbps,
      durationSeconds:
        media.kind === 'video' && media.duration && media.duration > 0
          ? media.duration
          : durationSeconds,
      includeAudio,
      fitMode,
    };

    try {
      const exported = await exportAsciiMedia({
        recipe,
        media,
        options,
        snapshotTimeSec,
        liveVideoElement,
        mirrorHorizontal,
        onProgress: setProgress,
        signal: controller.signal,
      });
      setResult(exported);
      triggerBlobDownload(exported.blob, exported.filename);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setProgress({
          phase: 'cancelled',
          currentFrame: 0,
          totalFrames: 0,
          percent: 0,
          etaSeconds: null,
          message: 'Dışa aktarma iptal edildi.',
        });
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Dışa aktarma sırasında beklenmeyen bir hata oluştu.'
        );
      }
    } finally {
      setIsExporting(false);
      abortControllerRef.current = null;
    }
  };

  const handleCancel = () => {
    abortControllerRef.current?.abort();
  };

  const handleClose = () => {
    if (isExporting) {
      abortControllerRef.current?.abort();
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
              <Download className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="export-modal-title"
                className="text-sm font-semibold text-zinc-100"
              >
                Dışa Aktar (Export)
              </h2>
              <p className="text-[11px] text-zinc-400">
                Hedef çıktı: {targetDims.width} × {targetDims.height} px ·{' '}
                {media.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Kapat"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-900 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-300">
              Çıktı Formatı
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  resetFeedback();
                  setFormat('mp4');
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                  format === 'mp4'
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                    : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <Film className="h-3.5 w-3.5 text-cyan-400" />
                <span>MP4 (H.264)</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  resetFeedback();
                  setFormat('webm');
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                  format === 'webm'
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                    : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <Film className="h-3.5 w-3.5 text-violet-400" />
                <span>WebM</span>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={() => {
                  resetFeedback();
                  setFormat('png');
                }}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                  format === 'png'
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                    : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
                <span>PNG Kare</span>
              </button>
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium text-zinc-300">
              Çözünürlük & En-Boy Oranı
            </span>
            <div className="grid grid-cols-2 gap-2">
              {EXPORT_RESOLUTIONS.map((preset) => {
                const isSelected = preset.id === resolutionId;
                const dims = resolveExportDimensions(preset.id, media);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => {
                      resetFeedback();
                      setResolutionId(preset.id);
                    }}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      isSelected
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                        : 'border-zinc-800 bg-zinc-900/70 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{preset.label}</span>
                      <span className="rounded bg-zinc-950/80 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                        {preset.aspectLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-zinc-400">
                      {dims.width} × {dims.height} px
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                Kadraj Uyumu
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['contain', 'cover'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={isExporting}
                    onClick={() => setFitMode(mode)}
                    className={`rounded-lg border py-1.5 font-mono text-xs capitalize transition ${
                      fitMode === mode
                        ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                        : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {isVideoOutput && (
              <div>
                <span className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Kare Hızı (FPS)
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {[24, 30, 60].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      disabled={isExporting}
                      onClick={() => setFps(rate)}
                      className={`rounded-lg border py-1.5 font-mono text-xs transition ${
                        fps === rate
                          ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                          : 'border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      {rate}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {isVideoOutput && (
            <div className="space-y-3 rounded-xl border border-zinc-800/80 bg-zinc-900/50 p-3.5">
              <div>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-300">
                    Ortalama Bit Hızı (Sosyal Medya: 5–8 Mbps)
                  </span>
                  <span className="font-mono text-cyan-300">
                    {bitrateMbps.toFixed(1)} Mbps
                  </span>
                </div>
                <input
                  type="range"
                  disabled={isExporting}
                  min={5}
                  max={8}
                  step={0.5}
                  value={bitrateMbps}
                  onChange={(e) => setBitrateMbps(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </div>

              {media.kind !== 'video' && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-zinc-300">
                      Klip Süresi
                    </span>
                    <span className="font-mono text-zinc-300">
                      {durationSeconds} sn
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[3, 5, 10].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        disabled={isExporting}
                        onClick={() => setDurationSeconds(sec)}
                        className={`rounded-lg border py-1 font-mono text-xs transition ${
                          durationSeconds === sec
                            ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                            : 'border-zinc-800 bg-zinc-950/70 text-zinc-400'
                        }`}
                      >
                        {sec} saniye
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {media.kind === 'video' && (
                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-zinc-300">
                    <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                    Orijinal Video Ses Kanalını Koru (AAC)
                  </span>
                  <input
                    type="checkbox"
                    disabled={isExporting}
                    checked={includeAudio}
                    onChange={(e) => setIncludeAudio(e.target.checked)}
                    className="h-4 w-4 accent-cyan-400"
                  />
                </label>
              )}
            </div>
          )}

          {progress && (
            <div className="space-y-2 rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-zinc-200">
                  {isExporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                  ) : progress.phase === 'done' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : null}
                  {progress.message}
                </span>
                <span className="font-mono text-cyan-300">%{progress.percent}</span>
              </div>

              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-950">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>

              {isExporting && progress.totalFrames > 1 && (
                <div className="flex justify-between font-mono text-[11px] text-zinc-400">
                  <span>
                    Kare: {progress.currentFrame} / {progress.totalFrames}
                  </span>
                  <span>Kalan süre: {formatEta(progress.etaSeconds)}</span>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {result && !isExporting && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <div className="space-y-0.5">
                <div className="font-medium">{result.filename} hazır</div>
                <div className="font-mono text-[11px] text-emerald-300/80">
                  {result.width}×{result.height} · {formatBytes(result.blob.size)} ·{' '}
                  {result.encoderUsed.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => triggerBlobDownload(result.blob, result.filename)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 font-medium text-emerald-100 transition hover:bg-emerald-500/30"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tekrar İndir</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-zinc-800/80 bg-zinc-900/60 px-5 py-3.5">
          {isExporting ? (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 px-4 py-2 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
            >
              <X className="h-3.5 w-3.5" />
              <span>İptal Et</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
              >
                Kapat
              </button>
              <button
                type="button"
                onClick={() => void handleStartExport()}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30"
              >
                <Download className="h-3.5 w-3.5 text-cyan-300" />
                <span>
                  {format === 'png'
                    ? 'PNG İndir'
                    : `${format.toUpperCase()} Olarak Dışa Aktar`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
