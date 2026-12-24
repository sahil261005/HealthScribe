// all the glsl for the heart scene
import { PAPER, SHAPE, SHAPE_COUNT, TEXTURE_WIDTH } from './constants';
import { LINES } from './paper';
import { CAPSULE, NORMAL, READINGS, heightOf } from './readings';

const f = n => n.toFixed(4);

// shape motion shared by the strokes and by the solid bodies underneath them
const COMMON = /* glsl */ `
uniform float uTime;
uniform vec3 uBeat;      // x ventricles squeeze, y atria squeeze, z aorta swells
uniform vec2 uPointer;
uniform float uScan;     // 0..1 position of the light bar down the page
uniform float uVisit;    // number of the visit someone looks at
uniform vec2 uLines[${LINES.length}];  // per line of writing: how much of it is read, and where that started

// 0 = still handwriting, 1 = printed. spreads to both sides from where the pointer came in
float readAt(vec2 line, float x) { return smoothstep(0.0, 0.9, line.x * 2.4 - abs(x - line.y)); }

const vec3 KEY = normalize(vec3(-0.55, 0.75, 0.8));

vec3 rotateAxis(vec3 p, vec3 k, float a) {
  float c = cos(a), s = sin(a);
  return p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c);
}

// systole: the ventricles wring and shorten towards the base, the vessels take up the blood
vec3 beat(vec3 p) {
  vec3 B = vec3(0.05, 0.3, 0.0);
  vec3 ax = normalize(vec3(0.6, -1.25, 0.12));
  float h = dot(p - B, ax);
  vec3 c = B + ax * h;
  vec3 r = p - c;
  float v = smoothstep(-0.15, 0.45, h);
  r *= 1.0 - 0.115 * uBeat.x * v;
  r = rotateAxis(r, ax, 0.17 * uBeat.x * v * h);
  c -= ax * h * 0.075 * uBeat.x * v;
  vec3 q = c + r;
  vec3 ra = p - vec3(-0.66, 0.36, -0.04);
  q -= ra * 0.1 * uBeat.y * exp(-dot(ra, ra) * 5.0);
  vec3 la = p - vec3(0.4, 0.58, -0.3);
  q -= la * 0.08 * uBeat.y * exp(-dot(la, la) * 5.0);
  vec3 ao = p - vec3(-0.13, 0.95, 0.08);
  q += vec3(ao.x, 0.0, ao.z) * 0.1 * uBeat.z * exp(-dot(ao, ao) * 4.0);
  return q;
}

// a loose sheet: one lifted corner, one lazy roll, a breath of air and the pointer pressing on it
float sheet(vec2 p) {
  float roll = 0.16 * sin(p.y * 1.5 + 0.7) + 0.05 * sin(p.x * 2.1 + p.y * 1.2 + uTime * 0.7);
  vec2 k = p - vec2(${f(PAPER.w / 2)}, ${f(-PAPER.h / 2)});
  float corner = max(0.0, 1.0 - length(k * vec2(1.0, 0.85)) / 1.15);
  vec2 k2 = p - vec2(${f(-PAPER.w / 2)}, ${f(PAPER.h / 2)});
  float corner2 = max(0.0, 1.0 - length(k2) / 0.9);
  float press = 0.1 * exp(-dot(p - uPointer * 1.1, p - uPointer * 1.1) * 2.5);
  // folded once to fit a pocket
  float fold = 0.085 * abs(p.y + 0.06);
  return roll + fold + corner * corner * 0.62 + corner2 * corner2 * 0.22 - press;
}
vec3 bend(vec3 p) { return vec3(p.xy, p.z + sheet(p.xy)); }
vec3 bendNormal(vec2 p) {
  float e = 0.01;
  float h = sheet(p);
  return normalize(vec3(h - sheet(p + vec2(e, 0.0)), h - sheet(p + vec2(0.0, e)), e));
}

// one capsule for every visit. the chosen one steps forward
float visitOf(float x) { return clamp(floor(x / ${f(CAPSULE.gap)} + ${f(READINGS.length / 2)}), 0.0, ${f(READINGS.length - 1)}); }
float chosenAt(float x) { return 1.0 - smoothstep(0.0, 1.0, abs(visitOf(x) - uVisit)); }
vec3 visit(vec3 p) {
  if (p.z < -0.3) return p; // the lines behind them
  float k = chosenAt(p.x);
  float c = (visitOf(p.x) - ${f((READINGS.length - 1) / 2)}) * ${f(CAPSULE.gap)};
  return vec3(c + (p.x - c) * (1.0 + 0.2 * k), p.y, p.z * (1.0 + 0.2 * k) + 0.32 * k);
}
`;

