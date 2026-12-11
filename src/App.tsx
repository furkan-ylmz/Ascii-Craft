import { useCallback, useState } from 'react';
import { Cpu, Grid3X3, Layers, Sparkles, Terminal } from 'lucide-react';
import { StudioCanvas } from './components/StudioCanvas';
import {
  CHARSET_OPTIONS,
  DEFAULT_PRESET_ID,
  PRESETS,
  getPresetById,
} from './engine/presets';
import type { AsciiRecipe, EngineMetrics, PresetId } from './engine/types';

export function App() {
  const [activePresetId, setActivePresetId] = useState<PresetId>(DEFAULT_PRESET_ID);
  const [recipe, setRecipe] = useState<AsciiRecipe>(() => ({
    ...getPresetById(DEFAULT_PRESET_ID).recipe,
  }));
  const [isPlaying, setIsPlaying] = useState(true);
  const [metrics, setMetrics] = useState<EngineMetrics | null>(null);

  const handleSelectPreset = (id: PresetId) => {
    const preset = getPresetById(id);
    setActivePresetId(preset.id);
    setRecipe({ ...preset.recipe, palette: [...preset.recipe.palette] });
  };

  const handleTogglePlay = useCallback(() => {
    setIsPlaying((prev) => !prev);
  }, []);

  const handleMetricsChange = useCallback((next: EngineMetrics) => {
    setMetrics(next);
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-zinc-950 text-zinc-100">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 bg-zinc-950/90 px-5 py-3">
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
              Milestone 1 — Gerçek zamanlı Bayer, Sobel, Font Atlas ve Bloom/Haze doğrulaması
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
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:flex-row">
        <section className="min-h-0 flex-1">
          <StudioCanvas
            recipe={recipe}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onMetricsChange={handleMetricsChange}
          />
        </section>

        <aside className="flex w-full shrink-0 flex-col gap-4 overflow-y-auto rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-4 lg:w-80">
          <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-cyan-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Motor Doğrulama
              </h2>
            </div>
            <span className="font-mono text-[11px] text-zinc-400">
              {metrics ? `${metrics.fps} FPS` : '...'}
            </span>
          </div>

          <div className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                  <Grid3X3 className="h-3.5 w-3.5 text-zinc-400" />
                  Izgara Sütunları
                </span>
                <span className="font-mono text-cyan-300">{recipe.cols} cols</span>
              </div>
              <input
                type="range"
                min={40}
                max={180}
                step={2}
                value={recipe.cols}
                onChange={(e) =>
                  setRecipe((prev) => ({ ...prev, cols: Number(e.target.value) }))
                }
                className="w-full accent-cyan-400"
              />
              <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
                <span>40</span>
                <span className="text-cyan-400/80">Önerilen: 65–90</span>
                <span>180</span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <Layers className="h-3.5 w-3.5 text-zinc-400" />
                Karakter Seti
              </label>
              <select
                value={recipe.charsetId}
                onChange={(e) => {
                  const found = CHARSET_OPTIONS.find((c) => c.id === e.target.value);
                  if (found) {
                    setRecipe((prev) => ({
                      ...prev,
                      charsetId: found.id,
                      charset: found.chars,
                    }));
                  }
                }}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200 outline-none focus:border-cyan-500/60"
              >
                {CHARSET_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label} ({opt.chars.trim()})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setRecipe((prev) => ({
                    ...prev,
                    bayerSize: prev.bayerSize === 4 ? 8 : 4,
                  }))
                }
                className="rounded-lg border border-zinc-800 bg-zinc-950/80 px-2.5 py-2 text-left text-xs transition hover:border-zinc-700"
              >
                <div className="text-[10px] text-zinc-500">Bayer Matrisi</div>
                <div className="font-mono font-medium text-zinc-200">
                  {recipe.bayerSize}×{recipe.bayerSize} Ordered
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setRecipe((prev) => ({
                    ...prev,
                    sobelEnabled: !prev.sobelEnabled,
                  }))
                }
                className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
                  recipe.sobelEnabled
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-100'
                    : 'border-zinc-800 bg-zinc-950/80 text-zinc-400'
                }`}
              >
                <div className="text-[10px] opacity-75">Sobel Kenar</div>
                <div className="font-mono font-medium">
                  {recipe.sobelEnabled ? 'Aktif (| - / \\)' : 'Kapalı'}
                </div>
              </button>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-300">Dithering Şiddeti</span>
                <span className="font-mono text-zinc-400">
                  {recipe.ditherStrength.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={recipe.ditherStrength}
                onChange={(e) =>
                  setRecipe((prev) => ({
                    ...prev,
                    ditherStrength: Number(e.target.value),
                  }))
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium text-zinc-300">
                  <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
                  Additive Bloom
                </span>
                <span className="font-mono text-zinc-400">
                  {recipe.bloomIntensity.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={recipe.bloomIntensity}
                onChange={(e) =>
                  setRecipe((prev) => ({
                    ...prev,
                    bloomIntensity: Number(e.target.value),
                  }))
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-300">Soft Haze</span>
                <span className="font-mono text-zinc-400">
                  {recipe.hazeAlpha.toFixed(2)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={recipe.hazeAlpha}
                onChange={(e) =>
                  setRecipe((prev) => ({
                    ...prev,
                    hazeAlpha: Number(e.target.value),
                  }))
                }
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          <div className="mt-auto rounded-xl border border-zinc-800/80 bg-zinc-950/70 p-3 text-[11px] leading-relaxed text-zinc-400">
            <div className="mb-1 font-medium text-zinc-200">Aktif Boru Hattı Durumu</div>
            <ul className="space-y-1 font-mono text-[10px]">
              <li>1. Grid + Sobel: {recipe.sobelEnabled ? 'ON' : 'OFF'}</li>
              <li>2. Bayer Dither: {recipe.bayerSize}×{recipe.bayerSize}</li>
              <li>3. Font Atlas: {recipe.charset.length} + 4 kenar glifi</li>
              <li>4. Renk Modu: {recipe.colorMode}</li>
              <li>
                5. Post-FX: Haze {recipe.hazeAlpha.toFixed(2)} / Bloom{' '}
                {recipe.bloomIntensity.toFixed(2)}
              </li>
            </ul>
          </div>
        </aside>
      </main>
    </div>
  );
}

export default App;
