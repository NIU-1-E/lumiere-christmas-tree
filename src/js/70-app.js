/* ==========================================================================
   Application — camera, interaction choreography, wishes, UI wiring
   ========================================================================== */

const dom = {};
let renderer = null;
let fx = null;
let sound = null;

const state = {
  settings: { ...DEFAULT_SETTINGS },
  themeId: 'midnight',
  theme: null,
  world: null,
  themeClouds: new Map(),
  time: 0,
  realTime: 0,
  lastNow: 0,
  revealed: false,
  initialized: false,
  fatal: false,
  reducedMotion: false,

  assembly: 0,
  assemblyStart: 1e9,
  assemblyDuration: 3.7,
  prevAssembly: 0,
  assemblyFinishedOnce: false,

  vw: 0,
  vh: 0,
  pixelRatio: 1,

  yaw: -0.22,
  yawTarget: -0.22,
  pitch: -0.06,
  pitchTarget: -0.06,
  zoom: 1,
  zoomTarget: 1,
  smoothNx: 0,
  smoothNy: 0,
  pointer: { nx: 0, ny: 0, inside: false },
  pointers: new Map(),
  gesture: null,
  pinch: null,
  twoFinger: null,
  longPress: null,
  fling: { yaw: 0, pitch: 0 },
  gestureHudTimer: 0,
  holdRingTimer: 0,
  hand: {
    active: false, starting: false, simulated: false,
    open: 0.5, target: 0.5, raw: null,
    seen: false, lastSeenAt: -1000, x: 0.5, y: 0.5,
    expanded: false, lastDetectAt: 0, lastVideoTime: -1, busy: false,
    lastEventAt: -1000, misses: 0, metrics: null,
    detectMs: 0, intervalMs: 36, errors: 0, delegate: '', coarse: false, savedQuality: null,
    full: true,
    stream: null, video: null, detector: null, raf: 0, runId: 0,
  },
  lastInteract: -1000,
  basis: null,
  camDist: 22.4,

  hoverPoint: [0, 5, 0],
  hoverStrength: 0,
  pulseOrigin: [0, 5, 0],
  pulseAge: 10,
  pulseStrength: 0,
  starEnergy: 0,

  panelOpen: false,
  lastPanelFocus: null,
  lastAboutFocus: null,
  exporting: false,
  fps: 60,
  qualityMode: null,
  adaptiveEnabled: true,
  qualityScale: 1,
  dprCap: 1.5,
  ada: { frames: 0, time: 0, slow: 0 },
  toastTimer: 0,
  saveTimer: 0,
  resizeRaf: 0,
};

const WORLD_SLOTS = ['foliage', 'garland', 'halo', 'glints', 'ornaments', 'ground', 'ring', 'forest', 'snow', 'aura', 'motes', 'gifts', 'snowman', 'stars', 'candy'];
const THEME_SLOTS = ['foliage', 'garland', 'halo', 'glints', 'ornaments', 'ground', 'ring', 'aura', 'motes'];

function cacheDom() {
  const ids = [
    'stage', 'ui', 'loader', 'loader-note', 'fallback', 'fallback-msg', 'fallback-retry',
    'gesture-hud', 'gesture-hud-text', 'hold-ring',
    'hand-toggle', 'hand-panel', 'hand-panel-close', 'hand-expand', 'hand-video', 'hand-canvas', 'hand-status', 'hand-meter-fill',
    'note-card', 'note-to', 'note-msg', 'note-from', 'note-dialog', 'note-close', 'note-share',
    'note-share-link', 'note-clear', 'note-to-input', 'note-from-input',
    'note-msg-input', 'note-count', 'letter-to', 'letter-body', 'letter-sign',
    'card-dialog', 'note-card-img', 'note-card-save', 'note-card-share', 'note-card-back',
    'particle-count', 'stat-particles', 'stat-fps', 'clock', 'swatches', 'theme-cards',
    'panel', 'panel-toggle', 'panel-close', 'panel-backdrop', 'sound-top', 'about-open', 'about-dialog', 'about-close',
    'fullscreen-btn', 'glow', 'glow-out', 'snow', 'snow-out', 'orbit', 'orbit-out',
    'capture-btn', 'replay-btn', 'defaults-btn', 'zoom-in', 'zoom-out', 'zoom-readout', 'view-reset', 'toast',
  ];
  for (const id of ids) dom[camel(id)] = document.getElementById(id);
  dom.metaTheme = document.querySelector('meta[name="theme-color"]');
  dom.switchButtons = $all('[data-toggle]');
  dom.uiLayers = $all(':scope > .topbar, :scope > .hero, :scope > .left-rail, :scope > .tuner, :scope > .spine', dom.ui);
}

function camel(id) {
  return id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
}

function loadInitialSettings() {
  const out = { ...DEFAULT_SETTINGS };
  const saved = storageGet('settings', null);
  if (saved && typeof saved === 'object') {
    for (const k of Object.keys(out)) {
      if (!(k in saved)) continue;
      if (k === 'theme') {
        if (THEME_ORDER.includes(saved.theme)) out.theme = saved.theme;
      } else if (typeof out[k] === 'boolean') {
        if (typeof saved[k] === 'boolean') out[k] = saved[k];
      } else if (typeof out[k] === 'number') {
        if (typeof saved[k] === 'number' && isFinite(saved[k])) out[k] = clamp(saved[k], 0, 100);
      }
    }
  }
  out.sound = false;
  try {
    const q = new URLSearchParams(location.search);
    const t = q.get('theme');
    if (t && THEME_ORDER.includes(t)) out.theme = t;
    state.qualityMode = q.get('quality');
  } catch (_) { /* location.search can be absent in odd embeds */ }
  if (!THEME_ORDER.includes(out.theme)) out.theme = 'midnight';
  return out;
}

function persistSettingsNow() {
  if (state.saveTimer) { clearTimeout(state.saveTimer); state.saveTimer = 0; }
  storageSet('settings', state.settings);
}

function persistSettingsSoon() {
  if (state.saveTimer) clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(() => { state.saveTimer = 0; storageSet('settings', state.settings); }, 220);
}

/* --------------------------------------------------------------------------
   Theme controls & visual state
   -------------------------------------------------------------------------- */

function buildThemeControls() {
  dom.swatches.innerHTML = THEME_ORDER.map((id) => {
    const t = THEMES[id];
    return `<button class="swatch" type="button" data-theme="${id}" style="--sw:${t.css.swatch}" aria-label="切换为${t.name}夜色" aria-pressed="false" title="${t.name} · ${t.en}"></button>`;
  }).join('');
  dom.themeCards.innerHTML = THEME_ORDER.map((id) => {
    const t = THEMES[id];
    return `<button class="theme-card" type="button" data-theme="${id}" aria-pressed="false" style="--sw:${t.css.swatch}"><span class="theme-orb" aria-hidden="true"></span><span class="theme-meta"><span class="theme-name">${t.name}</span><span class="theme-en">${t.en}</span></span></button>`;
  }).join('');
}

