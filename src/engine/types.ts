export type CharsetId =
  | 'matrix'
  | 'dots'
  | 'standard'
  | 'detailed'
  | 'minimal'
  | 'binary'
  | 'blocks'
  | 'braille'
  | 'custom';

export type CellAspectMode = 'square' | 'compact' | 'classic';

export interface CharsetOption {
  id: CharsetId;
  label: string;
  chars: string;
  description: string;
}

export type ColorMode = 'truecolor' | 'palette' | 'monochrome' | 'duotone';

export type BayerSize = 4 | 8;

export type PresetId =
  | 'photo-matrix'
  | 'bioluminescent-jellyfish'
  | 'lakeside-crt-haze'
  | 'classic-phosphor-terminal'
  | 'high-contrast-editorial';

export type MediaFitMode = 'contain' | 'cover';

export type MediaSourceKind = 'test-pattern' | 'image' | 'video' | 'webcam';

export type UploadedMediaKind = Exclude<MediaSourceKind, 'test-pattern'>;

export interface WebcamDeviceInfo {
  deviceId: string;
  label: string;
}

export interface MediaAsset {
  kind: MediaSourceKind;
  name: string;
  url?: string;
  width?: number;
  height?: number;
  duration?: number;
  file?: File;
  deviceId?: string;
}

export interface PalettePreset {
  id: string;
  label: string;
  colors: string[];
}

export interface AsciiRecipe {
  cols: number;
  cellAspect: CellAspectMode;
  charsetId: CharsetId;
  charset: string;
  fontFamily: string;
  fontWeight: '400' | '500' | '600' | '700';
  invertLuminance: boolean;

  bayerSize: BayerSize;
  ditherStrength: number;

  sobelEnabled: boolean;
  sobelThreshold: number;
  sharpness: number;

  colorMode: ColorMode;
  palette: string[];
  foregroundColor: string;
  duotoneShadowColor: string;
  backgroundColor: string;
  cellFill: number;

  brightness: number;
  contrast: number;
  saturation: number;

  bloomIntensity: number;
  bloomThreshold: number;
  hazeAlpha: number;
}

export interface AsciiPreset {
  id: PresetId;
  name: string;
  description: string;
  badge: string;
  previewColors: string[];
  recipe: AsciiRecipe;
}

export interface FontAtlasData {
  texture: WebGLTexture;
  cellWidth: number;
  cellHeight: number;
  atlasWidth: number;
  atlasHeight: number;
  atlasCols: number;
  atlasRows: number;
  rampCount: number;
  totalGlyphs: number;
  /** Ratio of character advance width to visual line height (w / h) */
  charAspect: number;
  /** Normalized inner padding inside each atlas cell to prevent neighbor bleeding */
  padXRatio: number;
  padYRatio: number;
}

export interface EngineMetrics {
  fps: number;
  frameTimeMs: number;
  cols: number;
  rows: number;
  width: number;
  height: number;
}

export type ExportFormat = 'png' | 'mp4' | 'webm';

export type ExportQualityId = 'standard' | 'high-2k' | 'ultra-4k' | 'max-5k';

export type ExportResolutionId =
  | 'original'
  | 'reels-9-16'
  | 'post-4-5'
  | 'square-1-1';

export interface ExportResolutionPreset {
  id: ExportResolutionId;
  label: string;
  aspectLabel: string;
  width: number | null;
  height: number | null;
}

export interface ExportOptions {
  format: ExportFormat;
  qualityId: ExportQualityId;
  resolutionId: ExportResolutionId;
  fps: number;
  bitrateMbps: number;
  durationSeconds: number;
  includeAudio: boolean;
  fitMode: MediaFitMode;
}

export type ExportPhase =
  | 'preparing'
  | 'rendering'
  | 'encoding-audio'
  | 'muxing'
  | 'done'
  | 'cancelled';

export interface ExportProgress {
  phase: ExportPhase;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSeconds: number | null;
  message: string;
  encoderUsed?: 'webcodecs' | 'ffmpeg' | 'png';
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
  mimeType: string;
  encoderUsed: 'webcodecs' | 'ffmpeg' | 'png';
}

export interface ExportJobInput {
  recipe: AsciiRecipe;
  media: MediaAsset;
  options: ExportOptions;
  snapshotTimeSec?: number;
  liveVideoElement?: HTMLVideoElement | null;
  mirrorHorizontal?: boolean;
  onProgress?: (progress: ExportProgress) => void;
  signal?: AbortSignal;
}
