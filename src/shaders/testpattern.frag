#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uResolution;

// Cosine palette helper for vibrant gradients
vec3 palette(float t) {
  vec3 a = vec3(0.45, 0.35, 0.55);
  vec3 b = vec3(0.45, 0.45, 0.45);
  vec3 c = vec3(1.0, 1.0, 1.0);
  vec3 d = vec3(0.05, 0.32, 0.68);
  return a + b * cos(6.28318 * (c * t + d));
}

void main() {
  vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
  vec2 p = (vUv - 0.5) * aspect * 2.0;

  // Flowing multi-frequency wave background
  float wave1 = sin(p.x * 2.4 + uTime * 0.9) * cos(p.y * 2.1 - uTime * 0.7);
  float wave2 = sin((p.x + p.y) * 3.1 - uTime * 1.15) * 0.5;
  float field = 0.5 + 0.35 * wave1 + 0.15 * wave2;

  vec3 bgGrad = mix(
    vec3(0.02, 0.04, 0.10),
    palette(field + uTime * 0.08),
    smoothstep(-0.3, 0.9, field)
  );

  // Orbiting glowing plasma spheres (high luminance > 0.85 for Bloom testing)
  vec3 orbs = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float ang = uTime * (0.65 + fi * 0.22) + fi * 2.094;
    vec2 center = vec2(cos(ang) * 0.72, sin(ang * 1.3) * 0.48);
    float dist = length(p - center);
    float core = smoothstep(0.32, 0.02, dist);
    float halo = exp(-dist * 3.2) * 0.55;
    vec3 orbCol = palette(0.18 * fi + uTime * 0.12 + 0.35);
    orbs += orbCol * halo + mix(orbCol, vec3(1.0), 0.55) * pow(core, 1.4) * 1.15;
  }

  // Crisp rotating geometric ring & diagonal bars (for Sobel edge testing)
  float rot = uTime * 0.42;
  mat2 R = mat2(cos(rot), -sin(rot), sin(rot), cos(rot));
  vec2 rp = R * p;

  float ringRadius = 0.56 + 0.05 * sin(uTime * 1.4);
  float ringDist = abs(length(p) - ringRadius);
  float ringMask = smoothstep(0.045, 0.015, ringDist);

  float diamondDist = abs((abs(rp.x) + abs(rp.y)) - 0.78);
  float diamondMask = smoothstep(0.04, 0.014, diamondDist);

  float barMask = smoothstep(0.032, 0.012, abs(rp.y)) * step(abs(rp.x), 0.52);
  float crossBar = smoothstep(0.032, 0.012, abs(rp.x)) * step(abs(rp.y), 0.52);

  vec3 edgeColor = mix(vec3(0.15, 0.92, 1.0), vec3(1.0, 0.28, 0.72), 0.5 + 0.5 * sin(uTime + p.x));
  float shapes = max(max(ringMask, diamondMask), max(barMask, crossBar));

  // Subtle horizontal luminance calibration strip at bottom for Bayer dithering check
  float stripMask = smoothstep(0.09, 0.06, vUv.y) * smoothstep(0.15, 0.2, vUv.x) * smoothstep(0.85, 0.8, vUv.x);
  float ramp = clamp((vUv.x - 0.18) / 0.64, 0.0, 1.0);
  vec3 rampColor = vec3(ramp) * mix(vec3(0.85, 0.95, 1.0), vec3(1.0, 0.75, 0.9), ramp);

  vec3 color = bgGrad * 0.75 + orbs;
  color = mix(color, edgeColor * 1.15, shapes * 0.92);
  color = mix(color, rampColor, stripMask * 0.9);

  fragColor = vec4(clamp(color, 0.0, 1.4), 1.0);
}
