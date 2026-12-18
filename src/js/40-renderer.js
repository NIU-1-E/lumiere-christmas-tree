/* ==========================================================================
   Renderer — raw WebGL2, HDR scene buffer, dual-scale bloom, ACES composite
   ========================================================================== */

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
      desynchronized: true,
    });
    if (!gl) throw new Error('WEBGL2_UNAVAILABLE');
    this.gl = gl;

    this.floatExt = !!gl.getExtension('EXT_color_buffer_float');
    try {
      // Optional low-bandwidth fallback for devices with broken float targets.
      if (new URLSearchParams(location.search).get('hdr') === '0') this.floatExt = false;
    } catch (_) { /* ignore malformed location.search */ }
    gl.getExtension('OES_texture_float_linear');
    this.rendererInfo = '';
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      this.rendererInfo = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    } catch (_) {
      this.rendererInfo = 'WebGL2';
    }
    this.maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 64;
    this.hdr = this.floatExt;
    this.width = 0;
    this.height = 0;
    this.pixelRatio = 1;
    this.targets = null;
    this.slots = {};
    this.theme = null;
    this._lost = false;
    this._buildResources();
  }

  _buildResources() {
    const gl = this.gl;
    this.programs = {};
    for (const name of Object.keys(SHADERS)) {
      const def = SHADERS[name];
      this.programs[name] = this._compile(def.vs, def.fs, name);
    }

    // Empty VAO for full-screen triangle passes
    this.fsVao = gl.createVertexArray();
    // Star uses gl_VertexID with a camera-facing strip
    this.starVao = gl.createVertexArray();

    // Ground plane
    this.groundVao = gl.createVertexArray();
    gl.bindVertexArray(this.groundVao);
    const groundBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, groundBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -55, 0, -55, 55, 0, -55, -55, 0, 55, 55, 0, 55,
    ]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Dynamic firework buffer
    this.fx = this._allocDynamicPointVao(TREE.MAX_FX);
    this.fx.count = 0;

    // Sampler unit assignments (persist with each program object)
    const setSampler = (spec, name, unit) => {
      gl.useProgram(spec.prog);
      const loc = spec.u[name];
      if (loc) gl.uniform1i(loc, unit);
    };
    setSampler(this.programs.prefilter, 'uTex', 0);
    setSampler(this.programs.down, 'uTex', 0);
    setSampler(this.programs.blur, 'uTex', 0);
    setSampler(this.programs.composite, 'uScene', 0);
    setSampler(this.programs.composite, 'uBloom1', 1);
    setSampler(this.programs.composite, 'uBloom2', 2);
    gl.useProgram(null);
  }

  _compile(vsSource, fsSource, name) {
    const gl = this.gl;
    const compile = (type, source, label) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const info = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error('Shader compile failed [' + label + ']: ' + info);
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, vsSource, name + '.vs');
    const fs = compile(gl.FRAGMENT_SHADER, fsSource, name + '.fs');
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    // Attribute locations are fixed in the point shaders; link the rest.
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Program link failed [' + name + ']: ' + info);
    }
    const u = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (!info) continue;
      const clean = info.name.replace(/\[0\]$/, '');
      u[clean] = gl.getUniformLocation(prog, info.name);
    }
    return { prog, u, name };
  }

  _set(spec, name, value) {
    const loc = spec.u[name];
    if (loc === undefined || loc === null) return;
    const gl = this.gl;
    if (typeof value === 'number') {
      if (name === 'uTex' || name === 'uScene' || name === 'uBloom1' || name === 'uBloom2') {
        gl.uniform1i(loc, value);
      } else {
        gl.uniform1f(loc, value);
      }
    } else if (value && value.length === 16 && value instanceof Float32Array) {
      gl.uniformMatrix4fv(loc, false, value);
    } else if (value && value.length === 2) {
      gl.uniform2fv(loc, value);
    } else if (value && value.length === 3) {
      gl.uniform3fv(loc, value);
    } else if (value && value.length === 4) {
      gl.uniform4fv(loc, value);
    }
  }

  _allocPointVao(pos, col, par, count, dynamic = false) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const make = (data, size, loc) => {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    };
    const posBuf = make(pos, 3, 0);
    const colBuf = make(col, 3, 1);
    const parBuf = make(par, 4, 2);
    gl.bindVertexArray(null);
    return { vao, posBuf, colBuf, parBuf, count };
  }

  _allocDynamicPointVao(maxCount) {
    const gl = this.gl;
    const zero3 = new Float32Array(maxCount * 3);
    const zero4 = new Float32Array(maxCount * 4);
    return this._allocPointVao(zero3, zero3, zero4, 0, true);
  }

  setCloud(slot, cloud) {
    const gl = this.gl;
    let obj = this.slots[slot];
    if (!obj) {
      obj = this._allocPointVao(cloud.pos, cloud.col, cloud.par, cloud.count);
      obj.cloud = cloud;
      this.slots[slot] = obj;
      return obj;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, obj.posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, cloud.pos, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, obj.colBuf);
    gl.bufferData(gl.ARRAY_BUFFER, cloud.col, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, obj.parBuf);
    gl.bufferData(gl.ARRAY_BUFFER, cloud.par, gl.STATIC_DRAW);
    obj.count = cloud.count;
    obj.cloud = cloud;
    return obj;
  }

  setFx(cloud) {
    const gl = this.gl;
    const count = Math.min(cloud.count, TREE.MAX_FX);
    this.fx.count = count;
    if (!count) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fx.posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloud.pos, 0, count * 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fx.colBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloud.col, 0, count * 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fx.parBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloud.par, 0, count * 4);
  }

  setTheme(themeCompiled) {
    this.theme = themeCompiled;
  }

  _createTarget(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const internal = this.hdr ? gl.RGBA16F : gl.RGBA8;
    const type = this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fb, tex, w, h, ok: status === gl.FRAMEBUFFER_COMPLETE };
  }

  _destroyTargets() {
    const gl = this.gl;
    if (!this.targets) return;
    for (const key of Object.keys(this.targets)) {
      const t = this.targets[key];
      if (t.tex) gl.deleteTexture(t.tex);
      if (t.fb) gl.deleteFramebuffer(t.fb);
    }
    this.targets = null;
  }

  _createTargets() {
    const gl = this.gl;
    this._destroyTargets();
    const w = this.width;
    const h = this.height;
    const halfW = Math.max(2, Math.floor(w / 2));
    const halfH = Math.max(2, Math.floor(h / 2));
    const quarterW = Math.max(2, Math.floor(w / 4));
    const quarterH = Math.max(2, Math.floor(h / 4));
    const build = () => ({
      scene: this._createTarget(w, h),
      b1a: this._createTarget(halfW, halfH),
      b1b: this._createTarget(halfW, halfH),
      b2a: this._createTarget(quarterW, quarterH),
      b2b: this._createTarget(quarterW, quarterH),
    });
    let targets = build();
    const allOk = Object.values(targets).every((t) => t.ok);
    if (!allOk && this.hdr) {
      // Some drivers advertise float targets but cannot render into them.
      for (const key of Object.keys(targets)) {
        gl.deleteTexture(targets[key].tex);
        gl.deleteFramebuffer(targets[key].fb);
      }
      this.hdr = false;
      targets = build();
      if (!Object.values(targets).every((t) => t.ok)) {
        throw new Error('Framebuffer incomplete');
      }
    }
    this.targets = targets;
  }

  resize(cssW, cssH, pixelRatio) {
    const gl = this.gl;
    const w = Math.max(320, Math.round(cssW * pixelRatio));
    const h = Math.max(240, Math.round(cssH * pixelRatio));
    if (this.width === w && this.height === h && this.targets) {
      this.pixelRatio = pixelRatio;
      return;
    }
    this.width = w;
    this.height = h;
    this.pixelRatio = pixelRatio;
    this.canvas.width = w;
    this.canvas.height = h;
    this._createTargets();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
  }

  _bindTarget(target) {
    const gl = this.gl;
    if (target) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
      gl.viewport(0, 0, target.w, target.h);
    } else {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, this.width, this.height);
    }
  }

  _tex(unit, tex) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
  }

  _drawFullscreen() {
    const gl = this.gl;
    gl.bindVertexArray(this.fsVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  _blurPass(src, dst, horizontal, spread) {
    const gl = this.gl;
    this._bindTarget(dst);
    const spec = this.programs.blur;
    gl.useProgram(spec.prog);
    this._tex(0, src.tex);
    this._set(spec, 'uTex', 0);
    const dx = horizontal ? spread / src.w : 0;
    const dy = horizontal ? 0 : spread / src.h;
    this._set(spec, 'uDir', [dx, dy]);
    this._drawFullscreen();
  }

  _drawSparkBatch(frame, slot, opts) {
    const gl = this.gl;
    const obj = slot === 'fx' ? this.fx : this.slots[slot];
    if (!obj) return;
    const cloud = opts.cloud || obj.cloud;
    if (slot !== 'fx' && !cloud) return;
    let count = obj.count;
    if (opts.fraction !== undefined) count = Math.floor(count * opts.fraction);
    if (count <= 0) return;
    const spec = this.programs.spark;
    this._set(spec, 'uMirror', opts.mirror ? 1 : 0);
    this._set(spec, 'uBatch', opts.batch);
    this._set(spec, 'uShape', opts.shape);
    gl.bindVertexArray(obj.vao);
    gl.drawArrays(gl.POINTS, 0, count);
  }

  render(frame) {
    const gl = this.gl;
    if (!this.targets || this._lost) return;
    const theme = this.theme || frame.theme;
    if (!theme) return;
    const t = this.targets;
    const w = this.width;
    const h = this.height;
    const fx = frame.fx;
    if (fx && fx.count) this.setFx(fx);
    else this.fx.count = 0;

    const widthPx = this.canvas.clientWidth || 1;
    const heightPx = this.canvas.clientHeight || 1;
    const pixelRatio = w / widthPx;

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.SCISSOR_TEST);
    gl.colorMask(true, true, true, true);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    /* ---- 1 · Scene target ------------------------------------------------ */
    this._bindTarget(t.scene);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Sky
    {
      const spec = this.programs.sky;
      gl.useProgram(spec.prog);
      this._set(spec, 'uRes', [t.scene.w, t.scene.h]);
      this._set(spec, 'uParallax', frame.parallax || [0, 0]);
      this._set(spec, 'uHaloX', frame.haloX || 0.0);
      this._set(spec, 'uTime', frame.time);
      this._set(spec, 'uAuroraAmt', (frame.auroraOn ? 1 : 0) * (theme.sky.auroraAmt || 0.7) * (frame.auroraScale === undefined ? 1 : frame.auroraScale));
      this._set(spec, 'uSkyTop', theme.sky.top);
      this._set(spec, 'uSkyMid', theme.sky.mid);
      this._set(spec, 'uFog', theme.sky.fog);
      this._set(spec, 'uCloud', theme.sky.cloud);
      this._set(spec, 'uAuroraA', theme.sky.auroraA);
      this._set(spec, 'uAuroraB', theme.sky.auroraB);
      this._set(spec, 'uAccent', theme.fx.accent);
      this._set(spec, 'uJade', theme.fx.jade);
      this._set(spec, 'uCool', theme.fx.cool);
      this._drawFullscreen();
    }

    // Frozen lake / snow
    {
      const spec = this.programs.ground;
      gl.useProgram(spec.prog);
      this._set(spec, 'uView', frame.view);
      this._set(spec, 'uProj', frame.proj);
      this._set(spec, 'uTime', frame.time);
      this._set(spec, 'uMirrorOn', frame.mirrorOn ? 1 : 0);
      this._set(spec, 'uFog', theme.sky.fog);
      this._set(spec, 'uGroundA', theme.fx.groundA);
      this._set(spec, 'uGroundB', theme.fx.groundB);
      this._set(spec, 'uJade', theme.fx.jade);
      this._set(spec, 'uAccent', theme.fx.accent);
      this._set(spec, 'uCool', theme.fx.cool);
      gl.bindVertexArray(this.groundVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.enable(gl.BLEND);

    // Particle point clouds
    const spark = this.programs.spark;
    gl.useProgram(spark.prog);
    this._set(spark, 'uView', frame.view);
    this._set(spark, 'uProj', frame.proj);
    this._set(spark, 'uTime', frame.time);
    this._set(spark, 'uDpr', pixelRatio);
    this._set(spark, 'uRefDist', frame.refDist || 21.8);
    this._set(spark, 'uSizeScale', frame.sizeScale || 1.0);
    this._set(spark, 'uAssembly', frame.assembly === undefined ? 1 : frame.assembly);
    this._set(spark, 'uMaxPoint', this.maxPoint);
    this._set(spark, 'uPulseAge', frame.pulseAge || 0);
    this._set(spark, 'uPulseStrength', frame.pulseStrength || 0);
    this._set(spark, 'uPulseOrigin', frame.pulseOrigin || [0, 5, 0]);
    this._set(spark, 'uHoverStrength', frame.hoverStrength || 0);
    this._set(spark, 'uHoverPoint', frame.hoverPoint || [0, 5, 0]);
    this._set(spark, 'uHandOpen', frame.handOpen === undefined ? 0.5 : frame.handOpen);
    this._set(spark, 'uAccent', theme.fx.accent);
    this._set(spark, 'uJade', theme.fx.jade);
    this._set(spark, 'uWarm', theme.fx.warm);
    this._set(spark, 'uSnowWind', frame.snowWind || [0, 0]);

    // Lake reflection first (under everything, additive & depth-free)
    if (frame.mirrorOn) {
      this._drawSparkBatch(frame, 'foliage', { mirror: true, batch: 0, shape: 0 });
      this._drawSparkBatch(frame, 'garland', { mirror: true, batch: 1, shape: 0 });
    }

    // The tree, its ribbons, the wishing star's halo
    this._drawSparkBatch(frame, 'aura', { mirror: false, batch: 7, shape: 2 });
    this._drawSparkBatch(frame, 'foliage', { mirror: false, batch: 0, shape: 0 });
    this._drawSparkBatch(frame, 'garland', { mirror: false, batch: 1, shape: 0 });
    this._drawSparkBatch(frame, 'halo', { mirror: false, batch: 1, shape: 1 });
    this._drawSparkBatch(frame, 'glints', { mirror: false, batch: 1, shape: 1 });
    this._drawSparkBatch(frame, 'candy', { mirror: false, batch: 1, shape: 0 });
    this._drawSparkBatch(frame, 'stars', { mirror: false, batch: 1, shape: 1 });
    this._drawSparkBatch(frame, 'motes', { mirror: false, batch: 6, shape: 1 });

    // Ground crystals, fairy ring, far forest, snow
    this._drawSparkBatch(frame, 'ground', { mirror: false, batch: 3, shape: 0 });
    this._drawSparkBatch(frame, 'ring', { mirror: false, batch: 3, shape: 1 });
    this._drawSparkBatch(frame, 'forest', { mirror: false, batch: 2, shape: 0 });
    this._drawSparkBatch(frame, 'snow', {
      mirror: false, batch: 4, shape: 2,
      fraction: clamp(frame.snowAmount === undefined ? 0.7 : frame.snowAmount, 0, 1),
    });
    this._drawSparkBatch(frame, 'gifts', { mirror: false, batch: 8, shape: 0 });
    this._drawSparkBatch(frame, 'snowman', { mirror: false, batch: 8, shape: 0 });

    // CPU-driven fireworks & wishing comets
    if (this.fx.count > 0) {
      this._drawSparkBatch(frame, 'fx', { mirror: false, batch: 5, shape: 1 });
    }

    // Glass baubles
    if (this.slots.ornaments) {
      const spec = this.programs.ornament;
      gl.useProgram(spec.prog);
      this._set(spec, 'uView', frame.view);
      this._set(spec, 'uProj', frame.proj);
      this._set(spec, 'uTime', frame.time);
      this._set(spec, 'uDpr', pixelRatio);
      this._set(spec, 'uRefDist', frame.refDist || 21.8);
      this._set(spec, 'uSizeScale', frame.sizeScale || 1.0);
      this._set(spec, 'uAssembly', frame.assembly === undefined ? 1 : frame.assembly);
      this._set(spec, 'uStarBoost', frame.starEnergy || 0);
      this._set(spec, 'uMaxPoint', this.maxPoint);
      this._set(spec, 'uHandOpen', frame.handOpen === undefined ? 0.5 : frame.handOpen);
      gl.bindVertexArray(this.slots.ornaments.vao);
      gl.drawArrays(gl.POINTS, 0, this.slots.ornaments.count);
    }

    // The wishing star
    if ((frame.starVisibility === undefined ? 1 : frame.starVisibility) > 0.001) {
      const spec = this.programs.star;
      gl.useProgram(spec.prog);
      this._set(spec, 'uView', frame.view);
      this._set(spec, 'uProj', frame.proj);
      const handRel = (clamp(frame.handOpen === undefined ? 0.5 : frame.handOpen, 0, 1) - 0.5) * 2;
      const starY = 4.7 + (TREE.STAR_Y - 4.7) * (1.0 + Math.max(0, handRel) * 0.12 - Math.max(0, -handRel) * 0.10) + Math.max(0, handRel) * 0.18;
      this._set(spec, 'uStarPos', [0.0, starY, 0.0]);
      this._set(spec, 'uStarSize', TREE.STAR_SIZE * (1.0 + 0.06 * (frame.starEnergy || 0) + Math.max(0, handRel) * 0.08));
      this._set(spec, 'uTime', frame.time);
      this._set(spec, 'uEnergy', frame.starEnergy || 0);
      this._set(spec, 'uVisibility', frame.starVisibility === undefined ? 1 : frame.starVisibility);
      this._set(spec, 'uStarColor', theme.fx.star);
      this._set(spec, 'uStarColor2', theme.fx.star2);
      gl.bindVertexArray(this.starVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.disable(gl.BLEND);

    /* ---- 2 · Bloom ------------------------------------------------------- */
    // Threshold + half-resolution downsample
    {
      const spec = this.programs.prefilter;
      this._bindTarget(t.b1a);
      gl.useProgram(spec.prog);
      this._tex(0, t.scene.tex);
      this._set(spec, 'uTex', 0);
      this._set(spec, 'uTexel', [1 / t.scene.w, 1 / t.scene.h]);
      if (this.hdr) {
        this._set(spec, 'uThreshold', 0.76);
        this._set(spec, 'uKnee', 0.24);
      } else {
        this._set(spec, 'uThreshold', 0.40);
        this._set(spec, 'uKnee', 0.22);
      }
      this._drawFullscreen();
    }
    this._blurPass(t.b1a, t.b1b, true, 1.0);
    this._blurPass(t.b1b, t.b1a, false, 1.0);

    // Quarter-resolution bloom
    {
      const spec = this.programs.down;
      this._bindTarget(t.b2a);
      gl.useProgram(spec.prog);
      this._tex(0, t.b1a.tex);
      this._set(spec, 'uTex', 0);
      this._set(spec, 'uTexel', [1 / t.b1a.w, 1 / t.b1a.h]);
      this._drawFullscreen();
    }
    this._blurPass(t.b2a, t.b2b, true, 1.35);
    this._blurPass(t.b2b, t.b2a, false, 1.35);

    /* ---- 3 · Composite to the display ----------------------------------- */
    {
      const spec = this.programs.composite;
      this._bindTarget(null);
      gl.useProgram(spec.prog);
      this._tex(0, t.scene.tex);
      this._tex(1, t.b1a.tex);
      this._tex(2, t.b2a.tex);
      this._set(spec, 'uScene', 0);
      this._set(spec, 'uBloom1', 1);
      this._set(spec, 'uBloom2', 2);
      this._set(spec, 'uBloom', frame.bloom === undefined ? 1.0 : frame.bloom);
      this._set(spec, 'uExposure', frame.exposure === undefined ? 1.12 : frame.exposure);
      this._set(spec, 'uTime', frame.time);
      this._set(spec, 'uVignette', frame.vignette === undefined ? 0.84 : frame.vignette);
      this._set(spec, 'uGrain', frame.grain === undefined ? 0.022 : frame.grain);
      this._set(spec, 'uLDR', this.hdr ? 0 : 1);
      this._set(spec, 'uRes', [w, h]);
      this._drawFullscreen();
    }
    gl.bindVertexArray(null);
  }

  readPixel(x, y) {
    const gl = this.gl;
    const px = new Uint8Array(4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return Array.from(px);
  }
}