function syncThemeUI() {
  $all('[data-theme]', dom.swatches).forEach((b) => b.setAttribute('aria-pressed', b.dataset.theme === state.themeId ? 'true' : 'false'));
  $all('.theme-card', dom.themeCards).forEach((b) => {
    const on = b.dataset.theme === state.themeId;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function updateParticleCountUI() {
  const n = state.world ? state.world.counts.total : 0;
  dom.particleCount.textContent = formatNumber(n);
  dom.statParticles.textContent = formatNumber(n);
}

function updateThemeClouds(compiled) {
  let cached = state.themeClouds.get(state.themeId);
  if (!cached) {
    cached = {
      foliage: buildFoliage(compiled),
      garland: buildGarland(compiled),
      halo: buildStarHalo(compiled),
      glints: buildGlints(compiled),
      ornaments: buildOrnaments(compiled),
      ground: buildGround(compiled),
      ring: buildFairyRing(compiled),
      aura: buildAura(compiled),
      motes: buildMotes(compiled),
    };
    state.themeClouds.set(state.themeId, cached);
  }
  for (const slot of THEME_SLOTS) {
    state.world[slot] = cached[slot];
    renderer.setCloud(slot, cached[slot]);
  }
  let total = 0;
  for (const slot of WORLD_SLOTS) total += state.world[slot].count;
  state.world.counts.total = total;
  updateParticleCountUI();
}

function applyTheme(themeId, { announce = false, save = true } = {}) {
  if (!THEMES[themeId]) return;
  state.themeId = themeId;
  state.settings.theme = themeId;
  state.theme = compileTheme(THEMES[themeId]);
  renderer.setTheme(state.theme);
  document.body.dataset.theme = themeId;
  if (dom.metaTheme) dom.metaTheme.setAttribute('content', THEMES[themeId].sky.top);
  updateThemeClouds(state.theme);
  syncThemeUI();
  if (save) persistSettingsNow();
  if (announce && state.revealed) {
    state.starEnergy = Math.max(state.starEnergy, 0.35);
    showToast(`夜色已换 · ${THEMES[themeId].name}`);
    sound.chime('theme');
    vibrate(8);
  }
}

/* --------------------------------------------------------------------------
   Controls — sliders, switches, camera
   -------------------------------------------------------------------------- */

function setRangeUI(input, output, value, suffix = '%') {
  const v = clamp(Number(value), 0, 100);
  input.value = String(v);
  input.style.setProperty('--fill', v + '%');
  output.textContent = v + suffix;
}

function syncAllControls() {
  setRangeUI(dom.glow, dom.glowOut, state.settings.bloom);
  setRangeUI(dom.snow, dom.snowOut, state.settings.snow);
  setRangeUI(dom.orbit, dom.orbitOut, state.settings.orbit);
  syncToggleUI();
  updateZoomReadout();
}

function syncToggleUI() {
  for (const btn of dom.switchButtons) {
    const key = btn.dataset.toggle;
    let on = !!state.settings[key];
    if (key === 'sound') on = state.settings.sound && !!(sound && sound.enabled);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  }
  const on = state.settings.sound && !!(sound && sound.enabled);
  dom.soundTop.setAttribute('aria-pressed', on ? 'true' : 'false');
  dom.soundTop.setAttribute('aria-label', on ? '关闭生成式音景' : '开启生成式音景');
  dom.soundTop.title = on ? '关闭生成式音景 (S)' : '生成式音景 (S)';
}

function toggleSetting(key) {
  if (key === 'sound') {
    toggleSound();
    return;
  }
  if (!(key in state.settings)) return;
  state.settings[key] = !state.settings[key];
  if (key === 'autoRotate') {
    state.lastInteract = state.settings.autoRotate ? -1000 : state.time;
    showToast(state.settings.autoRotate ? '镜头开始缓缓环绕' : '冬夜已为你停驻');
  } else if (key === 'aurora') {
    showToast(state.settings.aurora ? '远天极光已苏醒' : '远天安静下来');
  } else if (key === 'mirror') {
    showToast(state.settings.mirror ? '冰湖映出倒影' : '冰湖隐去倒影');
  }
  syncToggleUI();
  persistSettingsSoon();
  sound.chime('toggle');
}

async function toggleSound() {
  if (!sound) return false;
  if (!sound.enabled) {
    try {
      await sound.enable();
      state.settings.sound = true;
      sound.chime('toggle');
      showToast('生成式音景已开启 · 建议戴上耳机');
      vibrate(8);
    } catch (err) {
      console.warn('Soundscape unavailable', err);
      state.settings.sound = false;
      showToast('这台设备暂时无法播放音景');
    }
  } else {
    sound.disable();
    state.settings.sound = false;
    showToast('音景已静音 · 雪还在落');
  }
  syncToggleUI();
  persistSettingsNow();
  return state.settings.sound;
}

function updateZoomReadout() {
  if (!dom.zoomReadout) return;
  dom.zoomReadout.textContent = Math.round(100 / state.zoomTarget) + '%';
}

function zoomBy(factor) {
  state.zoomTarget = clamp(state.zoomTarget * factor, 0.68, 1.42);
  updateZoomReadout();
  state.lastInteract = state.time;
}

function resetView(message = '镜头归位 · 星河如初') {
  state.fling.yaw = 0;
  state.fling.pitch = 0;
  state.yawTarget = Math.round(state.yawTarget / TAU) * TAU;
  state.pitchTarget = -0.06;
  state.zoomTarget = 1;
  state.lastInteract = state.time + 1.5;
  updateZoomReadout();
  hideGestureHud();
  showToast(message);
  sound.chime('tap');
}

/* --------------------------------------------------------------------------
   Toast, panel, dialog, fullscreen
   -------------------------------------------------------------------------- */

function showToast(text, ms = 2600) {
  if (!dom.toast) return;
  dom.toast.textContent = text;
  dom.toast.classList.add('is-visible');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    dom.toast.classList.remove('is-visible');
    state.toastTimer = 0;
  }, ms);
}

function openPanel() {
  if (state.panelOpen) return;
  cancelPointerInteraction();
  state.panelOpen = true;
  state.lastPanelFocus = dom.panelToggle;
  dom.panel.inert = false;
  dom.panel.removeAttribute('inert');
  dom.panel.setAttribute('aria-hidden', 'false');
  dom.panel.classList.add('is-open');
  dom.panelToggle.setAttribute('aria-expanded', 'true');
  dom.panelBackdrop.hidden = false;
  requestAnimationFrame(() => dom.panelBackdrop.classList.add('is-visible'));
  for (const el of dom.uiLayers) el.inert = true;
  state.pointer.inside = false;
  setTimeout(() => {
    if (state.panelOpen) dom.panelClose.focus({ preventScroll: true });
  }, 70);
}

function closePanel() {
  if (!state.panelOpen) return;
  state.panelOpen = false;
  dom.panel.classList.remove('is-open');
  dom.panel.setAttribute('aria-hidden', 'true');
  dom.panel.inert = true;
  dom.panelToggle.setAttribute('aria-expanded', 'false');
  dom.panelBackdrop.classList.remove('is-visible');
  for (const el of dom.uiLayers) el.inert = false;
  setTimeout(() => {
    if (!state.panelOpen) dom.panelBackdrop.hidden = true;
  }, 500);
  dom.panelToggle.focus({ preventScroll: true });
}

function trapPanelFocus(e) {
  if (e.key !== 'Tab' || !state.panelOpen) return;
  const focusables = $all('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])', dom.panel)
    .filter((el) => el.offsetParent !== null && !el.inert);
  if (!focusables.length) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function openAbout() {
  if (state.panelOpen) closePanel();
  cancelPointerInteraction();
  state.lastAboutFocus = document.activeElement;
  state.pointer.inside = false;
  if (dom.aboutDialog && !dom.aboutDialog.open) dom.aboutDialog.showModal();
  dom.aboutClose.focus({ preventScroll: true });
}

function closeAbout() {
  if (dom.aboutDialog && dom.aboutDialog.open) dom.aboutDialog.close();
}

function toggleFullscreen() {
  const root = document.documentElement;
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  } else if (root.requestFullscreen) {
    root.requestFullscreen().catch(() => showToast('此浏览器暂不支持全屏'));
  } else {
    showToast('此浏览器暂不支持全屏');
  }
}

function syncFullscreenUI() {
  const on = !!document.fullscreenElement;
  dom.fullscreenBtn.setAttribute('aria-label', on ? '退出全屏' : '进入全屏');
  dom.fullscreenBtn.title = on ? '退出全屏' : '全屏';
}

/* --------------------------------------------------------------------------
   Wishes, comets, fireworks
   -------------------------------------------------------------------------- */

function fireShow() {
  if (!state.revealed) return;
  const palette = state.theme.firework;
  const patterns = ['peony', 'ring', 'willow'];
  const p1 = patterns[Math.floor(Math.random() * patterns.length)];
  const p2 = patterns[Math.floor(Math.random() * patterns.length)];
  const origin1 = [lerp(-4.4, -1.2, Math.random()), lerp(6.8, 10.1, Math.random()), lerp(0.6, 2.4, Math.random())];
  spawnBurst(origin1, palette, { pattern: p1, count: 230, speed: 4.6, crackle: true });
  fx.schedule(0.22, () => {
    const origin2 = [lerp(-1.0, 2.0, Math.random()), lerp(8.0, 11.0, Math.random()), lerp(0.3, 2.0, Math.random())];
    spawnBurst(origin2, palette, { pattern: p2, count: 205, speed: 4.4, crackle: true });
  });
  state.starEnergy = Math.max(state.starEnergy, 0.3);
  sound.chime('firework');
}

function isOnTree(p) {
  if (!p) return false;
  if (p[1] < 0.15 || p[1] > TREE.STAR_Y + 1.1) return false;
  const y = clamp(p[1], TREE.BASE_Y, TREE.STAR_Y - 0.25);
  const env = treeEnvelopeAtY(y) + 0.62;
  const r = Math.hypot(p[0], p[2]);
  return r < Math.max(env, p[1] > 9.9 ? 1.55 : 0);
}

function handleTap(nx, ny) {
  const p = pointOnRay(nx, ny, state.camDist * 0.985);
  if (!p) return;
  const palette = state.theme.firework;
  if (isOnTree(p)) {
    triggerPulse(p, 1.0);
    state.starEnergy = Math.max(state.starEnergy, 0.28);
    spawnBurst(p, palette, { pattern: 'peony', count: 180, speed: 3.7, size: 4.2, crackle: true });
    sound.chime('firework');
    vibrate(9);
  } else {
    p[1] = Math.max(p[1], 1.15);
    const patterns = ['peony', 'ring', 'willow'];
    const pat = patterns[Math.floor(Math.random() * patterns.length)];
    spawnBurst(p, palette, {
      pattern: pat,
      count: pat === 'willow' ? 245 : 225,
      speed: pat === 'willow' ? 4.15 : 4.55,
      crackle: true,
    });
    sound.chime('firework');
    vibrate(10);
  }
}

function triggerPulse(point, strength = 1) {
  state.pulseOrigin = [point[0], point[1], point[2]];
  state.pulseAge = 0;
  state.pulseStrength = Math.max(state.pulseStrength, strength);
}

function spawnBurst(origin, palette, options = {}) {
  if (fx) fx.burst(origin, palette, options);
}

function replayAssembly() {
  if (!state.revealed) return;
  if (state.panelOpen) closePanel();
  if (state.reducedMotion) {
    state.assembly = 1;
    state.assemblyStart = -1e9;
    state.starEnergy = 0.6;
    showToast('冷杉已在雪中静立');
    return;
  }
  state.assembly = 0;
  state.prevAssembly = 0;
  state.assemblyStart = state.time + 0.04;
  state.starEnergy = 0;
  state.pulseStrength = 0;
  state.lastInteract = state.time + 1.5;
  showToast('星尘正在重聚…', 2000);
  sound.chime('tap');
  vibrate(8);
}

/* --------------------------------------------------------------------------
   Camera & ray helpers
   -------------------------------------------------------------------------- */

function markInteract() {
  state.lastInteract = state.time;
}

function ndcFromClient(clientX, clientY) {
  const w = state.vw || window.innerWidth;
  const h = state.vh || window.innerHeight;
  return { nx: (clientX / w) * 2 - 1, ny: 1 - (clientY / h) * 2 };
}

function updatePointerFromEvent(e) {
  const rect = dom.stage.getBoundingClientRect();
  if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
    state.pointer.inside = false;
    return;
  }
  state.pointer.nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  state.pointer.ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
  state.pointer.inside = true;
}

