import quadVert from '../shaders/quad.vert?raw';
import testPatternFrag from '../shaders/testpattern.frag?raw';
import asciiFrag from '../shaders/ascii.frag?raw';
import blurFrag from '../shaders/blur.frag?raw';
import compositeFrag from '../shaders/composite.frag?raw';

import { FontAtlasGenerator } from './FontAtlasGenerator';
import { cloneRecipe } from './presets';
import type {
  AsciiRecipe,
  ColorMode,
  EngineMetrics,
  FontAtlasData,
  MediaFitMode,
  MediaSourceKind,
  UploadedMediaKind,
} from './types';

const COLOR_MODE_INDEX: Record<ColorMode, number> = {
  truecolor: 0,
  palette: 1,
  monochrome: 2,
  duotone: 3,
};

interface RenderTarget {
  fbo: WebGLFramebuffer;
  textures: WebGLTexture[];
  width: number;
  height: number;
}

interface ProgramBundle {
  program: WebGLProgram;
  uniforms: Record<string, WebGLUniformLocation | null>;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  } else if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return [r / 255, g / 255, b / 255];
    }
  }
  return [1, 1, 1];
}

export class WebGLAsciiEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly vao: WebGLVertexArrayObject;
  private readonly atlasGenerator: FontAtlasGenerator;
  private readonly useFloatColorBuffer: boolean;

  private readonly testPatternProg: ProgramBundle;
  private readonly asciiProg: ProgramBundle;
  private readonly blurProg: ProgramBundle;
  private readonly compositeProg: ProgramBundle;

  private sourceFbo: RenderTarget | null = null;
  private asciiFbo: RenderTarget | null = null;
  private hazeBlurFboA: RenderTarget | null = null;
  private hazeBlurFboB: RenderTarget | null = null;
  private bloomNarrowFboA: RenderTarget | null = null;
  private bloomNarrowFboB: RenderTarget | null = null;
  private bloomWideFboA: RenderTarget | null = null;
  private bloomWideFboB: RenderTarget | null = null;

  private uploadedSourceTex: WebGLTexture | null = null;
  private uploadedTexWidth = 0;
  private uploadedTexHeight = 0;
  private sourceKind: MediaSourceKind = 'test-pattern';
  private fitMode: MediaFitMode = 'contain';
  private mirrorHorizontal = false;
  private sourceWidth = 1280;
  private sourceHeight = 720;

  private width = 0;
  private height = 0;

  private recipe: AsciiRecipe;
  private atlasData: FontAtlasData;
  private readonly atlasFontSize: number;

  private lastTimestamp = 0;
  private fpsAccumulatorTime = 0;
  private fpsAccumulatorFrames = 0;
  private currentFps = 60;
  private currentFrameTimeMs = 16.67;

  private disposed = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialRecipe: AsciiRecipe,
    options?: { fontSize?: number }
  ) {
    this.atlasFontSize = options?.fontSize ?? 48;
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });

    if (!gl) {
      throw new Error('WebGL2 bu tarayıcı veya cihaz tarafından desteklenmiyor.');
    }
    this.gl = gl;

    const floatExt = gl.getExtension('EXT_color_buffer_float');
    this.useFloatColorBuffer = Boolean(floatExt);

    const vao = gl.createVertexArray();
    if (!vao) {
      throw new Error('WebGL2 VertexArrayObject oluşturulamadı.');
    }
    this.vao = vao;

    this.testPatternProg = this.createProgram(quadVert, testPatternFrag, [
      'uTime',
      'uResolution',
    ]);
    this.asciiProg = this.createProgram(quadVert, asciiFrag, [
      'uSourceTex',
      'uFontAtlas',
      'uGridSize',
      'uAtlasGrid',
      'uAtlasPadRatio',
      'uRampCount',
      'uUvScale',
      'uUvOffset',
      'uMirrorX',
      'uBrightness',
      'uContrast',
      'uSaturation',
      'uInvertLuminance',
      'uBayerSize',
      'uDitherStrength',
      'uSobelEnabled',
      'uSobelThreshold',
      'uSharpness',
      'uColorMode',
      'uPalette[0]',
      'uPaletteCount',
      'uForegroundColor',
      'uDuotoneShadowColor',
      'uBackgroundColor',
      'uCellFill',
    ]);
    this.blurProg = this.createProgram(quadVert, blurFrag, [
      'uTexture',
      'uDirection',
      'uThreshold',
    ]);
    this.compositeProg = this.createProgram(quadVert, compositeFrag, [
      'uAsciiTex',
      'uHazeTex',
      'uBloomNarrowTex',
      'uBloomWideTex',
      'uHazeAlpha',
      'uBloomIntensity',
      'uPassMode',
    ]);

    this.atlasGenerator = new FontAtlasGenerator(gl);
    this.recipe = cloneRecipe(initialRecipe);
    this.atlasData = this.atlasGenerator.generate({
      charset: this.recipe.charset,
      fontFamily: this.recipe.fontFamily,
      fontWeight: this.recipe.fontWeight,
      cellAspect: this.recipe.cellAspect,
      fontSize: this.atlasFontSize,
    });

    this.resize(Math.max(canvas.width, 320), Math.max(canvas.height, 240));
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) {
      throw new Error('WebGLShader oluşturulamadı.');
    }
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? 'Bilinmeyen shader derleme hatası';
      gl.deleteShader(shader);
      throw new Error(`Shader derleme hatası:\n${log}`);
    }
    return shader;
  }

  private createProgram(
    vertSource: string,
    fragSource: string,
    uniformNames: string[]
  ): ProgramBundle {
    const gl = this.gl;
    const vert = this.compileShader(gl.VERTEX_SHADER, vertSource);
    const frag = this.compileShader(gl.FRAGMENT_SHADER, fragSource);

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vert);
      gl.deleteShader(frag);
      throw new Error('WebGLProgram oluşturulamadı.');
    }

    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? 'Bilinmeyen program link hatası';
      gl.deleteProgram(program);
      throw new Error(`Shader link hatası:\n${log}`);
    }

    const uniforms: Record<string, WebGLUniformLocation | null> = {};
    for (const name of uniformNames) {
      uniforms[name] = gl.getUniformLocation(program, name);
    }

    return { program, uniforms };
  }

  private createRenderTarget(
    width: number,
    height: number,
    attachmentCount = 1,
    preferFloat = true
  ): RenderTarget {
    const gl = this.gl;
    const fbo = gl.createFramebuffer();
    if (!fbo) {
      throw new Error('Framebuffer oluşturulamadı.');
    }

    const useFloat = preferFloat && this.useFloatColorBuffer;
    const internalFormat = useFloat ? gl.RGBA16F : gl.RGBA8;
    const type = useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

    const textures: WebGLTexture[] = [];
    const drawBuffers: number[] = [];

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);

    for (let i = 0; i < attachmentCount; i++) {
      const tex = gl.createTexture();
      if (!tex) {
        throw new Error('RenderTarget texture oluşturulamadı.');
      }
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        internalFormat,
        width,
        height,
        0,
        gl.RGBA,
        type,
        null
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const attachment = gl.COLOR_ATTACHMENT0 + i;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, attachment, gl.TEXTURE_2D, tex, 0);
      textures.push(tex);
      drawBuffers.push(attachment);
    }

    if (attachmentCount > 1) {
      gl.drawBuffers(drawBuffers);
    }

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      for (const tex of textures) gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);
      if (useFloat) {
        return this.createRenderTarget(width, height, attachmentCount, false);
      }
      throw new Error(`Framebuffer tamamlanamadı (status: 0x${status.toString(16)})`);
    }

    return { fbo, textures, width, height };
  }

  private destroyRenderTarget(target: RenderTarget | null): void {
    if (!target) return;
    const gl = this.gl;
    for (const tex of target.textures) {
      gl.deleteTexture(tex);
    }
    gl.deleteFramebuffer(target.fbo);
  }

  private rebuildFramebuffers(width: number, height: number): void {
    this.destroyRenderTarget(this.sourceFbo);
    this.destroyRenderTarget(this.asciiFbo);
    this.destroyRenderTarget(this.hazeBlurFboA);
    this.destroyRenderTarget(this.hazeBlurFboB);
    this.destroyRenderTarget(this.bloomNarrowFboA);
    this.destroyRenderTarget(this.bloomNarrowFboB);
    this.destroyRenderTarget(this.bloomWideFboA);
    this.destroyRenderTarget(this.bloomWideFboB);

    const hazeW = Math.max(64, Math.floor(width / 6));
    const hazeH = Math.max(64, Math.floor(height / 6));
    const narrowW = Math.max(64, Math.floor(width / 2));
    const narrowH = Math.max(64, Math.floor(height / 2));
    const wideW = Math.max(32, Math.floor(width / 8));
    const wideH = Math.max(32, Math.floor(height / 8));

    this.sourceFbo = this.createRenderTarget(width, height, 1);
    this.asciiFbo = this.createRenderTarget(width, height, 2);
    this.hazeBlurFboA = this.createRenderTarget(hazeW, hazeH, 1);
    this.hazeBlurFboB = this.createRenderTarget(hazeW, hazeH, 1);
    this.bloomNarrowFboA = this.createRenderTarget(narrowW, narrowH, 1);
    this.bloomNarrowFboB = this.createRenderTarget(narrowW, narrowH, 1);
    this.bloomWideFboA = this.createRenderTarget(wideW, wideH, 1);
    this.bloomWideFboB = this.createRenderTarget(wideW, wideH, 1);
  }

  public resize(width: number, height: number): void {
    const w = Math.max(2, Math.floor(width));
    const h = Math.max(2, Math.floor(height));
    if (w === this.width && h === this.height) return;

    this.width = w;
    this.height = h;
    this.canvas.width = w;
    this.canvas.height = h;
    if (this.sourceKind === 'test-pattern') {
      this.sourceWidth = w;
      this.sourceHeight = h;
    }
    this.rebuildFramebuffers(w, h);
  }

  public setRecipe(recipe: AsciiRecipe): void {
    this.recipe = cloneRecipe(recipe);
    this.atlasData = this.atlasGenerator.generate({
      charset: this.recipe.charset,
      fontFamily: this.recipe.fontFamily,
      fontWeight: this.recipe.fontWeight,
      cellAspect: this.recipe.cellAspect,
      fontSize: this.atlasFontSize,
    });
  }

  public useTestPattern(): void {
    this.sourceKind = 'test-pattern';
    this.sourceWidth = this.width;
    this.sourceHeight = this.height;
  }

  public setFitMode(mode: MediaFitMode): void {
    this.fitMode = mode;
  }

  public setMirrorHorizontal(mirror: boolean): void {
    this.mirrorHorizontal = mirror;
  }

  public updateSourceFromElement(
    element: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
    explicitKind?: UploadedMediaKind
  ): void {
    const gl = this.gl;
    if (!this.uploadedSourceTex) {
      const tex = gl.createTexture();
      if (!tex) return;
      this.uploadedSourceTex = tex;
      this.uploadedTexWidth = 0;
      this.uploadedTexHeight = 0;
    }

    const elemWidth =
      element instanceof HTMLVideoElement
        ? element.videoWidth
        : element instanceof HTMLImageElement
          ? element.naturalWidth
          : element.width;
    const elemHeight =
      element instanceof HTMLVideoElement
        ? element.videoHeight
        : element instanceof HTMLImageElement
          ? element.naturalHeight
          : element.height;

    if (elemWidth <= 0 || elemHeight <= 0) return;

    this.sourceKind =
      explicitKind ?? (element instanceof HTMLVideoElement ? 'video' : 'image');
    this.sourceWidth = elemWidth;
    this.sourceHeight = elemHeight;

    gl.bindTexture(gl.TEXTURE_2D, this.uploadedSourceTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);

    if (
      elemWidth === this.uploadedTexWidth &&
      elemHeight === this.uploadedTexHeight
    ) {
      gl.texSubImage2D(
        gl.TEXTURE_2D,
        0,
        0,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        element
      );
    } else {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        element
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.uploadedTexWidth = elemWidth;
      this.uploadedTexHeight = elemHeight;
    }

    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  private getUvFitScale(): { uvScaleX: number; uvScaleY: number } {
    if (this.sourceKind === 'test-pattern') {
      return { uvScaleX: 1.0, uvScaleY: 1.0 };
    }
    const canvasAspect = this.width / Math.max(this.height, 1);
    const srcAspect = this.sourceWidth / Math.max(this.sourceHeight, 1);
    let uvScaleX = 1.0;
    let uvScaleY = 1.0;

    if (this.fitMode === 'cover') {
      if (srcAspect > canvasAspect) {
        uvScaleX = canvasAspect / srcAspect;
      } else if (srcAspect < canvasAspect) {
        uvScaleY = srcAspect / canvasAspect;
      }
    } else {
      if (srcAspect > canvasAspect) {
        uvScaleY = srcAspect / canvasAspect;
      } else if (srcAspect < canvasAspect) {
        uvScaleX = canvasAspect / srcAspect;
      }
    }

    return { uvScaleX, uvScaleY };
  }

  public getGridDimensions(): {
    cols: number;
    rows: number;
    mediaCols: number;
    mediaRows: number;
  } {
    const requestedCols = Math.max(8, Math.round(this.recipe.cols));
    const { uvScaleX, uvScaleY } = this.getUvFitScale();
    const rawCanvasCols =
      uvScaleX > 1.0 ? Math.round(requestedCols * uvScaleX) : requestedCols;
    const cols = Math.min(
      rawCanvasCols,
      Math.max(requestedCols, Math.floor(this.width / 3))
    );
    const aspect = this.height / Math.max(this.width, 1);
    const rows = Math.max(4, Math.round(cols * aspect * this.atlasData.charAspect));
    const mediaCols = Math.max(1, Math.round(cols / Math.max(uvScaleX, 1.0)));
    const mediaRows = Math.max(1, Math.round(rows / Math.max(uvScaleY, 1.0)));
    return { cols, rows, mediaCols, mediaRows };
  }

  private drawFullscreen(): void {
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }

  private runBlurPass(
    sourceTex: WebGLTexture,
    target: RenderTarget,
    dirX: number,
    dirY: number,
    threshold: number
  ): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.width, target.height);

    gl.useProgram(this.blurProg.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sourceTex);
    gl.uniform1i(this.blurProg.uniforms.uTexture, 0);
    gl.uniform2f(this.blurProg.uniforms.uDirection, dirX, dirY);
    gl.uniform1f(this.blurProg.uniforms.uThreshold, threshold);

    this.drawFullscreen();
  }

  public render(timestampMs: number): EngineMetrics {
    if (this.disposed) {
      return {
        fps: 0,
        frameTimeMs: 0,
        cols: 0,
        rows: 0,
        width: this.width,
        height: this.height,
      };
    }

    const startPerf = performance.now();
    if (this.lastTimestamp > 0) {
      const dt = timestampMs - this.lastTimestamp;
      if (dt > 0 && dt < 1000) {
        this.fpsAccumulatorTime += dt;
        this.fpsAccumulatorFrames += 1;
        if (this.fpsAccumulatorTime >= 250) {
          this.currentFps = Math.round(
            (this.fpsAccumulatorFrames * 1000) / this.fpsAccumulatorTime
          );
          this.fpsAccumulatorTime = 0;
          this.fpsAccumulatorFrames = 0;
        }
      }
    }
    this.lastTimestamp = timestampMs;

    const gl = this.gl;
    const {
      sourceFbo,
      asciiFbo,
      hazeBlurFboA,
      hazeBlurFboB,
      bloomNarrowFboA,
      bloomNarrowFboB,
      bloomWideFboA,
      bloomWideFboB,
    } = this;

    if (
      !sourceFbo ||
      !asciiFbo ||
      !hazeBlurFboA ||
      !hazeBlurFboB ||
      !bloomNarrowFboA ||
      !bloomNarrowFboB ||
      !bloomWideFboA ||
      !bloomWideFboB
    ) {
      throw new Error('WebGL render targets hazır değil.');
    }

    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);

    // 0. Source texture selection (built-in test pattern or uploaded media/webcam)
    let activeSourceTex: WebGLTexture;
    if (this.sourceKind === 'test-pattern' || !this.uploadedSourceTex) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, sourceFbo.fbo);
      gl.viewport(0, 0, sourceFbo.width, sourceFbo.height);
      gl.useProgram(this.testPatternProg.program);
      gl.uniform1f(this.testPatternProg.uniforms.uTime, timestampMs * 0.001);
      gl.uniform2f(this.testPatternProg.uniforms.uResolution, sourceFbo.width, sourceFbo.height);
      this.drawFullscreen();
      activeSourceTex = sourceFbo.textures[0];
    } else {
      activeSourceTex = this.uploadedSourceTex;
    }

    // Aspect-preserving UV fit ('contain' or 'cover') for arbitrary source ratios
    const { uvScaleX, uvScaleY } = this.getUvFitScale();

    // Passes 1-4: Grid/Sobel + Bayer Dither + Font Atlas Lookup + Color Quantization
    const { cols, rows, mediaCols, mediaRows } = this.getGridDimensions();
    gl.bindFramebuffer(gl.FRAMEBUFFER, asciiFbo.fbo);
    gl.viewport(0, 0, asciiFbo.width, asciiFbo.height);
    gl.useProgram(this.asciiProg.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, activeSourceTex);
    gl.uniform1i(this.asciiProg.uniforms.uSourceTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasData.texture);
    gl.uniform1i(this.asciiProg.uniforms.uFontAtlas, 1);

    gl.uniform2f(this.asciiProg.uniforms.uGridSize, cols, rows);
    gl.uniform2f(
      this.asciiProg.uniforms.uAtlasGrid,
      this.atlasData.atlasCols,
      this.atlasData.atlasRows
    );
    gl.uniform2f(
      this.asciiProg.uniforms.uAtlasPadRatio,
      this.atlasData.padXRatio,
      this.atlasData.padYRatio
    );
    gl.uniform1i(this.asciiProg.uniforms.uRampCount, this.atlasData.rampCount);
    gl.uniform2f(this.asciiProg.uniforms.uUvScale, uvScaleX, uvScaleY);
    gl.uniform2f(this.asciiProg.uniforms.uUvOffset, 0.0, 0.0);
    gl.uniform1i(
      this.asciiProg.uniforms.uMirrorX,
      this.mirrorHorizontal && this.sourceKind !== 'test-pattern' ? 1 : 0
    );

    gl.uniform1f(this.asciiProg.uniforms.uBrightness, this.recipe.brightness);
    gl.uniform1f(this.asciiProg.uniforms.uContrast, this.recipe.contrast);
    gl.uniform1f(this.asciiProg.uniforms.uSaturation, this.recipe.saturation);
    gl.uniform1i(
      this.asciiProg.uniforms.uInvertLuminance,
      this.recipe.invertLuminance ? 1 : 0
    );

    gl.uniform1i(this.asciiProg.uniforms.uBayerSize, this.recipe.bayerSize);
    gl.uniform1f(this.asciiProg.uniforms.uDitherStrength, this.recipe.ditherStrength);

    gl.uniform1i(this.asciiProg.uniforms.uSobelEnabled, this.recipe.sobelEnabled ? 1 : 0);
    gl.uniform1f(this.asciiProg.uniforms.uSobelThreshold, this.recipe.sobelThreshold);
    gl.uniform1f(this.asciiProg.uniforms.uSharpness, this.recipe.sharpness);

    gl.uniform1i(this.asciiProg.uniforms.uColorMode, COLOR_MODE_INDEX[this.recipe.colorMode]);

    const paletteFlat = new Float32Array(24);
    const paletteCount = Math.min(this.recipe.palette.length, 8);
    for (let i = 0; i < paletteCount; i++) {
      const [r, g, b] = hexToRgb(this.recipe.palette[i]);
      paletteFlat[i * 3] = r;
      paletteFlat[i * 3 + 1] = g;
      paletteFlat[i * 3 + 2] = b;
    }
    gl.uniform3fv(this.asciiProg.uniforms['uPalette[0]'], paletteFlat);
    gl.uniform1i(this.asciiProg.uniforms.uPaletteCount, Math.max(paletteCount, 1));

    const [fgR, fgG, fgB] = hexToRgb(this.recipe.foregroundColor);
    const [shR, shG, shB] = hexToRgb(this.recipe.duotoneShadowColor);
    const [bgR, bgG, bgB] = hexToRgb(this.recipe.backgroundColor);
    gl.uniform3f(this.asciiProg.uniforms.uForegroundColor, fgR, fgG, fgB);
    gl.uniform3f(this.asciiProg.uniforms.uDuotoneShadowColor, shR, shG, shB);
    gl.uniform3f(this.asciiProg.uniforms.uBackgroundColor, bgR, bgG, bgB);
    gl.uniform1f(this.asciiProg.uniforms.uCellFill, this.recipe.cellFill);

    this.drawFullscreen();

    // Pass 5a: Low-res Soft Haze Gaussian Blur
    if (this.recipe.hazeAlpha > 0.001) {
      const hx = 1.6 / hazeBlurFboA.width;
      const hy = 1.6 / hazeBlurFboA.height;
      this.runBlurPass(asciiFbo.textures[1], hazeBlurFboA, hx, 0, -1.0);
      this.runBlurPass(hazeBlurFboA.textures[0], hazeBlurFboB, 0, hy, -1.0);
      this.runBlurPass(hazeBlurFboB.textures[0], hazeBlurFboA, hx * 1.4, 0, -1.0);
      this.runBlurPass(hazeBlurFboA.textures[0], hazeBlurFboB, 0, hy * 1.4, -1.0);
    }

    // Pass 5b: Two-Scale Additive Bloom (Threshold >= 0.75 + Narrow & Wide Gaussian)
    const bloomActive = this.recipe.bloomIntensity > 0.001;
    if (bloomActive) {
      const nx = 1.15 / bloomNarrowFboA.width;
      const ny = 1.15 / bloomNarrowFboA.height;
      this.runBlurPass(
        asciiFbo.textures[0],
        bloomNarrowFboA,
        nx,
        0,
        this.recipe.bloomThreshold
      );
      this.runBlurPass(bloomNarrowFboA.textures[0], bloomNarrowFboB, 0, ny, -1.0);

      const wx = 1.85 / bloomWideFboA.width;
      const wy = 1.85 / bloomWideFboA.height;
      this.runBlurPass(bloomNarrowFboB.textures[0], bloomWideFboA, wx, 0, -1.0);
      this.runBlurPass(bloomWideFboA.textures[0], bloomWideFboB, 0, wy, -1.0);
    }

    // Pass 5c: Final Composite to Screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.useProgram(this.compositeProg.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, asciiFbo.textures[0]);
    gl.uniform1i(this.compositeProg.uniforms.uAsciiTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, hazeBlurFboB.textures[0]);
    gl.uniform1i(this.compositeProg.uniforms.uHazeTex, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, bloomNarrowFboB.textures[0]);
    gl.uniform1i(this.compositeProg.uniforms.uBloomNarrowTex, 2);

    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, bloomWideFboB.textures[0]);
    gl.uniform1i(this.compositeProg.uniforms.uBloomWideTex, 3);

    gl.uniform1f(this.compositeProg.uniforms.uHazeAlpha, this.recipe.hazeAlpha);
    gl.uniform1f(this.compositeProg.uniforms.uBloomIntensity, this.recipe.bloomIntensity);

    // Base + Soft Haze
    gl.disable(gl.BLEND);
    gl.uniform1i(this.compositeProg.uniforms.uPassMode, 0);
    this.drawFullscreen();

    // Additive Bloom Pass (gl.BLEND ONE, ONE)
    if (bloomActive) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(this.compositeProg.uniforms.uPassMode, 1);
      this.drawFullscreen();
      gl.disable(gl.BLEND);
    }

    gl.bindVertexArray(null);

    const frameTimeMs = performance.now() - startPerf;
    this.currentFrameTimeMs =
      this.currentFrameTimeMs * 0.85 + frameTimeMs * 0.15;

    return {
      fps: this.currentFps,
      frameTimeMs: this.currentFrameTimeMs,
      cols: mediaCols,
      rows: mediaRows,
      width: this.width,
      height: this.height,
    };
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    const gl = this.gl;
    this.destroyRenderTarget(this.sourceFbo);
    this.destroyRenderTarget(this.asciiFbo);
    this.destroyRenderTarget(this.hazeBlurFboA);
    this.destroyRenderTarget(this.hazeBlurFboB);
    this.destroyRenderTarget(this.bloomNarrowFboA);
    this.destroyRenderTarget(this.bloomNarrowFboB);
    this.destroyRenderTarget(this.bloomWideFboA);
    this.destroyRenderTarget(this.bloomWideFboB);

    if (this.uploadedSourceTex) {
      gl.deleteTexture(this.uploadedSourceTex);
      this.uploadedSourceTex = null;
    }

    gl.deleteProgram(this.testPatternProg.program);
    gl.deleteProgram(this.asciiProg.program);
    gl.deleteProgram(this.blurProg.program);
    gl.deleteProgram(this.compositeProg.program);
    gl.deleteVertexArray(this.vao);
    this.atlasGenerator.dispose();
  }
}
