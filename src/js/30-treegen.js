/* ==========================================================================
   Procedural cold fir, light ribbons, glass baubles, snow and all that glows
   Every seed is deterministic; counting on the same geometry under any theme.
   ========================================================================== */

const TREE = {
  BASE_Y: 0.50,
  STEP: 0.555,
  TIERS: 17,
  DROOP: 0.98,
  R0: 3.25,
  STAR_Y: 10.86,
  STAR_SIZE: 2.68,
  SNOW_COUNT: 1400,
  MAX_FX: 8000,
};

class Cloud {
  constructor() {
    this.pos = [];
    this.col = [];
    this.par = [];
  }
  add(x, y, z, c, size, seed, twAmp = 0, twSpeed = 1) {
    this.pos.push(x, y, z);
    this.col.push(c[0], c[1], c[2]);
    this.par.push(size, seed, twAmp, twSpeed);
  }
  pack() {
    return {
      pos: new Float32Array(this.pos),
      col: new Float32Array(this.col),
      par: new Float32Array(this.par),
      count: this.pos.length / 3,
    };
  }
}

function tierBaseY(i) {
  return TREE.BASE_Y + i * TREE.STEP;
}

function tierRadius(i) {
  return TREE.R0 * Math.pow(1 - i / TREE.TIERS, 0.9) + 0.13;
}

function treeEnvelopeAtY(y) {
  const total = TREE.TIERS * TREE.STEP;
  const t = clamp((y - TREE.BASE_Y) / total, 0, 1);
  return TREE.R0 * Math.pow(1 - t, 0.9) + 0.13;
}

function chooseWeighted(rng, weights) {
  let total = 0;
  for (let i = 0; i < weights.length; i++) total += weights[i];
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return weights.length - 1;
}

/* --------------------------------------------------------------------------
   The fir — tiered boughs, needle fluff, cool frost tips & a warm inner heart
   -------------------------------------------------------------------------- */

