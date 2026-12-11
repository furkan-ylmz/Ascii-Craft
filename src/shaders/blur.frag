#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexture;
uniform vec2 uDirection;
uniform float uThreshold;

float luminance(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 sampleFiltered(vec2 uv) {
  vec3 c = texture(uTexture, clamp(uv, 0.0, 1.0)).rgb;
  if (uThreshold >= 0.0) {
    float lum = luminance(c);
    float maxCh = max(c.r, max(c.g, c.b));
    float energy = mix(lum, maxCh, 0.5);
    float knee = 0.14;
    float soft = clamp(energy - uThreshold + knee, 0.0, 2.0 * knee);
    soft = (soft * soft) / (4.0 * knee + 1e-5);
    float contrib = max(soft, energy - uThreshold) / max(energy, 1e-5);
    c *= clamp(contrib, 0.0, 1.5);
  }
  return c;
}

void main() {
  const float weights[5] = float[5](0.227027, 0.1945946, 0.1216216, 0.054054, 0.016216);

  vec3 result = sampleFiltered(vUv) * weights[0];
  for (int i = 1; i < 5; i++) {
    vec2 offset = uDirection * float(i);
    result += sampleFiltered(vUv + offset) * weights[i];
    result += sampleFiltered(vUv - offset) * weights[i];
  }

  fragColor = vec4(result, 1.0);
}