function pointOnRay(nx, ny, distance) {
  const b = state.basis;
  if (!b) return null;
  const dx = b.forward[0] + b.right[0] * (nx * b.aspect * b.tanHalf) + b.up[0] * (ny * b.tanHalf);
  const dy = b.forward[1] + b.right[1] * (nx * b.aspect * b.tanHalf) + b.up[1] * (ny * b.tanHalf);
  const dz = b.forward[2] + b.right[2] * (nx * b.aspect * b.tanHalf) + b.up[2] * (ny * b.tanHalf);
  const l = Math.hypot(dx, dy, dz) || 1;
  return [
    b.eye[0] + (dx / l) * distance,
    b.eye[1] + (dy / l) * distance,
    b.eye[2] + (dz / l) * distance,
  ];
}

function updateCamera(dt) {
  const s = state.settings;
  const aspect = (state.vw || 1) / (state.vh || 1);
  const stacked = state.vw <= 960;
  const tanHalf = Math.tan((36 * Math.PI) / 360);
  const centerY = 5.36;

  let baseDist = 22.4;
  let aimLift = 0.02;
  let shiftFactor = 0.13;
  if (stacked) {
    shiftFactor = 0;
    if (aspect < 0.62) {
      baseDist = Math.max(22.4, 12.95 / Math.max(aspect, 0.3));
      aimLift = 1.05;
      if (state.vh < 760) {
        // Short phones (e.g. 375×667): shrink and lift the tree clear of the type.
        baseDist = Math.max(baseDist, 30.6 + (760 - state.vh) * 0.005);
        aimLift = 1.25 + (760 - state.vh) * 0.001;
      }
    } else if (aspect < 1.12) {
      baseDist = 29.0;
      aimLift = 1.58;
    } else {
      baseDist = Math.max(27.0, 13.0 / Math.max(aspect, 0.6));
      aimLift = 0.85;
    }
  }
  state.settingsBaseDist = baseDist;

  // Desired pointer parallax: only while hovering the open night, never during a drag
  const wantNx = state.pointer.inside && state.pointers.size === 0 ? state.pointer.nx : 0;
  const wantNy = state.pointer.inside && state.pointers.size === 0 ? state.pointer.ny : 0;
  const pk = 1 - Math.exp(-dt * 2.5);
  state.smoothNx += (wantNx - state.smoothNx) * pk;
  state.smoothNy += (wantNy - state.smoothNy) * pk;

  // Brief inertial coast after a quick drag; auto-orbit waits for it to settle.
  if (state.pointers.size === 0 && (Math.abs(state.fling.yaw) > 0.004 || Math.abs(state.fling.pitch) > 0.004)) {
    state.yawTarget += state.fling.yaw * dt;
    state.pitchTarget = clamp(state.pitchTarget + state.fling.pitch * dt, -0.28, 0.22);
    const fd = Math.exp(-dt * 3.3);
    state.fling.yaw *= fd;
    state.fling.pitch *= fd;
    state.lastInteract = state.time;
  } else if (state.pointers.size === 0 && (state.fling.yaw !== 0 || state.fling.pitch !== 0)) {
    state.fling.yaw = 0;
    state.fling.pitch = 0;
  }

  // Leisurely automatic orbit. Stops while the visitor is steering or soon after.
  if (
    s.autoRotate && !state.reducedMotion && state.pointers.size === 0 &&
    state.time - state.lastInteract > 1.2 && state.revealed
  ) {
    state.yawTarget += dt * (0.008 + 0.095 * (s.orbit / 100));
    if (Math.abs(state.yawTarget) > 500) {
      state.yawTarget -= Math.round(state.yawTarget / TAU) * TAU;
      state.yaw -= Math.round(state.yaw / TAU) * TAU;
    }
  }

  const camK = 1 - Math.exp(-dt * 6.5);
  state.yaw += (state.yawTarget - state.yaw) * camK;
  state.pitch += (state.pitchTarget - state.pitch) * (1 - Math.exp(-dt * 5.5));
  state.zoom += (state.zoomTarget - state.zoom) * (1 - Math.exp(-dt * 5.0));

  const yaw = state.yaw + state.smoothNx * 0.030;
  const pitch = state.pitch + state.smoothNy * 0.012;
  const distActual = baseDist * state.zoom;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const eye = [
    Math.sin(yaw) * cp * distActual,
    centerY + sp * distActual + state.smoothNy * 0.08,
    Math.cos(yaw) * cp * distActual,
  ];

  // Off-axis composition: aim to the right of the tree so it sits at 37% of the frame,
  // while the camera itself still orbits the tree axis.
  const rightOrbit = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const visibleWidth = 2 * baseDist * tanHalf * aspect;
  const shiftWorld = visibleWidth * shiftFactor;
  const aimY = centerY + aimLift + state.smoothNy * 0.10;
  const target = [rightOrbit[0] * shiftWorld, aimY, rightOrbit[2] * shiftWorld];
  const view = mat4LookAt(eye, target, [0, 1, 0]);
  const proj = mat4Perspective((36 * Math.PI) / 180, aspect, 0.1, 170);

  const forward = norm3([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]);
  const right = norm3([
    forward[1] * 0 - forward[2] * 1,
    forward[2] * 0 - forward[0] * 0,
    forward[0] * 1 - forward[1] * 0,
  ]);
  const up = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  state.basis = {
    eye, target, view, proj, forward, right, up, aspect, tanHalf,
    baseDist, distActual,
  };
  state.camDist = distActual;
}