function buildFoliage(theme) {
  const cloud = new Cloud();
  const palette = theme.foliage; // [deep, pine, emerald, jade, ice] linear
  const ember = theme.ember;
  const geo = mulberry32(20261225);
  const colR = mulberry32(61803398);
  const gold = hexToLinear('#F5D391');

  // 17 layered whorls. Each bough arches out from the trunk and droops at its tip.
  for (let i = 0; i < TREE.TIERS; i++) {
    const t = i / (TREE.TIERS - 1);
    const baseY = tierBaseY(i);
    const attachY = baseY + TREE.DROOP;
    const radius = tierRadius(i);
    const count = Math.round(lerp(15, 8, t));
    const perBranch = Math.round(lerp(355, 132, Math.pow(t, 0.8)));
    const angleBase = i * 2.399963 + 0.16 * Math.sin(i * 1.7);

    for (let j = 0; j < count; j++) {
      const theta = angleBase + (j / count) * TAU + (geo() - 0.5) * 0.24;
      let len = 0.81 + geo() * 0.20;
      if (j % 5 === 2) len *= 0.74; // tucked-in boughs break the silhouette
      if (j % 4 === 0) len *= 1.045;
      const Rtip = radius * len;
      const droop = TREE.DROOP + (geo() - 0.5) * 0.18;
      const spread = (0.115 + 0.080 * (1 - t)) * (0.78 + 0.48 * geo());
      const twist = (geo() - 0.5) * 0.22;

      for (let k = 0; k < perBranch; k++) {
        const s = clamp(0.015 + 0.985 * Math.pow(geo(), 0.70), 0, 1);
        const v = geo() * 2 - 1;
        const v2 = geo() * 2 - 1;
        const jx = geo() - 0.5;
        const jy = geo() - 0.5;
        const jz = geo() - 0.5;
        const seed = geo();

        const widthShape = Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(s, 0.88))), 0.68);
        const lateral = v * spread * widthShape;
        const thetaP = theta + lateral + twist * s + jx * 0.025;
        const rr = lerp(0.085, Rtip, Math.pow(s, 0.82)) + v2 * 0.070 * widthShape + jz * 0.035;
        const y = attachY
          - droop * Math.pow(s, 1.62)
          - Math.abs(v) * spread * widthShape * Rtip * 0.38
          + jy * 0.055 + (v2 * 0.03 * widthShape);

        // --- colour & light, separate RNG so geometry never changes with theme ---
        const pick = colR();
        const c1 = colR();
        const mod = colR();
        const emberRoll = colR();
        const tintRoll = colR();

        let col;
        let kLight;
        if (pick < 0.34) { col = palette[0]; kLight = 0.86 + 0.46 * c1; }
        else if (pick < 0.59) { col = palette[1]; kLight = 0.86 + 0.50 * c1; }
        else if (pick < 0.79) { col = palette[2]; kLight = 0.68 + 0.55 * c1; }
        else if (pick < 0.915) { col = palette[3]; kLight = 0.56 + 0.58 * c1; }
        else if (pick < 0.975) { col = palette[4]; kLight = 0.48 + 0.54 * c1; }
        else { col = gold; kLight = 0.67 + 0.34 * c1; }

        const tipness = smoothstep(0.60, 0.95, s);
        const edgeness = smoothstep(0.58, 0.95, Math.abs(v));
        kLight *= 0.56 + 0.49 * s + (mod - 0.5) * 0.16;
        kLight += tipness * 0.10 + edgeness * 0.045;
        if (tintRoll < 0.05) {
          col = mix3(col, palette[4], 0.66);
          kLight *= 1.20;
        } else if (tintRoll > 0.972) {
          col = mix3(col, gold, 0.55);
        }
        // A few candle-warm embers glimmer deep in the lower branches
        if (emberRoll < 0.075 && s < 0.65 && i < 11) {
          col = ember;
          kLight = (0.36 + 0.28 * c1) * (0.7 + 0.3 * t);
        }

        const tipSize = Math.round(seed * 1000) / 1000;
        const sz = lerp(1.95, 1.48, t) * (0.78 + 0.50 * tipSize) * (0.86 + 0.28 * s);
        const twPick = geo();
        const twAmp = twPick < 0.17 ? 0.22 + 0.53 * geo() : 0.0;
        const twSpeed = 1.05 + geo() * 2.5;

        cloud.add(
          Math.cos(thetaP) * rr,
          Math.max(0.42, y),
          Math.sin(thetaP) * rr,
          scale3(col, kLight),
          sz, seed, twAmp, twSpeed
        );
      }

      // A little hoarfrost catches the light along the upper side of each bough.
      const frostCol = mix3(palette[4], [1.0, 1.0, 1.0], 0.36);
      for (let k = 0; k < 5; k++) {
        const s = 0.64 + geo() * 0.33;
        const v = (geo() * 2 - 1) * 0.82;
        const seed = geo();
        const wsh = Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(s, 0.88))), 0.68);
        const th = theta + v * spread * wsh * 1.02 + twist * s + (geo() - 0.5) * 0.025;
        const rr = lerp(0.085, Rtip, Math.pow(s, 0.82)) + (geo() - 0.5) * 0.10;
        const y = attachY - droop * Math.pow(s, 1.62)
          - Math.abs(v) * spread * wsh * Rtip * 0.38 + 0.05 + (geo() - 0.5) * 0.055;
        cloud.add(
          Math.cos(th) * rr, Math.max(0.44, y), Math.sin(th) * rr,
          scale3(frostCol, 0.62 + 0.62 * geo()),
          1.50 + 0.82 * geo(), seed, 0.24 + 0.58 * geo(), 1.2 + 2.1 * geo()
        );
      }
    }
  }

  // Soft inner volume so the tree reads as a body of light rather than a wireframe
  const coreN = 5600;
  const coreGeo = mulberry32(77123);
  const coreCol = mulberry32(45511);
  for (let k = 0; k < coreN; k++) {
    const y = lerp(0.62, 9.95, Math.pow(coreGeo(), 0.90));
    const env = treeEnvelopeAtY(y);
    const r = env * Math.pow(coreGeo(), 1.12) * 0.78;
    const theta = coreGeo() * TAU;
    const yj = y + (coreGeo() - 0.5) * 0.16;
    const seed = coreGeo();
    const pick = coreCol();
    const c1 = coreCol();
    const emberPick = coreCol();
    let col = pick < 0.48 ? palette[0] : pick < 0.82 ? palette[1] : palette[2];
    let kl = (0.37 + 0.31 * c1) * (r / (env + 0.001) < 0.55 ? 0.72 : 1.0);
    if (emberPick < 0.085) { col = ember; kl = 0.35 + 0.26 * c1; }
    const tw = coreGeo();
    cloud.add(
      Math.cos(theta) * r, yj, Math.sin(theta) * r,
      scale3(col, kl),
      lerp(1.85, 1.35, y / 10) * (0.8 + 0.4 * coreGeo()),
      seed,
      tw < 0.16 ? 0.25 + 0.4 * coreGeo() : 0.0,
      1.0 + coreGeo() * 2.0
    );
  }

  // The trunk — dark cinnamon wood glimpsed through the lowest branches
  const trunkGeo = mulberry32(9913);
  const bark = hexToLinear('#74512E');
  for (let k = 0; k < 520; k++) {
    const y = 0.10 + Math.pow(trunkGeo(), 0.9) * 3.3;
    const rad = (0.25 * (1 - y / 3.8) + 0.07) * Math.sqrt(trunkGeo());
    const theta = trunkGeo() * TAU;
    const seed = trunkGeo();
    cloud.add(
      Math.cos(theta) * rad, y, Math.sin(theta) * rad,
      scale3(bark, 0.26 + 0.24 * trunkGeo()),
      1.45 + 0.8 * trunkGeo(), seed, 0.0, 1.0
    );
  }

  return cloud.pack();
}

/* --------------------------------------------------------------------------
   Asymmetric light ribbons: two main scalloped streams + one fine accent
   -------------------------------------------------------------------------- */

