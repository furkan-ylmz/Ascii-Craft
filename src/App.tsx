import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Redo2, Terminal, Undo2 } from 'lucide-react';
import { ControlPanel } from './components/ControlPanel';
import { ExportModal } from './components/ExportModal';
import { MediaUploader } from './components/MediaUploader';
import { StudioCanvas } from './components/StudioCanvas';
import {
  DEFAULT_PRESET_ID,
  cloneRecipe,
  getPresetById,
} from './engine/presets';
import type {
  AsciiRecipe,
  MediaAsset,
  MediaFitMode,
  PresetId,
  WebcamDeviceInfo,
} from './engine/types';

const TEST_PATTERN_MEDIA: MediaAsset = {
  kind: 'test-pattern',
  name: 'Dahili Test Sahnesi',
};

const MAX_HISTORY = 40;
const EDIT_COALESCE_MS = 300;

function mapWebcamError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      return 'Kamera erişim izni reddedildi. Tarayıcı adres çubuğundan izin verin.';
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      return 'Bağlı bir kamera cihazı bulunamadı.';
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      return 'Kamera şu anda başka bir uygulama tarafından kullanılıyor.';
    }
  }
  return err instanceof Error ? err.message : 'Kamera akışı başlatılamadı.';
}

export function App() {
  const [activePresetId, setActivePresetId] = useState<PresetId>(DEFAULT_PRESET_ID);
  const [recipe, setRecipe] = useState<AsciiRecipe>(() =>
    cloneRecipe(getPresetById(DEFAULT_PRESET_ID).recipe)
  );
  const [past, setPast] = useState<AsciiRecipe[]>([]);
  const [future, setFuture] = useState<AsciiRecipe[]>([]);

  const [media, setMedia] = useState<MediaAsset>(TEST_PATTERN_MEDIA);
  const [fitMode, setFitMode] = useState<MediaFitMode>('contain');
  const [isPlaying, setIsPlaying] = useState(true);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [snapshotTimeSec, setSnapshotTimeSec] = useState(0);

  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const [webcamDevices, setWebcamDevices] = useState<WebcamDeviceInfo[]>([]);
  const [isStartingWebcam, setIsStartingWebcam] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [mirrorWebcam, setMirrorWebcam] = useState(true);

  const objectUrlRef = useRef<string | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const currentTimeRef = useRef(0);
  const recipeRef = useRef(recipe);
  const lastEditAtRef = useRef(0);

  recipeRef.current = recipe;

  const isModified = useMemo(() => {
    const base = getPresetById(activePresetId).recipe;
    return JSON.stringify(recipe) !== JSON.stringify(base);
  }, [activePresetId, recipe]);

  const stopWebcamTracks = useCallback(() => {
    if (webcamStreamRef.current) {
      webcamStreamRef.current.getTracks().forEach((track) => track.stop());
      webcamStreamRef.current = null;
    }
    setWebcamStream(null);
  }, []);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (webcamStreamRef.current) {
        webcamStreamRef.current.getTracks().forEach((track) => track.stop());
        webcamStreamRef.current = null;
      }
    };
  }, []);

  const replaceMedia = useCallback(
    (nextMedia: MediaAsset) => {
      if (nextMedia.kind !== 'webcam') {
        stopWebcamTracks();
        setWebcamError(null);
      }
      setUploadError(null);
      if (objectUrlRef.current && objectUrlRef.current !== nextMedia.url) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
      objectUrlRef.current = nextMedia.url ?? null;
      currentTimeRef.current = 0;
      setMedia(nextMedia);
      setIsPlaying(true);
    },
    [stopWebcamTracks]
  );

  const handleResetToTestPattern = useCallback(() => {
    replaceMedia(TEST_PATTERN_MEDIA);
  }, [replaceMedia]);

  const handleStartWebcam = useCallback(
    async (requestedDeviceId?: string) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setWebcamError(
          "Tarayıcı WebRTC kamera API'sini desteklemiyor (HTTPS veya localhost gerekir)."
        );
        return;
      }

      setWebcamError(null);
      setUploadError(null);
      setIsStartingWebcam(true);
      stopWebcamTracks();

      try {
        const videoConstraint: MediaTrackConstraints = requestedDeviceId
          ? {
              deviceId: { exact: requestedDeviceId },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            }
          : {
              width: { ideal: 1280 },
              height: { ideal: 720 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });

        webcamStreamRef.current = stream;
        setWebcamStream(stream);

        const track = stream.getVideoTracks()[0];
        const settings = track?.getSettings();
        const activeDeviceId = settings?.deviceId ?? requestedDeviceId;

        if (navigator.mediaDevices.enumerateDevices) {
          const allDevices = await navigator.mediaDevices.enumerateDevices();
          const cameras = allDevices
            .filter((d) => d.kind === 'videoinput')
            .map((d, idx) => ({
              deviceId: d.deviceId,
              label: d.label || `Kamera ${idx + 1}`,
            }));
          setWebcamDevices(cameras);
        }

        if (objectUrlRef.current) {
          URL.revokeObjectURL(objectUrlRef.current);
          objectUrlRef.current = null;
        }

        setMedia({
          kind: 'webcam',
          name: track?.label || 'Canlı Kamera',
          width: settings?.width,
          height: settings?.height,
          deviceId: activeDeviceId,
        });
        setIsPlaying(true);
      } catch (err) {
        setWebcamError(mapWebcamError(err));
      } finally {
        setIsStartingWebcam(false);
      }
    },
    [stopWebcamTracks]
  );

  const handleStopWebcam = useCallback(() => {
    replaceMedia(TEST_PATTERN_MEDIA);
  }, [replaceMedia]);

  const handleChangeRecipe = useCallback(
    (updater: (prev: AsciiRecipe) => AsciiRecipe) => {
      const current = recipeRef.current;
      const next = updater(current);
      if (JSON.stringify(next) === JSON.stringify(current)) return;

      const now = performance.now();
      if (now - lastEditAtRef.current > EDIT_COALESCE_MS) {
        setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneRecipe(current)]);
        setFuture([]);
      }
      lastEditAtRef.current = now;
      setRecipe(next);
    },
    []
  );

  const handleSelectPreset = useCallback((id: PresetId) => {
    const preset = getPresetById(id);
    const next = cloneRecipe(preset.recipe);
    const current = recipeRef.current;
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneRecipe(current)]);
      setFuture([]);
    }
    lastEditAtRef.current = 0;
    setActivePresetId(preset.id);
    setRecipe(next);
  }, []);

  const handleResetActivePreset = useCallback(() => {
    const preset = getPresetById(activePresetId);
    const next = cloneRecipe(preset.recipe);
    const current = recipeRef.current;
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      setPast((prev) => [...prev.slice(-(MAX_HISTORY - 1)), cloneRecipe(current)]);
      setFuture([]);
    }
    lastEditAtRef.current = 0;
    setRecipe(next);
  }, [activePresetId]);

  const handleUndo = useCallback(() => {
    setPast((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [cloneRecipe(recipeRef.current), ...f.slice(0, MAX_HISTORY - 1)]);
      lastEditAtRef.current = 0;
      setRecipe(previous);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[0];
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), cloneRecipe(recipeRef.current)]);
      lastEditAtRef.current = 0;
      setRecipe(next);
      return prev.slice(1);
    });
  }, []);

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const handleToggleFitMode = useCallback(() => {
    setFitMode((prev) => (prev === 'contain' ? 'cover' : 'contain'));
  }, []);

  const handleToggleMirrorWebcam = useCallback(() => {
    setMirrorWebcam((prev) => !prev);
  }, []);

  const handleTimeChange = useCallback((timeSec: number) => {
    currentTimeRef.current = timeSec;
  }, []);

  const handleLiveVideoRef = useCallback((video: HTMLVideoElement | null) => {
    liveVideoRef.current = video;
  }, []);

  const handleOpenExport = useCallback(() => {
    setSnapshotTimeSec(currentTimeRef.current);
    if (media.kind !== 'webcam') {
      setIsPlaying(false);
    }
    setIsExportOpen(true);
  }, [media.kind]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isExportOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space' && media.kind !== 'image') {
        e.preventDefault();
        handleTogglePlay();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExportOpen, media.kind, handleTogglePlay, handleUndo, handleRedo]);

  const externalError = uploadError ?? webcamError;

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#070709] px-4 py-5 text-zinc-100 sm:px-8 sm:py-7 lg:px-12 lg:py-8">
      <div className="flex w-full max-w-[1240px] flex-col gap-4">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/[0.1] bg-white/[0.04] text-zinc-100">
              <Terminal className="h-3.5 w-3.5" />
            </div>
            <h1 className="text-sm font-medium tracking-tight text-zinc-100">
              ASCII Studio
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={past.length === 0}
                title="Geri Al (Ctrl+Z)"
                aria-label="Geri Al"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-300 transition hover:border-white/[0.16] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={future.length === 0}
                title="İleri Al (Ctrl+Y)"
                aria-label="İleri Al"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-zinc-300 transition hover:border-white/[0.16] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="h-4 w-px bg-white/[0.08]" aria-hidden="true" />

            <MediaUploader
              media={media}
              isStartingWebcam={isStartingWebcam}
              onSelectMedia={replaceMedia}
              onError={setUploadError}
              onStartWebcam={() => void handleStartWebcam()}
              onStopWebcam={handleStopWebcam}
            />

            <button
              type="button"
              onClick={handleOpenExport}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-100 px-3 text-xs font-semibold text-zinc-950 transition hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Dışa Aktar</span>
            </button>
          </div>
        </header>

        <main className="flex flex-col gap-4 lg:h-[min(740px,calc(100vh-132px))] lg:min-h-[540px] lg:flex-row">
          <section className="flex min-w-0 flex-1">
            <StudioCanvas
              recipe={recipe}
              media={media}
              webcamStream={webcamStream}
              webcamDevices={webcamDevices}
              mirrorWebcam={mirrorWebcam}
              fitMode={fitMode}
              isPlaying={isPlaying}
              externalError={externalError}
              onDismissExternalError={() => {
                setUploadError(null);
                setWebcamError(null);
              }}
              onTogglePlay={handleTogglePlay}
              onToggleFitMode={handleToggleFitMode}
              onToggleMirrorWebcam={handleToggleMirrorWebcam}
              onSelectWebcamDevice={(deviceId) => void handleStartWebcam(deviceId)}
              onResetToTestPattern={handleResetToTestPattern}
              onSelectMedia={replaceMedia}
              onTimeChange={handleTimeChange}
              onLiveVideoRef={handleLiveVideoRef}
            />
          </section>

          <div className="flex w-full shrink-0 lg:w-[344px]">
            <ControlPanel
              activePresetId={activePresetId}
              recipe={recipe}
              isModified={isModified}
              onSelectPreset={handleSelectPreset}
              onChangeRecipe={handleChangeRecipe}
              onResetPreset={handleResetActivePreset}
            />
          </div>
        </main>
      </div>

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        recipe={recipe}
        media={media}
        initialFitMode={fitMode}
        snapshotTimeSec={snapshotTimeSec}
        liveVideoElement={liveVideoRef.current}
        mirrorHorizontal={media.kind === 'webcam' && mirrorWebcam}
      />
    </div>
  );
}

export default App;