function updateHover(dt) {
  let target = 0;
  let point = null;
  if (state.pointer.inside && state.pointers.size === 0 && state.revealed && state.assembly > 0.82) {
    const p = pointOnRay(state.pointer.nx, state.pointer.ny, state.camDist * 0.985);
    if (isOnTree(p)) {
      target = 1;
      point = p;
    }
  }
  if (point) {
    const k = 1 - Math.exp(-dt * 12);
    state.hoverPoint[0] += (point[0] - state.hoverPoint[0]) * k;
    state.hoverPoint[1] += (point[1] - state.hoverPoint[1]) * k;
    state.hoverPoint[2] += (point[2] - state.hoverPoint[2]) * k;
  }
  const rate = target > state.hoverStrength ? 2.8 : 1.7;
  state.hoverStrength += (target - state.hoverStrength) * (1 - Math.exp(-dt * rate));
  if (state.hoverStrength < 0.002) state.hoverStrength = 0;
}

function updateAssembly() {
  if (state.reducedMotion) {
    state.assembly = 1;
    state.prevAssembly = 1;
    return;
  }
  const raw = state.assemblyStart > 1e8 ? 0 : clamp((state.time - state.assemblyStart) / state.assemblyDuration, 0, 1);
  const a = easeInOutCubic(raw);
  state.assembly = a;
  if (state.prevAssembly < 0.999 && a >= 0.999) {
    state.assemblyFinishedOnce = true;
    state.starEnergy = Math.max(state.starEnergy, 0.28);
    sound.chime('tap');
  }
  state.prevAssembly = a;
}

/* --------------------------------------------------------------------------
   Pointer & keyboard interaction
   -------------------------------------------------------------------------- */

function showGestureHud(text) {
  if (!dom.gestureHud) return;
  if (dom.gestureHudText) dom.gestureHudText.textContent = text;
  dom.gestureHud.classList.add('is-visible');
  if (state.gestureHudTimer) { clearTimeout(state.gestureHudTimer); state.gestureHudTimer = 0; }
}

function hideGestureHud(delay = 0) {
  if (!dom.gestureHud) return;
  if (state.gestureHudTimer) { clearTimeout(state.gestureHudTimer); state.gestureHudTimer = 0; }
  const act = () => {
    if (state.pinch) return;
    dom.gestureHud.classList.remove('is-visible');
    state.gestureHudTimer = 0;
  };
  if (delay > 0) state.gestureHudTimer = setTimeout(act, delay); else act();
}

function hideHoldRing() {
  if (state.holdRingTimer) { clearTimeout(state.holdRingTimer); state.holdRingTimer = 0; }
  if (!dom.holdRing) return;
  dom.holdRing.hidden = true;
  dom.holdRing.classList.remove('is-charging', 'is-burst');
}

function cancelLongPress() {
  const lp = state.longPress;
  if (lp) {
    if (lp.showTimer) clearTimeout(lp.showTimer);
    if (lp.fireTimer) clearTimeout(lp.fireTimer);
    state.longPress = null;
  }
  hideHoldRing();
  if (state.pointers.size < 2) hideGestureHud();
}

function startLongPress(pointerId, clientX, clientY, nx, ny) {
  cancelLongPress();
  const token = { pointerId, startX: clientX, startY: clientY, nx, ny };
  token.showTimer = setTimeout(() => {
    if (state.longPress !== token) return;
    const g = state.gesture;
    if (state.pointers.size !== 1 || !g || g.id !== pointerId || g.moved) return;
    if (dom.holdRing) {
      dom.holdRing.style.left = clientX + 'px';
      dom.holdRing.style.top = clientY + 'px';
      dom.holdRing.hidden = false;
      dom.holdRing.classList.remove('is-charging', 'is-burst');
      void dom.holdRing.offsetWidth;
      dom.holdRing.classList.add('is-charging');
    }
    showGestureHud('长按 · 蓄一束星光');
  }, 180);
  token.fireTimer = setTimeout(() => {
    if (state.longPress !== token) return;
    state.longPress = null;
    const g = state.gesture;
    if (state.pointers.size !== 1 || !g || g.id !== pointerId || g.moved) {
      hideHoldRing();
      hideGestureHud();
      return;
    }
    g.longPressed = true;
    g.moved = true;
    g.lastMoveTime = performance.now();
    if (dom.holdRing) {
      dom.holdRing.hidden = false;
      dom.holdRing.style.left = clientX + 'px';
      dom.holdRing.style.top = clientY + 'px';
      dom.holdRing.classList.remove('is-charging');
      void dom.holdRing.offsetWidth;
      dom.holdRing.classList.add('is-burst');
      if (state.holdRingTimer) clearTimeout(state.holdRingTimer);
      state.holdRingTimer = setTimeout(() => {
        if (dom.holdRing) dom.holdRing.hidden = true;
        if (dom.holdRing) dom.holdRing.classList.remove('is-burst');
        state.holdRingTimer = 0;
      }, 540);
    }
    const point = pointOnRay(nx, ny, state.camDist * 0.985);
    if (point) {
      const palette = state.theme.firework;
      if (isOnTree(point)) {
        triggerPulse(point, 1.35);
        state.starEnergy = Math.max(state.starEnergy, 0.55);
        spawnBurst(point, palette, { pattern: 'peony', count: 250, speed: 4.7, size: 5.8, crackle: true });
        fx.schedule(0.15, () => spawnBurst(point, palette, { pattern: 'ring', count: 175, speed: 4.1, crackle: false }));
      } else {
        point[1] = Math.max(point[1], 1.15);
        spawnBurst(point, palette, { pattern: 'peony', count: 260, speed: 5.0, size: 6.0, crackle: true });
        fx.schedule(0.14, () => spawnBurst(point, palette, { pattern: 'ring', count: 180, speed: 4.4, crackle: false }));
      }
      state.starEnergy = Math.max(state.starEnergy, 0.42);
      showToast('长按绽放 · 握住一束星光', 1500);
      sound.chime('firework');
      vibrate([14, 32, 18]);
    }
    showGestureHud('绽放 · 星光在指尖');
    hideGestureHud(800);
  }, 640);
  state.longPress = token;
}

function onStagePointerDown(e) {
  if (state.exporting) return;
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  if (!state.revealed) return;
  if (e.pointerType === 'mouse') updatePointerFromEvent(e);
  try { dom.stage.setPointerCapture(e.pointerId); } catch (_) { /* not fatal */ }
  const nowP = performance.now();
  state.pointers.set(e.pointerId, {
    x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, t: nowP,
  });
  state.lastInteract = state.time;
  const ndc = ndcFromClient(e.clientX, e.clientY);
  if (state.pointers.size === 1) {
    state.fling.yaw = 0;
    state.fling.pitch = 0;
    state.pinch = null;
    state.twoFinger = null;
    state.gesture = {
      id: e.pointerId,
      startX: e.clientX, startY: e.clientY,
      lastX: e.clientX, lastY: e.clientY,
      moved: false, multi: false, longPressed: false,
      downTime: nowP,
      downNx: ndc.nx, downNy: ndc.ny,
      vYaw: 0, vPitch: 0, lastMoveTime: nowP,
    };
    startLongPress(e.pointerId, e.clientX, e.clientY, ndc.nx, ndc.ny);
  } else if (state.pointers.size === 2) {
    cancelLongPress();
    const firstDragged = !!(state.gesture && state.gesture.moved);
    if (state.gesture) { state.gesture.moved = true; state.gesture.multi = true; }
    state.fling.yaw = 0;
    state.fling.pitch = 0;
    const pts = Array.from(state.pointers.values());
    let firstT = nowP;
    for (const q of pts) firstT = Math.min(firstT, q.t);
    state.twoFinger = { t0: nowP, tap: !firstDragged && (nowP - firstT < 320) };
    state.pinch = {
      startDist: Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
      startZoom: state.zoomTarget,
      lastAngle: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
      rotation: 0,
    };
    hideGestureHud();
    document.body.classList.add('is-dragging');
  } else {
    cancelLongPress();
    if (state.gesture) { state.gesture.moved = true; state.gesture.multi = true; }
    if (state.twoFinger) state.twoFinger.tap = false;
  }
  e.preventDefault();
}

