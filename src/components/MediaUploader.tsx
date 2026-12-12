import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  Camera,
  CameraOff,
  Film,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { MediaAsset, WebcamDeviceInfo } from '../engine/types';

const ACCEPTED_EXTENSIONS = new Set([
  'png',
  'jpg',
  'jpeg',
  'webp',
  'mp4',
  'webm',
  'mov',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);

export const ACCEPTED_MEDIA_INPUT =
  'image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov';

export function detectMediaKind(file: File): 'image' | 'video' | null {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (file.type.startsWith('image/')) {
    return file.type === 'image/png' ||
      file.type === 'image/jpeg' ||
      file.type === 'image/webp' ||
      IMAGE_EXTENSIONS.has(ext)
      ? 'image'
      : null;
  }
  if (file.type.startsWith('video/')) {
    return file.type === 'video/mp4' ||
      file.type === 'video/webm' ||
      file.type === 'video/quicktime' ||
      (ACCEPTED_EXTENSIONS.has(ext) && !IMAGE_EXTENSIONS.has(ext))
      ? 'video'
      : null;
  }
  if (ACCEPTED_EXTENSIONS.has(ext)) {
    return IMAGE_EXTENSIONS.has(ext) ? 'image' : 'video';
  }
  return null;
}

export async function createMediaAssetFromFile(file: File): Promise<MediaAsset> {
  const kind = detectMediaKind(file);
  if (!kind) {
    throw new Error(
      'Desteklenmeyen dosya formatı. PNG, JPG, WebP fotoğraf veya MP4, WebM, MOV video yükleyin.'
    );
  }

  const url = URL.createObjectURL(file);

  if (kind === 'image') {
    try {
      const dims = await new Promise<{ width: number; height: number }>(
        (resolve, reject) => {
          const img = new Image();
          img.onload = () =>
            resolve({ width: img.naturalWidth, height: img.naturalHeight });
          img.onerror = () =>
            reject(new Error('Fotoğraf dosyası çözümlenemedi.'));
          img.src = url;
        }
      );
      return {
        kind: 'image',
        name: file.name,
        url,
        width: dims.width,
        height: dims.height,
        file,
      };
    } catch (err) {
      URL.revokeObjectURL(url);
      throw err;
    }
  }

  try {
    const meta = await new Promise<{
      width: number;
      height: number;
      duration: number;
    }>((resolve, reject) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.onloadedmetadata = () => {
        resolve({
          width: video.videoWidth,
          height: video.videoHeight,
          duration: Number.isFinite(video.duration) ? video.duration : 0,
        });
      };
      video.onerror = () =>
        reject(new Error('Video dosyası tarayıcı tarafından çözümlenemedi.'));
      video.src = url;
    });
    return {
      kind: 'video',
      name: file.name,
      url,
      width: meta.width,
      height: meta.height,
      duration: meta.duration,
      file,
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

interface MediaUploaderProps {
  media: MediaAsset;
  webcamDevices: WebcamDeviceInfo[];
  isStartingWebcam: boolean;
  webcamError: string | null;
  onSelectMedia: (asset: MediaAsset) => void;
  onResetToTestPattern: () => void;
  onStartWebcam: (deviceId?: string) => void;
  onStopWebcam: () => void;
}

export function MediaUploader({
  media,
  webcamDevices,
  isStartingWebcam,
  webcamError,
  onSelectMedia,
  onResetToTestPattern,
  onStartWebcam,
  onStopWebcam,
}: MediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setIsLoading(true);
    try {
      const asset = await createMediaAssetFromFile(file);
      onSelectMedia(asset);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Medya yüklenirken hata oluştu.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    void handleFile(file);
    e.target.value = '';
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  const isWebcamActive = media.kind === 'webcam';
  const displayedError = errorMsg ?? webcamError;

  return (
    <div className="space-y-2">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        className={`group cursor-pointer rounded-xl border border-dashed p-3 transition ${
          isDragging
            ? 'border-cyan-400 bg-cyan-500/10'
            : 'border-zinc-700/80 bg-zinc-950/70 hover:border-cyan-500/50 hover:bg-zinc-900/80'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_MEDIA_INPUT}
          onChange={handleInputChange}
          className="hidden"
          aria-label="Fotoğraf veya video dosyası seç"
        />

        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-cyan-400 transition group-hover:border-cyan-500/40">
            <Upload className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-zinc-200">
              {isLoading ? 'Medya hazırlanıyor...' : 'Fotoğraf veya Video Yükle'}
            </p>
            <p className="truncate text-[10px] text-zinc-500">
              Sürükle-bırak: PNG, JPG, WebP · MP4, WebM, MOV
            </p>
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={isStartingWebcam}
        onClick={() => (isWebcamActive ? onStopWebcam() : onStartWebcam())}
        className={`flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition ${
          isWebcamActive
            ? 'border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
            : 'border-zinc-800 bg-zinc-950/80 text-zinc-200 hover:border-cyan-500/50 hover:text-cyan-100'
        }`}
      >
        {isWebcamActive ? (
          <>
            <CameraOff className="h-3.5 w-3.5 text-rose-300" />
            <span>Kamerayı Durdur</span>
          </>
        ) : (
          <>
            <Camera className="h-3.5 w-3.5 text-cyan-400" />
            <span>
              {isStartingWebcam
                ? 'Kamera Bağlanıyor...'
                : 'Canlı Kamera (Webcam)'}
            </span>
          </>
        )}
      </button>

      {isWebcamActive && webcamDevices.length > 1 && (
        <select
          value={media.deviceId ?? ''}
          onChange={(e) => onStartWebcam(e.target.value)}
          aria-label="Kamera cihazı seç"
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-cyan-500/60"
        >
          {webcamDevices.map((dev) => (
            <option key={dev.deviceId} value={dev.deviceId}>
              {dev.label}
            </option>
          ))}
        </select>
      )}

      <div className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/60 px-2.5 py-1.5 text-[11px]">
        <div className="flex min-w-0 items-center gap-2">
          {media.kind === 'webcam' ? (
            <Camera className="h-3.5 w-3.5 shrink-0 text-rose-400" />
          ) : media.kind === 'video' ? (
            <Film className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
          ) : media.kind === 'image' ? (
            <ImageIcon className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          ) : (
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-violet-400" />
          )}
          <span className="truncate font-medium text-zinc-200" title={media.name}>
            {media.name}
          </span>
          {media.width && media.height ? (
            <span className="shrink-0 font-mono text-[10px] text-zinc-500">
              {media.width}×{media.height}
            </span>
          ) : null}
        </div>

        {media.kind !== 'test-pattern' && (
          <button
            type="button"
            onClick={onResetToTestPattern}
            title="Dahili test sahnesine dön"
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Test</span>
          </button>
        )}
      </div>

      {displayedError && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-300">
          {displayedError}
        </p>
      )}
    </div>
  );
}
