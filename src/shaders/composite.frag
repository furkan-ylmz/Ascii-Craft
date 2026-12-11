#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uAsciiTex;
uniform sampler2D uHazeTex;
uniform sampler2D uBloomNarrowTex;
uniform sampler2D uBloomWideTex;

uniform float uHazeAlpha;
uniform float uBloomIntensity;
uniform int uPassMode;

void main() {
  if (uPassMode == 0) {
    vec4 ascii = texture(uAsciiTex, vUv);
    vec3 haze = texture(uHazeTex, vUv).rgb;
    float gapWeight = 1.0 - ascii.a * 0.72;
    vec3 combined = ascii.rgb + haze * uHazeAlpha * gapWeight;
    fragColor = vec4(combined, 1.0);
  } else {
    vec3 narrow = texture(uBloomNarrowTex, vUv).rgb;
    vec3 wide = texture(uBloomWideTex, vUv).rgb;
    vec3 bloom = (narrow * 0.65 + wide * 0.55) * uBloomIntensity;
    fragColor = vec4(bloom, 1.0);
  }
}