function onStagePointerMove(e) {
  if (state.pointers.has(e.pointerId)) {
    const p = state.pointers.get(e.pointerId);
    p.x = e.clientX; p.y = e.clientY;
    const g = state.gesture;
    const nowM = performance.now();
    if (state.pointers.size === 1 && g && g.id === e.pointerId) {
      const dx = e.clientX - g.lastX;
      const dy = e.clientY - g.lastY;
      g.lastX = e.clientX;
      g.lastY = e.clientY;
      if (state.twoFinger && state.twoFinger.tap &&
          Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > 10) {
        state.twoFinger.tap = false;
      }
      if (!g.moved && Math.hypot(e.clientX - g.startX, e.clientY - g.startY) > 5) {
        cancelLongPress();
        g.moved = true;
        g.lastMoveTime = nowM;
        g.vYaw = 0;
        g.vPitch = 0;
        if (state.twoFinger) state.twoFinger.tap = false;
        document.body.classList.add('is-dragging');
      }
      if (g.moved) {
        const dtm = Math.max(0.008, Math.min(0.12, (nowM - g.lastMoveTime) / 1000));
        g.lastMoveTime = nowM;
        const yawDelta = -dx * 0.0055;
        const pitchDelta = dy * 0.0032;
        state.yawTarget += yawDelta;
        state.pitchTarget = clamp(state.pitchTarget + pitchDelta, -0.28, 0.22);
        g.vYaw = lerp(g.vYaw, yawDelta / dtm, 0.45);
        g.vPitch = lerp(g.vPitch, pitchDelta / dtm, 0.45);
        state.lastInteract = state.time;
      }
    } else if (state.pointers.size >= 2 && state.pinch) {
      const pts = Array.from(state.pointers.values());
      const a = pts[0];
      const b = pts[1];
      const ddx = b.x - a.x;
      const ddy = b.y - a.y;
      const dist = Math.max(20, Math.hypot(ddx, ddy));
      const angle = Math.atan2(ddy, ddx);
      let da = angle - state.pinch.lastAngle;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      state.pinch.lastAngle = angle;
      state.pinch.rotation += da;
      state.yawTarget -= da;
      state.zoomTarget = clamp((state.pinch.startZoom * state.pinch.startDist) / dist, 0.68, 1.42);
      updateZoomReadout();
      state.lastInteract = state.time;
      if (state.gesture) { state.gesture.moved = true; state.gesture.multi = true; }
      cancelLongPress();
      if (state.twoFinger && state.twoFinger.tap) {
        for (const q of pts) {
          if (Math.hypot(q.x - q.startX, q.y - q.startY) > 10) { state.twoFinger.tap = false; break; }
        }
        if (nowM - state.twoFinger.t0 > 620) state.twoFinger.tap = false;
      }
      const rotDeg = Math.abs(state.pinch.rotation * 180 / Math.PI);
      const mag = 1 / state.zoomTarget;
      showGestureHud(`双指 · 缩放 ${mag.toFixed(2)}×` + (rotDeg > 1.5 ? ` · 旋转 ${Math.round(rotDeg)}°` : ''));
      document.body.classList.add('is-dragging');
    }
    e.preventDefault();
    return;
  }
  if (e.pointerType === 'mouse' && !state.exporting) updatePointerFromEvent(e);
}

function onStagePointerEnd(e) {
  if (!state.pointers.has(e.pointerId)) return;
  if (e.type === 'pointercancel') {
    cancelPointerInteraction();
    return;
  }
  const nowE = performance.now();
  const g = state.gesture;
  cancelLongPress();
  state.pointers.delete(e.pointerId);
  if (state.pointers.size === 0) {
    const two = state.twoFinger;
    const canTwoTap = !!(two && two.tap && e.type === 'pointerup' && nowE - two.t0 < 520);
    state.pinch = null;
    state.twoFinger = null;
    state.gesture = null;
    document.body.classList.remove('is-dragging');
    hideGestureHud();
    if (canTwoTap) {
      markInteract();
      vibrate(10);
      resetView('双指轻点 · 镜头归位');
      return;
    }
    if (g && !g.multi && g.moved && !g.longPressed && g.id === e.pointerId && (nowE - g.lastMoveTime) < 120) {
      state.fling.yaw = clamp(g.vYaw, -3.4, 3.4);
      state.fling.pitch = clamp(g.vPitch, -1.6, 1.6);
    }
    const isTap = g && !g.moved && !g.multi && !g.longPressed && (nowE - g.downTime < 700);
    if (isTap && state.revealed) {
      markInteract();
      handleTap(g.downNx, g.downNy);
    }
    return;
  }
  if (state.pointers.size === 1) {
    const entry = state.pointers.entries().next().value;
    const id = entry[0], p = entry[1];
    state.gesture = {
      id, startX: p.startX, startY: p.startY, lastX: p.x, lastY: p.y,
      moved: false, multi: true, longPressed: false, downTime: p.t,
      downNx: state.pointer.nx, downNy: state.pointer.ny,
      vYaw: 0, vPitch: 0, lastMoveTime: nowE,
    };
    state.pinch = null;
    document.body.classList.remove('is-dragging');
    hideGestureHud();
    return;
  }
  if (state.pointers.size === 2) {
    const pts = Array.from(state.pointers.values());
    state.pinch = {
      startDist: Math.max(20, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
      startZoom: state.zoomTarget,
      lastAngle: Math.atan2(pts[1].y - pts[0].y, pts[1].x - pts[0].x),
      rotation: 0,
    };
    state.twoFinger = null;
    if (state.gesture) { state.gesture.moved = true; state.gesture.multi = true; }
  }
}

function onStagePointerLeave(e) {
  if (e.pointerType === 'mouse' && !state.pointers.has(e.pointerId)) state.pointer.inside = false;
}

function onStageWheel(e) {
  if (state.exporting || !state.revealed) return;
  e.preventDefault();
  const dy = clamp(e.deltaY, -180, 180);
  const factor = Math.exp(dy * 0.00115);
  state.zoomTarget = clamp(state.zoomTarget * factor, 0.68, 1.42);
  updateZoomReadout();
  markInteract();
  if (e.pointerType === 'mouse' || e.clientX !== undefined) updatePointerFromEvent(e);
}

function cancelPointerInteraction() {
  state.pointers.clear();
  state.pinch = null;
  state.twoFinger = null;
  state.gesture = null;
  state.fling.yaw = 0;
  state.fling.pitch = 0;
  document.body.classList.remove('is-dragging');
  cancelLongPress();
  hideGestureHud();
}

function onGlobalKeyDown(e) {
  const t = e.target;
  const tag = (t && t.tagName ? t.tagName : '').toUpperCase();
  const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable);
  const role = t && t.getAttribute ? t.getAttribute('role') : '';
  const interactive = tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || role === 'switch' || role === 'button';

  if (e.key === 'Escape') {
    if (state.panelOpen) {
      e.preventDefault();
      closePanel();
      return;
    }
    if (state.hand.active && state.hand.full) {
      e.preventDefault();
      setHandFull(false);
      return;
    }
    if (typing) { t.blur(); return; }
    return;
  }
  if (dom.aboutDialog && dom.aboutDialog.open) return;
  if (dom.noteDialog && dom.noteDialog.open) return;
  if (dom.cardDialog && dom.cardDialog.open) return;
  if (typing) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.code === 'Space') {
    if (interactive) return;
    e.preventDefault();
    toggleSetting('autoRotate');
    return;
  }

  const key = e.key.toLowerCase();
  if (key === 'g') { e.preventDefault(); toggleHand(); return; }
  if (key === 'f') { e.preventDefault(); fireShow(); return; }
  if (key === 's') { e.preventDefault(); toggleSound(); return; }
  if (key === 'r') { e.preventDefault(); replayAssembly(); return; }
  if (key === 'p') { e.preventDefault(); capturePoster(); return; }
  if (key === '0') { e.preventDefault(); resetView(); return; }
  if (key === '+' || key === '=') { e.preventDefault(); zoomBy(0.9); return; }
  if (key === '-' || key === '_') { e.preventDefault(); zoomBy(1.1); return; }
  if (key >= '1' && key <= '4') {
    e.preventDefault();
    applyTheme(THEME_ORDER[Number(key) - 1], { announce: true });
    return;
  }
  if (key === 'arrowleft' || key === 'arrowright' || key === 'arrowup' || key === 'arrowdown') {
    if (interactive) return;
    e.preventDefault();
    if (key === 'arrowleft') state.yawTarget -= 0.11;
    if (key === 'arrowright') state.yawTarget += 0.11;
    if (key === 'arrowup') state.pitchTarget = clamp(state.pitchTarget - 0.035, -0.28, 0.22);
    if (key === 'arrowdown') state.pitchTarget = clamp(state.pitchTarget + 0.035, -0.28, 0.22);
    markInteract();
  }
}