function buildGarland(theme) {
  const cloud = new Cloud();
  const geo = mulberry32(88021);
  const colR = mulberry32(50127);
  const strands = [
    { start: 0.86, end: 8.98, turns: 3.25, theta0: 0.65, dir: 1, segs: 5, sag: 0.22, offset: 0.105, n: 1800, regular: 1.20 + 0.58 },
    { start: 2.10, end: 8.68, turns: 2.68, theta0: 2.40, dir: -1, segs: 4, sag: 0.23, offset: 0.135, n: 1500, regular: 1.15 + 0.56 },
    { start: 3.35, end: 8.42, turns: 2.05, theta0: 4.20, dir: 1, segs: 4, sag: 0.15, offset: 0.17, n: 1100, regular: 1.10 + 0.46 },
    // A finer frost-silver ribbon threaded between the gold ones: it fills the
    // silhouette and catches the light like a cold thread of stars.
    { start: 1.52, end: 8.14, turns: 2.38, theta0: 1.62, dir: -1, segs: 5, sag: 0.19, offset: 0.158, n: 1250, regular: 1.08 + 0.42 },
  ];

  for (let sIdx = 0; sIdx < strands.length; sIdx++) {
    const st = strands[sIdx];
    const baseCol = sIdx === 3 ? theme.fx.cool : theme.garland[sIdx % theme.garland.length];
    const regBase = st.regular;
    for (let k = 0; k < st.n; k++) {
      const u = k / (st.n - 1);
      const yLin = lerp(st.start, st.end, u);
      const swirl = 0.24 * Math.sin(u * 18.0 + sIdx * 2.3) + 0.10 * Math.sin(u * 39.0 + sIdx);
      const theta = st.theta0 + st.dir * u * TAU * st.turns + swirl;
      const swag = Math.pow(Math.abs(Math.sin(Math.PI * u * st.segs + sIdx * 0.9)), 1.55) * st.sag;
      const y = Math.max(TREE.BASE_Y + 0.15, yLin - swag);
      const env = treeEnvelopeAtY(y);
      const rad = env * (0.94 + 0.04 * Math.cos(u * 21.0 + sIdx * 1.8)) + st.offset + swag * 0.36
        + (geo() - 0.5) * 0.055;
      const thetaJ = theta + (geo() - 0.5) * 0.022;
      const yJ = y + (geo() - 0.5) * 0.036;
      const seed = fract(u + sIdx * 0.217);
      const twSpeed = 1.55 + sIdx * 0.22;
      const twAmp = 0.40 + 0.18 * Math.sin(u * 41.0 + sIdx);
      const bulb = (k % 17 === 0) || (k % 49 === 0);
      const roll = colR();
      const cr = colR();
      const bulbJitter = geo();

      if (bulb) {
        cloud.add(
          Math.cos(thetaJ) * rad, yJ, Math.sin(thetaJ) * rad,
          scale3(baseCol, (0.94 + 0.34 * cr) * (0.90 + 0.22 * bulbJitter)),
          (4.2 + 1.8 * bulbJitter) * (sIdx === 1 ? 0.9 : 1.0),
          seed, 0.8, twSpeed * 1.25
        );
      } else {
        cloud.add(
          Math.cos(thetaJ) * rad, yJ, Math.sin(thetaJ) * rad,
          scale3(baseCol, (regBase + 0.31 * roll) * (0.90 + 0.20 * cr)),
          1.32 + 0.56 * bulbJitter, seed, twAmp, twSpeed
        );
      }
    }
  }
  return cloud.pack();
}

/* --------------------------------------------------------------------------
   A little halo of star-dust circling the wishing star
   -------------------------------------------------------------------------- */

function buildStarHalo(theme) {
  const cloud = new Cloud();
  const rng = mulberry32(61002);
  const colR = mulberry32(71103);
  const colA = theme.garland[0];
  const colB = theme.garland[1];
  const colC = theme.fx.jade;
  const n = 190;
  for (let i = 0; i < n; i++) {
    const a = rng() * TAU;
    const rad = 0.92 + Math.pow(rng(), 0.7) * 0.66;
    const tilt = (rng() - 0.5) * 0.45;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad * 0.82;
    const y = TREE.STAR_Y - 0.12 + z * tilt + (rng() - 0.5) * 0.24;
    const pick = colR();
    const c = pick < 0.45 ? colA : pick < 0.78 ? colB : colC;
    cloud.add(
      x, y, z,
      scale3(c, 0.95 + 0.75 * colR()),
      1.15 + 1.8 * rng(),
      rng(), 0.65 + 0.45 * rng(), 1.0 + rng() * 2.2
    );
  }
  return cloud.pack();
}

/* A scattering of four-point frost glints catching the light along the boughs. */
function buildGlints(theme) {
  const cloud = new Cloud();
  const geo = mulberry32(20260101);
  const colR = mulberry32(20260102);
  const ice = mix3(theme.foliage[4], [1.0, 1.0, 1.0], 0.46);
  const jade = theme.foliage[3];
  const gold = theme.garland[0];
  const n = 150;
  for (let i = 0; i < n; i++) {
    const tier = Math.floor(geo() * 16);
    const baseY = tierBaseY(tier);
    const y = baseY + geo() * 0.62 + 0.02;
    const rad = treeEnvelopeAtY(y) * (0.82 + 0.16 * geo());
    const theta = geo() * TAU;
    const pick = colR();
    const col = pick < 0.52 ? ice : pick < 0.82 ? gold : jade;
    const seed = geo();
    cloud.add(
      Math.cos(theta) * rad, y, Math.sin(theta) * rad,
      scale3(col, 0.86 + 0.52 * colR()),
      2.7 + 2.9 * geo(), seed, 0.72 + 0.44 * geo(), 1.0 + geo() * 1.5
    );
  }
  return cloud.pack();
}

/* --------------------------------------------------------------------------
   Glass baubles — restrained in number, generous in size, rich in jewel tones
   -------------------------------------------------------------------------- */

const ORNAMENT_COUNTS = [3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 2, 2, 2, 1, 1, 1, 1];
const ORNAMENT_TOTAL = ORNAMENT_COUNTS.reduce((a, b) => a + b, 0);

function ornamentPositions() {
  const geo = mulberry32(31415926);
  const out = [];
  for (let i = 0; i < ORNAMENT_COUNTS.length; i++) {
    const count = ORNAMENT_COUNTS[i];
    const t = i / (ORNAMENT_COUNTS.length - 1);
    const baseY = tierBaseY(Math.min(i, TREE.TIERS - 1));
    const radius = tierRadius(Math.min(i, TREE.TIERS - 1));
    for (let j = 0; j < count; j++) {
      const theta = i * 1.71 + (j / count) * TAU + (geo() - 0.5) * 0.42 + (i % 2) * 0.35;
      const r = radius * (0.86 + 0.04 * geo()) + 0.04;
      const y = baseY + 0.10 + (geo() - 0.5) * 0.15;
      const hero = j === 0 && (i === 1 || i === 4 || i === 8 || i === 12);
      const size = lerp(19.5, 9.2, Math.pow(t, 0.82)) * (0.86 + 0.32 * geo()) * (hero ? 1.12 : 1.0);
      const seed = geo();
      const sway = 0.45 + 0.85 * geo();
      const sparkle = geo();
      out.push({ x: Math.cos(theta) * r, y, z: Math.sin(theta) * r, size, seed, sway, sparkle, tier: i });
    }
  }
  return out;
}

