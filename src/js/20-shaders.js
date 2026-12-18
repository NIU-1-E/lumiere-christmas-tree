/* ==========================================================================
   GLSL ES 3.00 — raw WebGL2, zero dependencies
   ========================================================================== */

const GLSL_FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID & 1) << 2) - 1.0, float((gl_VertexID & 2) << 1) - 1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

const GLSL_SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;

uniform vec2 uRes;
uniform vec2 uParallax;
uniform float uHaloX;
uniform float uTime;
uniform float uAuroraAmt;
uniform vec3 uSkyTop;
uniform vec3 uSkyMid;
uniform vec3 uFog;
uniform vec3 uCloud;
uniform vec3 uAuroraA;
uniform vec3 uAuroraB;
uniform vec3 uAccent;
uniform vec3 uJade;
uniform vec3 uCool;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = r * p * 2.03 + vec2(11.7, 3.1);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes.xy) / uRes.y;
  vec2 q = p + uParallax * vec2(0.028, 0.014);

  // Deep midnight gradient
  float horizon = smoothstep(-0.52, 0.62, q.y);
  vec3 col = mix(uFog, uSkyTop, pow(horizon, 0.72));
  col = mix(col, uSkyMid, exp(-abs(q.y + 0.08) * 4.0) * 0.27);

  // A far, quiet halo behind the tree
  vec2 hp = vec2((q.x - uHaloX) * 0.90, q.y + 0.02);
  float halo = exp(-dot(hp, hp) * 2.5);
  col += mix(uJade, uAccent, 0.35) * halo * 0.022;

  // Low-frequency atmosphere
  float cloud = fbm(q * vec2(1.15, 1.65) + vec2(uTime * 0.006, 0.0) + vec2(2.1, 0.6));
  float cloud2 = fbm(q * 2.4 - vec2(uTime * 0.009, 0.0) + 3.4);
  col += mix(uCloud, uSkyMid, 0.38) * smoothstep(0.35, 0.86, cloud) * 0.045;
  col += uCool * smoothstep(0.48, 0.9, cloud2) * 0.010;

  // Aurora: two low, slow curtains kept behind the tree and out of the type.
  vec3 aurCol = vec3(0.0);
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    float x = q.x * 1.35 + fi * 0.47 + uParallax.x * 0.04;
    float slope = 0.30 + 0.11 * fi + 0.15 * sin(x * 1.5 + fi * 1.8 + uTime * 0.025) + 0.065 * sin(x * 3.6 - uTime * 0.037 + fi);
    float n = fbm(vec2(x * 1.7 + fi * 7.3, uTime * 0.012 + fi * 3.1));
    float band = q.y - (slope + (n - 0.5) * 0.40);
    float curtain = exp(-band * band * 36.0);
    float rays = noise(vec2(x * 42.0 + n * 3.0, uTime * 0.025 + fi * 9.1));
    float ray2 = noise(vec2(x * 13.0 - uTime * 0.013, 2.0));
    curtain *= 0.30 + 0.50 * rays + 0.26 * ray2;
    curtain *= smoothstep(0.04, 0.42, band + 0.05) * (1.0 - smoothstep(0.18, 0.58, band + 0.05));
    curtain *= smoothstep(-1.15, -0.35, q.x) * (1.0 - smoothstep(0.32, 1.15, q.x));
    curtain *= 1.0 - 0.58 * smoothstep(0.02, 0.70, q.x);
    vec3 cc = mix(uAuroraA, uAuroraB, smoothstep(-0.3, 0.8, q.x + fi * 0.25));
    cc = mix(cc, uCool, 0.22 * fi);
    aurCol += cc * curtain * (fi == 0.0 ? 1.0 : 0.62);
  }
  col += aurCol * uAuroraAmt * 0.34;

  // Three layers of pin-sharp procedural stars
  vec3 starCol = vec3(0.0);
  float starFade = smoothstep(-0.34, 0.12, q.y);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float scale = 20.0 + fi * 11.0;
    vec2 g = vec2(q.x * scale * 1.05, q.y * scale) + vec2(fi * 7.3, fi * 3.7) + uParallax * (0.25 + fi * 0.22);
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float h = hash21(id + fi * 19.7);
    if (h > 0.72) {
      vec2 off = (vec2(hash21(id + 1.3), hash21(id + 8.4)) - 0.5) * 0.66;
      float d = length(f - off);
      float rare = pow(h, 13.0);
      float rad = mix(0.030, 0.115, rare) + 0.009 * fi;
      float s = exp(-d * d / (rad * rad)) * smoothstep(rad * 1.7, rad * 0.25, d);
      float tw = 0.58 + 0.42 * sin(uTime * (0.5 + h * 2.2) + h * 73.0);
      vec3 sc = mix(vec3(0.60, 0.76, 1.0), vec3(1.0, 0.82, 0.58), hash21(id + 5.9));
      starCol += sc * s * tw * (0.75 + 0.85 * rare) * (1.0 - fi * 0.22);
    }
  }
  col += starCol * starFade * 1.55;

  // Four hand-placed hero stars, away from the typography
  vec2 hs[4] = vec2[4](vec2(-0.57, -0.17), vec2(-0.30, 0.35), vec2(-0.04, -0.30), vec2(0.08, 0.40));
  for (int i = 0; i < 4; i++) {
    vec2 d = q - hs[i] - uParallax * vec2(0.016, 0.008);
    float r = length(d);
    float h = hash21(vec2(float(i) + 2.3, 8.6));
    float tw = 0.70 + 0.30 * sin(uTime * (0.6 + h) + float(i) * 2.1);
    float core = exp(-r * r * 17000.0);
    float cross = exp(-abs(d.x) * 165.0 - abs(d.y) * 22.0) * 0.31 + exp(-abs(d.y) * 165.0 - abs(d.x) * 22.0) * 0.24;
    starCol += vec3(0.86, 0.93, 1.0) * (core * 2.2 + cross * 0.78) * tw * 0.66 * starFade;
  }
  col += starCol;

  // Melt into the valley mist at the horizon
  col = mix(col, uFog, smoothstep(0.08, -0.42, q.y) * 0.55);
  outColor = vec4(max(col, 0.0), 1.0);
}`;

/* --------------------------------------------------------------------------
   Spark point cloud (foliage, light ribbons, snow, forest, FX, ground dust)
   aParams = [sizeCssPx, seed, twinkleAmplitude, twinkleSpeed]
   -------------------------------------------------------------------------- */

const GLSL_SPARK_VS = `#version 300 es
precision highp float;

layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec4 aParams;

uniform mat4 uView;
uniform mat4 uProj;
uniform float uTime;
uniform float uDpr;
uniform float uRefDist;
uniform float uSizeScale;
uniform float uAssembly;
uniform float uMirror;
uniform float uBatch;
uniform float uShape;
uniform float uMaxPoint;
uniform float uPulseAge;
uniform float uPulseStrength;
uniform float uHoverStrength;
uniform float uHandOpen;
uniform vec3 uPulseOrigin;
uniform vec3 uHoverPoint;
uniform vec3 uAccent;
uniform vec3 uJade;
uniform vec3 uWarm;
uniform vec2 uSnowWind;

out vec3 vColor;
out float vAlpha;
out float vShape;

const float TAU = 6.28318530718;

float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}

mat2 rot(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  vec3 p = aPos;
  vec3 col = aColor;
  float alpha = 1.0;
  float seed = aParams.y;
  float phase = seed * TAU;
  float batch = floor(uBatch + 0.5);
  float tw = 1.0 + aParams.z * sin(uTime * aParams.w + phase * 5.3);

  if (batch > 3.5 && batch < 4.5) {
    // Snow: endlessly falling through a wrapping volume, with gusting side-drift.
    float speed = 0.34 + seed * 0.50;
    float fall = mod(aPos.y - uTime * speed + 640.0, 16.0);
    p.y = fall + 0.1;
    p.x += sin(uTime * (0.25 + seed * 0.4) + phase * 2.0) * (0.45 + seed * 0.85)
         + uSnowWind.x * (0.5 + seed) * 2.4;
    p.z += cos(uTime * (0.20 + seed * 0.3) + phase * 1.3) * (0.30 + seed * 0.50)
         + uSnowWind.y * (0.5 + seed) * 1.6;
    tw = 0.82 + 0.18 * sin(uTime * (0.6 + seed * 1.2) + phase * 5.0);
  } else if (batch > 4.5 && batch < 5.5) {
    // CPU firework & comet particles never sway
  } else if (batch > 5.5 && batch < 6.5) {
    // Slow candle motes drifting upward in a loose spiral through the boughs
    float rise = mod(aPos.y + uTime * (0.16 + seed * 0.20), 9.4);
    float radius = (0.68 + 0.52 * seed) * (0.85 + 0.33 * rise);
    float ang = phase * 3.1 + uTime * (0.05 + seed * 0.10) + rise * 0.22;
    p = vec3(cos(ang) * radius, 0.8 + rise + sin(uTime * 0.9 + phase * 5.0) * 0.20, sin(ang) * radius);
    tw = 0.62 + 0.38 * sin(uTime * (1.0 + seed * 2.0) + phase * 7.0);
  } else if (batch > 6.5 && batch < 7.5) {
    // Inner candle-glow sprites (kept still during the re-assembly swirl)
  } else if (batch > 2.5 && batch < 3.5) {
    // Ground crystals and the ring around the trunk
    p.y += 0.010 + 0.016 * sin(uTime * 0.8 + phase * 3.0);
  } else if (batch > 1.5 && batch < 2.5) {
    // The distant treeline breathes very slowly
    p.x += sin(uTime * 0.23 + p.z * 0.12 + phase * 0.3) * (0.025 + p.y * 0.006);
    p.z += cos(uTime * 0.19 + p.x * 0.09 + phase * 0.3) * 0.02;
  } else {
    // Foliage & light ribbons: a barely perceptible breeze
    float hgt = 0.25 + p.y * 0.075;
    p.x += sin(uTime * 0.52 + p.y * 0.70 + phase * 0.5) * 0.012 * hgt;
    p.z += cos(uTime * 0.43 + p.y * 0.55 + phase * 0.4) * 0.010 * hgt;
  }

  if (batch > 6.5 && batch < 7.5) {
    alpha *= smoothstep(0.50, 0.92, uAssembly);
    tw = 0.90 + 0.10 * sin(uTime * 0.7 + phase * 2.0);
  }

  // Re-assembly: a slow, curling inward spiral of starlight
  if (batch < 0.5 || (batch > 0.5 && batch < 1.5)) {
    float amt = clamp(uAssembly, 0.0, 1.0);
    if (amt < 0.9999) {
      float rem = 1.0 - amt;
      float e = rem * rem * (3.0 - 2.0 * rem);
      vec3 rnd = vec3(
        hash11(seed * 7.13 + 1.7),
        hash11(seed * 3.71 + 8.2),
        hash11(seed * 5.33 + 4.9)
      ) - 0.5;
      vec3 sc = normalize(rnd + vec3(0.0001)) * (8.0 + 9.0 * hash11(seed * 9.9 + 2.2));
      sc.x *= 1.15;
      sc.y = sc.y * 0.85 + 7.0;
      sc.z *= 0.80;
      sc.xz = rot(e * (1.4 + seed * 2.0)) * sc.xz;
      vec3 tp = p;
      tp.xz = rot(e * 1.1) * tp.xz;
      tp.y = min(tp.y + rem * 1.3, 11.0);
      p = mix(tp, sc, e);
      tw += e * 2.5 * (0.5 + 0.5 * sin(uTime * 5.0 + seed * 44.0));
      col = mix(col, mix(uAccent, vec3(1.0), 0.25) * 1.8, e * 0.62);
    }
  }

  // Camera hand gesture: a closed fist gathers the tree, an open palm releases it.
  float handRel = clamp(uHandOpen, 0.0, 1.0) * 2.0 - 1.0;
  if (batch < 1.5 || (batch > 5.5 && batch < 6.5)) {
    float rel = max(0.0, handRel);
    float gth = max(0.0, -handRel);
    p.xz *= 1.0 + rel * 0.30 - gth * 0.20;
    p.y = 4.7 + (p.y - 4.7) * (1.0 + rel * 0.12 - gth * 0.10);
    if (rel > 0.001) {
      vec3 rnd = vec3(
        hash11(seed * 13.7 + 2.1),
        hash11(seed * 7.9 + 4.3),
        hash11(seed * 3.1 + 8.7)
      ) - 0.5;
      vec2 outDir = normalize(p.xz + vec2(0.0001));
      p.xz += outDir * rel * (0.30 + 1.65 * seed);
      p += vec3(rnd.x, rnd.y * 0.7, rnd.z) * rel * 1.2;
      p.y += rel * (0.12 + 0.36 * seed);
      tw += rel * (0.35 + 1.1 * seed);
      col = mix(col, mix(uAccent, vec3(1.0), 0.32) * 1.25, rel * 0.26);
    }
    if (gth > 0.001) {
      p.y += gth * 0.16 * (1.0 - clamp(p.y / 11.0, 0.0, 1.0));
      tw += gth * 0.45;
      col = mix(col, uWarm * 1.3, gth * 0.22);
    }
  }

  // Mirrored tree in the frozen lake — cooler, dimmer, gently rippled
  if (uMirror > 0.5) {
    p.y = -p.y * 0.87;
    float rip = sin(p.y * 2.1 + uTime * 0.9 + p.x * 0.8) * 0.055
              + sin(p.z * 2.7 - uTime * 0.6) * 0.030;
    p.x += rip;
    p.z += rip * 0.55;
    float fade = exp(-abs(p.y) * 0.22);
    alpha *= 0.44 * fade;
    tw = 1.0 + (tw - 1.0) * 0.45;
    col *= mix(vec3(0.80, 0.92, 1.0), vec3(1.0), 0.45);
  }

  // A warm breath from the cursor: frost turns to ember-gold under the pointer
  if (uMirror < 0.5 && batch < 1.5 && uHoverStrength > 0.001) {
    vec3 hd = p - uHoverPoint;
    float heat = exp(-dot(hd, hd) / 1.35) * uHoverStrength;
    p += normalize(hd + vec3(0.0001)) * heat * 0.035;
    col = mix(col, uWarm * 1.25, heat * 0.58);
    tw += heat * 1.30;
  }

  // Clicking the tree sends a slow luminous ripple through every needle
  if (uMirror < 0.5 && uPulseStrength > 0.001 && batch < 1.5) {
    vec3 d = p - uPulseOrigin;
    float dist = length(d);
    float wave = uPulseAge * 5.6;
    float ring = exp(-pow((dist - wave) / 0.90, 2.0)) * exp(-uPulseAge * 1.1);
    ring *= step(0.01, uPulseAge) * step(uPulseAge, 3.0);
    p += normalize(d + vec3(0.0001)) * ring * 0.22 * uPulseStrength;
    col += mix(uAccent, uJade, 0.35) * ring * 1.9 * uPulseStrength;
    tw += ring * 1.5 * uPulseStrength;
  }

  vec4 mv = uView * vec4(p, 1.0);
  gl_Position = uProj * mv;
  float depth = max(0.1, -mv.z);
  float sz = aParams.x * uSizeScale * uDpr * (uRefDist / depth);
  gl_PointSize = clamp(sz, 1.0, min(260.0, uMaxPoint));

  vColor = col * tw;
  vAlpha = alpha;
  vShape = uShape;
}`;

const GLSL_SPARK_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
in float vShape;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  if (r > 1.0) discard;
  float a = 0.0;
  if (vShape < 0.5) {
    // Soft dust mote with a crisp hot centre
    float core = exp(-r * r * 11.0);
    float halo = pow(max(0.0, 1.0 - r), 2.4);
    a = core * 0.90 + halo * 0.24;
  } else if (vShape < 1.5) {
    // Four-point glint
    float ax = abs(c.x);
    float ay = abs(c.y);
    float cross = max(exp(-ax * 17.0 - ay * 2.6), exp(-ay * 17.0 - ax * 2.6));
    float core = exp(-r * r * 12.0);
    a = max(core * 0.95, cross * 0.80) * smoothstep(1.0, 0.62, r);
  } else {
    // Snow crystal / soft bokeh
    a = smoothstep(1.0, 0.25, r) * (0.55 + 0.45 * (1.0 - r));
  }
  a *= smoothstep(1.0, 0.93, r);
  outColor = vec4(vColor, clamp(a * vAlpha, 0.0, 1.0));
}`;

