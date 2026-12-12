#version 300 es
precision highp float;

in vec2 vUv;

layout(location = 0) out vec4 outAscii;
layout(location = 1) out vec4 outHazeSource;

uniform sampler2D uSourceTex;
uniform sampler2D uFontAtlas;

uniform vec2 uGridSize;
uniform vec2 uAtlasGrid;
uniform vec2 uAtlasPadRatio;
uniform int uRampCount;

uniform vec2 uUvScale;
uniform vec2 uUvOffset;
uniform int uMirrorX;

uniform float uBrightness;
uniform float uContrast;
uniform float uSaturation;
uniform int uInvertLuminance;

uniform int uBayerSize;
uniform float uDitherStrength;

uniform int uSobelEnabled;
uniform float uSobelThreshold;
uniform float uSharpness;

uniform int uColorMode;
uniform vec3 uPalette[8];
uniform int uPaletteCount;
uniform vec3 uForegroundColor;
uniform vec3 uDuotoneShadowColor;
uniform vec3 uBackgroundColor;
uniform float uCellFill;

const float PI = 3.14159265359;

float luminance(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 gradeColor(vec3 c) {
  c += uBrightness;
  c = (c - 0.5) * uContrast + 0.5;
  float l = luminance(c);
  c = mix(vec3(l), c, uSaturation);
  return clamp(c, 0.0, 1.0);
}

vec2 toSourceUv(vec2 gridUv) {
  vec2 oriented = (uMirrorX == 1) ? vec2(1.0 - gridUv.x, gridUv.y) : gridUv;
  return (oriented - 0.5) * uUvScale + 0.5 + uUvOffset;
}

vec3 sampleSourceClamped(vec2 gridUv) {
  vec2 suv = clamp(toSourceUv(gridUv), 0.001, 0.999);
  return gradeColor(texture(uSourceTex, suv).rgb);
}

float sampleSobelLum(vec2 gridUv) {
  vec2 clampedGrid = clamp(gridUv, 0.5 / uGridSize, 1.0 - 0.5 / uGridSize);
  return luminance(sampleSourceClamped(clampedGrid));
}

float bayer4(ivec2 p) {
  const int m[16] = int[16](
     0,  8,  2, 10,
    12,  4, 14,  6,
     3, 11,  1,  9,
    15,  7, 13,  5
  );
  ivec2 c = p & 3;
  return (float(m[c.y * 4 + c.x]) + 0.5) / 16.0;
}

float bayer8(ivec2 p) {
  float b4 = bayer4(p) * 16.0 - 0.5;
  ivec2 q = (p >> 2) & 1;
  int sub = (q.y == 0) ? (q.x == 0 ? 0 : 2) : (q.x == 0 ? 3 : 1);
  return (b4 * 4.0 + float(sub) + 0.5) / 64.0;
}

vec3 quantizePalette(vec3 color) {
  vec3 best = uPalette[0];
  float minDist = 1e9;
  for (int i = 0; i < 8; i++) {
    if (i >= uPaletteCount) break;
    vec3 diff = color - uPalette[i];
    float d = dot(diff, diff);
    if (d < minDist) {
      minDist = d;
      best = uPalette[i];
    }
  }
  return best;
}

void main() {
  vec2 cellPos = vUv * uGridSize;
  vec2 cellIndex = floor(cellPos);
  vec2 cellLocalUv = fract(cellPos);
  vec2 cellCenterUv = (cellIndex + 0.5) / uGridSize;
  vec2 stepUv = 1.0 / uGridSize;

  // Keep letterbox margins cleanly filled with background color when using 'contain'
  vec2 centerSrcUv = toSourceUv(cellCenterUv);
  if (
    centerSrcUv.x < 0.0 ||
    centerSrcUv.x > 1.0 ||
    centerSrcUv.y < 0.0 ||
    centerSrcUv.y > 1.0
  ) {
    outAscii = vec4(uBackgroundColor, 0.0);
    outHazeSource = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  // 2x2 sub-cell box sample for clean downsampling without shimmering
  vec2 q = stepUv * 0.25;
  vec3 s0 = sampleSourceClamped(cellCenterUv + vec2(-q.x, -q.y));
  vec3 s1 = sampleSourceClamped(cellCenterUv + vec2( q.x, -q.y));
  vec3 s2 = sampleSourceClamped(cellCenterUv + vec2(-q.x,  q.y));
  vec3 s3 = sampleSourceClamped(cellCenterUv + vec2( q.x,  q.y));
  vec3 cellColor = (s0 + s1 + s2 + s3) * 0.25;

  // Optional cell-space unsharp masking for crisper local detail before glyph/color mapping
  if (uSharpness > 0.001) {
    vec3 nL = sampleSourceClamped(cellCenterUv + vec2(-stepUv.x, 0.0));
    vec3 nR = sampleSourceClamped(cellCenterUv + vec2( stepUv.x, 0.0));
    vec3 nT = sampleSourceClamped(cellCenterUv + vec2(0.0,  stepUv.y));
    vec3 nB = sampleSourceClamped(cellCenterUv + vec2(0.0, -stepUv.y));
    vec3 blurAvg = (nL + nR + nT + nB) * 0.25;
    cellColor = clamp(cellColor + (cellColor - blurAvg) * (uSharpness * 1.15), 0.0, 1.0);
  }

  float lum = luminance(cellColor);

  // Pass 1: Optional 3x3 Sobel Edge Analysis
  bool useEdgeGlyph = false;
  int edgeSlot = 0;
  if (uSobelEnabled == 1) {
    float tl = sampleSobelLum(cellCenterUv + vec2(-stepUv.x,  stepUv.y));
    float tc = sampleSobelLum(cellCenterUv + vec2( 0.0,       stepUv.y));
    float tr = sampleSobelLum(cellCenterUv + vec2( stepUv.x,  stepUv.y));
    float ml = sampleSobelLum(cellCenterUv + vec2(-stepUv.x,  0.0));
    float mr = sampleSobelLum(cellCenterUv + vec2( stepUv.x,  0.0));
    float bl = sampleSobelLum(cellCenterUv + vec2(-stepUv.x, -stepUv.y));
    float bc = sampleSobelLum(cellCenterUv + vec2( 0.0,      -stepUv.y));
    float br = sampleSobelLum(cellCenterUv + vec2( stepUv.x, -stepUv.y));

    float gx = (tr + 2.0 * mr + br) - (tl + 2.0 * ml + bl);
    float gy = (tl + 2.0 * tc + tr) - (bl + 2.0 * bc + br);
    float edgeMag = length(vec2(gx, gy)) * 0.25;

    if (edgeMag > uSobelThreshold) {
      useEdgeGlyph = true;
      float angle = atan(gy, gx);
      if (angle < 0.0) angle += PI;

      if (angle < PI * 0.125 || angle >= PI * 0.875) {
        edgeSlot = 0; // '|' vertical edge
      } else if (angle < PI * 0.375) {
        edgeSlot = 3; // '\' diagonal edge
      } else if (angle < PI * 0.625) {
        edgeSlot = 1; // '-' horizontal edge
      } else {
        edgeSlot = 2; // '/' diagonal edge
      }
    }
  }

  // Pass 2: Ordered Bayer Dithering (4x4 or 8x8)
  ivec2 bayerCoord = ivec2(cellIndex);
  float bayerVal = (uBayerSize == 8) ? bayer8(bayerCoord) : bayer4(bayerCoord);
  float lumForGlyph = (uInvertLuminance == 1) ? (1.0 - lum) : lum;
  float ditheredLum = clamp(lumForGlyph + (bayerVal - 0.5) * uDitherStrength, 0.0, 1.0);

  // Pass 3: Font Atlas Lookup
  int glyphIndex = 0;
  if (useEdgeGlyph) {
    glyphIndex = uRampCount + edgeSlot;
  } else {
    float maxIdx = float(max(uRampCount - 1, 0));
    glyphIndex = int(clamp(floor(ditheredLum * maxIdx + 0.5), 0.0, maxIdx));
  }

  int atlasCols = max(int(uAtlasGrid.x), 1);
  int atlasCol = glyphIndex % atlasCols;
  int atlasRow = glyphIndex / atlasCols;

  vec2 glyphLocalUv = vec2(cellLocalUv.x, 1.0 - cellLocalUv.y);
  vec2 paddedUv = mix(uAtlasPadRatio, 1.0 - uAtlasPadRatio, glyphLocalUv);
  vec2 atlasUv = (vec2(float(atlasCol), float(atlasRow)) + paddedUv) / uAtlasGrid;

  // Compute continuous derivatives so cell/tile jumps never trigger low mipmap seams
  vec2 continuousAtlasUv =
    vec2(cellPos.x, -cellPos.y) * (1.0 - 2.0 * uAtlasPadRatio) / uAtlasGrid;
  float glyphAlpha = textureGrad(
    uFontAtlas,
    atlasUv,
    dFdx(continuousAtlasUv),
    dFdy(continuousAtlasUv)
  ).a;

  // Pass 4: Color Modes & Palette Quantization
  vec3 fgColor = cellColor;
  if (uColorMode == 1) {
    vec3 ditheredColor = clamp(cellColor + (bayerVal - 0.5) * (uDitherStrength * 0.35), 0.0, 1.0);
    fgColor = quantizePalette(ditheredColor);
  } else if (uColorMode == 2) {
    fgColor = (uInvertLuminance == 1)
      ? uForegroundColor
      : uForegroundColor * mix(0.5, 1.0, ditheredLum);
  } else if (uColorMode == 3) {
    fgColor = mix(uDuotoneShadowColor, uForegroundColor, ditheredLum);
  }

  vec3 asciiRgb;
  if (uCellFill > 0.001) {
    vec2 edgeDist = min(cellLocalUv, 1.0 - cellLocalUv);
    float cellMask = smoothstep(0.0, 0.14, min(edgeDist.x, edgeDist.y));
    vec3 tileBg = mix(uBackgroundColor, fgColor * 0.62, uCellFill * mix(0.45, 1.0, cellMask));
    vec3 liftedFg = clamp(fgColor * (1.0 + 0.26 * uCellFill) + vec3(0.035 * uCellFill), 0.0, 1.0);
    asciiRgb = mix(tileBg, liftedFg, glyphAlpha);
  } else {
    asciiRgb = mix(uBackgroundColor, fgColor, glyphAlpha);
  }
  outAscii = vec4(asciiRgb, glyphAlpha);

  // Underlying color layer for Soft Haze (modulated by cell energy so pure black stays clean)
  float energy = smoothstep(0.04, 0.42, lum);
  outHazeSource = vec4(fgColor * energy, 1.0);
}
