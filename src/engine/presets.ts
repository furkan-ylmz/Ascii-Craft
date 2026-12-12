import type {
  AsciiPreset,
  AsciiRecipe,
  CharsetOption,
  ExportResolutionPreset,
  PalettePreset,
  PresetId,
} from './types';

export const DEFAULT_FONT_FAMILY =
  "'Cascadia Mono', 'JetBrains Mono', 'Fira Code', 'Consolas', monospace";

export const CHARSET_OPTIONS: CharsetOption[] = [
  {
    id: 'standard',
    label: 'Standart ASCII',
    chars: ' .:-=+*#%@',
    description: 'Dengeli 10 karakterlik klasik yoğunluk skalası',
  },
  {
    id: 'detailed',
    label: 'Detaylı Yoğunluk',
    chars: ' .·:;+=xX$&#@',
    description: 'Zengin ton geçişleri için yüksek çözünürlüklü skala',
  },
  {
    id: 'minimal',
    label: 'Minimal Nokta/Artı',
    chars: ' .·:+*',
    description: 'Temiz ve nefes alan nokta/artı estetiği',
  },
  {
    id: 'binary',
    label: 'İkili (01)',
    chars: ' 01',
    description: 'Minimal dijital ikili akış karakterleri',
  },
  {
    id: 'blocks',
    label: 'Blok Gölgelendirme',
    chars: ' ░▒▓█',
    description: 'Yumuşak piksel yoğunluğu için Unicode blokları',
  },
  {
    id: 'braille',
    label: 'Braille Yoğunluk',
    chars: ' ⠀⠁⠃⠇⠏⠟⠿⡿⣿',
    description: 'Nokta matrisi dokulu yüksek detaylı Braille karakterleri',
  },
];

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'neon-jellyfish',
    label: 'Neon Bioluminescent',
    colors: ['#030712', '#0c1e4a', '#0059ff', '#00d9ff', '#7c3aed', '#ff2a85', '#c7f9ff'],
  },
  {
    id: 'retro-synthwave',
    label: 'Retro Synthwave',
    colors: ['#120428', '#3c096c', '#7b2cbf', '#f72585', '#ff9e00', '#ffd166'],
  },
  {
    id: 'lakeside-pastel',
    label: 'Lakeside Pastel',
    colors: ['#141c24', '#253a47', '#476b6f', '#7fa382', '#c4b47c', '#e3b88f', '#f2e5d5'],
  },
  {
    id: 'retro-handheld',
    label: 'Retro LCD',
    colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
  },
  {
    id: 'amber-crt',
    label: 'Amber CRT',
    colors: ['#080400', '#3d1e00', '#9e5100', '#ffb000', '#ffe082'],
  },
];

export const PHOSPHOR_SWATCHES = [
  { label: 'Fosfor Yeşili', color: '#00ff66' },
  { label: 'Kehribar CRT', color: '#ffb000' },
  { label: 'Buz Camgöbeği', color: '#00f0ff' },
  { label: 'Krem Mürekkep', color: '#141413' },
] as const;