/* --------------------------------------------------------------------------
   Glass baubles — glossy spheres shaded entirely in the fragment shader
   -------------------------------------------------------------------------- */

const GLSL_ORNAMENT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aColor;
layout(location = 2) in vec4 aParams; // [sizeCssPx, seed, sway, sparkle]

uniform mat4 uView;
uniform mat4 uProj;
uniform float uTime;
uniform float uDpr;
uniform float uRefDist;
uniform float uSizeScale;
uniform float uAssembly;
uniform float uStarBoost;
uniform float uMaxPoint;
uniform float uHandOpen;

out vec3 vColor;
out float vAlpha;
out float vSeed;
out float vFlash;

const float TAU = 6.28318530718;

void main() {
  vec3 p = aPos;
  float seed = aParams.y;
  float ph = seed * TAU;
  vec3 radial = normalize(vec3(p.x, 0.0, p.z) + vec3(0.0001));
  vec3 tangent = vec3(-radial.z, 0.0, radial.x);
  float swing = sin(uTime * 0.72 + ph * 2.0) * 0.034 * aParams.z;
  p += tangent * swing + vec3(0.0, abs(swing) * 0.35, 0.0);
  p.y += 0.010 * sin(uTime * 0.9 + ph);

  // Follow the same gather / release scale as the foliage and garland.
  float handRel = clamp(uHandOpen, 0.0, 1.0) * 2.0 - 1.0;
  float rel = max(0.0, handRel);
  float gth = max(0.0, -handRel);
  p.xz *= 1.0 + rel * 0.30 - gth * 0.20;
  p.y = 4.7 + (p.y - 4.7) * (1.0 + rel * 0.12 - gth * 0.10);
  if (rel > 0.001) {
    vec2 outDir = normalize(p.xz + vec2(0.0001));
    float jitter = sin(seed * 37.0 + 1.3) * 0.5 + 0.5;
    p.xz += outDir * rel * (0.28 + 0.75 * jitter);
    p.y += rel * (0.10 + 0.35 * jitter);
  }

  vec4 mv = uView * vec4(p, 1.0);
  gl_Position = uProj * mv;
  float depth = max(0.1, -mv.z);
  float sz = aParams.x * uSizeScale * uDpr * (uRefDist / depth);
  gl_PointSize = clamp(sz, 2.0, min(200.0, uMaxPoint));

  float twinkle = 0.9 + 0.1 * sin(uTime * (1.3 + seed * 1.6) + ph * 7.0);
  float appear = smoothstep(0.58, 0.88, uAssembly);
  vColor = aColor * twinkle * (1.0 + 0.15 * aParams.w);
  vAlpha = appear;
  vSeed = seed;
  vFlash = uStarBoost;
}`;

const GLSL_ORNAMENT_FS = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
in float vSeed;
in float vFlash;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  c.y = -c.y;
  float r = length(c);
  if (r > 1.0) discard;
  float z = sqrt(max(0.0, 1.0 - r * r));
  vec3 n = vec3(c, z);

  vec3 key = normalize(vec3(-0.46, 0.56, 0.69));
  float diff = max(dot(n, key), 0.0);
  float spec = pow(max(dot(reflect(-key, n), vec3(0.0, 0.0, 1.0)), 0.0), 44.0);
  float spec2 = pow(max(dot(n, normalize(vec3(0.55, 0.24, 0.80))), 0.0), 88.0);
  float rim = pow(1.0 - z, 2.2);

  float band = 0.87 + 0.13 * cos((c.y * 4.2 + vSeed * 17.0) * 3.14159 + c.x * 1.7);
  vec3 col = vColor * (0.13 + 0.70 * diff);
  col += vColor * rim * 0.68;
  col += vec3(1.0, 0.92, 0.80) * (spec * 2.7 + spec2 * 0.38);
  col *= band;
  col *= 1.0 + vFlash * 0.45;

  float edge = smoothstep(1.0, 0.94, r);
  outColor = vec4(col, edge * vAlpha);
}`;

