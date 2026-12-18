/* ==========================================================================
   Fireworks, crackle embers and the wishing comet
   CPU-simulated; packed into one dynamic WebGL point buffer every frame.
   ========================================================================== */

class Fireworks {
  constructor(max = TREE.MAX_FX) {
    this.max = max;
    this.particles = [];
    this.events = [];
    this.comets = [];
    this.time = 0;
    this.outPos = new Float32Array(max * 3);
    this.outCol = new Float32Array(max * 3);
    this.outPar = new Float32Array(max * 4);
    this.count = 0;
  }

  _room() {
    return this.max - this.particles.length;
  }

  _add(p) {
    if (this.particles.length >= this.max) return false;
    this.particles.push(p);
    return true;
  }

  schedule(delay, fn) {
    this.events.push({ at: this.time + delay, fn });
  }

  _spawnTrail(x, y, z, vx, vy, vz, color, size, life, twAmp = 0.5, twSpeed = 16) {
    if (this._room() < 2) return;
    const j = 0.11;
    this._add({
      x: x + (Math.random() - 0.5) * j,
      y: y + (Math.random() - 0.5) * j,
      z: z + (Math.random() - 0.5) * j,
      vx, vy, vz,
      r: color[0], g: color[1], b: color[2],
      size, seed: Math.random(),
      life, age: 0, drag: 2.7, grav: 0.22,
      trail: 0, twAmp, twSpeed,
    });
  }