const ORNAMENT_LAYOUT = ornamentPositions();

function buildOrnaments(theme) {
  const cloud = new Cloud();
  const colR = mulberry32(2718281);
  const weights = theme.ornamentWeights || theme.ornaments.map(() => 1);
  for (let i = 0; i < ORNAMENT_LAYOUT.length; i++) {
    const o = ORNAMENT_LAYOUT[i];
    const idx = chooseWeighted(colR, weights);
    const col = theme.ornaments[idx];
    const bright = 0.98 + 0.34 * colR();
    cloud.add(o.x, o.y, o.z, scale3(col, bright), o.size, o.seed, o.sway, o.sparkle);
  }
  return cloud.pack();
}

/* --------------------------------------------------------------------------
   Ground glitter, broken fairy rings, distant forest, and living snow
   -------------------------------------------------------------------------- */

function buildGround(theme) {
  const cloud = new Cloud();
  const geo = mulberry32(90210);
  const colR = mulberry32(90311);
  const n = 1350;
  for (let k = 0; k < n; k++) {
    const r = 1.25 + Math.pow(geo(), 0.74) * 10.5;
    const a = geo() * TAU;
    const y = 0.022 + 0.012 * geo();
    const seed = geo();
    const pick = colR();
    const c1 = colR();
    const c = pick < 0.50 ? theme.fx.jade : pick < 0.80 ? theme.fx.cool : theme.fx.accent;
    const tw = geo();
    cloud.add(
      Math.cos(a) * r, y, Math.sin(a) * r * 1.04,
      scale3(c, 0.38 + 0.55 * c1),
      1.0 + 1.5 * geo(),
      seed, 0.45 + 0.75 * tw, 0.8 + 2.2 * geo()
    );
  }
  return cloud.pack();
}

function buildFairyRing(theme) {
  const cloud = new Cloud();
  const geo = mulberry32(424242);
  const colR = mulberry32(434343);
  const rings = [
    { r: 3.72, n: 250, seedOff: 0.10, gap: 0.14 },
    { r: 4.48, n: 200, seedOff: 0.57, gap: 0.32 },
  ];
  for (let rIdx = 0; rIdx < rings.length; rIdx++) {
    const ring = rings[rIdx];
    for (let k = 0; k < ring.n; k++) {
      const a = (k / ring.n) * TAU + (geo() - 0.5) * 0.014 + rIdx * 0.17;
      const gap = Math.sin(a * 3.0 + rIdx * 1.9) * 0.5 + 0.5;
      const rad = ring.r + (geo() - 0.5) * 0.10 + 0.05 * Math.sin(a * 5.0 + rIdx);
      const y = 0.03 + 0.02 * geo();
      const pick = colR();
      const c = pick < 0.42 ? theme.fx.accent : pick < 0.76 ? theme.fx.jade : theme.fx.cool;
      const seed = fract(k / ring.n + ring.seedOff);
      const dim = gap > 0.83 ? 0.18 : 1.0;
      const tw = 0.7 + 0.6 * geo();
      cloud.add(
        Math.cos(a) * rad, y, Math.sin(a) * rad,
        scale3(c, (0.62 + 0.42 * colR()) * dim),
        1.25 + 1.2 * geo(), seed, tw, 1.4 + geo() * 1.2
      );
    }
  }
  return cloud.pack();
}

function buildForest() {
  const cloud = new Cloud();
  const geo = mulberry32(515151);
  const colR = mulberry32(525252);
  const treeCount = 26;
  const perTree = 142;
  const dark = hexToLinear('#1B4B59');
  const lighter = hexToLinear('#3B7784');
  const frost = hexToLinear('#8DB8C5');
  const lamp = hexToLinear('#FFD391');
  const treeData = [];

  for (let ti = 0; ti < treeCount; ti++) {
    const angle = (ti / treeCount) * TAU + (geo() - 0.5) * 0.22;
    const rad = 23.0 + geo() * 15.0;
    const cx = Math.cos(angle) * rad;
    const cz = Math.sin(angle) * rad;
    const h = 6.2 + geo() * 8.2;
    const baseR = h * (0.19 + 0.075 * geo());
    treeData.push({ cx, cz, h, baseR });

    for (let k = 0; k < perTree; k++) {
      const s = Math.pow(geo(), 0.84);
      const y = 0.2 + s * h;
      const env = baseR * Math.pow(1 - s, 0.88);
      const rr = env * Math.pow(geo(), 0.62);
      const a = geo() * TAU;
      const seed = geo();
      const pick = colR();
      const c1 = colR();
      let col = pick < 0.60 ? dark : pick < 0.87 ? lighter : frost;
      let kl = (0.20 + 0.36 * c1) * (0.64 + 0.36 * s);
      if (s > 0.82) { col = frost; kl *= 0.9; }
      cloud.add(
        cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr,
        scale3(col, kl),
        2.1 + 3.1 * geo(), seed,
        geo() < 0.22 ? 0.3 + 0.5 * geo() : 0.0,
        0.7 + 1.5 * geo()
      );
    }
  }

  // A handful of warm, far-off window lights between the sleeping trees
  for (let ti = 0; ti < treeCount; ti++) {
    if (ti % 3 !== 0) continue;
    const t = treeData[ti];
    for (let k = 0; k < 3; k++) {
      const a = geo() * TAU;
      const r = t.baseR * (0.35 + 0.5 * geo());
      const y = 0.8 + geo() * Math.max(1.0, t.h * 0.22);
      cloud.add(
        t.cx + Math.cos(a) * r, y, t.cz + Math.sin(a) * r,
        scale3(lamp, 0.85 + 0.6 * colR()),
        2.6 + 2.0 * geo(), geo(), 0.35, 1.0 + geo()
      );
    }
  }
  return cloud.pack();
}