/* --------------------------------------------------------------------------
   The wishing star — an eight-rayed, breathing flame at the crown
   -------------------------------------------------------------------------- */

const GLSL_STAR_VS = `#version 300 es
precision highp float;
uniform mat4 uView;
uniform mat4 uProj;
uniform vec3 uStarPos;
uniform float uStarSize;
out vec2 vP;
void main() {
  vec2 q = vec2(
    (gl_VertexID == 1 || gl_VertexID == 3) ? 1.0 : -1.0,
    (gl_VertexID >= 2) ? 1.0 : -1.0
  );
  vec4 mv = uView * vec4(uStarPos, 1.0);
  mv.xy += q * uStarSize;
  vP = q;
  gl_Position = uProj * mv;
}`;

const GLSL_STAR_FS = `#version 300 es
precision highp float;
in vec2 vP;
out vec4 outColor;
uniform float uTime;
uniform float uEnergy;
uniform float uVisibility;
uniform vec3 uStarColor;
uniform vec3 uStarColor2;

mat2 rot(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  vec2 p = vP;
  float r = length(p);
  float a = sin(uTime * 0.19) * 0.16 + uTime * 0.028;
  p = rot(a) * p;

  float pulse = 0.90 + 0.10 * sin(uTime * 1.9) + 0.26 * uEnergy;

  // Primary long rays — an astroid superellipse reads as a fine needle star
  vec2 q = abs(p);
  float ast = pow(max(0.0, 1.0 - (sqrt(q.x + 0.00001) * 0.95 + sqrt(q.y + 0.00001) * 0.95)), 3.15);

  // Shorter diagonal rays
  vec2 dp = rot(0.785398) * p * 1.78;
  vec2 dq = abs(dp);
  float ast2 = pow(max(0.0, 1.0 - (sqrt(dq.x + 0.00001) * 1.18 + sqrt(dq.y + 0.00001) * 1.18)), 3.6);

  float core = exp(-r * r * 220.0) * 1.28;
  float halo = exp(-r * r * 34.0) * 0.085;
  float lensH = exp(-abs(p.y) * 170.0) * exp(-abs(p.x) * 4.2) * 0.34;
  float lensV = exp(-abs(p.x) * 210.0) * exp(-abs(p.y) * 6.5) * 0.17;
  float shear = exp(-abs(p.x + p.y * 0.18) * 68.0) * exp(-abs(p.x) * 3.2) * 0.10;

  float rays = ast * 0.95 + ast2 * 0.45 + lensH + lensV + shear;
  vec3 col = uStarColor * rays * 1.72;
  col += mix(uStarColor, uStarColor2, 0.80) * (core + halo + exp(-r * r * 46.0) * 0.024);
  col *= pulse * (0.95 + 0.05 * sin(uTime * 5.0 + p.x * 12.0));
  col += vec3(0.62, 0.82, 1.0) * ast2 * 0.055;

  float vis = smoothstep(0.0, 0.25, uVisibility);
  outColor = vec4(max(col, 0.0) * vis, 1.0);
}`;