  burst(origin, palette, options = {}) {
    const pattern = options.pattern || 'peony';
    const count = options.count || (pattern === 'willow' ? 275 : pattern === 'crackle' ? 160 : 255);
    const baseSpeed = options.speed || (pattern === 'ring' ? 4.9 : pattern === 'willow' ? 4.1 : 4.5);
    const size = options.size || 5.0;
    const o = origin;
    const white = [1.0, 0.93, 0.82];
    const cWhite = scale3(mix3(palette[1] || palette[0], white, 0.4), 2.5);
    const cFlash = scale3(mix3(palette[1] || palette[0], white, 0.45), 2.8);
    const lifeBase = pattern === 'willow' ? 2.25 : pattern === 'crackle' ? 0.75 : 1.35;
    const drag = pattern === 'willow' ? 1.18 : pattern === 'crackle' ? 2.15 : 1.55;
    const gravity = pattern === 'willow' ? 2.35 : pattern === 'crackle' ? 0.85 : 1.22;
    const trailProb = pattern === 'willow' ? 0.30 : pattern === 'crackle' ? 0.06 : 0.13;

    // hot core flash
    this._add({
      x: o[0], y: o[1], z: o[2], vx: 0, vy: 0, vz: 0,
      r: cFlash[0], g: cFlash[1], b: cFlash[2],
      size: pattern === 'willow' ? 76 : 84, seed: Math.random(),
      life: 0.20, age: 0, drag: 2.0, grav: 0, trail: 0, twAmp: 0.12, twSpeed: 13,
    });
    this._add({
      x: o[0], y: o[1], z: o[2], vx: 0, vy: 0, vz: 0,
      r: cFlash[0] * 0.34, g: cFlash[1] * 0.34, b: cFlash[2] * 0.34,
      size: 142, seed: Math.random(),
      life: 0.62, age: 0, drag: 0, grav: 0, trail: 0, twAmp: 0.02, twSpeed: 6,
    });

    // ring plane basis
    let b1 = [1, 0, 0];
    let b2 = [0, 0, 1];
    let bn = [0, 1, 0];
    if (pattern === 'ring') {
      const tilt = (Math.random() - 0.5) * 0.9;
      const yaw = Math.random() * TAU;
      const u = [Math.cos(yaw), 0, Math.sin(yaw)];
      const v = [-Math.sin(yaw), 0, Math.cos(yaw)];
      const n = [0, 1, 0];
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      b1 = u;
      b2 = [v[0] * ct + n[0] * st, v[1] * ct + n[1] * st, v[2] * ct + n[2] * st];
      bn = norm3([b1[1] * b2[2] - b1[2] * b2[1], b1[2] * b2[0] - b1[0] * b2[2], b1[0] * b2[1] - b1[1] * b2[0]]);
    }

    for (let i = 0; i < count; i++) {
      let dx, dy, dz;
      if (pattern === 'ring') {
        const a = Math.random() * TAU;
        const k = (Math.random() - 0.5) * 0.38;
        const ca = Math.cos(a), sa = Math.sin(a);
        dx = ca * b1[0] + sa * b2[0] + bn[0] * k;
        dy = ca * b1[1] + sa * b2[1] + bn[1] * k;
        dz = ca * b1[2] + sa * b2[2] + bn[2] * k;
      } else {
        const z = Math.random() * 2 - 1;
        const a = Math.random() * TAU;
        const r = Math.sqrt(Math.max(0, 1 - z * z));
        dx = r * Math.cos(a);
        dy = z;
        dz = r * Math.sin(a);
        if (pattern === 'willow') dy = dy * 0.86 + 0.08;
      }
      const dl = Math.hypot(dx, dy, dz) || 1;
      const sp = baseSpeed * (0.68 + 0.52 * Math.pow(Math.random(), 0.55));
      const palPick = Math.random();
      let c;
      if (pattern === 'willow') c = palPick < 0.56 ? palette[0] : palPick < 0.82 ? palette[1] : palette[2];
      else c = palPick < 0.38 ? palette[0] : palPick < 0.62 ? palette[1] : palPick < 0.80 ? palette[2] : palette[3] || palette[0];
      c = Math.random() < 0.10 ? mix3(c, white, 0.55) : c;
      const k = (0.84 + 0.52 * Math.random()) * (options.gain || 1.24);
      const life = lifeBase + Math.random() * (pattern === 'crackle' ? 0.45 : 1.05);
      this._add({
        x: o[0] + (Math.random() - 0.5) * 0.14,
        y: o[1] + (Math.random() - 0.5) * 0.14,
        z: o[2] + (Math.random() - 0.5) * 0.14,
        vx: (dx / dl) * sp + (Math.random() - 0.5) * 0.22,
        vy: (dy / dl) * sp + (Math.random() - 0.5) * 0.22,
        vz: (dz / dl) * sp + (Math.random() - 0.5) * 0.22,
        r: c[0] * k, g: c[1] * k, b: c[2] * k,
        size: size * (0.64 + 0.60 * Math.random()),
        seed: Math.random(),
        life, age: 0, drag, grav: gravity * (0.82 + 0.38 * Math.random()),
        trail: trailProb, twAmp: 0.35 + 0.32 * Math.random(),
        twSpeed: 10 + 12 * Math.random(),
      });
    }

    // A quiet, crackling afterthought
    if (options.crackle !== false) {
      const cx = o[0], cy = o[1] - 0.25, cz = o[2];
      this.schedule(pattern === 'willow' ? 0.85 : 0.55, () => {
        const n = pattern === 'willow' ? 34 : 40;
        for (let i = 0; i < n; i++) {
          const z = Math.random() * 2 - 1;
          const a = Math.random() * TAU;
          const r = Math.sqrt(Math.max(0, 1 - z * z));
          const sp = 0.65 + Math.random() * 2.0;
          const c = mix3(palette[0], white, 0.45 + 0.35 * Math.random());
          this._add({
            x: cx + r * Math.cos(a) * 1.1, y: cy + z * 0.7, z: cz + r * Math.sin(a) * 1.1,
            vx: r * Math.cos(a) * sp, vy: z * sp, vz: r * Math.sin(a) * sp,
            r: c[0] * 1.45, g: c[1] * 1.45, b: c[2] * 1.45,
            size: 2.6 + 1.8 * Math.random(), seed: Math.random(),
            life: 0.35 + 0.5 * Math.random(), age: 0, drag: 2.5, grav: 0.45,
            trail: 0, twAmp: 0.8, twSpeed: 22 + 12 * Math.random(),
          });
        }
      });
    }
  }

  launchComet(config) {
    this.comets.push({
      t: 0,
      dur: config.duration || 1.45,
      p0: config.p0, p1: config.p1, p2: config.p2, p3: config.p3,
      color: config.color, onArrive: config.onArrive || null,
      emitted: 0,
      warm: config.warm || [1.0, 0.9, 0.7],
    });
  }

  _cubic(c, t) {
    const u = 1 - t;
    const a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
    return [
      c.p0[0] * a + c.p1[0] * b + c.p2[0] * d + c.p3[0] * e,
      c.p0[1] * a + c.p1[1] * b + c.p2[1] * d + c.p3[1] * e,
      c.p0[2] * a + c.p1[2] * b + c.p2[2] * d + c.p3[2] * e,
    ];
  }

