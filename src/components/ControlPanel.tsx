import type { ReactNode } from 'react';
import {
  Contrast,
  Grid3X3,
  Layers,
  Palette,
  Plus,
  RotateCcw,
  ScanLine,
  Sliders,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CHARSET_OPTIONS,
  PALETTE_PRESETS,
  PHOSPHOR_SWATCHES,
} from '../engine/presets';
import type {
  AsciiRecipe,
  CellAspectMode,
  ColorMode,
  MediaAsset,
  WebcamDeviceInfo,
} from '../engine/types';
import { MediaUploader } from './MediaUploader';

interface SliderControlProps {
  label: string;
  value: number;
  valueDisplay: string;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  highlightRange?: [number, number];
  footer?: ReactNode;
}

function SliderControl({
  label,
  value,
  valueDisplay,
  min,
  max,
  step,
  onChange,
  highlightRange,
  footer,
}: SliderControlProps) {
  const leftPct = highlightRange
    ? ((highlightRange[0] - min) / (max - min)) * 100
    : 0;
  const widthPct = highlightRange
    ? ((highlightRange[1] - highlightRange[0]) / (max - min)) * 100
    : 0;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-zinc-300">{label}</span>
        <span className="font-mono text-[11px] text-cyan-300">{valueDisplay}</span>
      </div>
      <div className="relative flex items-center">
        {highlightRange && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-cyan-500/30"
            style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
          />
        )}
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="relative z-10 w-full accent-cyan-400"
        />
      </div>
      {footer}
    </div>
  );
}

interface SectionProps {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}

function PanelSection({ icon, title, children }: SectionProps) {
  return (
    <section className="space-y-3 border-t border-zinc-800/80 pt-3.5">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
        {icon}
        <span>{title}</span>
      </div>
      {children}
    </section>
  );
}

const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: 'truecolor', label: 'Orijinal' },
  { id: 'palette', label: 'Palet' },
  { id: 'monochrome', label: 'Tek Renk' },
  { id: 'duotone', label: 'Çift Renk' },
];

const FONT_WEIGHTS: AsciiRecipe['fontWeight'][] = ['400', '500', '600', '700'];

const CELL_ASPECT_MODES: { id: CellAspectMode; label: string }[] = [
  { id: 'square', label: 'Kare 1:1' },
  { id: 'compact', label: 'Kompakt' },
  { id: 'classic', label: 'Klasik' },
];

interface ControlPanelProps {
  recipe: AsciiRecipe;
  media: MediaAsset;
  webcamDevices: WebcamDeviceInfo[];
  isStartingWebcam: boolean;
  webcamError: string | null;
  onChangeRecipe: (updater: (prev: AsciiRecipe) => AsciiRecipe) => void;
  onResetPreset: () => void;
  onSelectMedia: (asset: MediaAsset) => void;
  onResetToTestPattern: () => void;
  onStartWebcam: (deviceId?: string) => void;
  onStopWebcam: () => void;
}