/* --------------------------------------------------------------------------
   Frozen lake / snow-ground
   -------------------------------------------------------------------------- */

const GLSL_GROUND_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uView;
uniform mat4 uProj;
out vec3 vW;
void main() {
  vW = aPos;
  gl_Position = uProj * uView * vec4(aPos, 1.0);
}`;

const GLSL_GROUND_FS = `#version 300 es
precision highp float;
in vec3 vW;
out vec4 outColor;

uniform float uTime;
uniform float uMirrorOn;
uniform vec3 uFog;
uniform vec3 uGroundA;
uniform vec3 uGroundB;
uniform vec3 uJade;
uniform vec3 uAccent;
uniform vec3 uCool;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}

float fbm(vec2 p) {
  float a = 0.5;
  float s = 0.0;
  mat2 r = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    s += a * noise(p);
    p = r * p * 2.03 + vec2(11.7, 3.1);
    a *= 0.5;
  }
  return s;
}

void main() {
  vec2 p = vW.xz;
  float r = length(p);

  // Layered wind-blown snow and ice
  vec2 q = p * 0.43;
  float n1 = fbm(q + vec2(0.0, uTime * 0.008));
  float n2 = fbm(q * 2.8 + n1 * 1.4 + vec2(4.1, 1.7));
  float drift = smoothstep(0.34, 0.72, n1 * 0.72 + n2 * 0.28);

  vec3 col = mix(vec3(0.002, 0.008, 0.012), uGroundB * 0.25, drift);
  col = mix(col, uGroundA * 0.28, smoothstep(22.0, 3.0, r) * 0.42);

  // Pooled reflections of candle-gold and jade
  float core = exp(-r * r * 0.13);
  col += uJade * core * 0.046;
  col += uAccent * exp(-r * 0.52) * 0.017;
  col += uAccent * exp(-pow((p.x - 0.25) * 0.62, 2.0) - pow((p.y - 0.55) * 0.44, 2.0)) * 0.008;

  // Fine frost-veins in the lake
  vec2 vp = p * vec2(0.55, 1.15) + vec2(1.7, 3.2);
  float vn = abs(fbm(vp + fbm(vp * 1.7) * 0.7) * 2.0 - 1.0);
  float vein = smoothstep(0.055, 0.0, vn) * smoothstep(16.0, 4.0, r);
  col += mix(uCool, uJade, 0.5) * vein * 0.040;

  // Diamanté glints scattered on the snow
  vec2 gp = p * 7.2;
  vec2 gi = floor(gp);
  vec2 gf = fract(gp) - 0.5;
  float gh = hash21(gi);
  float glint = pow(gh, 18.0) * exp(-length(gf - (vec2(hash21(gi + 2.1), hash21(gi + 5.7)) - 0.5) * 0.55) * 22.0);
  glint *= 0.45 + 0.55 * sin(uTime * (1.0 + gh * 2.0) + gh * 93.0);
  col += vec3(0.65, 0.85, 0.9) * glint * smoothstep(28.0, 3.0, r) * 0.085;

  // A faint moon-path sheen below the tree
  float sheen = smoothstep(0.75, 0.15, abs(p.x + sin(p.y * 0.42) * 0.65)) * exp(-r * 0.18) * 0.014;
  col += uJade * sheen * (0.7 + 0.3 * uMirrorOn);

  // Dissolve into the fog at the horizon
  float fog = smoothstep(8.5, 34.0, r);
  col = mix(col, uFog, fog * 0.94);
  outColor = vec4(max(col, 0.0), 1.0);
}`;

/* --------------------------------------------------------------------------
   Post-processing chain
   -------------------------------------------------------------------------- */

const GLSL_PREFILTER_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
uniform float uKnee;

void main() {
  vec3 c = texture(uTex, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(0.5, -0.5)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(-0.5, 0.5)).rgb;
  c += texture(uTex, vUv + uTexel * vec2(0.5, 0.5)).rgb;
  c *= 0.25;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 0.0001);
  float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
  outColor = vec4(c * contrib, 1.0);
}`;