/* --------------------------------------------------------------------------
   Resize, quality, FPS
   -------------------------------------------------------------------------- */

function getTargetPixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  return Math.max(0.55, Math.min(dpr, state.dprCap) * state.qualityScale);
}

function resizeRenderer() {
  if (!renderer) return;
  const w = Math.max(320, window.innerWidth || dom.stage.clientWidth || 1);
  const h = Math.max(240, window.innerHeight || dom.stage.clientHeight || 1);
  state.vw = window.innerWidth || w;
  state.vh = window.innerHeight || h;
  state.pixelRatio = getTargetPixelRatio();
  renderer.resize(state.vw, state.vh, state.pixelRatio);
}

function onWindowResize() {
  if (state.exporting) return;
  if (state.resizeRaf) cancelAnimationFrame(state.resizeRaf);
  state.resizeRaf = requestAnimationFrame(() => {
    state.resizeRaf = 0;
    resizeRenderer();
    state.ada.frames = 0;
    state.ada.time = 0;
  });
}

function updateFps(rawDt) {
  if (rawDt <= 0 || rawDt > 0.25 || state.exporting) return;
  const a = state.ada;
  a.frames += 1;
  a.time += rawDt;
  if (a.time >= 1.0) {
    const fps = a.frames / a.time;
    state.fps = fps;
    dom.statFps.textContent = String(Math.max(1, Math.round(Math.min(fps, 144))));
    if (state.adaptiveEnabled) {
      if (fps < 43) a.slow += 1; else a.slow = Math.max(0, a.slow - 1);
      if (a.slow >= 2 && state.qualityScale > 0.62) {
        state.qualityScale = Math.max(0.62, state.qualityScale * 0.87);
        a.slow = 0;
        resizeRenderer();
      }
    }
    a.frames = 0;
    a.time = 0;
  }
}

/* --------------------------------------------------------------------------
   Poster capture
   -------------------------------------------------------------------------- */

function drawPosterStar(g, cx, cy, r, fill) {
  g.save();
  g.fillStyle = fill;
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.quadraticCurveTo(cx + r * 0.13, cy - r * 0.13, cx + r, cy);
  g.quadraticCurveTo(cx + r * 0.13, cy + r * 0.13, cx, cy + r);
  g.quadraticCurveTo(cx - r * 0.13, cy + r * 0.13, cx - r, cy);
  g.quadraticCurveTo(cx - r * 0.13, cy - r * 0.13, cx, cy - r);
  g.closePath();
  g.fill();
  g.restore();
}

function wrapPosterText(g, text, maxWidth, maxLines = 3) {
  const lines = [];
  let line = '';
  for (const ch of Array.from(text)) {
    const test = line + ch;
    if (g.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + '…';
  }
  return lines;
}

/* Compose a finished editorial poster from the high-resolution scene still. */
function composePoster(W, H) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  g.drawImage(renderer.canvas, 0, 0, W, H);

  const theme = THEMES[state.themeId];
  const accent = theme.css.accent;
  const accent2 = theme.css.accent2;
  const ivory = '#f5f0e5';
  const count = formatNumber(state.world.counts.total);
  const wide = state.vw > 960 && W / H >= 1.15;

  if (wide) {
    const s = H / 900;
    const x0 = W - 539 * s;
    const maxW = 444 * s;

    // A velvety scrim for the type side, matching the page's atmosphere layer
    const scrim = g.createLinearGradient(W * 0.48, 0, W, 0);
    scrim.addColorStop(0, 'rgba(0,4,7,0)');
    scrim.addColorStop(0.45, 'rgba(0,4,7,0.34)');
    scrim.addColorStop(1, 'rgba(0,4,7,0.72)');
    g.fillStyle = scrim;
    g.fillRect(W * 0.46, 0, W * 0.54, H);

    // Brand lockup
    drawPosterStar(g, 60 * s, 43 * s, 12.5 * s, accent);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = ivory;
    g.font = `600 ${20 * s}px "Cormorant Garamond", Georgia, serif`;
    g.letterSpacing = `${5.2 * s}px`;
    g.fillText('LUMIÈRE', 84 * s, 43 * s);
    const brandW = g.measureText('LUMIÈRE').width;
    g.fillStyle = 'rgba(242,236,222,0.28)';
    g.fillRect(84 * s + brandW + 10 * s, 34 * s, 1.2 * s, 18 * s);
    g.fillStyle = 'rgba(242,236,222,0.58)';
    g.font = `500 ${9 * s}px "Manrope", "Segoe UI", sans-serif`;
    g.letterSpacing = `${2.2 * s}px`;
    g.fillText('NOËL · MMXXVI', 84 * s + brandW + 22 * s, 43 * s);

    // Eyebrow
    g.textBaseline = 'top';
    let y = 150 * s;
    const browLine = g.createLinearGradient(x0, 0, x0 + 34 * s, 0);
    browLine.addColorStop(0, 'rgba(0,0,0,0)');
    browLine.addColorStop(1, accent);
    g.fillStyle = browLine;
    g.fillRect(x0, y + 8 * s, 34 * s, 1.2 * s);
    g.fillStyle = accent;
    g.font = `600 ${10 * s}px "Manrope", "Microsoft YaHei UI", sans-serif`;
    g.letterSpacing = `${2.1 * s}px`;
    g.fillText('星夜限定 · WINTER SOLSTICE', x0 + 46 * s, y);

    // Headline — a porcelain line, then a warm gilded line
    const titleSize = 86 * s;
    y = 202 * s;
    g.font = `500 ${titleSize}px "Noto Serif SC", "Songti SC", "SimSun", serif`;
    g.letterSpacing = `${4.2 * s}px`;
    g.fillStyle = ivory;
    g.fillText('把心愿，', x0 - 4 * s, y);
    const titleGrad = g.createLinearGradient(x0, 0, x0 + maxW, 0);
    titleGrad.addColorStop(0, accent);
    titleGrad.addColorStop(1, accent2);
    g.fillStyle = titleGrad;
    g.fillText('留在冬夜', x0 - 4 * s, y + titleSize * 1.10);

    // Italic serif whisper
    y += titleSize * 1.10 * 2 + 8 * s;
    g.fillStyle = accent;
    g.font = `italic 500 ${28 * s}px "Cormorant Garamond", Georgia, serif`;
    g.letterSpacing = `${0.4 * s}px`;
    g.fillText('A wish the winter keeps.', x0 + 2 * s, y);

    // The two quiet lines of copy
    y += 47 * s;
    g.font = `400 ${13.5 * s}px "Manrope", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif`;
    g.letterSpacing = `${0.8 * s}px`;
    g.fillStyle = 'rgba(245,240,229,0.84)';
    g.fillText('雪会落满来路，而光会记得你。', x0 + 2 * s, y);
    y += 25 * s;
    g.fillStyle = 'rgba(228,238,233,0.60)';
    g.font = `400 ${12 * s}px "Manrope", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif`;
    g.fillText(`一座由 ${count} 粒微光长成的冷杉，在湖畔为你亮起。`, x0 + 2 * s, y);

    // Small architectural footer
    g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(226,236,232,0.32)';
    g.font = `500 ${9 * s}px "Manrope", "Segoe UI", sans-serif`;
    g.letterSpacing = `${1.8 * s}px`;
    g.fillText('A REAL-TIME WEBGL NIGHT · LUMIÈRE MMXXVI', 48 * s, H - 30 * s);
  } else {
    // Stacked / portrait keepsake: the type sits in the sky above the tree
    const s = H / 844;
    drawPosterStar(g, 29 * s, 26 * s, 10.5 * s, accent);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = ivory;
    g.font = `600 ${16 * s}px "Cormorant Garamond", Georgia, serif`;
    g.letterSpacing = `${3.5 * s}px`;
    g.fillText('LUMIÈRE', 46 * s, 26 * s);

    g.textBaseline = 'top';
    g.fillStyle = accent;
    g.font = `600 ${8.5 * s}px "Manrope", "Microsoft YaHei UI", sans-serif`;
    g.letterSpacing = `${1.5 * s}px`;
    g.fillText('星夜限定 · WINTER SOLSTICE', 22 * s, 79 * s);

    let titleSize = Math.min(41 * s, W * 0.093);
    g.font = `500 ${titleSize}px "Noto Serif SC", "Songti SC", "SimSun", serif`;
    g.letterSpacing = `${1.3 * s}px`;
    const title = '把心愿，留在冬夜';
    const measured = g.measureText(title).width;
    if (measured > W - 44 * s) {
      titleSize *= (W - 44 * s) / measured;
      g.font = `500 ${titleSize}px "Noto Serif SC", "Songti SC", "SimSun", serif`;
    }
    const yTitle = 97 * s;
    const first = '把心愿，';
    g.fillStyle = ivory;
    g.fillText(first, 20 * s, yTitle);
    const w1 = g.measureText(first).width;
    const tg = g.createLinearGradient(20 * s + w1, 0, W - 20 * s, 0);
    tg.addColorStop(0, accent);
    tg.addColorStop(1, accent2);
    g.fillStyle = tg;
    g.fillText('留在冬夜', 20 * s + w1, yTitle);

    g.fillStyle = 'rgba(245,240,229,0.82)';
    g.font = `400 ${11.5 * s}px "Manrope", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif`;
    g.letterSpacing = `${0.5 * s}px`;
    g.fillText('雪会落满来路，而光会记得你。', 22 * s, yTitle + titleSize * 1.20 + 8 * s);

    g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(226,236,232,0.34)';
    g.font = `500 ${8.5 * s}px "Manrope", "Segoe UI", sans-serif`;
    g.letterSpacing = `${1.4 * s}px`;
    g.fillText('LUMIÈRE · MMXXVI', 22 * s, H - 26 * s);
  }

  g.letterSpacing = '0px';
  return canvas;
}

