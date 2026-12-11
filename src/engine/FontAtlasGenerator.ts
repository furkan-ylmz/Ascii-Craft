import type { FontAtlasData } from './types';

const SOBEL_EDGE_GLYPHS = ['|', '-', '/', '\\'] as const;

export interface FontAtlasOptions {
  charset: string;
  fontFamily: string;
  fontWeight: string;
  fontSize?: number;
}

export class FontAtlasGenerator {
  private readonly gl: WebGL2RenderingContext;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private currentTexture: WebGLTexture | null = null;
  private cachedKey = '';
  private cachedData: FontAtlasData | null = null;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.canvas = document.createElement('canvas');
    const ctx = this.canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) {
      throw new Error('2D canvas context could not be initialized for FontAtlasGenerator');
    }
    this.ctx = ctx;
  }

  public generate(options: FontAtlasOptions): FontAtlasData {
    const fontSize = options.fontSize ?? 48;
    const rampChars = Array.from(options.charset.length > 0 ? options.charset : ' .:-=+*#%@');
    const cacheKey = `${rampChars.join('')}|${options.fontFamily}|${options.fontWeight}|${fontSize}`;

    if (this.cachedData && this.cachedKey === cacheKey) {
      return this.cachedData;
    }

    const allGlyphs = [...rampChars, ...SOBEL_EDGE_GLYPHS];
    const totalGlyphs = allGlyphs.length;
    const rampCount = rampChars.length;

    const fontSpec = `${options.fontWeight} ${fontSize}px ${options.fontFamily}`;
    this.ctx.font = fontSpec;

    let maxAdvance = this.ctx.measureText('M').width;
    for (const ch of allGlyphs) {
      const w = this.ctx.measureText(ch).width;
      if (w > maxAdvance) {
        maxAdvance = w;
      }
    }

    const padX = 6;
    const padY = 6;
    const innerWidth = Math.max(8, Math.ceil(maxAdvance));
    const innerHeight = Math.max(12, Math.ceil(fontSize * 1.28));
    const cellWidth = innerWidth + padX * 2;
    const cellHeight = innerHeight + padY * 2;

    const atlasCols = Math.ceil(Math.sqrt(totalGlyphs));
    const atlasRows = Math.ceil(totalGlyphs / atlasCols);
    const atlasWidth = atlasCols * cellWidth;
    const atlasHeight = atlasRows * cellHeight;

    this.canvas.width = atlasWidth;
    this.canvas.height = atlasHeight;

    this.ctx.clearRect(0, 0, atlasWidth, atlasHeight);
    this.ctx.font = fontSpec;
    this.ctx.fillStyle = '#ffffff';
    this.ctx.textAlign = 'center';
    this.ctx.textBaseline = 'middle';

    for (let i = 0; i < totalGlyphs; i++) {
      const col = i % atlasCols;
      const row = Math.floor(i / atlasCols);
      const centerX = col * cellWidth + cellWidth * 0.5;
      const centerY = row * cellHeight + cellHeight * 0.52;
      this.ctx.fillText(allGlyphs[i], centerX, centerY);
    }

    const gl = this.gl;
    if (!this.currentTexture) {
      const tex = gl.createTexture();
      if (!tex) {
        throw new Error('Failed to create WebGLTexture for FontAtlas');
      }
      this.currentTexture = tex;
    }

    gl.bindTexture(gl.TEXTURE_2D, this.currentTexture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      this.canvas
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindTexture(gl.TEXTURE_2D, null);

    const data: FontAtlasData = {
      texture: this.currentTexture,
      cellWidth,
      cellHeight,
      atlasWidth,
      atlasHeight,
      atlasCols,
      atlasRows,
      rampCount,
      totalGlyphs,
      charAspect: innerWidth / innerHeight,
      padXRatio: padX / cellWidth,
      padYRatio: padY / cellHeight,
    };

    this.cachedKey = cacheKey;
    this.cachedData = data;
    return data;
  }

  public dispose(): void {
    if (this.currentTexture) {
      this.gl.deleteTexture(this.currentTexture);
      this.currentTexture = null;
    }
    this.cachedData = null;
    this.cachedKey = '';
  }
}