const GLSL_DOWN_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uTexel;
void main() {
  vec2 o = uTexel * 0.5;
  vec3 c = texture(uTex, vUv + vec2(-o.x, -o.y)).rgb;
  c += texture(uTex, vUv + vec2(o.x, -o.y)).rgb;
  c += texture(uTex, vUv + vec2(-o.x, o.y)).rgb;
  c += texture(uTex, vUv + vec2(o.x, o.y)).rgb;
  outColor = vec4(c * 0.25, 1.0);
}`;

const GLSL_BLUR_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.2270270270;
  c += texture(uTex, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture(uTex, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  c += texture(uTex, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  c += texture(uTex, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  outColor = vec4(c, 1.0);
}`;

const GLSL_COMPOSITE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform float uBloom;
uniform float uExposure;
uniform float uTime;
uniform float uVignette;
uniform float uGrain;
uniform float uLDR;
uniform vec2 uRes;

vec3 aces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec3 c = texture(uScene, vUv).rgb;
  vec3 b = texture(uBloom1, vUv).rgb * 0.52 + texture(uBloom2, vUv).rgb * 0.78;
  vec3 col = c + b * uBloom;
  col *= uExposure;

  if (uLDR > 0.5) {
    col = clamp(col, 0.0, 1.0);
    col = mix(col, col * col * (3.0 - 2.0 * col), 0.25);
  } else {
    col = aces(col);
  }

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(luma), col, 1.055);
  col += vec3(-0.007, 0.003, 0.008) * (1.0 - smoothstep(0.0, 0.45, luma));

  // Cinematic vignette, slightly biased toward the left-hand tree altar
  vec2 vc = (vUv - vec2(0.48, 0.49)) * vec2(1.08, 1.0);
  float vig = smoothstep(0.30, 0.86, length(vc));
  col *= mix(1.0, 0.48, vig * uVignette);

  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  col = clamp(col, 0.0, 1.0);

  // Fine film grain + one-bit dither, applied in display space
  float n = hash(gl_FragCoord.xy + fract(uTime * 0.37) * 177.0 + fract(uTime * 0.71) * 53.0);
  col += (n - 0.5) * uGrain;
  col += (hash(gl_FragCoord.xy * 0.731 + 7.3) - 0.5) / 255.0;

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

const SHADERS = {
  sky: { vs: GLSL_FULLSCREEN_VS, fs: GLSL_SKY_FS },
  spark: { vs: GLSL_SPARK_VS, fs: GLSL_SPARK_FS },
  ornament: { vs: GLSL_ORNAMENT_VS, fs: GLSL_ORNAMENT_FS },
  star: { vs: GLSL_STAR_VS, fs: GLSL_STAR_FS },
  ground: { vs: GLSL_GROUND_VS, fs: GLSL_GROUND_FS },
  prefilter: { vs: GLSL_FULLSCREEN_VS, fs: GLSL_PREFILTER_FS },
  down: { vs: GLSL_FULLSCREEN_VS, fs: GLSL_DOWN_FS },
  blur: { vs: GLSL_FULLSCREEN_VS, fs: GLSL_BLUR_FS },
  composite: { vs: GLSL_FULLSCREEN_VS, fs: GLSL_COMPOSITE_FS },
};
