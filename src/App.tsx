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
} from './engine/types';

const TEST_PATTERN_MEDIA: MediaAsset = {
  kind: 'test-pattern',
  name: 'Dahili WebGL2 Test Sahnesi',
};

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

  const objectUrlRef = useRef<string | null>(null);
  const currentTimeRef = useRef(0);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  const replaceMedia = useCallback((nextMedia: MediaAsset) => {
    if (objectUrlRef.current && objectUrlRef.current !== nextMedia.url) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    objectUrlRef.current = nextMedia.url ?? null;
    currentTimeRef.current = 0;
    setMedia(nextMedia);
    setIsPlaying(true);
  }, []);

  const handleResetToTestPattern = useCallback(() => {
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

  const handleTimeChange = useCallback((timeSec: number) => {
    currentTimeRef.current = timeSec;
  }, []);

  const handleOpenExport = useCallback(() => {
    setSnapshotTimeSec(currentTimeRef.current);
    setIsPlaying(false);
    setIsExportOpen(true);
  }, []);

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
              Gerçek zamanlı fotoğraf ve video ASCII sanat stüdyosu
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
            fitMode={fitMode}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onToggleFitMode={handleToggleFitMode}
            onSelectMedia={replaceMedia}
            onTimeChange={handleTimeChange}
          />
        </section>

        <ControlPanel
          recipe={recipe}
          media={media}
          onChangeRecipe={setRecipe}
          onResetPreset={handleResetActivePreset}
          onSelectMedia={replaceMedia}
          onResetToTestPattern={handleResetToTestPattern}
        />
      </main>

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        recipe={recipe}
        media={media}
        initialFitMode={fitMode}
        snapshotTimeSec={snapshotTimeSec}
      />
    </div>
  );
}

export default App;