async function capturePoster() {
  if (state.exporting || !state.revealed) return null;
  if (state.panelOpen) closePanel();
  state.exporting = true;
  dom.captureBtn.disabled = true;
  showToast('正在凝住这一帧星夜…', 2000);
  let blob = null;
  try {
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (_) { /* use fallbacks */ }
    const maxSide = 2880;
    const scale = Math.min(2.4, maxSide / Math.max(state.vw, 1));
    const exportW = Math.max(2, Math.round(state.vw * scale));
    const exportH = Math.max(2, Math.round(state.vh * scale));
    // Render one still frame at print resolution on the same WebGL context.
    renderer.resize(state.vw, state.vh, exportW / state.vw);
    const packed = fx.pack();
    renderer.render(buildFrame(packed));
    const poster = composePoster(exportW, exportH);
    resizeRenderer();
    blob = await new Promise((resolve, reject) => {
      poster.toBlob((b) => (b ? resolve(b) : reject(new Error('TO_BLOB_FAILED'))), 'image/png');
    });
  } catch (err) {
    console.error('Poster capture failed', err);
    showToast('没能留住这一帧，请再试一次');
  } finally {
    resizeRenderer();
    state.exporting = false;
    dom.captureBtn.disabled = false;
  }
  if (!blob) return null;
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const name = `lumiere-noel-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.png`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  showToast('已捕捉今夜星夜 · 高清 PNG 已保存', 3000);
  sound.chime('capture');
  vibrate(10);
  return { blob, name };
}

/* --------------------------------------------------------------------------
   Frame builder & render loop
   -------------------------------------------------------------------------- */

function buildFrame(fxPacked) {
  const b = state.basis;
  const assemblyStar = smoothstep(0.36, 0.78, state.assembly);
  return {
    time: state.time,
    view: b.view,
    proj: b.proj,
    parallax: [state.smoothNx, state.smoothNy],
    haloX: state.vw <= 960 ? 0.0 : -0.13 * b.aspect,
    theme: state.theme,
    assembly: state.assembly,
    mirrorOn: state.settings.mirror,
    auroraOn: state.settings.aurora,
    snowAmount: state.settings.snow / 100,
    snowWind: [
      Math.sin(state.time * 0.21) * 0.55 + Math.sin(state.time * 0.57 + 1.2) * 0.30,
      Math.cos(state.time * 0.17) * 0.25,
    ],
    bloom: (state.settings.bloom / 100) * 1.28,
    exposure: 1.0,
    vignette: 0.82,
    grain: 0.023,
    refDist: b.baseDist,
    sizeScale: 1.0,
    pulseAge: state.pulseAge,
    pulseStrength: state.pulseStrength,
    pulseOrigin: state.pulseOrigin,
    hoverStrength: state.hoverStrength,
    hoverPoint: state.hoverPoint,
    starEnergy: state.starEnergy,
    starVisibility: assemblyStar,
    handOpen: state.hand ? state.hand.open : 0.5,
    fx: fxPacked,
  };
}

function loop(nowMs) {
  requestAnimationFrame(loop);
  if (state.fatal) return;
  const now = nowMs / 1000;
  if (!state.lastNow) state.lastNow = now;
  let rawDt = now - state.lastNow;
  state.lastNow = now;
  if (rawDt > 0.3) rawDt = 0.016;
  if (rawDt < 0) rawDt = 0;
  if (state.exporting) return;

  const dt = Math.min(rawDt, 0.05);
  state.time += dt;
  state.realTime += rawDt;

  if (typeof updateHand === 'function') updateHand(dt);
  updateCamera(dt);
  updateAssembly();
  updateHover(dt);
  if (state.pulseStrength > 0) {
    state.pulseAge += dt;
    if (state.pulseAge > 3.0) state.pulseStrength = 0;
  }
  state.starEnergy = Math.max(0, state.starEnergy - dt * 0.55);
  fx.update(dt);
  const packed = fx.pack();
  renderer.render(buildFrame(packed));
  updateFps(rawDt);
}

/* --------------------------------------------------------------------------
   Reveal & boot
   -------------------------------------------------------------------------- */

function reveal() {
  if (state.revealed || state.fatal) return;
  state.revealed = true;
  state.assemblyFinishedOnce = false;
  if (!state.reducedMotion) {
    state.assembly = 0;
    state.prevAssembly = 0;
    state.assemblyStart = state.time + 0.04;
  } else {
    state.assembly = 1;
    state.prevAssembly = 1;
    state.assemblyStart = -1e9;
  }
  document.body.classList.remove('is-loading');
  document.body.classList.add('is-ready');
  dom.loader.classList.add('is-hidden');
  setTimeout(() => dom.loader.setAttribute('aria-hidden', 'true'), 1100);
  state.lastInteract = -1000;
  if (typeof onRevealNote === 'function') onRevealNote();
}

function fail(error) {
  state.fatal = true;
  console.error('LUMIÈRE failed to start:', error);
  if (dom.loader) dom.loader.classList.add('is-hidden');
  if (dom.fallbackRetry && !dom.fallbackRetry._bound) {
    dom.fallbackRetry._bound = true;
    dom.fallbackRetry.addEventListener('click', () => location.reload());
  }
  if (dom.fallback) {
    dom.fallback.hidden = false;
    if (dom.fallbackMsg) {
      const msg = String(error && error.message ? error.message : error);
      if (msg.includes('WEBGL2')) {
        dom.fallbackMsg.textContent = '这场星夜需要支持 WebGL 2 的浏览器。请开启硬件加速，或换一盏灯（Chrome / Edge / Safari / Firefox）再试。';
      } else {
        dom.fallbackMsg.textContent = '星河在汇聚时遇到了一点小状况。点击重新点亮即可再试一次。';
      }
    }
  }
}

