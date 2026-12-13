import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  X,
} from 'lucide-react';
import {
  SegmentedControl,
  StudioSlider,
  ToggleRow,
} from './ui/StudioControls';
import {
  exportAsciiMedia,
  getRecommendedBitrateMbps,
  resolveExportDimensions,
} from '../engine/MediaExporter';
import { EXPORT_RESOLUTIONS } from '../engine/presets';
import type {
  AsciiRecipe,
  ExportFormat,
  ExportOptions,
  ExportProgress,
  ExportQualityId,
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
  const [qualityId, setQualityId] = useState<ExportQualityId>(() =>
    media.kind === 'image' ? 'ultra-4k' : 'high-2k'
  );
  const [resolutionId, setResolutionId] = useState<ExportResolutionId>('original');
  const [fps, setFps] = useState<number>(30);
  const [bitrateMbps, setBitrateMbps] = useState<number>(18);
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
    const defaultFormat: ExportFormat = media.kind === 'image' ? 'png' : 'mp4';
    const defaultQuality: ExportQualityId =
      media.kind === 'image' ? 'ultra-4k' : 'high-2k';
    const initialDims = resolveExportDimensions(
      resolutionId,
      media,
      defaultQuality,
      defaultFormat
    );
    setFormat(defaultFormat);
    setQualityId(defaultQuality);
    setBitrateMbps(
      getRecommendedBitrateMbps(initialDims.width, initialDims.height, fps)
    );
    setFitMode(initialFitMode);
    setProgress(null);
    setResult(null);
    setErrorMsg(null);
  }, [isOpen, media, initialFitMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isExporting, onClose]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const targetDims = resolveExportDimensions(resolutionId, media, qualityId, format);
  const isVideoOutput = format !== 'png';
  const sourceW = media.width && media.width > 0 ? media.width : 16;
  const sourceH = media.height && media.height > 0 ? media.height : 9;
  const targetRatio = targetDims.width / Math.max(targetDims.height, 1);
  const sourceRatio = sourceW / Math.max(sourceH, 1);

  const effectiveMediaWidth =
    fitMode === 'contain'
      ? Math.min(targetDims.width, targetDims.height * sourceRatio)
      : targetDims.width;
  const pxPerChar = effectiveMediaWidth / Math.max(recipe.cols, 8);
  const clarityLabel =
    pxPerChar >= 18
      ? 'Çok Net'
      : pxPerChar >= 10
        ? 'Net'
        : 'Düşük — 2K/4K önerilir';
  const clarityClass =
    pxPerChar >= 18
      ? 'text-emerald-400'
      : pxPerChar >= 10
        ? 'text-zinc-200'
        : 'text-amber-400';

  const syncRecommendedBitrate = (
    nextRes: ExportResolutionId,
    nextQuality: ExportQualityId,
    nextFormat: ExportFormat,
    nextFps: number
  ) => {
    if (nextFormat === 'png') return;
    const dims = resolveExportDimensions(nextRes, media, nextQuality, nextFormat);
    setBitrateMbps(getRecommendedBitrateMbps(dims.width, dims.height, nextFps));
  };

  const previewBoxW = targetRatio >= 1 ? 52 : Math.round(52 * targetRatio);
  const previewBoxH = targetRatio >= 1 ? Math.round(52 / targetRatio) : 52;
  const innerStyle =
    fitMode === 'cover'
      ? { width: '100%', height: '100%' }
      : sourceRatio >= targetRatio
        ? {
            width: '100%',
            height: `${Math.round((targetRatio / sourceRatio) * 100)}%`,
          }
        : {
            width: `${Math.round((sourceRatio / targetRatio) * 100)}%`,
            height: '100%',
          };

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
      qualityId,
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
      onClick={(e) => {
        if (e.target === e.currentTarget && !isExporting) {
          handleClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
          <div>
            <h2
              id="export-modal-title"
              className="text-sm font-semibold tracking-tight text-zinc-100"
            >
              Dışa Aktar
            </h2>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {media.name}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Kapat"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="studio-scroll space-y-4 overflow-y-auto p-5">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-300">
              Çıktı Formatı
            </span>
            <SegmentedControl
              size="md"
              disabled={isExporting}
              value={format}
              onChange={(next) => {
                resetFeedback();
                const nextQuality: ExportQualityId =
                  next !== 'png' && qualityId === 'max-5k'
                    ? 'ultra-4k'
                    : qualityId;
                setFormat(next);
                if (nextQuality !== qualityId) {
                  setQualityId(nextQuality);
                }
                syncRecommendedBitrate(resolutionId, nextQuality, next, fps);
              }}
              options={[
                { id: 'mp4', label: 'MP4 (H.264)' },
                { id: 'webm', label: 'WebM' },
                { id: 'png', label: 'PNG Kare' },
              ]}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-zinc-300">
                Çıktı Kalitesi / Çözünürlük
              </span>
              <span className="text-[11px] text-zinc-500">
                Yakınlaştırma keskinliği
              </span>
            </div>
            <SegmentedControl
              size="md"
              disabled={isExporting}
              value={qualityId}
              onChange={(next) => {
                resetFeedback();
                setQualityId(next);
                syncRecommendedBitrate(resolutionId, next, format, fps);
              }}
              options={
                format === 'png'
                  ? [
                      { id: 'standard', label: 'Standart' },
                      { id: 'high-2k', label: '2K' },
                      { id: 'ultra-4k', label: '4K' },
                      { id: 'max-5k', label: '5K Maks' },
                    ]
                  : [
                      { id: 'standard', label: 'Standart' },
                      { id: 'high-2k', label: '2K' },
                      { id: 'ultra-4k', label: '4K' },
                    ]
              }
            />
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-white/[0.06] bg-[#0B0B0D]">
                <div
                  className="flex items-center justify-center overflow-hidden rounded-[3px] border border-white/25 bg-white/[0.04]"
                  style={{ width: `${previewBoxW}px`, height: `${previewBoxH}px` }}
                >
                  <div
                    className="rounded-[1px] bg-zinc-200/35"
                    style={innerStyle}
                  />
                </div>
              </div>
              <div>
                <div className="text-[11px] font-medium text-zinc-400">
                  Kadraj Önizleme
                </div>
                <div className="mt-0.5 font-mono text-xs tabular-nums text-zinc-100">
                  {targetDims.width} × {targetDims.height} px
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-zinc-500">
                  <span>
                    {fitMode === 'contain' ? 'Sığdır (Contain)' : 'Doldur (Cover)'}
                  </span>
                  <span>·</span>
                  <span className={`font-mono tabular-nums ${clarityClass}`}>
                    ~{Math.round(pxPerChar)} px/karakter ({clarityLabel})
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-300">
              Çözünürlük & En-Boy Oranı
            </span>
            <div className="grid grid-cols-2 gap-2">
              {EXPORT_RESOLUTIONS.map((preset) => {
                const isSelected = preset.id === resolutionId;
                const dims = resolveExportDimensions(
                  preset.id,
                  media,
                  qualityId,
                  format
                );
                return (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isExporting}
                    onClick={() => {
                      resetFeedback();
                      setResolutionId(preset.id);
                      syncRecommendedBitrate(preset.id, qualityId, format, fps);
                    }}
                    className={`rounded-xl border px-3 py-2 text-left transition ${
                      isSelected
                        ? 'border-white/25 bg-white/[0.07] text-zinc-100'
                        : 'border-white/[0.06] bg-white/[0.02] text-zinc-300 hover:border-white/[0.14]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span>{preset.label}</span>
                      <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                        {preset.aspectLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] tabular-nums text-zinc-500">
                      {dims.width} × {dims.height} px
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-zinc-300">
                Kadraj
              </span>
              <SegmentedControl
                disabled={isExporting}
                value={fitMode}
                onChange={setFitMode}
                options={[
                  { id: 'contain', label: 'Sığdır' },
                  { id: 'cover', label: 'Doldur' },
                ]}
              />
            </div>

            {isVideoOutput && (
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Kare Hızı (FPS)
                </span>
                <SegmentedControl
                  disabled={isExporting}
                  value={`${fps}` as '24' | '30' | '60'}
                  onChange={(val) => {
                    const nextFps = Number(val);
                    setFps(nextFps);
                    syncRecommendedBitrate(
                      resolutionId,
                      qualityId,
                      format,
                      nextFps
                    );
                  }}
                  options={[
                    { id: '24', label: '24' },
                    { id: '30', label: '30' },
                    { id: '60', label: '60' },
                  ]}
                />
              </div>
            )}
          </div>

          {isVideoOutput && (
            <div className="space-y-3.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5">
              <StudioSlider
                label="Ortalama Bit Hızı"
                value={bitrateMbps}
                valueDisplay={`${bitrateMbps.toFixed(0)} Mbps`}
                min={4}
                max={40}
                step={1}
                disabled={isExporting}
                hint="Yüksek çözünürlüklü ASCII video için 16–35 Mbps önerilir"
                onChange={setBitrateMbps}
              />

              {media.kind !== 'video' && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-zinc-300">
                    Klip Süresi
                  </span>
                  <SegmentedControl
                    disabled={isExporting}
                    value={`${durationSeconds}` as '3' | '5' | '10'}
                    onChange={(val) => setDurationSeconds(Number(val))}
                    options={[
                      { id: '3', label: '3 sn' },
                      { id: '5', label: '5 sn' },
                      { id: '10', label: '10 sn' },
                    ]}
                  />
                </div>
              )}

              {media.kind === 'video' && (
                <ToggleRow
                  label="Orijinal Video Sesini Koru (AAC)"
                  checked={includeAudio}
                  disabled={isExporting}
                  onChange={setIncludeAudio}
                />
              )}
            </div>
          )}

          {progress && (
            <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 font-medium text-zinc-200">
                  {isExporting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-300" />
                  ) : progress.phase === 'done' ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  ) : null}
                  {progress.message}
                </span>
                <span className="font-mono tabular-nums text-zinc-200">
                  %{progress.percent}
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-zinc-100 transition-all duration-150"
                  style={{ width: `${progress.percent}%` }}
                />
              </div>

              {isExporting && progress.totalFrames > 1 && (
                <div className="flex justify-between font-mono text-[11px] tabular-nums text-zinc-400">
                  <span>
                    Kare: {progress.currentFrame} / {progress.totalFrames}
                  </span>
                  <span>Kalan süre: {formatEta(progress.etaSeconds)}</span>
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {result && !isExporting && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              <div className="space-y-0.5">
                <div className="font-medium">{result.filename} hazır</div>
                <div className="font-mono text-[11px] tabular-nums text-emerald-300/80">
                  {result.width}×{result.height} · {formatBytes(result.blob.size)} ·{' '}
                  {result.encoderUsed.toUpperCase()}
                </div>
              </div>
              <button
                type="button"
                onClick={() => triggerBlobDownload(result.blob, result.filename)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 font-medium text-emerald-100 transition hover:bg-emerald-500/30"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Tekrar İndir</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.06] bg-[#0D0D10] px-5 py-3">
          {isExporting ? (
            <button
              type="button"
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3.5 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/25"
            >
              <X className="h-3.5 w-3.5" />
              <span>İptal Et</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClose}
                className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-3.5 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-white/[0.16] hover:text-zinc-100"
              >
                Kapat
              </button>
              <button
                type="button"
                onClick={() => void handleStartExport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {format === 'png'
                    ? 'PNG İndir'
                    : `${format.toUpperCase()} İndir`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
