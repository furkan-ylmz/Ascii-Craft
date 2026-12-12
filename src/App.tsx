import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Terminal } from 'lucide-react';
import { ControlPanel } from './components/ControlPanel';
import { ExportModal } from './components/ExportModal';
import { StudioCanvas } from './components/StudioCanvas';
import { DEFAULT_PRESET_ID, PRESETS, getPresetById } from './engine/presets';
import type {
  AsciiRecipe,
  MediaAsset,
  MediaFitMode,
  PresetId,
  WebcamDeviceInfo,
} from './engine/types';

const TEST_PATTERN_MEDIA: MediaAsset = {
  kind: 'test-pattern',
  name: 'Dahili WebGL2 Test Sahnesi',
};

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
  const [recipe, setRecipe] = useState<AsciiRecipe>(() => {
    const base = getPresetById(DEFAULT_PRESET_ID).recipe;
    return { ...base, palette: [...base.palette] };
  });
  const [media, setMedia] = useState<MediaAsset>(TEST_PATTERN_MEDIA);
  const [fitMode, setFitMode] = useState<MediaFitMode>('contain');
  const [isPlaying, setIsPlaying] = useState(true);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [snapshotTimeSec, setSnapshotTimeSec] = useState(0);

  const [webcamStream, setWebcamStream] = useState<MediaStream | null>(null);
  const [webcamDevices, setWebcamDevices] = useState<WebcamDeviceInfo[]>([]);
  const [isStartingWebcam, setIsStartingWebcam] = useState(false);
  const [webcamError, setWebcamError] = useState<string | null>(null);
  const [mirrorWebcam, setMirrorWebcam] = useState(true);

  const objectUrlRef = useRef<string | null>(null);
  const webcamStreamRef = useRef<MediaStream | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const currentTimeRef = useRef(0);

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
          'Tarayıcı WebRTC kamera API sini desteklemiyor (HTTPS veya localhost gerekir).'
        );
        return;
      }

      setWebcamError(null);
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

  const handleSelectPreset = useCallback((id: PresetId) => {
    const preset = getPresetById(id);
    setActivePresetId(preset.id);
    setRecipe({ ...preset.recipe, palette: [...preset.recipe.palette] });
  }, []);

  const handleResetActivePreset = useCallback(() => {
    const preset = getPresetById(activePresetId);
    setRecipe({ ...preset.recipe, palette: [...preset.recipe.palette] });
  }, [activePresetId]);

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

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-950/90 px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-400">
            <Terminal className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-zinc-100 sm:text-base">
                ASCII Motion Studio
              </h1>
              <span className="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-cyan-300">
                WebGL2 · 5-Pass
              </span>
            </div>
            <p className="text-xs text-zinc-400">
              Gerçek zamanlı fotoğraf, video ve canlı kamera ASCII sanat stüdyosu
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((preset) => {
            const isActive = preset.id === activePresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                title={preset.description}
                className={`group inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  isActive
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100 shadow-sm shadow-cyan-500/10'
                    : 'border-zinc-800 bg-zinc-900/80 text-zinc-300 hover:border-zinc-700 hover:bg-zinc-900'
                }`}
              >
                <span className="flex -space-x-1">
                  {preset.previewColors.map((hex) => (
                    <span
                      key={hex}
                      className="h-2.5 w-2.5 rounded-full ring-1 ring-zinc-950"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
                <span>{preset.name}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleOpenExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/50 bg-cyan-500/20 px-3.5 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/30"
          >
            <Download className="h-3.5 w-3.5 text-cyan-300" />
            <span>Dışa Aktar</span>
          </button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:flex-row">
        <section className="min-h-0 flex-1">
          <StudioCanvas
            recipe={recipe}
            media={media}
            webcamStream={webcamStream}
            mirrorWebcam={mirrorWebcam}
            fitMode={fitMode}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onToggleFitMode={handleToggleFitMode}
            onToggleMirrorWebcam={handleToggleMirrorWebcam}
            onSelectMedia={replaceMedia}
            onTimeChange={handleTimeChange}
            onLiveVideoRef={handleLiveVideoRef}
          />
        </section>

        <ControlPanel
          recipe={recipe}
          media={media}
          webcamDevices={webcamDevices}
          isStartingWebcam={isStartingWebcam}
          webcamError={webcamError}
          onChangeRecipe={setRecipe}
          onResetPreset={handleResetActivePreset}
          onSelectMedia={replaceMedia}
          onResetToTestPattern={handleResetToTestPattern}
          onStartWebcam={(deviceId) => void handleStartWebcam(deviceId)}
          onStopWebcam={handleStopWebcam}
        />
      </main>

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