export const inkVertex = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uTex;
uniform int uRows;
uniform float uCount;
uniform int uFrom;       // shape ids either side of the current scroll position
uniform int uTo;
uniform float uMix;
uniform mat4 uM[${SHAPE_COUNT}];
uniform vec2 uRes;       // drawing buffer size in pixels
uniform float uUnit;     // stroke width unit, world space
uniform float uMinPx;
uniform vec2 uMouse;      // raw pointer, -1..1
uniform float uStir;     // how fast it is moving, 0..1
uniform vec3 uCol[6];
uniform vec3 uPage[6];   // same colours, as they look on white paper
varying vec4 vCol;
varying vec2 vEdge;      // across-stroke position and half width, both in pixels
${COMMON}

vec4 cell(int st, int k) {
  return texelFetch(uTex, ivec2(gl_InstanceID % ${TEXTURE_WIDTH}, gl_InstanceID / ${TEXTURE_WIDTH} + uRows * (st * 3 + k)), 0);
}
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }

vec3 place(int st, vec3 p) {
  if (st == 0 || st == ${SHAPE.PRINT}) p = bend(p);
  else if (st == 1) p = beat(p);
  else if (st == 2) p = visit(p);
  return (uM[st] * vec4(p, 1.0)).xyz;
}

// width multiplier and colour of a stroke once it has settled in shape st
void look(int st, vec4 A, vec4 B, vec4 N, vec3 mid, out float w, out vec4 col) {
  int id = int(B.w + 0.5);
  col = vec4(st == 0 ? uPage[id] : uCol[id], A.w < 0.0 ? 0.0 : 1.0);
  if (N.w > 0.0) { w = N.w; }
  if (st == 1) {
    vec3 n = normalize(mat3(uM[st]) * N.xyz);
    vec3 view = normalize(cameraPosition - mid);
    float facing = dot(n, view);
    float lum = clamp(dot(n, KEY) * 0.6 + 0.4, 0.0, 1.0) * mix(0.35, 1.0, A.w);
    if (N.w <= 0.0) w = mix(1.9, 0.0, smoothstep(0.12, 0.93, lum));
    col.a *= smoothstep(-0.05, 0.14, facing);
  }
  if (st == 2 && N.w <= 0.0) {
    vec3 n = normalize(mat3(uM[st]) * N.xyz);
    float facing = dot(n, normalize(cameraPosition - mid));
    float k = chosenAt(A.x);
    w = mix(1.7, 0.0, smoothstep(0.15, 0.95, dot(n, KEY) * 0.6 + 0.4)) * mix(0.75, 1.0, k);
    // the pressure goes up to the upper number and back to the lower one with every heartbeat
    float level = mix(0.05, 0.95, clamp(uBeat.x, 0.0, 1.0));
    w += 2.2 * k * exp(-pow((A.w - level) * 16.0, 2.0));
    col.rgb = mix(col.rgb, uCol[0], 0.35 * k);
    col.a *= smoothstep(-0.05, 0.14, facing) * mix(0.55, 1.0, k);
  }
}