function buildSnow() {
  const cloud = new Cloud();
  const geo = mulberry32(122526);
  const colR = mulberry32(122527);
  const cDust = hexToLinear('#D4EAED');
  const cWarm = hexToLinear('#F5E5CB');
  const n = TREE.SNOW_COUNT;
  for (let i = 0; i < n; i++) {
    const tier = geo();
    let size;
    let bright;
    let twAmp;
    if (tier < 0.76) {
      size = 1.05 + 1.3 * geo();
      bright = 0.29 + 0.19 * colR();
      twAmp = 0.10 + 0.18 * colR();
    } else if (tier < 0.972) {
      size = 2.4 + 1.6 * geo();
      bright = 0.18 + 0.13 * colR();
      twAmp = 0.08 + 0.14 * colR();
    } else {
      size = 4.2 + 4.5 * geo();
      bright = 0.022 + 0.026 * colR();
      twAmp = 0.025;
    }
    const x = (geo() * 2 - 1) * 13.5;
    const z = lerp(-5.5, 10.5, geo());
    const y = 0.2 + geo() * 16.0;
    const seed = geo();
    const rgb = colR() < 0.22 ? cWarm : cDust;
    cloud.add(x, y, z, scale3(rgb, bright), size, seed, twAmp, 0.6 + 1.1 * geo());
  }
  return cloud.pack();
}

/* --------------------------------------------------------------------------
   Inner candle-glow (soft billboards) and slow rising embers
   -------------------------------------------------------------------------- */

function buildAura(theme) {
  const cloud = new Cloud();
  const geo = mulberry32(271828);
  const colR = mulberry32(314159);
  const warm = mix3(theme.ember, theme.fx.accent, 0.28);
  const spots = [
    [-0.5, 2.8, 0.2, 250], [0.5, 3.6, -0.1, 235], [0.0, 4.9, 0.25, 275],
    [-0.35, 6.2, -0.2, 215], [0.45, 7.3, 0.1, 190], [-0.2, 5.6, -0.4, 200],
    [0.25, 3.2, 0.5, 170], [-0.3, 4.3, 0.5, 165], [0.1, 8.2, 0.05, 155],
  ];
  for (const sp of spots) {
    cloud.add(
      sp[0] + (geo() - 0.5) * 0.3, sp[1] + (geo() - 0.5) * 0.3, sp[2] + (geo() - 0.5) * 0.2,
      scale3(warm, 0.007 + 0.007 * colR()),
      sp[3] * (0.78 + 0.22 * geo()), geo(), 0.08, 0.6 + geo() * 0.4
    );
  }
  return cloud.pack();
}

function buildMotes(theme) {
  const cloud = new Cloud();
  const geo = mulberry32(1618033);
  const colR = mulberry32(1414213);
  const palette = [theme.garland[0], theme.fx.accent, theme.fx.warm, theme.fx.warm];
  const n = 78;
  for (let i = 0; i < n; i++) {
    const col = palette[Math.floor(colR() * palette.length) % palette.length];
    cloud.add(
      0, geo() * 9.4, 0,
      scale3(col, 0.40 + 0.48 * colR()),
      1.35 + 1.55 * geo(), geo(), 0.55, 1.0 + geo() * 1.6
    );
  }
  return cloud.pack();
}

/* --------------------------------------------------------------------------
   Ground-level keepsakes: wrapped presents, a snowman and little hanging charms
   Still pure particle clouds, so they inherit bloom, additive glow and the same
   snow-lit palette as the rest of the night.
   -------------------------------------------------------------------------- */

