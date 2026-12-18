/* ==========================================================================
   "Winter, softly" — a small generative soundscape built with the Web Audio API
   No samples, no network requests: pure oscillators, filtered noise and bells.
   ========================================================================== */

class WinterSoundscape {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.dry = null;
    this.wet = null;
    this.convolver = null;
    this.enabled = false;
    this._chordTimer = null;
    this._bellTimer = null;
    this._chordIndex = 0;
    this._suspendTimer = null;
    this._bedStarted = false;
    this._CHORDS = [
      [73.42, 110.0, 146.83, 185.0, 220.0, 277.18],
      [61.74, 123.47, 146.83, 185.0, 220.0, 293.66],
      [49.0, 98.0, 146.83, 185.0, 246.94, 293.66],
      [55.0, 110.0, 164.81, 220.0, 246.94, 329.63],
    ];
    this._BELLS = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1760.0];
  }

  _makeReverb(seconds = 3.4, decay = 2.6) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (1 - Math.exp(-i / (ctx.sampleRate * 0.012)));
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  _init() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) throw new Error('WEBAUDIO_UNAVAILABLE');
    const ctx = new AC();
    this.ctx = ctx;

    const master = ctx.createGain();
    master.gain.value = 0.0001;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 22;
    comp.ratio.value = 3;
    comp.attack.value = 0.05;
    comp.release.value = 0.4;
    master.connect(comp);
    comp.connect(ctx.destination);
    this.master = master;

    const dry = ctx.createGain();
    dry.gain.value = 0.72;
    dry.connect(master);
    this.dry = dry;

    const conv = this._makeReverb();
    const wet = ctx.createGain();
    wet.gain.value = 0.54;
    conv.connect(wet);
    wet.connect(master);
    this.convolver = conv;
    this.wet = wet;

    // Whisper of wind made from brown-ish noise
    const nLen = Math.floor(ctx.sampleRate * 4);
    const nBuf = ctx.createBuffer(1, nLen, ctx.sampleRate);
    const nd = nBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < nLen; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      nd[i] = last * 3.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = nBuf;
    noise.loop = true;
    const nf = ctx.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 480;
    nf.Q.value = 0.35;
    const ng = ctx.createGain();
    ng.gain.value = 0.052;
    noise.connect(nf);
    nf.connect(ng);
    ng.connect(dry);
    const ns = ctx.createGain();
    ns.gain.value = 0.25;
    ng.connect(ns);
    ns.connect(conv);
    noise.start();

    // Slow breathing on the wind level
    try {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.065;
      const lg = ctx.createGain();
      lg.gain.value = 0.018;
      lfo.connect(lg);
      lg.connect(ng.gain);
      lfo.start();
    } catch (_) { /* optional */ }
  }

  _playChord(index) {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime + 0.05;
    const notes = this._CHORDS[index % this._CHORDS.length];
    const bus = ctx.createGain();
    bus.gain.value = 1.0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1150;
    lp.Q.value = 0.25;
    bus.connect(lp);
    lp.connect(this.dry);
    const send = ctx.createGain();
    send.gain.value = 0.72;
    lp.connect(send);
    send.connect(this.convolver);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.044, now + 3.2);
    env.gain.setValueAtTime(0.044, now + 7.0);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 12.6);
    env.connect(bus);

    for (let i = 0; i < notes.length; i++) {
      const f = notes[i];
      const gi = ctx.createGain();
      gi.gain.value = i === 0 ? 0.55 : 0.24 / Math.sqrt(i + 1);
      for (let w = 0; w < 2; w++) {
        const osc = ctx.createOscillator();
        osc.type = w === 0 ? 'sine' : 'triangle';
        osc.frequency.value = f * (w === 0 ? 1.0 : 1.003);
        osc.detune.value = (w === 0 ? -4 : 5) + (Math.random() - 0.5) * 3;
        const g = ctx.createGain();
        g.gain.value = w === 0 ? 0.78 : 0.22;
        osc.connect(g);
        g.connect(gi);
        osc.start(now);
        osc.stop(now + 12.9);
      }
      gi.connect(env);
    }
    // Sub-root warm sine
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = notes[0] * 0.5;
    const sg = ctx.createGain();
    sg.gain.value = 0.28;
    sub.connect(sg);
    sg.connect(env);
    sub.start(now);
    sub.stop(now + 12.9);
  }

  _bell(freq, gainVal = 0.04, duration = 4.5, pan = 0, when = null) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = when === null ? ctx.currentTime : when;
    const out = ctx.createGain();
    out.gain.value = 1.0;
    let tail = out;
    if (ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      out.connect(panner);
      tail = panner;
    }
    tail.connect(this.dry);
    const send = ctx.createGain();
    send.gain.value = 0.9;
    tail.connect(send);
    send.connect(this.convolver);

    const partials = [
      [1.0, 1.0, 1.0],
      [2.01, 0.34, 0.64],
      [2.98, 0.20, 0.45],
      [4.16, 0.11, 0.30],
      [5.43, 0.055, 0.21],
    ];
    for (const [ratio, amp, dk] of partials) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * ratio * (1 + (Math.random() - 0.5) * 0.002);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(gainVal * amp, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration * dk + 0.05);
      o.connect(g);
      g.connect(out);
      o.start(t0);
      o.stop(t0 + duration * dk + 0.08);
    }
  }

  _startTimers() {
    this._clearTimers();
    this._playChord(this._chordIndex++);
    this._chordTimer = setInterval(() => {
      if (this.enabled) this._playChord(this._chordIndex++);
    }, 12000);
    const scheduleBell = () => {
      if (!this.enabled) return;
      const freq = this._BELLS[Math.floor(Math.random() * this._BELLS.length)];
      const pan = (Math.random() * 2 - 1) * 0.65;
      this._bell(freq, 0.024 + Math.random() * 0.018, 4.2 + Math.random() * 2.2, pan);
      this._bellTimer = setTimeout(scheduleBell, 1900 + Math.random() * 2600);
    };
    this._bellTimer = setTimeout(scheduleBell, 1400);
  }

  _clearTimers() {
    if (this._chordTimer) clearInterval(this._chordTimer);
    if (this._bellTimer) clearTimeout(this._bellTimer);
    this._chordTimer = null;
    this._bellTimer = null;
  }

  async enable() {
    if (!this.ctx) this._init();
    if (this._suspendTimer) { clearTimeout(this._suspendTimer); this._suspendTimer = null; }
    try { await this.ctx.resume(); } catch (_) { /* gesture required; user just clicked */ }
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.85, now, 0.55);
    this.enabled = true;
    this._startTimers();
  }

  disable() {
    this.enabled = false;
    this._clearTimers();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.0001, now, 0.16);
    this._suspendTimer = setTimeout(() => {
      if (!this.enabled && this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    }, 700);
  }

  chime(kind = 'tap') {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx;
    if (ctx.state !== 'running') return;
    const now = ctx.currentTime + 0.02;
    const d5 = 587.33, e5 = 659.25, fs5 = 739.99, a5 = 880.0, b5 = 987.77, d6 = 1174.66, fs6 = 1479.98, a6 = 1760.0;
    let seq = [a5, d6];
    if (kind === 'wish') seq = [a5, d6, fs6, a6, d6 * 2];
    else if (kind === 'firework') seq = [d6, a5, fs5];
    else if (kind === 'theme') seq = [e5, a5, b5];
    else if (kind === 'capture') seq = [d6, fs6, a6];
    else if (kind === 'toggle') seq = [a5];
    for (let i = 0; i < seq.length; i++) {
      this._bell(seq[i], 0.034, 2.8, (i % 2 === 0 ? -0.28 : 0.28), now + i * 0.12);
    }
  }
}