function bindUI() {
  dom.glow.addEventListener('input', () => {
    state.settings.bloom = Number(dom.glow.value);
    setRangeUI(dom.glow, dom.glowOut, state.settings.bloom);
    persistSettingsSoon();
  });
  dom.snow.addEventListener('input', () => {
    state.settings.snow = Number(dom.snow.value);
    setRangeUI(dom.snow, dom.snowOut, state.settings.snow);
    persistSettingsSoon();
  });
  dom.orbit.addEventListener('input', () => {
    state.settings.orbit = Number(dom.orbit.value);
    setRangeUI(dom.orbit, dom.orbitOut, state.settings.orbit);
    persistSettingsSoon();
  });

  for (const btn of dom.switchButtons) {
    btn.addEventListener('click', () => toggleSetting(btn.dataset.toggle));
  }
  dom.soundTop.addEventListener('click', () => toggleSound());

  dom.swatches.addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme]');
    if (b) applyTheme(b.dataset.theme, { announce: true });
  });
  dom.themeCards.addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme]');
    if (b) applyTheme(b.dataset.theme, { announce: true });
  });

  dom.panelToggle.addEventListener('click', openPanel);
  dom.panelClose.addEventListener('click', closePanel);
  dom.panelBackdrop.addEventListener('click', closePanel);
  dom.panel.addEventListener('keydown', trapPanelFocus);

  dom.aboutOpen.addEventListener('click', openAbout);
  dom.aboutClose.addEventListener('click', closeAbout);
  dom.aboutDialog.addEventListener('click', (e) => {
    if (e.target === dom.aboutDialog) closeAbout();
  });
  dom.aboutDialog.addEventListener('close', () => {
    if (state.lastAboutFocus && document.contains(state.lastAboutFocus)) {
      state.lastAboutFocus.focus({ preventScroll: true });
    } else {
      dom.aboutOpen.focus({ preventScroll: true });
    }
  });

  dom.fullscreenBtn.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', syncFullscreenUI);
  dom.captureBtn.addEventListener('click', () => capturePoster());
  dom.replayBtn.addEventListener('click', replayAssembly);
  dom.defaultsBtn.addEventListener('click', resetDefaults);

  dom.zoomIn.addEventListener('click', () => zoomBy(0.9));
  dom.zoomOut.addEventListener('click', () => zoomBy(1.1));
  dom.zoomReadout.addEventListener('click', () => resetView());
  dom.viewReset.addEventListener('click', () => resetView());

  dom.stage.addEventListener('pointerdown', onStagePointerDown);
  dom.stage.addEventListener('pointermove', onStagePointerMove);
  dom.stage.addEventListener('pointerup', onStagePointerEnd);
  dom.stage.addEventListener('pointercancel', onStagePointerEnd);
  dom.stage.addEventListener('pointerleave', onStagePointerLeave);
  dom.stage.addEventListener('wheel', onStageWheel, { passive: false });
  dom.stage.addEventListener('contextmenu', (e) => e.preventDefault());
  dom.stage.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if (renderer) renderer._lost = true;
    cancelPointerInteraction();
    fail(new Error('WEBGL_CONTEXT_LOST'));
  });
  window.addEventListener('keydown', onGlobalKeyDown);
  window.addEventListener('blur', cancelPointerInteraction);
  document.addEventListener('visibilitychange', () => {
    state.lastNow = 0;
    state.ada.frames = 0;
    state.ada.time = 0;
    if (document.hidden) cancelPointerInteraction();
  });
}

function resetDefaults() {
  const previousTheme = state.settings.theme;
  state.settings = { ...DEFAULT_SETTINGS, sound: false };
  if (sound && sound.enabled) sound.disable();
  syncAllControls();
  if (previousTheme !== state.settings.theme) {
    applyTheme(DEFAULT_SETTINGS.theme, { announce: false, save: false });
  }
  state.lastInteract = -1000;
  persistSettingsNow();
  showToast('星夜配方已恢复默认');
  sound.chime('toggle');
}

function startClock() {
  const update = () => {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    dom.clock.textContent = `冬夜 · ${hh}:${mm}`;
  };
  update();
  setInterval(update, 30000);
}

function init() {
  if (state.initialized) return;
  cacheDom();
  state.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  state.settings = loadInitialSettings();
  if (state.reducedMotion) {
    state.settings.autoRotate = false;
    state.assembly = 1;
  }

  // Quality policy: automatic by default, with deterministic modes for capture & QA.
  if (state.qualityMode !== null) {
    state.adaptiveEnabled = false;
    if (state.qualityMode === 'low') { state.qualityScale = 0.68; state.dprCap = 1.0; }
    else if (state.qualityMode === 'balanced') { state.qualityScale = 0.86; state.dprCap = 1.25; }
    else { state.qualityScale = 1.0; state.dprCap = 2.0; }
  } else if (window.innerWidth <= 960 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) {
    // Phone-first defaults: lighter fill-rate, still auto-adjusts down if needed.
    state.dprCap = 1.25;
    state.qualityScale = 0.9;
  }

  state.themeId = state.settings.theme;
  state.theme = compileTheme(THEMES[state.themeId]);
  buildThemeControls();
  try {
    renderer = new Renderer(dom.stage);
  } catch (err) {
    fail(err);
    return;
  }
  renderer.setTheme(state.theme);
  state.world = buildWorld(state.theme);
  for (const slot of WORLD_SLOTS) renderer.setCloud(slot, state.world[slot]);
  state.themeClouds.set(state.themeId, {
    foliage: state.world.foliage,
    garland: state.world.garland,
    halo: state.world.halo,
    glints: state.world.glints,
    ornaments: state.world.ornaments,
    ground: state.world.ground,
    ring: state.world.ring,
    aura: state.world.aura,
    motes: state.world.motes,
  });
  updateThemeClouds(state.theme);
  updateParticleCountUI();
  fx = new Fireworks();
  sound = new WinterSoundscape();
  state.initialized = true;

  document.body.dataset.theme = state.themeId;
  if (dom.metaTheme) dom.metaTheme.setAttribute('content', THEMES[state.themeId].sky.top);
  syncThemeUI();
  syncAllControls();
  bindUI();
  if (typeof initNote === 'function') initNote();
  if (typeof initHand === 'function') initHand();
  resizeRenderer();
  startClock();
  window.addEventListener('resize', onWindowResize, { passive: true });
  window.addEventListener('orientationchange', onWindowResize, { passive: true });

  state.assemblyStart = 1e9;
  state.assembly = state.reducedMotion ? 1 : 0;
  state.prevAssembly = state.assembly;
  state.lastNow = 0;
  requestAnimationFrame(loop);

  // Give the embedded typefaces a beat to settle, then let the night in.
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready.catch(() => {}) : Promise.resolve();
  const minBeat = new Promise((resolve) => setTimeout(resolve, 700));
  Promise.all([fontsReady, minBeat]).then(() => {
    if (!state.fatal) setTimeout(reveal, 100);
  });

  exposeLumiere();
  window.__LUMIERE_READY__ = true;
}

function exposeLumiere() {
  window.LUMIERE = {
    state,
    get settings() { return state.settings; },
    get renderer() { return renderer; },
    get fx() { return fx; },
    get sound() { return sound; },
    applyTheme(id, announce = false) { applyTheme(id, { announce }); },
    fireShow,
    replayAssembly,
    resetView,
    zoomBy,
    togglePanel: openPanel,
    closePanel,
    capturePoster,
    toggleSound,
    toggleHand,
    simulateHandOpen,
    debug() {
      return {
        revealed: state.revealed,
        theme: state.themeId,
        counts: state.world ? state.world.counts : null,
        fps: Math.round(state.fps * 10) / 10,
        hdr: renderer ? renderer.hdr : null,
        rendererInfo: renderer ? renderer.rendererInfo : null,
        buffer: renderer ? [renderer.width, renderer.height] : null,
        assembly: Math.round(state.assembly * 1000) / 1000,
        zoom: Math.round(state.zoom * 1000) / 1000,
        yaw: Math.round(state.yaw * 1000) / 1000,
        panelOpen: state.panelOpen,
        sound: state.settings.sound,
        fxCount: fx ? fx.particles.length : 0,
        time: Math.round(state.time * 100) / 100,
        qualityScale: state.qualityScale,
        pointerInside: state.pointer.inside,
        hoverStrength: Math.round(state.hoverStrength * 1000) / 1000,
        pinch: !!state.pinch,
        longPress: !!state.longPress,
        twoFinger: !!state.twoFinger,
        flingYaw: Math.round(state.fling.yaw * 1000) / 1000,
        hudVisible: dom.gestureHud ? dom.gestureHud.classList.contains('is-visible') : false,
        hand: {
          active: state.hand.active, starting: state.hand.starting, seen: state.hand.seen,
          open: Math.round(state.hand.open * 1000) / 1000,
          target: Math.round(state.hand.target * 1000) / 1000,
          expanded: state.hand.expanded, simulated: state.hand.simulated, mode: state.hand.mode || null,
          raw: state.hand.raw === null ? null : Math.round(state.hand.raw * 1000) / 1000,
          metrics: state.hand.metrics,
          detectMs: Math.round(state.hand.detectMs), intervalMs: state.hand.intervalMs,
          errors: state.hand.errors, delegate: state.hand.delegate, coarse: state.hand.coarse,
          full: state.hand.full,
          videoSize: dom.handVideo ? [dom.handVideo.videoWidth, dom.handVideo.videoHeight] : null,
        },
        noteDialogOpen: dom.noteDialog ? dom.noteDialog.open : false,
      };
    },
  };
}

function bootLumiere() {
  try {
    init();
  } catch (err) {
    if (!dom.stage) cacheDom();
    fail(err);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootLumiere, { once: true });
} else {
  bootLumiere();
}
