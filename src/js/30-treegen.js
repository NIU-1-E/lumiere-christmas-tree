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
  ];

  for (let sIdx = 0; sIdx < strands.length; sIdx++) {
    const st = strands[sIdx];
    const baseCol = theme.garland[sIdx % theme.garland.length];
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
  const total = foliage.count + garland.count + halo.count + glints.count + ornaments.count + ground.count + ring.count + forest.count + snow.count + aura.count + motes.count;
  return {
    foliage, garland, halo, glints, ornaments, ground, ring, forest, snow, aura, motes,
    counts: {
      foliage: foliage.count, garland: garland.count, halo: halo.count, glints: glints.count, ornaments: ornaments.count,
      ground: ground.count, ring: ring.count, forest: forest.count, snow: snow.count,
      aura: aura.count, motes: motes.count, total,
    },
  };
}