function buildGifts() {
  const cloud = new Cloud();
  const rng = mulberry32(771203);
  const red = hexToLinear('#dd4c46');
  const green = hexToLinear('#2f8b62');
  const teal = hexToLinear('#2c8fa0');
  const rose = hexToLinear('#d8788f');
  const gold = hexToLinear('#f5d394');
  const ivory = hexToLinear('#fff1d8');
  const boxes = [
    { x: -1.16, z: 2.80, w: 1.42, h: 1.00, d: 1.05, rot: 0.28, c: red, ribbon: gold },
    { x: 1.08, z: 2.92, w: 1.06, h: 0.86, d: 0.92, rot: -0.32, c: teal, ribbon: gold },
    { x: 2.12, z: 2.18, w: 0.94, h: 0.73, d: 0.83, rot: 0.50, c: green, ribbon: ivory },
    { x: -2.24, z: 2.02, w: 0.90, h: 0.69, d: 0.78, rot: -0.45, c: rose, ribbon: gold },
    { x: -0.14, z: 3.36, w: 0.84, h: 0.61, d: 0.74, rot: 0.10, c: gold, ribbon: red },
  ];
  const spring = hexToLinear('#f7e6bf');

  for (const b of boxes) {
    const area = b.w * b.h + b.w * b.d + b.h * b.d;
    const n = Math.round(area * 165);
    const rw = Math.min(b.w, b.d) * 0.085;
    const co = Math.cos(b.rot), si = Math.sin(b.rot);
    const addBoxPt = (lx, ly, lz, shade, ribbon) => {
      const wx = b.x + lx * co - lz * si;
      const wz = b.z + lx * si + lz * co;
      const wy = 0.052 + ly;
      let col;
      if (ribbon) col = scale3(mix3(b.ribbon, ivory, 0.28 + 0.3 * rng()), 0.95 + 0.32 * rng());
      else {
        col = scale3(b.c, shade * (0.82 + 0.38 * rng()));
        if (rng() < 0.055) col = mix3(col, ivory, 0.42);
      }
      cloud.add(wx, wy, wz, col, (ribbon ? 2.15 : 1.6) + (ribbon ? 0.8 : 1.05) * rng(), rng(), 0.12 + 0.2 * rng(), 1.3 + 1.5 * rng());
    };
    const weights = [b.w * b.d, b.w * b.h, b.w * b.h, b.d * b.h, b.d * b.h];
    const totalW = weights.reduce((a, c) => a + c, 0);
    for (let i = 0; i < n; i++) {
      let r = rng() * totalW;
      let face = 0;
      while (face < 4 && r > weights[face]) { r -= weights[face]; face++; }
      let lx = 0, ly = 0, lz = 0, shade = 1, ribbon = false;
      if (face === 0) {
        lx = (rng() - 0.5) * b.w; ly = b.h; lz = (rng() - 0.5) * b.d;
        shade = 1.14; ribbon = Math.abs(lx) < rw || Math.abs(lz) < rw;
      } else if (face === 1) {
        lx = (rng() - 0.5) * b.w; ly = rng() * b.h; lz = b.d / 2;
        shade = 1.02; ribbon = Math.abs(lx) < rw;
      } else if (face === 2) {
        lx = (rng() - 0.5) * b.w; ly = rng() * b.h; lz = -b.d / 2;
        shade = 0.70; ribbon = Math.abs(lx) < rw;
      } else if (face === 3) {
        lx = b.w / 2; ly = rng() * b.h; lz = (rng() - 0.5) * b.d;
        shade = 0.86; ribbon = Math.abs(lz) < rw;
      } else {
        lx = -b.w / 2; ly = rng() * b.h; lz = (rng() - 0.5) * b.d;
        shade = 0.80; ribbon = Math.abs(lz) < rw;
      }
      addBoxPt(lx, ly, lz, shade, ribbon);
    }
    // Bright hairline edges keep the present silhouettes legible through the
    // additive glow of the boughs behind them.
    const edgeCol = mix3(b.c, ivory, 0.55);
    const addEdge = (x0, y0, z0, x1, y1, z1) => {
      const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
      const steps = Math.max(5, Math.round(len * 12));
      for (let k = 0; k < steps; k++) {
        const t = k / Math.max(1, steps - 1);
        const lx = lerp(x0, x1, t) + (rng() - 0.5) * 0.022;
        const ly = lerp(y0, y1, t) + (rng() - 0.5) * 0.022;
        const lz = lerp(z0, z1, t) + (rng() - 0.5) * 0.022;
        cloud.add(
          b.x + lx * co - lz * si, 0.052 + ly, b.z + lx * si + lz * co,
          scale3(edgeCol, 0.95 + 0.3 * rng()), 1.8 + 0.95 * rng(), rng(), 0.28, 1.9
        );
      }
    };
    const hw = b.w / 2, hd = b.d / 2;
    addEdge(-hw, b.h, -hd, hw, b.h, -hd);
    addEdge(-hw, b.h, hd, hw, b.h, hd);
    addEdge(-hw, b.h, -hd, -hw, b.h, hd);
    addEdge(hw, b.h, -hd, hw, b.h, hd);
    addEdge(-hw, 0.01, hd, -hw, b.h, hd);
    addEdge(hw, 0.01, hd, hw, b.h, hd);
    addEdge(-hw, 0.01, -hd, -hw, b.h, -hd);
    addEdge(hw, 0.01, -hd, hw, b.h, -hd);
    // A little ribbon bow on the lid, drawn as two loops and a knot.
    const bowY = 0.052 + b.h + 0.10;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * TAU;
        const lx = side * (0.14 + Math.cos(a) * 0.17);
        const ly = Math.sin(a) * 0.13 + 0.05;
        const lz = (rng() - 0.5) * 0.07;
        const col = scale3(mix3(b.ribbon, spring, 0.2 + 0.28 * rng()), 0.95 + 0.25 * rng());
        cloud.add(b.x + lx * co - lz * si, bowY + ly, b.z + lx * si + lz * co, col, 2.0 + 0.75 * rng(), rng(), 0.42, 1.9);
      }
    }
    for (let k = 0; k < 14; k++) {
      const a = rng() * TAU, rr = rng() * 0.075;
      cloud.add(b.x + Math.cos(a) * rr, bowY + 0.03 + Math.sin(a) * rr * 0.7, b.z + 0.02, scale3(b.ribbon, 1.0 + 0.25 * rng()), 2.4 + 0.7 * rng(), rng(), 0.3, 2.0);
    }
  }
  return cloud.pack();
}

