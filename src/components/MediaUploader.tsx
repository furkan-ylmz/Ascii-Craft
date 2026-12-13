import { useRef, useState, type ChangeEvent } from 'react';
import { Camera, CameraOff, Loader2, Upload } from 'lucide-react';
import type { MediaAsset } from '../engine/types';
import { ACCEPTED_MEDIA_INPUT, createMediaAssetFromFile } from '../utils/media';

interface MediaUploaderProps {
  media: MediaAsset;
  isStartingWebcam: boolean;
  onSelectMedia: (asset: MediaAsset) => void;
  onError: (msg: string | null) => void;
  onStartWebcam: () => void;
  onStopWebcam: () => void;
}

export function MediaUploader({
  media,
  isStartingWebcam,
  onSelectMedia,
  onError,
  onStartWebcam,
  onStopWebcam,
}: MediaUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    onError(null);
    setIsLoading(true);
    try {
      const asset = await createMediaAssetFromFile(file);
      onSelectMedia(asset);
    } catch (err) {
      onError(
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

  const isWebcamActive = media.kind === 'webcam';

  return (
    <div className="flex items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_MEDIA_INPUT}
        onChange={handleInputChange}
        className="hidden"
        aria-label="Fotoğraf veya video dosyası seç"
      />

      <button
        type="button"
        disabled={isLoading}
        onClick={() => inputRef.current?.click()}
        title="Fotoğraf veya video yükle (PNG, JPG, WebP, MP4, WebM, MOV)"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-medium text-zinc-200 transition hover:border-white/[0.18] hover:bg-white/[0.07] disabled:cursor-wait disabled:opacity-60"
      >
        {isLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
        ) : (
          <Upload className="h-3.5 w-3.5 text-zinc-400" />
        )}
        <span>{isLoading ? 'Yükleniyor...' : 'Yükle'}</span>
      </button>

      <button
        type="button"
        disabled={isStartingWebcam}
        onClick={() => (isWebcamActive ? onStopWebcam() : onStartWebcam())}
        title={isWebcamActive ? 'Canlı kamerayı kapat' : 'Canlı kamerayı başlat'}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition disabled:cursor-wait disabled:opacity-60 ${
          isWebcamActive
            ? 'border-rose-500/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20'
            : 'border-white/[0.09] bg-white/[0.03] text-zinc-200 hover:border-white/[0.18] hover:bg-white/[0.07]'
        }`}
      >
        {isWebcamActive ? (
          <>
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" />
            <CameraOff className="h-3.5 w-3.5 text-rose-300" />
            <span>Kamerayı Kapat</span>
          </>
        ) : (
          <>
            <Camera className="h-3.5 w-3.5 text-zinc-400" />
            <span>{isStartingWebcam ? 'Bağlanıyor...' : 'Kamera'}</span>
          </>
        )}
      </button>
    </div>
  );
}
