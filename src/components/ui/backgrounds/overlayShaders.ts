// ╔══════════════════════════════════════╗
// ║  Ryan Wetzstein                      ║
// ║  Nexis                               ║
// ║  2026                                ║
// ╚══════════════════════════════════════╝

/**
 * Fragment shaders for the overlay effects drawn by `ShaderOverlay`. Each
 * reads `uTime` (seconds), `uResolution` (drawing-buffer pixels) and
 * `uColors[3]` (the theme's or the user's three colours), and writes
 * premultiplied alpha, so the effect composites over the window without
 * darkening what it does not cover.
 */

const HEADER = `#version 300 es
precision highp float;
uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uColors[3];
out vec4 fragColor;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.02 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
`;

/** Slow clouds of the three colours, domain-warped so they curl as they drift. */
const NEBULA = `${HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.y;
  float t = uTime * 0.035;
  vec2 q = vec2(fbm(uv * 1.4 + t), fbm(uv * 1.4 - t + 3.1));
  float n = fbm(uv * 1.1 + q * 1.8 + vec2(t * 0.6, -t * 0.4));
  vec3 col = mix(uColors[0], uColors[1], smoothstep(0.35, 0.75, n));
  col = mix(col, uColors[2], smoothstep(0.55, 0.95, q.x) * 0.8);
  float a = smoothstep(0.38, 0.9, n);
  fragColor = vec4(col * a, a);
}
`;

/** Three glowing ribbons that undulate across the window. */
const WAVES = `${HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float t = uTime * 0.22;
  vec3 col = vec3(0.0);
  float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float y = 0.5 + (fi - 1.0) * 0.14
      + 0.11 * sin(uv.x * (2.2 + fi * 0.7) * 3.14159 + t * (1.0 + 0.35 * fi) + fi * 2.1)
      + 0.04 * sin(uv.x * 9.0 - t * 1.6 + fi * 4.0);
    float d = uv.y - y;
    float band = exp(-d * d * 2200.0) + 0.45 * exp(-d * d * 90.0);
    col += uColors[i] * band;
    a += band;
  }
  a = clamp(a, 0.0, 1.0);
  fragColor = vec4(min(col, vec3(a)), a);
}
`;

/** A perspective grid scrolling toward a glowing horizon. */
const GRID = `${HEADER}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
  float horizon = 0.02;
  vec3 col = vec3(0.0);
  float a = 0.0;
  float below = horizon - uv.y;
  if (below > 0.0) {
    float depth = 0.32 / below;
    vec2 g = vec2(uv.x * depth * 2.2, depth + uTime * 0.45);
    vec2 fw = fwidth(g);
    vec2 d = abs(fract(g - 0.5) - 0.5) / max(fw, vec2(1e-4));
    float line = 1.0 - min(min(d.x, d.y), 1.0);
    float fade = smoothstep(14.0, 1.5, depth);
    float l = line * fade;
    col += mix(uColors[1], uColors[0], smoothstep(1.5, 8.0, depth)) * l;
    a += l;
  }
  float glow = exp(-abs(uv.y - horizon) * 14.0) * 0.55;
  col += uColors[2] * glow;
  a += glow;
  a = clamp(a, 0.0, 1.0);
  fragColor = vec4(min(col, vec3(a)), a);
}
`;

/** Sparks that rise, sway and flicker, in three depth layers. */
const EMBERS = `${HEADER}
void main() {
  vec2 uv = gl_FragCoord.xy / uResolution.y;
  vec3 col = vec3(0.0);
  float a = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float scale = 7.0 + fi * 6.0;
    vec2 p = uv * scale;
    p.y -= uTime * (0.35 + 0.22 * fi);
    p.x += sin(p.y * 0.45 + fi * 1.7 + uTime * 0.3) * 0.35;
    vec2 id = floor(p);
    vec2 f = fract(p) - 0.5;
    float h = hash(id + fi * 17.0);
    if (h > 0.72) {
      vec2 o = vec2(hash(id + 3.1) - 0.5, hash(id + 7.7) - 0.5) * 0.55;
      float dist = length(f - o);
      float flick = 0.55 + 0.45 * sin(uTime * (2.0 + h * 3.0) + h * 40.0);
      float s = smoothstep(0.13, 0.0, dist) * flick * (1.0 - fi * 0.22);
      col += uColors[i] * s;
      a += s;
    }
  }
  float fade = 0.25 + 0.75 * smoothstep(1.0, 0.0, gl_FragCoord.y / uResolution.y);
  a = clamp(a * fade, 0.0, 1.0);
  fragColor = vec4(min(col * fade, vec3(a)), a);
}
`;

export const OVERLAY_SHADERS = {
  nebula: { frag: NEBULA, resolution: 0.5 },
  waves: { frag: WAVES, resolution: 0.5 },
  grid: { frag: GRID, resolution: 1 },
  embers: { frag: EMBERS, resolution: 0.75 },
} as const;

export type OverlayShaderId = keyof typeof OVERLAY_SHADERS;