function buildSnowman() {
  const cloud = new Cloud();
  const rng = mulberry32(20261224);
  const snow = hexToLinear('#f1f8ff');
  const blue = hexToLinear('#9cc7de');
  const coal = hexToLinear('#12161b');
  const carrot = hexToLinear('#ff8b2b');
  const red = hexToLinear('#e24944');
  const redDark = hexToLinear('#9c2f32');
  const brown = hexToLinear('#8a5c38');
  const hat = hexToLinear('#1d252e');
  const gold = hexToLinear('#f4d190');
  const bx = 2.80, bz = 2.36;

  const sphere = (cy, r, n) => {
    for (let i = 0; i < n; i++) {
      const u = rng() * 2 - 1;
      const a = rng() * TAU;
      const q = Math.sqrt(Math.max(0, 1 - u * u));
      const nx = q * Math.cos(a), ny = u, nz = q * Math.sin(a);
      const front = clamp(nz * 0.48 + ny * 0.32 + 0.50, 0, 1);
      let col = mix3(blue, snow, 0.28 + 0.58 * front);
      col = scale3(col, (0.50 + 0.52 * front) * (0.82 + 0.36 * rng()));
      cloud.add(bx + nx * r, cy + ny * r, bz + nz * r, col, 1.65 + 1.2 * rng(), rng(), 0.22 + 0.35 * rng(), 1.1 + 1.5 * rng());
    }
  };
  sphere(0.88, 0.86, 800);
  sphere(2.04, 0.62, 560);
  sphere(2.90, 0.47, 400);

  const dot = (x, y, z, color, size, n = 9, spread = 0.025) => {
    for (let i = 0; i < n; i++) {
      cloud.add(
        x + (rng() - 0.5) * spread, y + (rng() - 0.5) * spread, z + (rng() - 0.5) * spread * 0.6,
        scale3(color, 0.65 + 0.35 * rng()), size * (0.8 + 0.35 * rng()), rng(), 0.15, 1.3
      );
    }
  };
  // coal eyes, a smile and three buttons
  dot(bx - 0.16, 2.99, bz + 0.427, coal, 2.9, 12, 0.035);
  dot(bx + 0.16, 2.99, bz + 0.427, coal, 2.9, 12, 0.035);
  for (let i = 0; i < 7; i++) {
    const a = -0.72 + i * 0.24;
    dot(bx + Math.sin(a) * 0.19, 2.775 - Math.cos(a * 1.5) * 0.045, bz + 0.405, coal, 2.2, 5, 0.02);
  }
  for (const yy of [2.23, 2.03, 1.83]) {
    const zz = bz + Math.sqrt(Math.max(0.02, 0.62 * 0.62 - (yy - 2.04) * (yy - 2.04)));
    dot(bx, yy, zz + 0.01, coal, 2.7, 10, 0.032);
  }
  // carrot nose, pointing towards the viewer
  for (let i = 0; i < 78; i++) {
    const t = rng();
    const a = rng() * TAU;
    const rr = (0.082 * (1 - t) + 0.014) * Math.sqrt(rng());
    const yy = 2.88 + Math.cos(a) * rr * 0.85;
    const zz = bz + 0.435 + t * 0.52;
    const c = scale3(mix3(carrot, gold, 0.15 * t), 0.72 + 0.38 * rng());
    cloud.add(bx + Math.sin(a) * rr * 0.9 + 0.015 * t, yy, zz, c, 2.5 - 1.0 * t + 0.4 * rng(), rng(), 0.12, 1.5);
  }
  // red scarf: a loop round the neck and a hanging tail with a gold fringe
  for (let i = 0; i < 170; i++) {
    const a = (i / 170) * TAU + rng() * 0.04;
    const yy = 2.52 + Math.sin(a * 2) * 0.025 + (rng() - 0.5) * 0.07;
    const rx = 0.49 + (rng() - 0.5) * 0.07;
    const rz = 0.40 + (rng() - 0.5) * 0.06;
    const c = scale3(mix3(red, redDark, 0.2 + 0.45 * rng()), 0.7 + 0.32 * rng());
    cloud.add(bx + Math.cos(a) * rx, yy, bz + Math.sin(a) * rz, c, 2.0 + 1.0 * rng(), rng(), 0.18, 1.5);
  }
  for (let i = 0; i < 80; i++) {
    const t = rng();
    const c = scale3(mix3(red, redDark, 0.1 + 0.4 * rng()), 0.7 + 0.3 * rng());
    cloud.add(bx + 0.43 + 0.11 * t + (rng() - 0.5) * 0.07, 2.47 - t * 0.78, bz + 0.27 + (rng() - 0.5) * 0.08, c, 2.0 + 1.0 * rng(), rng(), 0.2, 1.4);
  }
  for (let i = 0; i < 14; i++) {
    cloud.add(bx + 0.43 + 0.11 * rng(), 1.68 - rng() * 0.08, bz + 0.27 + (rng() - 0.5) * 0.11, scale3(gold, 0.8 + 0.3 * rng()), 2.2, rng(), 0.4, 2.2);
  }
  // twig arms
  const twig = (x0, y0, z0, x1, y1, z1, n) => {
    for (let i = 0; i < n; i++) {
      const t = rng();
      cloud.add(
        lerp(x0, x1, t) + (rng() - 0.5) * 0.04, lerp(y0, y1, t) + (rng() - 0.5) * 0.04, lerp(z0, z1, t) + (rng() - 0.5) * 0.04,
        scale3(mix3(brown, gold, 0.14 * rng()), 0.55 + 0.35 * rng()), 1.7 + 1.0 * rng(), rng(), 0.25, 1.8
      );
    }
  };
  twig(bx - 0.54, 2.14, bz + 0.05, bx - 1.29, 2.47, bz + 0.16, 38);
  twig(bx - 0.95, 2.31, bz + 0.11, bx - 1.10, 2.63, bz + 0.15, 12);
  twig(bx + 0.54, 2.14, bz + 0.05, bx + 1.19, 2.44, bz + 0.17, 38);
  twig(bx + 0.88, 2.29, bz + 0.12, bx + 1.05, 2.60, bz + 0.17, 12);
  // top hat with a red band
  for (let i = 0; i < 120; i++) {
    const a = rng() * TAU, rr = Math.sqrt(rng()) * 0.64;
    cloud.add(bx + Math.cos(a) * rr, 3.355 + (rng() - 0.5) * 0.025, bz + Math.sin(a) * rr * 0.82, scale3(hat, 0.7 + 0.35 * rng()), 1.9 + 1.0 * rng(), rng(), 0.16, 1.8);
  }
  for (let i = 0; i < 170; i++) {
    const a = rng() * TAU;
    const t = rng();
    const rr = 0.36 + (rng() - 0.5) * 0.035;
    const c = t > 0.34 && t < 0.52 ? scale3(red, 0.75 + 0.3 * rng()) : scale3(hat, 0.62 + 0.33 * rng());
    cloud.add(bx + Math.cos(a) * rr, 3.365 + t * 0.52, bz + Math.sin(a) * rr * 0.9, c, 1.8 + 1.0 * rng(), rng(), 0.14, 1.8);
  }
  return cloud.pack();
}

