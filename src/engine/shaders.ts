export const QUAD_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uText;
uniform vec2 uRes;
uniform float uTime, uAmount, uBgAlpha, uGlow, uGlowWidth, uGlowSpeed, uGlowBlur, uBalance;
uniform int uMode;
uniform vec3 uBg, uGlowA, uGlowB;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}

vec4 sampleText(vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) return vec4(0);
  return texture(uText, uv);
}

void main() {
  vec2 uv = vUv;
  vec2 c = uv - 0.5;
  if (uMode == 1) {
    uv.x += sin(uv.y * 9.0 + uTime * 1.7) * 0.018 * uAmount;
    uv.y += sin(uv.x * 7.0 - uTime * 1.3) * 0.026 * uAmount;
  } else if (uMode == 2) {
    float r2 = dot(c * vec2(uRes.x / uRes.y, 1.0), c * vec2(uRes.x / uRes.y, 1.0));
    float k = 0.55 * uAmount;
    uv = 0.5 + c * (1.0 + k * r2) / (1.0 + k * 0.3);
  } else if (uMode == 4) {
    float r = length(c);
    uv += normalize(c + 1e-5) * sin(r * 42.0 - uTime * 5.0) * 0.006 * uAmount;
  }
  vec4 txt = sampleText(uv);
  if (uMode == 3) {
    vec2 d = c * 0.028 * uAmount;
    vec4 a = sampleText(uv - d), b = sampleText(uv + d);
    txt = vec4(a.r, txt.g, b.b, max(txt.a, max(a.a, b.a)));
  }

  vec4 base = vec4(uBg * uBgAlpha, uBgAlpha);
  if (uGlow > 0.0 && uGlowWidth > 0.0) {
    vec2 px = vUv * uRes;
    float edge = min(min(px.x, uRes.x - px.x), min(px.y, uRes.y - px.y));
    float t = uTime * uGlowSpeed * 0.06;
    vec2 q = vUv * vec2(uRes.x / uRes.y, 1.0) * 2.4;
    float n = noise(q + vec2(t, -t * 0.7)) * 0.65 + noise(q * 2.3 - vec2(t * 1.3, t)) * 0.35;
    float reach = uGlowWidth * (0.45 + n * 1.1);
    float soft = mix(0.04, 1.0, uGlowBlur);
    float g = 1.0 - smoothstep(reach * (1.0 - soft), reach * (1.0 + soft * 0.4), edge);
    float m = smoothstep(0.25, 0.75, noise(q * 0.8 + vec2(-t, t * 0.5)) + uBalance - 0.5);
    float grain = 1.0 + (hash(px + fract(uTime)) - 0.5) * 0.16;
    float a = clamp(g * g * uGlow * 0.72 * grain, 0.0, 1.0);
    base = vec4(mix(uGlowA, uGlowB, m) * a, a) + base * (1.0 - a);
  }
  outColor = txt + base * (1.0 - txt.a);
}`;

export const PART_VS = `#version 300 es
uniform float uTime, uSpeed, uWidth, uScale, uAlpha;
uniform vec3 uA, uB;
out vec4 vColor;
float hash(float n) { return fract(sin(n * 91.345) * 47453.23); }
void main() {
  float id = float(gl_VertexID);
  float side = mod(id, 4.0);
  float along = fract(hash(id) + uTime * uSpeed * 0.004 * (0.4 + hash(id + 1.0)));
  float depth = hash(id + 2.0) * hash(id + 3.0) * uWidth * 1.2 + sin(uTime + id) * 0.008;
  float a = along * 2.0 - 1.0;
  vec2 p = side < 1.0 ? vec2(a, -1.0 + depth) : side < 2.0 ? vec2(1.0 - depth, a)
         : side < 3.0 ? vec2(-a, 1.0 - depth) : vec2(-1.0 + depth, -a);
  gl_Position = vec4(p, 0.0, 1.0);
  gl_PointSize = (2.0 + hash(id + 4.0) * 3.5) * uScale;
  float alpha = uAlpha * (0.3 + 0.7 * abs(sin(uTime * (0.5 + hash(id + 5.0)) + id)));
  vec3 col = mix(mix(uA, uB, hash(id + 6.0)), vec3(1.0), 0.35);
  vColor = vec4(col * alpha, alpha);
}`;

export const PART_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  outColor = vColor * (1.0 - smoothstep(0.2, 0.5, d));
}`;