export function ControlPanel({
  recipe,
  media,
  webcamDevices,
  isStartingWebcam,
  webcamError,
  onChangeRecipe,
  onResetPreset,
  onSelectMedia,
  onResetToTestPattern,
  onStartWebcam,
  onStopWebcam,
}: ControlPanelProps) {
  const updatePaletteColor = (index: number, hex: string) => {
    onChangeRecipe((prev) => {
      const next = [...prev.palette];
      next[index] = hex;
      return { ...prev, palette: next };
    });
  };

  const addPaletteColor = () => {
    onChangeRecipe((prev) => {
      if (prev.palette.length >= 8) return prev;
      return { ...prev, palette: [...prev.palette, '#ffffff'] };
    });
  };

  const removePaletteColor = (index: number) => {
    onChangeRecipe((prev) => {
      if (prev.palette.length <= 2) return prev;
      return {
        ...prev,
        palette: prev.palette.filter((_, i) => i !== index),
      };
    });
  };

  return (
    <aside className="flex w-full shrink-0 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-zinc-800/80 bg-zinc-900/65 p-4 lg:w-88">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="h-4 w-4 text-cyan-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
            Stüdyo Kontrol Paneli
          </h2>
        </div>
        <button
          type="button"
          onClick={onResetPreset}
          title="Aktif preseti varsayılana sıfırla"
          className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950/80 px-2 py-1 text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Sıfırla</span>
        </button>
      </div>

      <MediaUploader
        media={media}
        webcamDevices={webcamDevices}
        isStartingWebcam={isStartingWebcam}
        webcamError={webcamError}
        onSelectMedia={onSelectMedia}
        onResetToTestPattern={onResetToTestPattern}
        onStartWebcam={onStartWebcam}
        onStopWebcam={onStopWebcam}
      />

      <PanelSection
        icon={<Grid3X3 className="h-3.5 w-3.5 text-cyan-400" />}
        title="Izgara & Tipografi"
      >
        <SliderControl
          label="Izgara Yoğunluğu"
          value={recipe.cols}
          valueDisplay={`${recipe.cols} sütun`}
          min={40}
          max={260}
          step={2}
          highlightRange={[110, 180]}
          onChange={(cols) => onChangeRecipe((prev) => ({ ...prev, cols }))}
          footer={
            <div className="mt-1 flex justify-between text-[10px] text-zinc-500">
              <span>40</span>
              <span className="text-cyan-400/85">Detay Önerilen: 110–180</span>
              <span>260</span>
            </div>
          }
        />

        <div>
          <span className="mb-1.5 block text-xs font-medium text-zinc-300">
            Hücre Oranı
          </span>
          <div className="grid grid-cols-3 gap-1">
            {CELL_ASPECT_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() =>
                  onChangeRecipe((prev) => ({ ...prev, cellAspect: mode.id }))
                }
                className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                  recipe.cellAspect === mode.id
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                    : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700'
                }`}
              >
                {mode.label}
              </button>
            ))}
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
              const id = e.target.value as AsciiRecipe['charsetId'];
              if (id === 'custom') {
                onChangeRecipe((prev) => ({
                  ...prev,
                  charsetId: 'custom',
                }));
                return;
              }
              const found = CHARSET_OPTIONS.find((c) => c.id === id);
              if (found) {
                onChangeRecipe((prev) => ({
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
            <option value="custom">Özel Metin Girişi...</option>
          </select>
        </div>

        {recipe.charsetId === 'custom' && (
          <div>
            <label className="mb-1 block text-[11px] text-zinc-400">
              Özel Karakter Dizisi (koyudan açığa)
            </label>
            <input
              type="text"
              value={recipe.charset}
              onChange={(e) =>
                onChangeRecipe((prev) => ({
                  ...prev,
                  charsetId: 'custom',
                  charset: e.target.value,
                }))
              }
              placeholder=" .:-=+*#%@"
              className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-cyan-200 outline-none focus:border-cyan-400"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div>
            <span className="mb-1 block text-[11px] text-zinc-400">
              Font Kalınlığı
            </span>
            <div className="grid grid-cols-4 gap-1">
              {FONT_WEIGHTS.map((weight) => (
                <button
                  key={weight}
                  type="button"
                  onClick={() =>
                    onChangeRecipe((prev) => ({ ...prev, fontWeight: weight }))
                  }
                  className={`rounded-md border py-1 font-mono text-[10px] transition ${
                    recipe.fontWeight === weight
                      ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-100'
                      : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {weight}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col justify-end">
            <button
              type="button"
              onClick={() =>
                onChangeRecipe((prev) => ({
                  ...prev,
                  invertLuminance: !prev.invertLuminance,
                }))
              }
              className={`h-[26px] rounded-md border px-2 text-[11px] font-medium transition ${
                recipe.invertLuminance
                  ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-100'
                  : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              {recipe.invertLuminance ? 'Parlaklık: Ters' : 'Parlaklık: Normal'}
            </button>
          </div>
        </div>
      </PanelSection>

      <PanelSection
        icon={<ScanLine className="h-3.5 w-3.5 text-cyan-400" />}
        title="Dithering & Kenar Analizi"
      >
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() =>
              onChangeRecipe((prev) => ({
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
              onChangeRecipe((prev) => ({
                ...prev,
                sobelEnabled: !prev.sobelEnabled,
              }))
            }
            className={`rounded-lg border px-2.5 py-2 text-left text-xs transition ${
              recipe.sobelEnabled
                ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-100'
                : 'border-zinc-800 bg-zinc-950/80 text-zinc-400 hover:border-zinc-700'
            }`}
          >
            <div className="text-[10px] opacity-75">Sobel Kenar</div>
            <div className="font-mono font-medium">
              {recipe.sobelEnabled ? 'Aktif (| - / \\)' : 'Kapalı'}
            </div>
          </button>
        </div>

        <SliderControl
          label="Dithering Şiddeti"
          value={recipe.ditherStrength}
          valueDisplay={recipe.ditherStrength.toFixed(2)}
          min={0}
          max={1}
          step={0.02}
          onChange={(ditherStrength) =>
            onChangeRecipe((prev) => ({ ...prev, ditherStrength }))
          }
        />

        <SliderControl
          label="Detay Keskinliği"
          value={recipe.sharpness}
          valueDisplay={recipe.sharpness.toFixed(2)}
          min={0}
          max={1}
          step={0.05}
          onChange={(sharpness) =>
            onChangeRecipe((prev) => ({ ...prev, sharpness }))
          }
        />

        {recipe.sobelEnabled && (
          <SliderControl
            label="Sobel Kenar Eşiği"
            value={recipe.sobelThreshold}
            valueDisplay={recipe.sobelThreshold.toFixed(2)}
            min={0.05}
            max={0.75}
            step={0.01}
            onChange={(sobelThreshold) =>
              onChangeRecipe((prev) => ({ ...prev, sobelThreshold }))
            }
          />
        )}
      </PanelSection>

      <PanelSection
        icon={<Palette className="h-3.5 w-3.5 text-cyan-400" />}
        title="Renk Modu & Tonlama"
      >
        <div className="grid grid-cols-4 gap-1">
          {COLOR_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() =>
                onChangeRecipe((prev) => ({ ...prev, colorMode: mode.id }))
              }
              className={`rounded-lg border py-1.5 text-[11px] font-medium transition ${
                recipe.colorMode === mode.id
                  ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                  : 'border-zinc-800 bg-zinc-950/70 text-zinc-400 hover:border-zinc-700'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {recipe.colorMode === 'palette' && (
          <div className="space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
            <div className="flex flex-wrap gap-1">
              {PALETTE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() =>
                    onChangeRecipe((prev) => ({
                      ...prev,
                      palette: [...p.colors],
                    }))
                  }
                  className="rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300 transition hover:border-cyan-500/50 hover:text-cyan-100"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {recipe.palette.map((hex, idx) => (
                <div key={idx} className="group relative">
                  <input
                    type="color"
                    value={hex}
                    onChange={(e) => updatePaletteColor(idx, e.target.value)}
                    aria-label={`Palet rengi ${idx + 1}`}
                    className="h-7 w-7 cursor-pointer rounded-md border border-zinc-700 bg-transparent p-0"
                  />
                  {recipe.palette.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removePaletteColor(idx)}
                      title="Rengi çıkar"
                      className="absolute -top-1.5 -right-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 ring-1 ring-zinc-700 group-hover:flex hover:text-rose-400"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              ))}
              {recipe.palette.length < 8 && (
                <button
                  type="button"
                  onClick={addPaletteColor}
                  title="Palete renk ekle"
                  className="flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-zinc-700 text-zinc-400 transition hover:border-cyan-500/60 hover:text-cyan-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {(recipe.colorMode === 'monochrome' || recipe.colorMode === 'duotone') && (
          <div className="space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-zinc-300">Ön Plan Rengi</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-zinc-400">
                  {recipe.foregroundColor}
                </span>
                <input
                  type="color"
                  value={recipe.foregroundColor}
                  onChange={(e) =>
                    onChangeRecipe((prev) => ({
                      ...prev,
                      foregroundColor: e.target.value,
                    }))
                  }
                  aria-label="Ön plan rengi"
                  className="h-6 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
                />
              </div>
            </div>

            {recipe.colorMode === 'duotone' && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-zinc-300">Gölge Rengi</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-zinc-400">
                    {recipe.duotoneShadowColor}
                  </span>
                  <input
                    type="color"
                    value={recipe.duotoneShadowColor}
                    onChange={(e) =>
                      onChangeRecipe((prev) => ({
                        ...prev,
                        duotoneShadowColor: e.target.value,
                      }))
                    }
                    aria-label="Gölge rengi"
                    className="h-6 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-1 pt-0.5">
              {PHOSPHOR_SWATCHES.map((sw) => (
                <button
                  key={sw.color}
                  type="button"
                  onClick={() =>
                    onChangeRecipe((prev) => ({
                      ...prev,
                      foregroundColor: sw.color,
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 text-[10px] text-zinc-300 hover:border-zinc-600"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: sw.color }}
                  />
                  <span>{sw.label}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <SliderControl
            label="Kontrast"
            value={recipe.contrast}
            valueDisplay={recipe.contrast.toFixed(2)}
            min={0.5}
            max={2}
            step={0.02}
            onChange={(contrast) =>
              onChangeRecipe((prev) => ({ ...prev, contrast }))
            }
          />

          <SliderControl
            label="Doygunluk"
            value={recipe.saturation}
            valueDisplay={recipe.saturation.toFixed(2)}
            min={0}
            max={2}
            step={0.02}
            onChange={(saturation) =>
              onChangeRecipe((prev) => ({ ...prev, saturation }))
            }
          />

          <SliderControl
            label="Parlaklık"
            value={recipe.brightness}
            valueDisplay={
              recipe.brightness >= 0
                ? `+${recipe.brightness.toFixed(2)}`
                : recipe.brightness.toFixed(2)
            }
            min={-0.4}
            max={0.4}
            step={0.01}
            onChange={(brightness) =>
              onChangeRecipe((prev) => ({ ...prev, brightness }))
            }
          />
        </div>
      </PanelSection>

      <PanelSection
        icon={<Sparkles className="h-3.5 w-3.5 text-cyan-400" />}
        title="Optik Efektler & Zemin"
      >
        <SliderControl
          label="Additive Bloom"
          value={recipe.bloomIntensity}
          valueDisplay={recipe.bloomIntensity.toFixed(2)}
          min={0}
          max={2}
          step={0.05}
          onChange={(bloomIntensity) =>
            onChangeRecipe((prev) => ({ ...prev, bloomIntensity }))
          }
        />

        {recipe.bloomIntensity > 0.001 && (
          <SliderControl
            label="Bloom Eşiği"
            value={recipe.bloomThreshold}
            valueDisplay={recipe.bloomThreshold.toFixed(2)}
            min={0.35}
            max={0.95}
            step={0.01}
            onChange={(bloomThreshold) =>
              onChangeRecipe((prev) => ({ ...prev, bloomThreshold }))
            }
          />
        )}

        <SliderControl
          label="Soft Haze"
          value={recipe.hazeAlpha}
          valueDisplay={recipe.hazeAlpha.toFixed(2)}
          min={0}
          max={1}
          step={0.02}
          onChange={(hazeAlpha) =>
            onChangeRecipe((prev) => ({ ...prev, hazeAlpha }))
          }
        />

        <SliderControl
          label="Hücre Dolgusu"
          value={recipe.cellFill}
          valueDisplay={`%${Math.round(recipe.cellFill * 100)}`}
          min={0}
          max={1}
          step={0.02}
          onChange={(cellFill) =>
            onChangeRecipe((prev) => ({ ...prev, cellFill }))
          }
        />

        <div className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-2 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-zinc-300">
            <Contrast className="h-3.5 w-3.5 text-zinc-400" />
            Arka Plan Rengi
          </span>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-zinc-400">
              {recipe.backgroundColor}
            </span>
            <input
              type="color"
              value={recipe.backgroundColor}
              onChange={(e) =>
                onChangeRecipe((prev) => ({
                  ...prev,
                  backgroundColor: e.target.value,
                }))
              }
              aria-label="Arka plan rengi"
              className="h-6 w-8 cursor-pointer rounded border border-zinc-700 bg-transparent p-0"
            />
          </div>
        </div>
      </PanelSection>
    </aside>
  );
}