void main() {
  float fi = float(gl_InstanceID);
  int s0 = uFrom;
  int s1 = uTo;
  float rank = fi / uCount;
  float r1 = hash(fi), r2 = hash(fi + 7.3), r3 = hash(fi + 19.1);

  vec4 A0 = cell(s0, 0), B0 = cell(s0, 1), N0 = cell(s0, 2);
  // off the page a stroke waits for the light bar, everywhere else shapes peel from the top
  float start = s0 == 0
    ? (0.5 - A0.y / ${f(PAPER.h)} + 0.1) * 0.624 + r1 * 0.05
    : rank * 0.56 + r1 * 0.1;
  float e = clamp((uMix - start) / 0.3, 0.0, 1.0);
  e = e * e * (3.0 - 2.0 * e);

  vec3 a = place(s0, A0.xyz), b = place(s0, B0.xyz);
  float w; vec4 col;
  look(s0, A0, B0, N0, (a + b) * 0.5, w, col);

  // handwriting that is being read: the ink lifts off the paper and comes down as printed letters
  int line = s0 == 0 ? int(floor(N0.x + 0.5)) : -1;
  if (line >= 0 && uLines[line].x > 0.0) {
    float k = clamp(readAt(uLines[line], A0.x) * 1.25 - r1 * 0.25, 0.0, 1.0);
    vec4 A2 = cell(${SHAPE.PRINT}, 0), B2 = cell(${SHAPE.PRINT}, 1), N2 = cell(${SHAPE.PRINT}, 2);
    float up = sin(k * 3.14159);
    vec3 air = vec3((r2 - 0.5) * 0.16, (r1 - 0.5) * 0.12, 0.06 + 0.24 * r3) * up;
    vec3 a2 = place(${SHAPE.PRINT}, A2.xyz), b2 = place(${SHAPE.PRINT}, B2.xyz);
    vec3 half0 = (b - a) * 0.5, half2 = (b2 - a2) * 0.5;
    if (dot(half0, half2) < 0.0) half2 = -half2;
    vec3 middle = mix((a + b) * 0.5, (a2 + b2) * 0.5, k) + mat3(uM[0]) * air;
    vec3 along = mix(half0, half2, k);
    a = middle - along; b = middle + along;
    w = mix(w, N2.w, k) * (1.0 + up * 0.35);
    col.rgb = mix(mix(col.rgb, uCol[4], up), uPage[0], smoothstep(0.6, 1.0, k));
    // at the end the sharp text in the paper takes over
    col.a = mix(col.a, A2.w < 0.0 ? 0.0 : 1.0, k) * (1.0 - smoothstep(0.9, 1.0, k));
  }

  if (e > 0.0 && s1 != s0) {
    vec4 A1 = cell(s1, 0), B1 = cell(s1, 1), N1 = cell(s1, 2);
    vec3 a1 = place(s1, A1.xyz), b1 = place(s1, B1.xyz);
    float w1; vec4 c1;
    look(s1, A1, B1, N1, (a1 + b1) * 0.5, w1, c1);
    vec3 m0 = (a + b) * 0.5, m1 = (a1 + b1) * 0.5;
    float arc = sin(e * 3.14159);
    vec3 m = mix(m0, m1, e);
    // each stroke leaves the page towards the viewer and rides a shared current
    vec3 flow = vec3(
      sin(m.y * 2.3 + r1 * 1.4 + uTime * 0.5),
      cos(m.x * 2.1 + r2 * 1.4),
      0.7 + 0.7 * sin(m.x * 1.7 + m.y * 1.9 + r3)) * (0.16 + 0.36 * r2);
    m += flow * arc;
    vec3 h0 = (b - a) * 0.5, h1 = (b1 - a1) * 0.5;
    if (dot(h0, h1) < 0.0) h1 = -h1;
    vec3 along = normalize(m1 - m0 + flow * cos(e * 3.14159) * 3.0 + 1e-4) * (0.014 + 0.03 * r3);
    vec3 h = mix(mix(h0, h1, e), along, arc * 0.92);
    a = m - h; b = m + h;
    w = mix(w, w1, e);
    w = mix(w, 0.75 + r2 * 0.6, arc * 0.8);
    // a stroke hidden on the far side still has to be seen while it travels
    col.a = max(mix(col.a, c1.a, e), arc * 0.75);
    // blue in the air, then dark, then the final colour. blue straight into red would go purple
    if (s0 == 0) {
      vec3 air = mix(col.rgb, uCol[4], smoothstep(0.0, 0.1, e));
      air = mix(air, uCol[0], smoothstep(0.55, 0.75, e));
      col.rgb = mix(air, c1.rgb, smoothstep(0.78, 0.96, e));
    }
    else col.rgb = mix(col.rgb, c1.rgb, smoothstep(0.1, 0.7, e));
  }

  // the pointer combs through the strokes like a magnet through iron filings
  vec4 mc = projectionMatrix * viewMatrix * vec4((a + b) * 0.5, 1.0);
  vec2 dd = (mc.xy / mc.w - uMouse) * vec2(uRes.x / uRes.y, 1.0);
  float g = exp(-dot(dd, dd) * 34.0) * uStir;
  vec3 push = vec3(normalize(dd + 1e-4) * 0.13 * (0.25 + r1), 0.16 * r2) * g;
  a += push;
  b += push + (vec3(r1, r2, r3) - 0.5) * 0.05 * g;

  vec4 ca = projectionMatrix * viewMatrix * vec4(a, 1.0);
  vec4 cb = projectionMatrix * viewMatrix * vec4(b, 1.0);
  vec2 sa = ca.xy / ca.w * uRes * 0.5, sb = cb.xy / cb.w * uRes * 0.5;
  vec2 d = sb - sa;
  float L = length(d);
  d = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  vec4 c = position.x < 0.0 ? ca : cb;
  float px = w * uUnit * projectionMatrix[1][1] * uRes.y * 0.5 / c.w;
  // below about a pixel, fade instead of shrinking, otherwise thin strokes sparkle
  float shown = max(px, uMinPx);
  col.a *= clamp(px / uMinPx, 0.0, 1.0);
  float halfW = shown * 0.5;
  float pad = halfW + 1.0;
  vec2 off = vec2(-d.y, d.x) * position.y * pad + d * position.x * min(halfW, 1.5);
  c.xy += off / (uRes * 0.5) * c.w;
  gl_Position = c;
  vEdge = vec2(position.y * pad, halfW);
  vCol = col;
}
`;

export const inkFragment = /* glsl */ `
precision highp float;
varying vec4 vCol;
varying vec2 vEdge;
void main() {
  float a = vCol.a * clamp(vEdge.y + 0.5 - abs(vEdge.x), 0.0, 1.0);
  if (a < 0.01) discard;
  gl_FragColor = vec4(vCol.rgb, a);
  #include <colorspace_fragment>
}
`;

const STUDIO = /* glsl */ `
// a photo studio described as rectangles in direction space: no environment map to download
float box(vec3 r, vec3 c, vec2 size, float soft) {
  vec3 z = normalize(c);
  vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), z));
  vec3 y = cross(z, x);
  float d = dot(r, z);
  if (d <= 0.0) return 0.0;
  vec2 q = abs(vec2(dot(r, x), dot(r, y)) / d) - size;
  return smoothstep(soft, -soft, max(q.x, q.y));
}
float studio(vec3 r) {
  return box(r, vec3(-0.9, 0.9, 0.9), vec2(0.34, 0.5), 0.1) * 1.0
    + box(r, vec3(1.3, 0.2, 0.35), vec2(0.12, 0.9), 0.08) * 0.55
    + box(r, vec3(0.1, 1.2, -0.1), vec2(0.9, 0.2), 0.15) * 0.4;
}
`;

// ---------- the glazed body under the engraving ----------
export const bodyVertex = /* glsl */ `
attribute vec4 info;
uniform float uSpan;     // half height, for the top-down reveal
uniform float uShow;     // 0..1 appears top-down
uniform float uHide;     // 0..1 leaves top-down
varying vec3 vN;
varying vec3 vW;
varying vec4 vInfo;
varying float vShow;
${COMMON}
void main() {
  float y = (position.y / uSpan) * 0.5 + 0.5;           // 1 top, 0 bottom
  float inn = smoothstep((1.0 - y) * 0.6, (1.0 - y) * 0.6 + 0.4, uShow);
  float outt = 1.0 - smoothstep((1.0 - y) * 0.6, (1.0 - y) * 0.6 + 0.4, uHide);
  vShow = min(inn, outt);
  vec3 p = position - normal * (0.008 + 0.05 * (1.0 - vShow));
  vec3 n = normal;
  p = beat(p);
  n = rotateAxis(n, normalize(vec3(0.6, -1.25, 0.12)), 0.1 * uBeat.x);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * n);
  vInfo = info;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const bodyFragment = /* glsl */ `
precision highp float;
varying vec3 vN;
varying vec3 vW;
varying vec4 vInfo;
varying float vShow;
uniform vec3 uBase;
uniform vec3 uShade;
uniform vec3 uArtery;
uniform vec3 uVein;
uniform vec3 uRim;
uniform vec3 uCoronary;
uniform float uGloss;
uniform float uTint;
uniform vec3 uBeat;

${STUDIO}
float grain(vec3 p) { return fract(sin(dot(floor(p * 170.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

void main() {
  // dissolve instead of fading: a see-through surface would still write depth and punch holes in the ink
  if (vShow < 0.995 && vShow < grain(vW) * 0.98 + 0.01) discard;
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  if (dot(n, v) < 0.0) n = -n;
  vec3 r = reflect(-v, n);
  float key = dot(n, normalize(vec3(-0.55, 0.75, 0.8))) * 0.5 + 0.5;
  float ao = vInfo.x;
  float light = pow(key, 1.5) * mix(0.3, 1.0, ao);
  vec3 base = uBase;
  base = mix(base, uArtery, clamp(vInfo.y, 0.0, 1.0) * uTint);
  base = mix(base, uVein, vInfo.z * uTint);
  base = mix(base, uCoronary, step(1.2, vInfo.y));
  vec3 col = mix(uShade * mix(vec3(1.0), base, 0.6), base, smoothstep(0.05, 0.85, light));
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += (0.05 + 0.6 * fres) * uRim * ao;
  col += studio(r) * uGloss * (0.35 + fres) * ao;
  col = mix(col, base * uShade * 0.45, vInfo.w * 0.92);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

// ---------- the paper itself ----------
export const paperVertex = /* glsl */ `
varying vec2 vP;
varying vec3 vN;
varying vec3 vW;
${COMMON}
void main() {
  vP = position.xy;
  vec3 p = bend(position);
  p.z -= 0.004;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * bendNormal(position.xy));
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const paperFragment = /* glsl */ `
precision highp float;
varying vec2 vP;
varying vec3 vN;
varying vec3 vW;
uniform float uScan;
uniform vec3 uPaper;
uniform vec3 uPaperShade;
uniform vec3 uAccent;
uniform vec3 uInk;
uniform vec3 uMarker;
uniform sampler2D uPrint;  // see drawPrint in paper.js
uniform vec2 uLines[${LINES.length}];
uniform vec4 uBoxes[${LINES.length}]; // left, right, middle and half height of every line
float readAt(vec2 line, float x) { return smoothstep(0.0, 0.9, line.x * 2.4 - abs(x - line.y)); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  bool back = dot(n, v) < 0.0;
  if (back) n = -n;
  float key = dot(n, normalize(vec3(-0.55, 0.75, 0.8))) * 0.5 + 0.5;
  // light leaks through thin paper, so shadows never go fully dark
  float light = smoothstep(0.42, 0.97, key);
  float fibre = noise(vP * vec2(130.0, 26.0)) * 0.5 + noise(vP * 300.0) * 0.5;
  vec3 col = mix(uPaperShade, uPaper, light);
  col *= 0.975 + 0.03 * fibre;
  if (back) col *= 0.93;
  else {
    vec3 print = texture2D(uPrint, vP / vec2(${f(PAPER.w)}, ${f(PAPER.h)}) + 0.5).rgb;
    float seen = 0.0;
    for (int i = 0; i < ${LINES.length}; i++) {
      vec4 b = uBoxes[i];
      if (vP.x > b.x && vP.x < b.y && abs(vP.y - b.z) < b.w) seen = max(seen, readAt(uLines[i], vP.x));
    }
    col = mix(col, uMarker * (0.82 + 0.18 * light), print.b * smoothstep(0.15, 0.6, seen) * 0.94);
    col = mix(col, uInk, max(print.r, print.g * smoothstep(0.86, 1.0, seen)) * 0.95);
  }
  // where the bar has passed, the sheet dissolves behind it
  float y = 0.5 - vP.y / ${f(PAPER.h)};
  float bar = uScan * 1.25 - 0.1;
  float d = y - bar;
  float on = step(0.001, uScan) * step(uScan, 0.999);
  float core = smoothstep(0.006, 0.0, abs(d)) * on;
  float glow = exp(-abs(d) * 22.0) * on;
  col = mix(col, uAccent, glow * 0.45);
  col = mix(col, mix(uAccent, vec3(1.0), 0.72), core);
  float trail = smoothstep(0.0, -0.3, d);
  float grain = noise(vP * 210.0) * 0.6 + noise(vP * 90.0) * 0.4;
  float a = 1.0 - smoothstep(grain * 0.75, grain * 0.75 + 0.22, trail) * step(0.001, uScan);
  if (a < 0.01) discard;
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}
`;