  update(dt) {
    this.time += dt;

    // Scheduled bursts
    if (this.events.length) {
      const due = [];
      const stay = [];
      for (const e of this.events) (e.at <= this.time ? due : stay).push(e);
      this.events = stay;
      for (const e of due) {
        try { e.fn(); } catch (err) { console.error(err); }
      }
    }

    // Wishing comets
    if (this.comets.length) {
      const alive = [];
      for (const c of this.comets) {
        c.t = Math.min(1, c.t + dt / c.dur);
        const e = easeInOutCubic(c.t);
        const p = this._cubic(c, e);
        // head
        this._add({
          x: p[0], y: p[1], z: p[2], vx: 0, vy: 0, vz: 0,
          r: c.warm[0] * 1.9, g: c.warm[1] * 1.9, b: c.warm[2] * 1.9,
          size: 9.5 + 4.0 * Math.sin(c.t * Math.PI), seed: Math.random(),
          life: 0.10, age: 0, drag: 0, grav: 0, trail: 0, twAmp: 0.07, twSpeed: 17,
        });
        // stardust tail
        const n = 2 + (Math.random() < 0.35 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const col = i === 0 ? c.color : mix3(c.color, c.warm, Math.random() * 0.5);
          this._spawnTrail(
            p[0] + (Math.random() - 0.5) * 0.16,
            p[1] + (Math.random() - 0.5) * 0.16,
            p[2] + (Math.random() - 0.5) * 0.16,
            (Math.random() - 0.5) * 1.2,
            -0.15 - Math.random() * 0.55,
            (Math.random() - 0.5) * 0.9,
            scale3(col, 0.65 + 0.8 * Math.random()),
            2.0 + 2.5 * Math.random(),
            0.30 + 0.42 * Math.random(),
            0.7, 16
          );
        }
        if (c.t >= 1) {
          if (c.onArrive) {
            try { c.onArrive(p); } catch (err) { console.error(err); }
          }
        } else {
          alive.push(c);
        }
      }
      this.comets = alive;
    }

    // Free particles
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.age += dt;
      if (p.age >= p.life) {
        ps[i] = ps[ps.length - 1];
        ps.pop();
        continue;
      }
      if (p.trail > 0 && Math.random() < p.trail * dt * 60) {
        const fade = Math.max(0, 1 - p.age / p.life);
        this._spawnTrail(
          p.x, p.y, p.z,
          p.vx * 0.10 + (Math.random() - 0.5) * 0.35,
          p.vy * 0.10 + (Math.random() - 0.5) * 0.35,
          p.vz * 0.10 + (Math.random() - 0.5) * 0.35,
          [p.r * 0.56 * fade, p.g * 0.56 * fade, p.b * 0.56 * fade],
          p.size * 0.60, 0.25 + 0.28 * Math.random(), 0.45, 18
        );
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy = p.vy * damp - p.grav * dt;
      p.vz *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.035) {
        p.y = 0.035 + Math.random() * 0.03;
        p.vy = Math.abs(p.vy) * 0.30;
        p.vx *= 0.64;
        p.vz *= 0.64;
      }
    }
  }

  pack() {
    const ps = this.particles;
    const pos = this.outPos, col = this.outCol, par = this.outPar;
    const n = Math.min(ps.length, this.max);
    for (let i = 0; i < n; i++) {
      const p = ps[i];
      const f = Math.max(0, 1 - p.age / p.life);
      const fade = Math.pow(f, 1.05);
      const i3 = i * 3, i4 = i * 4;
      pos[i3] = p.x;
      pos[i3 + 1] = p.y;
      pos[i3 + 2] = p.z;
      // Quick rise to full brightness, then a long afterglow decay
      const lit = Math.min(1, f * 8.0) * (0.38 + 0.62 * fade);
      col[i3] = p.r * lit;
      col[i3 + 1] = p.g * lit;
      col[i3 + 2] = p.b * lit;
      par[i4] = p.size * (0.72 + 0.28 * fade);
      par[i4 + 1] = p.seed;
      par[i4 + 2] = p.twAmp;
      par[i4 + 3] = p.twSpeed;
    }
    this.count = n;
    return { pos, col, par, count: n };
  }
}
