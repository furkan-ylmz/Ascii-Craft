import { useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import {
  CHARSET_OPTIONS,
  PALETTE_PRESETS,
  PHOSPHOR_SWATCHES,
  PRESETS,
  getPresetById,
} from '../engine/presets';
import type {
  AsciiRecipe,
  BayerSize,
  CellAspectMode,
  ColorMode,
  PresetId,
} from '../engine/types';
import {
  ColorSwatchRow,
  SegmentedControl,
  StudioSlider,
  ToggleRow,
} from './ui/StudioControls';

type InspectorTab = 'stil' | 'izgara' | 'renk' | 'efekt';

const INSPECTOR_TABS: { id: InspectorTab; label: string }[] = [
  { id: 'stil', label: 'Stil' },
  { id: 'izgara', label: 'Izgara' },
  { id: 'renk', label: 'Renk' },
  { id: 'efekt', label: 'Efekt' },
];

const COLOR_MODES: { id: ColorMode; label: string }[] = [
  { id: 'truecolor', label: 'Orijinal' },
  { id: 'palette', label: 'Palet' },
  { id: 'monochrome', label: 'Tek' },
  { id: 'duotone', label: 'Çift' },
];

const FONT_WEIGHTS: { id: AsciiRecipe['fontWeight']; label: string }[] = [
  { id: '400', label: '400' },
  { id: '500', label: '500' },
  { id: '600', label: '600' },
  { id: '700', label: '700' },
];

const CELL_ASPECT_MODES: { id: CellAspectMode; label: string }[] = [
  { id: 'square', label: 'Kare 1:1' },
  { id: 'compact', label: 'Kompakt' },
  { id: 'classic', label: 'Klasik' },
];

const BAYER_OPTIONS: { id: `${BayerSize}`; label: string }[] = [
  { id: '4', label: '4×4' },
  { id: '8', label: '8×8' },
];

interface ControlPanelProps {
  activePresetId: PresetId;
  recipe: AsciiRecipe;
  isModified: boolean;
  onSelectPreset: (id: PresetId) => void;
  onChangeRecipe: (updater: (prev: AsciiRecipe) => AsciiRecipe) => void;
  onResetPreset: () => void;
}

export function ControlPanel({
  activePresetId,
  recipe,
  isModified,
  onSelectPreset,
  onChangeRecipe,
  onResetPreset,
}: ControlPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('stil');
  const activePreset = getPresetById(activePresetId);
  const base = activePreset.recipe;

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
    <aside className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111114]">
      <div className="border-b border-white/[0.06] px-3 py-2.5">
        <SegmentedControl
          options={INSPECTOR_TABS}
          value={activeTab}
          onChange={setActiveTab}
          size="md"
        />
      </div>

      <div className="studio-scroll flex-1 space-y-5 overflow-y-auto p-4">
        {activeTab === 'stil' && (
          <>
            <section className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-400">
                Hazır Stiller
              </div>
              <div className="space-y-1.5">
                {PRESETS.map((preset) => {
                  const selected = preset.id === activePresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                        selected
                          ? 'border-white/25 bg-white/[0.06]'
                          : 'border-white/[0.06] bg-white/[0.02] hover:border-white/[0.13] hover:bg-white/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-zinc-100">
                          {preset.name}
                        </span>
                        <span className="flex -space-x-1">
                          {preset.previewColors.map((hex) => (
                            <span
                              key={hex}
                              className="h-2.5 w-2.5 rounded-full ring-1 ring-[#111114]"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </span>
                      </div>
                      <p className="mt-0.5 line-clamp-1 text-[11px] text-zinc-500">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="space-y-2 border-t border-white/[0.06] pt-4">
              <div className="text-[11px] font-medium text-zinc-400">
                Karakter Seti
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CHARSET_OPTIONS.map((opt) => {
                  const selected = recipe.charsetId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onChangeRecipe((prev) => ({
                          ...prev,
                          charsetId: opt.id,
                          charset: opt.chars,
                        }))
                      }
                      title={opt.description}
                      className={`rounded-lg border px-2.5 py-2 text-left transition ${
                        selected
                          ? 'border-white/25 bg-white/[0.07] text-zinc-100'
                          : 'border-white/[0.06] bg-white/[0.02] text-zinc-300 hover:border-white/[0.13]'
                      }`}
                    >
                      <div className="truncate text-[11px] font-medium">
                        {opt.label}
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] tracking-wider text-zinc-500">
                        {opt.chars.trim() || opt.chars}
                      </div>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() =>
                    onChangeRecipe((prev) => ({
                      ...prev,
                      charsetId: 'custom',
                    }))
                  }
                  className={`col-span-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium transition ${
                    recipe.charsetId === 'custom'
                      ? 'border-white/25 bg-white/[0.07] text-zinc-100'
                      : 'border-white/[0.06] bg-white/[0.02] text-zinc-400 hover:border-white/[0.13] hover:text-zinc-200'
                  }`}
                >
                  Özel Karakter Dizisi...
                </button>
              </div>

              {recipe.charsetId === 'custom' && (
                <div className="pt-1">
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
                    aria-label="Özel karakter dizisi (koyudan açığa)"
                    className="w-full rounded-lg border border-white/[0.12] bg-[#0B0B0D] px-2.5 py-1.5 font-mono text-xs text-zinc-100 outline-none focus:border-white/30"
                  />
                  <p className="mt-1 text-[10px] text-zinc-500">
                    Koyudan açığa doğru sıralayın
                  </p>
                </div>
              )}
            </section>

            <section className="border-t border-white/[0.06] pt-4">
              <ToggleRow
                label="Ters Parlaklık"
                description="Açık ve koyu karakter yoğunluğunu ters çevir"
                checked={recipe.invertLuminance}
                onChange={(invertLuminance) =>
                  onChangeRecipe((prev) => ({ ...prev, invertLuminance }))
                }
              />
            </section>
          </>
        )}

        {activeTab === 'izgara' && (
          <>
            <section className="space-y-4">
              <StudioSlider
                label="Izgara Yoğunluğu"
                value={recipe.cols}
                valueDisplay={`${recipe.cols} sütun`}
                min={40}
                max={260}
                step={2}
                defaultValue={base.cols}
                highlightRange={[110, 180]}
                hint="Önerilen detay: 110–180 sütun"
                onChange={(cols) =>
                  onChangeRecipe((prev) => ({ ...prev, cols }))
                }
              />

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Hücre Oranı
                </span>
                <SegmentedControl
                  options={CELL_ASPECT_MODES}
                  value={recipe.cellAspect}
                  onChange={(cellAspect) =>
                    onChangeRecipe((prev) => ({ ...prev, cellAspect }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Font Kalınlığı
                </span>
                <SegmentedControl
                  options={FONT_WEIGHTS}
                  value={recipe.fontWeight}
                  onChange={(fontWeight) =>
                    onChangeRecipe((prev) => ({ ...prev, fontWeight }))
                  }
                />
              </div>
            </section>

            <section className="space-y-4 border-t border-white/[0.06] pt-4">
              <StudioSlider
                label="Detay Keskinliği"
                value={recipe.sharpness}
                valueDisplay={recipe.sharpness.toFixed(2)}
                min={0}
                max={1}
                step={0.05}
                defaultValue={base.sharpness}
                onChange={(sharpness) =>
                  onChangeRecipe((prev) => ({ ...prev, sharpness }))
                }
              />

              <StudioSlider
                label="Dithering Şiddeti"
                value={recipe.ditherStrength}
                valueDisplay={recipe.ditherStrength.toFixed(2)}
                min={0}
                max={1}
                step={0.02}
                defaultValue={base.ditherStrength}
                onChange={(ditherStrength) =>
                  onChangeRecipe((prev) => ({ ...prev, ditherStrength }))
                }
              />

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Bayer Matrisi
                </span>
                <SegmentedControl
                  options={BAYER_OPTIONS}
                  value={`${recipe.bayerSize}`}
                  onChange={(val) =>
                    onChangeRecipe((prev) => ({
                      ...prev,
                      bayerSize: val === '8' ? 8 : 4,
                    }))
                  }
                />
              </div>
            </section>

            <section className="space-y-3 border-t border-white/[0.06] pt-4">
              <ToggleRow
                label="Kenar Çizgisi (Sobel)"
                description="Yönlü kenar karakterleri (| - / \)"
                checked={recipe.sobelEnabled}
                onChange={(sobelEnabled) =>
                  onChangeRecipe((prev) => ({ ...prev, sobelEnabled }))
                }
              />

              {recipe.sobelEnabled && (
                <StudioSlider
                  label="Kenar Eşiği"
                  value={recipe.sobelThreshold}
                  valueDisplay={recipe.sobelThreshold.toFixed(2)}
                  min={0.05}
                  max={0.75}
                  step={0.01}
                  defaultValue={base.sobelThreshold}
                  onChange={(sobelThreshold) =>
                    onChangeRecipe((prev) => ({ ...prev, sobelThreshold }))
                  }
                />
              )}
            </section>
          </>
        )}

        {activeTab === 'renk' && (
          <>
            <section className="space-y-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-zinc-300">
                  Renk Modu
                </span>
                <SegmentedControl
                  options={COLOR_MODES}
                  value={recipe.colorMode}
                  onChange={(colorMode) =>
                    onChangeRecipe((prev) => ({ ...prev, colorMode }))
                  }
                />
              </div>

              {recipe.colorMode === 'palette' && (
                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <div className="flex flex-wrap gap-1.5">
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
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10px] font-medium text-zinc-300 transition hover:border-white/[0.16] hover:text-zinc-100"
                      >
                        <span className="flex -space-x-0.5">
                          {p.colors.slice(0, 4).map((c) => (
                            <span
                              key={c}
                              className="h-2 w-2 rounded-full ring-1 ring-[#111114]"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </span>
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {recipe.palette.map((hex, idx) => (
                      <div key={idx} className="group relative">
                        <label
                          className="relative block h-7 w-7 cursor-pointer overflow-hidden rounded-md border border-white/15 transition hover:border-white/35"
                          style={{ backgroundColor: hex }}
                          aria-label={`Palet rengi ${idx + 1}`}
                        >
                          <input
                            type="color"
                            value={hex}
                            onChange={(e) =>
                              updatePaletteColor(idx, e.target.value)
                            }
                            aria-label={`Palet rengi ${idx + 1}`}
                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          />
                        </label>
                        {recipe.palette.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removePaletteColor(idx)}
                            title="Rengi çıkar"
                            className="absolute -top-1.5 -right-1.5 hidden h-4 w-4 items-center justify-center rounded-full bg-zinc-900 text-zinc-300 ring-1 ring-white/20 group-hover:flex hover:text-rose-300"
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    {recipe.palette.length < 8 && (
                      <button
                        type="button"
                        onClick={addPaletteColor}
                        title="Palete renk ekle"
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-dashed border-white/15 text-zinc-400 transition hover:border-white/35 hover:text-zinc-100"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {(recipe.colorMode === 'monochrome' ||
                recipe.colorMode === 'duotone') && (
                <div className="space-y-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                  <ColorSwatchRow
                    label="Ön Plan"
                    value={recipe.foregroundColor}
                    onChange={(foregroundColor) =>
                      onChangeRecipe((prev) => ({ ...prev, foregroundColor }))
                    }
                    ariaLabel="Ön plan rengi"
                  />

                  {recipe.colorMode === 'duotone' && (
                    <ColorSwatchRow
                      label="Gölge"
                      value={recipe.duotoneShadowColor}
                      onChange={(duotoneShadowColor) =>
                        onChangeRecipe((prev) => ({
                          ...prev,
                          duotoneShadowColor,
                        }))
                      }
                      ariaLabel="Gölge rengi"
                    />
                  )}

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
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
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[10px] text-zinc-300 transition hover:border-white/[0.16]"
                      >
                        <span
                          className="h-2 w-2 rounded-full border border-white/15"
                          style={{ backgroundColor: sw.color }}
                        />
                        <span>{sw.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                <ColorSwatchRow
                  label="Arka Plan"
                  value={recipe.backgroundColor}
                  onChange={(backgroundColor) =>
                    onChangeRecipe((prev) => ({ ...prev, backgroundColor }))
                  }
                  ariaLabel="Arka plan rengi"
                />
              </div>
            </section>

            <section className="space-y-4 border-t border-white/[0.06] pt-4">
              <div className="text-[11px] font-medium text-zinc-400">
                Tonlama
              </div>
              <StudioSlider
                label="Kontrast"
                value={recipe.contrast}
                valueDisplay={recipe.contrast.toFixed(2)}
                min={0.5}
                max={2}
                step={0.02}
                defaultValue={base.contrast}
                onChange={(contrast) =>
                  onChangeRecipe((prev) => ({ ...prev, contrast }))
                }
              />
              <StudioSlider
                label="Doygunluk"
                value={recipe.saturation}
                valueDisplay={recipe.saturation.toFixed(2)}
                min={0}
                max={2}
                step={0.02}
                defaultValue={base.saturation}
                onChange={(saturation) =>
                  onChangeRecipe((prev) => ({ ...prev, saturation }))
                }
              />
              <StudioSlider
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
                defaultValue={base.brightness}
                onChange={(brightness) =>
                  onChangeRecipe((prev) => ({ ...prev, brightness }))
                }
              />
            </section>
          </>
        )}

        {activeTab === 'efekt' && (
          <section className="space-y-4">
            <StudioSlider
              label="Parlama (Bloom)"
              value={recipe.bloomIntensity}
              valueDisplay={recipe.bloomIntensity.toFixed(2)}
              min={0}
              max={2}
              step={0.05}
              defaultValue={base.bloomIntensity}
              onChange={(bloomIntensity) =>
                onChangeRecipe((prev) => ({ ...prev, bloomIntensity }))
              }
            />

            {recipe.bloomIntensity > 0.001 && (
              <StudioSlider
                label="Bloom Eşiği"
                value={recipe.bloomThreshold}
                valueDisplay={recipe.bloomThreshold.toFixed(2)}
                min={0.35}
                max={0.95}
                step={0.01}
                defaultValue={base.bloomThreshold}
                onChange={(bloomThreshold) =>
                  onChangeRecipe((prev) => ({ ...prev, bloomThreshold }))
                }
              />
            )}

            <StudioSlider
              label="Yumuşak Pus (Haze)"
              value={recipe.hazeAlpha}
              valueDisplay={recipe.hazeAlpha.toFixed(2)}
              min={0}
              max={1}
              step={0.02}
              defaultValue={base.hazeAlpha}
              onChange={(hazeAlpha) =>
                onChangeRecipe((prev) => ({ ...prev, hazeAlpha }))
              }
            />

            <StudioSlider
              label="Hücre Dolgusu"
              value={recipe.cellFill}
              valueDisplay={`%${Math.round(recipe.cellFill * 100)}`}
              min={0}
              max={1}
              step={0.02}
              defaultValue={base.cellFill}
              onChange={(cellFill) =>
                onChangeRecipe((prev) => ({ ...prev, cellFill }))
              }
            />
          </section>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate font-medium text-zinc-300">
            {activePreset.name}
          </span>
          {isModified && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-zinc-300">
              <span className="h-1 w-1 rounded-full bg-zinc-200" />
              Düzenlendi
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onResetPreset}
          disabled={!isModified}
          title="Aktif preseti varsayılana sıfırla"
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/[0.16] hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-35"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Sıfırla</span>
        </button>
      </div>
    </aside>
  );
}