export const PRESETS: AsciiPreset[] = [
  {
    id: 'bioluminescent-jellyfish',
    name: 'Bioluminescent Jellyfish',
    description:
      'Siyah zemin üzerinde neon mavi, camgöbeği ve magenta palet; aktif Sobel kenar karakterleri ve güçlü additive bloom.',
    badge: 'Neon + Sobel',
    previewColors: ['#02040a', '#0055ff', '#00f0ff', '#ff2a85'],
    recipe: {
      cols: 84,
      charsetId: 'detailed',
      charset: ' .·:;+=xX$&#@',
      fontFamily: DEFAULT_FONT_FAMILY,
      fontWeight: '600',
      invertLuminance: false,
      bayerSize: 4,
      ditherStrength: 0.28,
      sobelEnabled: true,
      sobelThreshold: 0.24,
      colorMode: 'palette',
      palette: [
        '#030712',
        '#0c1e4a',
        '#0059ff',
        '#00d9ff',
        '#7c3aed',
        '#ff2a85',
        '#c7f9ff',
      ],
      foregroundColor: '#00f0ff',
      duotoneShadowColor: '#0b1b4a',
      backgroundColor: '#02040a',
      brightness: 0.02,
      contrast: 1.32,
      saturation: 1.25,
      bloomIntensity: 1.45,
      bloomThreshold: 0.72,
      hazeAlpha: 0.24,
    },
  },
  {
    id: 'lakeside-crt-haze',
    name: 'Lakeside CRT Haze',
    description:
      'Sıkı ızgara, belirgin 8×8 Bayer dithering, doğal pastel palet ve karakter aralarına sızan yüksek Soft Haze.',
    badge: '8×8 Bayer + Haze',
    previewColors: ['#131b23', '#3b5d66', '#8ea885', '#e4c79c'],
    recipe: {
      cols: 112,
      charsetId: 'standard',
      charset: ' .:-=+*#%@',
      fontFamily: DEFAULT_FONT_FAMILY,
      fontWeight: '500',
      invertLuminance: false,
      bayerSize: 8,
      ditherStrength: 0.62,
      sobelEnabled: false,
      sobelThreshold: 0.3,
      colorMode: 'palette',
      palette: [
        '#141c24',
        '#253a47',
        '#476b6f',
        '#7fa382',
        '#c4b47c',
        '#e3b88f',
        '#f2e5d5',
      ],
      foregroundColor: '#e3d5c3',
      duotoneShadowColor: '#253a47',
      backgroundColor: '#0c1117',
      brightness: 0.03,
      contrast: 1.12,
      saturation: 0.92,
      bloomIntensity: 0.55,
      bloomThreshold: 0.75,
      hazeAlpha: 0.36,
    },
  },
  {
    id: 'classic-phosphor-terminal',
    name: 'Classic Phosphor Terminal',
    description:
      'Saf siyah CRT zemin, ikonik #00FF66 fosfor yeşili (veya #FFB000 kehribar) ve orta seviye optik parıltı.',
    badge: 'Monokrom CRT',
    previewColors: ['#000000', '#004d1f', '#00b347', '#00ff66'],
    recipe: {
      cols: 92,
      charsetId: 'standard',
      charset: ' .:-=+*#%@',
      fontFamily: DEFAULT_FONT_FAMILY,
      fontWeight: '500',
      invertLuminance: false,
      bayerSize: 4,
      ditherStrength: 0.34,
      sobelEnabled: false,
      sobelThreshold: 0.28,
      colorMode: 'monochrome',
      palette: ['#000000', '#003b17', '#008f39', '#00ff66'],
      foregroundColor: '#00ff66',
      duotoneShadowColor: '#003b17',
      backgroundColor: '#000000',
      brightness: 0.0,
      contrast: 1.2,
      saturation: 1.0,
      bloomIntensity: 0.85,
      bloomThreshold: 0.75,
      hazeAlpha: 0.18,
    },
  },
  {
    id: 'high-contrast-editorial',
    name: 'High-Contrast Editorial',
    description:
      'Krem kağıt zemin, koyu mürekkep karakterler, sıfır bloom ve keskin tipografik baskı görünümü.',
    badge: 'Editorial Print',
    previewColors: ['#f4efe6', '#c5bfb3', '#52504b', '#141413'],
    recipe: {
      cols: 88,
      charsetId: 'detailed',
      charset: ' .·:;+=xX$&#@',
      fontFamily: DEFAULT_FONT_FAMILY,
      fontWeight: '700',
      invertLuminance: true,
      bayerSize: 4,
      ditherStrength: 0.22,
      sobelEnabled: false,
      sobelThreshold: 0.28,
      colorMode: 'monochrome',
      palette: ['#f4efe6', '#9a9488', '#42403c', '#141413'],
      foregroundColor: '#141413',
      duotoneShadowColor: '#52504b',
      backgroundColor: '#f4efe6',
      brightness: 0.0,
      contrast: 1.38,
      saturation: 0.0,
      bloomIntensity: 0.0,
      bloomThreshold: 0.75,
      hazeAlpha: 0.0,
    },
  },
];

export const DEFAULT_PRESET_ID: PresetId = 'bioluminescent-jellyfish';

export const EXPORT_RESOLUTIONS: ExportResolutionPreset[] = [
  {
    id: 'original',
    label: 'Orijinal Boyut',
    aspectLabel: 'Kaynak',
    width: null,
    height: null,
  },
  {
    id: 'reels-9-16',
    label: 'Instagram Reels',
    aspectLabel: '9:16',
    width: 1080,
    height: 1920,
  },
  {
    id: 'post-4-5',
    label: 'Instagram Post',
    aspectLabel: '4:5',
    width: 1080,
    height: 1350,
  },
  {
    id: 'square-1-1',
    label: 'Kare',
    aspectLabel: '1:1',
    width: 1080,
    height: 1080,
  },
];

/** Create a shallow copy of an AsciiRecipe with a cloned palette array. */
export function cloneRecipe(recipe: AsciiRecipe): AsciiRecipe {
  return { ...recipe, palette: [...recipe.palette] };
}

export function getPresetById(id: PresetId): AsciiPreset {
  return PRESETS.find((preset) => preset.id === id) ?? PRESETS[0];
}