function buildCharms(theme) {
  const stars = new Cloud();
  const candy = new Cloud();
  const rng = mulberry32(990231);
  const red = hexToLinear('#ef4b46');
  const cream = hexToLinear('#fff2db');
  const warm = theme.fx.warm || hexToLinear('#ffcf94');
  const goldHex = hexToLinear('#f6d79c');

  // Little four-point gold stars hanging just off branch tips.
  for (let i = 0; i < 42; i++) {
    const y = 1.15 + rng() * 7.4;
    const theta = 0.28 + rng() * 2.62;
    const rad = treeEnvelopeAtY(y) * 0.94 + 0.19 + rng() * 0.12;
    const x = Math.cos(theta) * rad, z = Math.sin(theta) * rad;
    const c = mix3(goldHex, i % 5 === 0 ? warm : theme.fx.accent, 0.25 + rng() * 0.35);
    stars.add(x, y, z, scale3(c, 0.95 + 0.4 * rng()), 6.2 + 6.2 * rng(), rng(), 0.85, 2.0 + rng() * 1.5);
    stars.add(x + 0.10, y - 0.12, z + 0.04, scale3(c, 0.72), 2.2 + 2.0 * rng(), rng(), 0.6, 2.6);
    stars.add(x - 0.12, y + 0.09, z - 0.03, scale3(c, 0.65), 1.8 + 1.8 * rng(), rng(), 0.5, 2.3);
  }

  // Four candy canes hooked on the lower boughs (red & cream stripes).
  const canes = [
    { th: 1.02, y: 1.42, s: 1.10 },
    { th: 1.83, y: 1.22, s: 1.02 },
    { th: 1.36, y: 2.55, s: 0.92 },
    { th: 2.18, y: 2.20, s: 0.86 },
  ];
  for (const cane of canes) {
    const rad = treeEnvelopeAtY(cane.y + 0.55) * 0.96 + 0.15;
    const bx = Math.cos(cane.th) * rad;
    const bz = Math.sin(cane.th) * rad;
    const L = 0.92 * cane.s;
    const R = 0.25 * cane.s;
    const samples = 128;
    for (let i = 0; i < samples; i++) {
      const u = i / (samples - 1);
      let lx, ly;
      if (u < 0.6) {
        const t = u / 0.6;
        lx = 0; ly = L * t;
      } else {
        const a = Math.PI * (1 - (u - 0.6) / 0.4);
        lx = R + Math.cos(a) * R;
        ly = L + Math.sin(a) * R;
      }
      const stripe = Math.floor(u * 12) % 2 === 0;
      const col = scale3(stripe ? red : cream, 0.72 + 0.28 * rng());
      candy.add(
        bx + lx * 0.78 + (rng() - 0.5) * 0.035,
        cane.y + ly + (rng() - 0.5) * 0.025,
        bz + 0.12 + lx * 0.28 + (rng() - 0.5) * 0.035,
        col, 2.2 + 0.9 * rng(), rng(), 0.16, 1.5
      );
    }
    // tiny gold ribbon at the crook
    for (let k = 0; k < 10; k++) {
      candy.add(bx + R * 0.6 + (rng() - 0.5) * 0.16, cane.y + L + R + (rng() - 0.5) * 0.08, bz + 0.12 + (rng() - 0.5) * 0.08, scale3(goldHex, 0.9 + 0.25 * rng()), 2.2 + 1.0 * rng(), rng(), 0.5, 2.3);
    }
  }
  return { stars: stars.pack(), candy: candy.pack() };
}

/* --------------------------------------------------------------------------
   Whole world
   -------------------------------------------------------------------------- */

function buildWorld(theme) {
  const foliage = buildFoliage(theme);
  const garland = buildGarland(theme);
  const halo = buildStarHalo(theme);
  const glints = buildGlints(theme);
  const ornaments = buildOrnaments(theme);
  const ground = buildGround(theme);
  const ring = buildFairyRing(theme);
  const forest = buildForest();
  const snow = buildSnow();
  const aura = buildAura(theme);
  const motes = buildMotes(theme);
  const gifts = buildGifts();
  const snowman = buildSnowman();
  const charms = buildCharms(theme);
  const stars = charms.stars;
  const candy = charms.candy;
  const total = foliage.count + garland.count + halo.count + glints.count + ornaments.count + ground.count + ring.count + forest.count + snow.count + aura.count + motes.count + gifts.count + snowman.count + stars.count + candy.count;
  return {
    foliage, garland, halo, glints, ornaments, ground, ring, forest, snow, aura, motes, gifts, snowman, stars, candy,
    counts: {
      foliage: foliage.count, garland: garland.count, halo: halo.count, glints: glints.count, ornaments: ornaments.count,
      ground: ground.count, ring: ring.count, forest: forest.count, snow: snow.count,
      aura: aura.count, motes: motes.count, gifts: gifts.count, snowman: snowman.count, stars: stars.count, candy: candy.count, total,
    },
  };
}