export const shadowFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  vec2 q = (vUv - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.0, length(q));
  gl_FragColor = vec4(uColor, a * a * uAlpha);
  #include <colorspace_fragment>
}
`;
export const uvVertex = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

// ---------- the capsules, one for every visit ----------
export const capsuleVertex = /* glsl */ `
uniform float uShow;
uniform float uHide;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying float vChosen;
varying float vShow;
${COMMON}
void main() {
  float late = (1.0 - position.y / ${f(heightOf(160))}) * 0.6;
  vShow = min(smoothstep(late, late + 0.4, uShow), 1.0 - smoothstep(late, late + 0.4, uHide));
  vChosen = chosenAt(position.x);
  vY = position.y;
  vec4 w = modelMatrix * vec4(visit(position - normal * (0.006 + 0.04 * (1.0 - vShow))), 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const capsuleFragment = /* glsl */ `
precision highp float;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying float vChosen;
varying float vShow;
uniform vec3 uHigh;
uniform vec3 uNormal;
${STUDIO}
float grain(vec3 p) { return fract(sin(dot(floor(p * 170.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  if (vShow < 0.995 && vShow < grain(vW) * 0.98 + 0.01) discard;
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  float light = pow(dot(n, normalize(vec3(-0.55, 0.75, 0.8))) * 0.5 + 0.5, 1.4);
  // red is what's above normal
  vec3 color = mix(uNormal, uHigh, smoothstep(-0.003, 0.003, vY - ${f(heightOf(NORMAL.high))}));
  vec3 base = mix(mix(vec3(0.97), color, 0.3), color, vChosen);
  vec3 col = base * mix(vec3(0.5, 0.55, 0.62), vec3(1.0), smoothstep(0.05, 0.8, light));
  float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  col += studio(reflect(-v, n)) * (0.3 + 0.5 * fres) + 0.25 * fres;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;
// the normal range behind them
export const bandFragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uColor;
uniform float uAlpha;
void main() {
  gl_FragColor = vec4(uColor, uAlpha * smoothstep(0.0, 0.04, vUv.x) * smoothstep(1.0, 0.96, vUv.x));
  #include <colorspace_fragment>
}
`;

// the scanner's light bar: rides the sheet and spills past both edges
export const beamVertex = /* glsl */ `
varying vec2 vQ;
${COMMON}
void main() {
  vQ = position.xy;
  float y = (0.5 - (uScan * 1.25 - 0.1)) * ${f(PAPER.h)};
  vec2 p = vec2(position.x * ${f(PAPER.w * 0.64)}, y + position.y * 0.16);
  vec4 w = modelMatrix * vec4(p, sheet(vec2(p.x, y)) + 0.03, 1.0);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const beamFragment = /* glsl */ `
precision highp float;
varying vec2 vQ;
uniform vec3 uAccent;
uniform float uAlpha;
void main() {
  float ends = smoothstep(1.0, 0.72, abs(vQ.x));
  float halo = exp(-vQ.y * vQ.y * 14.0) * 0.3 * smoothstep(1.0, 0.6, abs(vQ.y));
  float core = smoothstep(0.075, 0.02, abs(vQ.y));
  float a = (halo + core) * ends * uAlpha;
  gl_FragColor = vec4(mix(uAccent, vec3(1.0), core * 0.35), a);
  #include <colorspace_fragment>
}
`;
