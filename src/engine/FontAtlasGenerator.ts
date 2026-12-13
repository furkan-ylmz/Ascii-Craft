import type { CellAspectMode, FontAtlasData } from './types';

const SOBEL_EDGE_GLYPHS = ['|', '-', '/', '\\'] as const;

export interface FontAtlasOptions {
  charset: string;
  fontFamily: string;
  fontWeight: string;
  cellAspect?: CellAspectMode;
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
      throw new Error('FontAtlasGenerator için 2D canvas bağlamı başlatılamadı.');
    }
    this.ctx = ctx;
  }

  public generate(options: FontAtlasOptions): FontAtlasData {
    const requestedFontSize = Math.max(16, options.fontSize ?? 48);
    const cellAspect = options.cellAspect ?? 'square';
    const rampChars = Array.from(options.charset.length > 0 ? options.charset : ' .:-=+*#%@');

    const allGlyphs = [...rampChars, ...SOBEL_EDGE_GLYPHS];
    const totalGlyphs = allGlyphs.length;
    const rampCount = rampChars.length;

    const atlasCols = Math.ceil(Math.sqrt(totalGlyphs));
    const atlasRows = Math.ceil(totalGlyphs / atlasCols);
    const maxTexParam = this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number | null;
    const safeMaxTexture = Math.min(maxTexParam && maxTexParam > 0 ? maxTexParam : 4096, 4096);
    const maxAxisCells = Math.max(atlasCols, atlasRows, 1);
    const maxSafeFontSize = Math.max(16, Math.floor(safeMaxTexture / (maxAxisCells * 1.6)));
    const fontSize = Math.min(requestedFontSize, maxSafeFontSize);

    const cacheKey = `${rampChars.join('')}|${options.fontFamily}|${options.fontWeight}|${fontSize}|${cellAspect}`;

    if (this.cachedData && this.cachedKey === cacheKey) {
      return this.cachedData;
    }

    const fontSpec = `${options.fontWeight} ${fontSize}px ${options.fontFamily}`;
    this.ctx.font = fontSpec;

    let maxAdvance = this.ctx.measureText('M').width;
    for (const ch of allGlyphs) {
      const w = this.ctx.measureText(ch).width;
      if (w > maxAdvance) {
        maxAdvance = w;
      }
    }

    const padScale = fontSize / 48;
    let innerWidth: number;
    let innerHeight: number;
    let padX: number;
    let padY: number;

    if (cellAspect === 'square') {
      const innerSize = Math.max(Math.ceil(maxAdvance), Math.ceil(fontSize * 0.92));
      innerWidth = innerSize;
      innerHeight = innerSize;
      padX = Math.max(6, Math.round(8 * padScale));
      padY = Math.max(6, Math.round(8 * padScale));
    } else if (cellAspect === 'compact') {
      innerWidth = Math.max(8, Math.ceil(maxAdvance));
      innerHeight = Math.max(12, Math.ceil(fontSize * 1.08));
      padX = Math.max(4, Math.round(6 * padScale));
      padY = Math.max(4, Math.round(6 * padScale));
    } else {
      innerWidth = Math.max(8, Math.ceil(maxAdvance));
      innerHeight = Math.max(12, Math.ceil(fontSize * 1.24));
      padX = Math.max(4, Math.round(6 * padScale));
      padY = Math.max(4, Math.round(6 * padScale));
    }

    const cellWidth = innerWidth + padX * 2;
    const cellHeight = innerHeight + padY * 2;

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
        throw new Error('FontAtlas için WebGLTexture oluşturulamadı.');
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
