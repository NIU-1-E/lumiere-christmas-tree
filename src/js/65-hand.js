/* ==========================================================================
   Camera hand gestures — MediaPipe Hand Landmarker, fully local.
   Reference interaction model (open palm = release / closed fist = gather)
   is inspired by the open-source gesture Christmas tree projects:
   fuguther/gesture-christmas-tree-2, Mzying022/christmas-tree,
   ZQWD023/gesture-particles. Recognition runs on-device; no frame leaves
   the browser.
   ========================================================================== */

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

// Sensitivity tuning (calibrated against MediaPipe's own gesture photos):
// an open palm with four extended fingers lands at ~0.8–1.0, a fist at ~0–0.2,
// and a victory / pointing pose in the neutral band. Thresholds are deliberately
// generous and hysteresis + a short cooldown keep the two states from flapping.
const HAND_OPEN_ENTER = 0.62;
const HAND_CLOSE_ENTER = 0.34;
const HAND_EVENT_COOLDOWN = 0.22;
const HAND_DETECT_INTERVAL_MS = 36;

function handAssetUrl(rel) {
  // The lite page lives in /lite/ while the vendor assets are shared at repo root.
  const dir = new URL('./', document.baseURI).pathname;
  if (dir.endsWith('/lite/')) {
    return new URL(rel, location.origin + dir.slice(0, -5)).href;
  }
  return new URL(rel, document.baseURI).href;
}

// MediaPipe assets are large (model ≈ 7.8 MB, WASM ≈ 15 MB). GitHub Pages is
// reliable but slow for them in some regions, so the first choice is jsDelivr's
// Fastly edge (same public repo, pinned through @main); same-origin files are
// kept as a fallback for offline / blocked-CDN situations.
const HAND_VENDOR_CDN = [
  'https://fastly.jsdelivr.net/gh/NIU-1-E/lumiere-christmas-tree@main/vendor/mediapipe/',
  'https://cdn.jsdelivr.net/gh/NIU-1-E/lumiere-christmas-tree@main/vendor/mediapipe/',
];

function syncHandUI() {
  const h = state.hand;
  const on = !!(h.active || h.starting);
  if (dom.handToggle) {
    dom.handToggle.setAttribute('aria-pressed', on ? 'true' : 'false');
    dom.handToggle.setAttribute('aria-label', on ? '关闭摄像头隔空手势' : '开启摄像头隔空手势');
    dom.handToggle.title = on ? '关闭隔空手势 (G)' : '隔空手势 · 摄像头 (G)';
  }
}

function setHandStatus(text, waiting) {
  if (dom.handStatus && dom.handStatus.textContent !== text) dom.handStatus.textContent = text;
  if (dom.handPanel) dom.handPanel.classList.toggle('is-waiting', !!waiting);
}

function initHand() {
  if (!dom.handToggle) return;
  state.hand.full = storageGet('handFull', true) !== false;
  dom.handToggle.addEventListener('click', () => { toggleHand(); });
  if (dom.handPanelClose) dom.handPanelClose.addEventListener('click', () => stopHandTracking(false));
  if (dom.handExpand) dom.handExpand.addEventListener('click', () => setHandFull(!state.hand.full));
  if (dom.handVideo) {
    // Some mobile browsers hold the first frame until a tap. Tapping the preview
    // is a reliable, low-cost way to resume the stream; detection no longer
    // depends on requestVideoFrameCallback/currentTime so it keeps working too.
    dom.handVideo.addEventListener('click', () => {
      try { dom.handVideo.play().catch(() => {}); } catch (_) {}
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (state.hand.active || state.hand.starting)) stopHandTracking(true);
  });
  syncHandUI();
}

function setHandFull(on, save = true) {
  const h = state.hand;
  h.full = !!on;
  if (save) { try { storageSet('handFull', h.full); } catch (_) {} }
  if (dom.handPanel) dom.handPanel.classList.toggle('is-full', h.full);
  document.body.classList.toggle('is-hand-full', h.full && !!(h.active || h.starting));
  if (dom.handExpand) {
    dom.handExpand.textContent = h.full ? '缩成小窗' : '全屏感应';
    dom.handExpand.setAttribute('aria-label', h.full ? '缩小手势感应窗' : '切换全屏感应');
    dom.handExpand.title = h.full ? '缩成小窗（摄像头继续工作）' : '全屏感应';
  }
  if (h.active) updateHandStatus();
}

async function toggleHand() {
  if (state.hand.starting) return;
  if (state.hand.active) stopHandTracking(false);
  else await startHandTracking();
}

async function startHandTracking() {
  const h = state.hand;
  if (h.active || h.starting) return;
  h.starting = true;
  h.simulated = false;
  h.full = storageGet('handFull', true) !== false;
  const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth <= 960;
  h.coarse = coarse;
  h.delegate = '';
  h.detectMs = 0;
  h.errors = 0;
  h.intervalMs = coarse ? 44 : 34;
  syncHandUI();

  if (dom.handPanel) {
    dom.handPanel.hidden = false;
    requestAnimationFrame(() => {
      dom.handPanel.classList.add('is-on');
      setHandFull(h.full, false);
    });
    setHandStatus('正在唤醒摄像头…', true);
  }

  let stream = null;
  try {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('CAMERA_UNSUPPORTED');
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: 'user',
        width: { ideal: coarse ? 384 : 480 },
        height: { ideal: coarse ? 288 : 360 },
        frameRate: { ideal: coarse ? 24 : 30, max: 30 },
      },
    });
    h.stream = stream;
    // Hand tracking costs both CPU and GPU on a phone. Shave a little WebGL
    // resolution while it is running; the full quality comes back on stop.
    if (coarse && !h.savedQuality) {
      h.savedQuality = { qualityScale: state.qualityScale, dprCap: state.dprCap };
      state.qualityScale = Math.max(0.62, state.qualityScale * 0.82);
      state.dprCap = Math.min(state.dprCap, 1.25);
      if (typeof resizeRenderer === 'function') resizeRenderer();
    }
    const video = dom.handVideo;
    h.video = video;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.srcObject = stream;
    const kickPlay = () => { if (video.paused) { try { video.play().catch(() => {}); } catch (_) {} } };
    video.addEventListener('loadeddata', kickPlay, { once: true });
    video.addEventListener('canplay', kickPlay, { once: true });
    try { await video.play(); } catch (_) { kickPlay(); }
    setHandStatus('正在载入手势模型…', true);
    showToast('正在唤醒隔空手势…', 1600);

    const localBase = handAssetUrl('vendor/mediapipe/');
    let mod = null;
    let loadedBase = null;
    for (const base of [...HAND_VENDOR_CDN, localBase]) {
      try {
        mod = await import(base + 'vision_bundle.mjs');
        loadedBase = base;
        break;
      } catch (_err) { /* try the next mirror */ }
    }
    if (!mod || !loadedBase) throw new Error('MODEL_LOAD_FAILED');
    const opts = {
      runningMode: 'VIDEO',
      numHands: 1,
      // Lower confidence thresholds: dim rooms + a bright screen are exactly the
      // hard case for hand detection; false positives are filtered by the
      // openness state machine, so err on the side of catching the hand.
      minHandDetectionConfidence: 0.35,
      minHandPresenceConfidence: 0.35,
      minTrackingConfidence: 0.35,
    };
    let detector = null;
    let lastErr = null;
    const bases = [loadedBase, ...HAND_VENDOR_CDN.filter((b) => b !== loadedBase), localBase];
    // Prefer the CPU (XNNPACK) delegate everywhere: it is fast enough for one
    // hand at 384–640 px and never fights the WebGL scene for the same GPU.
    // GPU is kept only as a fallback, since its first inference can be very slow
    // on some drivers while the shaders warm up.
    const delegates = ['CPU', 'GPU'];
    for (const base of bases) {
      try {
        const vision = await mod.FilesetResolver.forVisionTasks(base + 'wasm');
        const modelPath = base + 'hand_landmarker.task';
        for (const delegate of delegates) {
          try {
            detector = await mod.HandLandmarker.createFromOptions(vision, {
              ...opts, baseOptions: { modelAssetPath: modelPath, delegate },
            });
            h.delegate = delegate;
            break;
          } catch (_delegateErr) { detector = null; }
        }
        if (detector) break;
      } catch (err) { lastErr = err; }
    }
    if (!detector) throw lastErr || new Error('MODEL_LOAD_FAILED');

    if (!h.starting) { // stopped while the model was loading
      try { detector.close(); } catch (_) {}
      if (stream) for (const t of stream.getTracks()) t.stop();
      return;
    }
    h.detector = detector;
    h.active = true;
    h.starting = false;
    h.seen = false;
    h.lastSeenAt = -1000;
    h.raw = null;
    h.target = 0.5;
    h.lastDetectAt = 0;
    h.intervalMs = coarse ? 44 : 34;
    h.detectMs = 0;
    h.errors = 0;
    h.lastVideoTime = -1;
    h.busy = false;
    h.mode = null;
    h.expanded = false;
    h.lastEventAt = -1000;
    h.misses = 0;
    h.metrics = null;
    h.runId = (h.runId || 0) + 1;
    setHandFull(h.full, false);
    setHandStatus(h.full ? '请把手放进画面任意位置…' : '等待手掌入镜…', true);
    syncHandUI();
    kickPlay();
    showToast('隔空手势已开启 · 握拳收拢，张掌散开', 3000);
    h.raf = requestAnimationFrame(handDetectTick);
  } catch (err) {
    const name = err && err.name;
    const message = err && err.message;
    stopHandTracking(true);
    let text = '隔空手势启动失败，请再试一次';
    if (name === 'NotAllowedError' || name === 'SecurityError') text = '需要摄像头权限 — 请在浏览器里允许后再开启隔空手势';
    else if (name === 'NotFoundError' || name === 'OverconstrainedError') text = '没有找到可用的摄像头；手机请用前置摄像头再试';
    else if (message === 'CAMERA_UNSUPPORTED') text = '这个浏览器不支持摄像头，请换用 Safari / Chrome / Edge 最新版';
    showToast(text, 3400);
  }
}

function stopHandTracking(silent = false) {
  const h = state.hand;
  h.starting = false;
  h.runId = (h.runId || 0) + 1;
  if (h.raf) { cancelAnimationFrame(h.raf); h.raf = 0; }
  if (h.stream) {
    for (const t of h.stream.getTracks()) { try { t.stop(); } catch (_) {} }
    h.stream = null;
  }
  if (dom.handVideo) {
    try { dom.handVideo.pause(); } catch (_) {}
    dom.handVideo.srcObject = null;
  }
  if (h.detector) { try { h.detector.close(); } catch (_) {} h.detector = null; }
  h.video = null;
  h.active = false;
  h.seen = false;
  h.raw = null;
  h.target = 0.5;
  h.lastSeenAt = -1000;
  h.mode = null;
  h.expanded = false;
  h.busy = false;
  h.simulated = false;
  h.lastEventAt = -1000;
  h.misses = 0;
  h.metrics = null;
  h.errors = 0;
  h.detectMs = 0;
  if (h.savedQuality) {
    if (typeof state.qualityScale === 'number') state.qualityScale = h.savedQuality.qualityScale;
    state.dprCap = h.savedQuality.dprCap;
    h.savedQuality = null;
    if (typeof resizeRenderer === 'function') resizeRenderer();
  }
  if (dom.handCanvas) {
    const ctx = dom.handCanvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, dom.handCanvas.width, dom.handCanvas.height);
  }
  if (dom.handPanel) {
    dom.handPanel.classList.remove('is-on');
    dom.handPanel.classList.remove('is-full');
    dom.handPanel.hidden = true;
  }
  document.body.classList.remove('is-hand-full');
  setHandStatus('等待手掌入镜…', true);
  syncHandUI();
  hideGestureHud();
  if (!silent) showToast('隔空手势已关闭', 1500);
}

function simulateHandOpen(v) {
  // QA hook: feeds a hand-openness value without needing a physical camera.
  const h = state.hand;
  h.simulated = true;
  h.active = true;
  h.starting = false;
  h.seen = true;
  h.raw = clamp(Number(v) || 0, 0, 1);
  h.target = h.raw;
  h.lastSeenAt = state.time;
  h.x = 0.5;
  h.y = 0.5;
  markInteract();
  return h.target;
}

function computeHandOpenness(lm) {
  const dist = (i, j) => Math.hypot(lm[i].x - lm[j].x, lm[i].y - lm[j].y);
  const palm = dist(0, 9);
  if (!(palm > 0.025)) return null;
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  let sum = 0;
  let extended = 0;
  for (let k = 0; k < 4; k++) {
    sum += dist(0, tips[k]) / palm;
    if (dist(0, tips[k]) > dist(0, pips[k]) * 1.08) extended++;
  }
  const avg = sum / 4;
  // Extended-finger count is the most stable signal across hand sizes, lighting
  // and tilt; fingertip reach adds continuous nuance for half-open poses.
  const spread = clamp((avg - 0.90) / (1.60 - 0.90), 0, 1);
  const extScore = extended / 4;
  const pinch = dist(4, 8) / palm;
  let open = clamp(extScore * 0.56 + spread * 0.44, 0, 1);
  // A thumb–index pinch counts as "gather" even if the other fingers stay up.
  if (pinch < 0.34) open = Math.min(open, 0.16);
  state.hand.metrics = { avg: +avg.toFixed(2), ext: extended, pinch: +pinch.toFixed(2), open: +open.toFixed(2) };
  return open < 0.12 ? 0 : open > 0.90 ? 1 : open;
}

function drawHandOverlay(lm) {
  const cv = dom.handCanvas;
  if (!cv) return;
  const ctx = cv.getContext('2d');
  if (!ctx) return;
  const W = cv.width;
  const H = cv.height;
  ctx.clearRect(0, 0, W, H);
  if (!lm) return;
  const P = (i) => [lm[i].x * W, lm[i].y * H];
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.shadowColor = 'rgba(242, 211, 160, 0.85)';
  ctx.shadowBlur = 6;
  ctx.strokeStyle = 'rgba(242, 211, 160, 0.82)';
  ctx.lineWidth = 1.8;
  for (const [a, b] of HAND_CONNECTIONS) {
    const pa = P(a), pb = P(b);
    ctx.beginPath();
    ctx.moveTo(pa[0], pa[1]);
    ctx.lineTo(pb[0], pb[1]);
    ctx.stroke();
  }
  ctx.shadowBlur = 8;
  for (let i = 0; i < lm.length; i++) {
    const p = P(i);
    const tip = [4, 8, 12, 16, 20].includes(i);
    ctx.beginPath();
    ctx.arc(p[0], p[1], tip ? 2.6 : 1.8, 0, Math.PI * 2);
    ctx.fillStyle = tip ? 'rgba(255, 240, 210, 0.96)' : 'rgba(242, 211, 160, 0.88)';
    ctx.fill();
  }
  ctx.restore();
}

function updateHandStatus() {
  const h = state.hand;
  if (dom.handPanel) {
    dom.handPanel.classList.toggle('is-open', h.seen && h.open > HAND_OPEN_ENTER);
    dom.handPanel.classList.toggle('is-closed', h.seen && h.open < HAND_CLOSE_ENTER);
  }
  if (!h.seen) { setHandStatus(h.full ? '请把手放进画面任意位置…' : '等待手掌入镜…', true); return; }
  if (h.open > HAND_OPEN_ENTER) setHandStatus('张掌 · 放  /  Star dust', false);
  else if (h.open < HAND_CLOSE_ENTER) setHandStatus('握拳 · 收  /  Gather', false);
  else setHandStatus('缓缓握拳或张掌…', false);
}

function handApplyLandmarks(lm) {
  const h = state.hand;
  if (h.simulated) return;
  if (!lm) {
    // Small tracking gaps are normal at 20–30 fps. Keep the last pose for a
    // quarter second before showing "waiting" or dropping the overlay.
    if (h.seen && state.time - h.lastSeenAt > 0.55) {
      h.seen = false;
      setHandStatus(h.full ? '请把手放进画面任意位置…' : '等待手掌入镜…', true);
      drawHandOverlay(null);
    }
    return;
  }
  const raw = computeHandOpenness(lm);
  if (raw === null) return;
  h.seen = true;
  h.lastSeenAt = state.time;
  h.misses = 0;
  h.raw = h.raw === null ? raw : h.raw + (raw - h.raw) * 0.58;
  h.target = clamp(h.raw, 0, 1);
  // Mirror x so moving the hand to the viewer's right turns the tree the same way.
  h.x = clamp(1 - (lm[0].x + lm[9].x) / 2, 0, 1);
  h.y = clamp((lm[0].y + lm[9].y) / 2, 0, 1);
  drawHandOverlay(lm);
  updateHandStatus();
}

function handDetectTick(nowMs) {
  const h = state.hand;
  if (!h.active || !h.detector || !h.video) return;
  h.raf = requestAnimationFrame(handDetectTick);
  if (document.hidden) return;
  if (nowMs - h.lastDetectAt < (h.intervalMs || HAND_DETECT_INTERVAL_MS)) return;
  h.lastDetectAt = nowMs;
  const v = h.video;
  if (v.readyState < 2 || !v.videoWidth) return;
  // Do not gate on video.currentTime: some mobile browsers freeze the clock
  // while still presenting frames. Keep playing if paused, and detect anyway.
  if (v.paused) { try { v.play().catch(() => {}); } catch (_) {} }
  h.lastVideoTime = v.currentTime;
  if (h.busy) return;
  h.busy = true;
  const startedAt = performance.now();
  try {
    const res = h.detector.detectForVideo(v, nowMs);
    const cost = performance.now() - startedAt;
    h.detectMs = h.detectMs ? h.detectMs * 0.82 + cost * 0.18 : cost;
    // Adaptive pacing: leave breathing room for WebGL rendering when inference
    // is slow, and run near 28–30 fps when the device is fast.
    h.intervalMs = clamp(Math.round(h.detectMs * 1.25 + 12), 30, 92);
    h.errors = 0;
    handApplyLandmarks(res && res.landmarks && res.landmarks.length ? res.landmarks[0] : null);
  } catch (err) {
    h.errors = (h.errors || 0) + 1;
    if (h.errors === 1 || h.errors % 30 === 0) console.warn('hand detect error', err);
    if (h.errors >= 4) setHandStatus('识别遇到问题 · 点关闭后重试', false);
  } finally {
    h.busy = false;
  }
}

function handOpenEvent() {
  if (!state.revealed) return;
  markInteract();
  state.starEnergy = Math.max(state.starEnergy, 0.62);
  const palette = state.theme.firework;
  const spots = [[-3.8, 7.2, 1.7], [3.5, 8.5, 1.3], [0.2, 10.2, 0.5]];
  spots.forEach((o, i) => {
    fx.schedule(i * 0.16, () => spawnBurst(o, palette, {
      pattern: i === 1 ? 'ring' : 'peony', count: 190, speed: 4.5, size: 5.3, crackle: true,
    }));
  });
  sound.chime('firework');
  vibrate([14, 28, 16]);
  showGestureHud('放 · 星河散作星尘');
  hideGestureHud(1200);
}

function handCloseEvent() {
  if (!state.revealed) return;
  markInteract();
  triggerPulse([0, 6.2, 0], 0.9);
  state.starEnergy = Math.max(state.starEnergy, 0.32);
  sound.chime('tap');
  vibrate(8);
  showGestureHud('收 · 星光入怀');
  hideGestureHud(1000);
}

function updateHand(dt) {
  const h = state.hand;
  if (!h.active) {
    h.open += (0.5 - h.open) * Math.min(1, dt * 7);
    if (Math.abs(h.open - 0.5) < 0.002) h.open = 0.5;
    if (dom.handMeterFill) dom.handMeterFill.style.transform = `scaleX(${clamp(h.open, 0, 1).toFixed(3)})`;
    return;
  }
  if (h.simulated) {
    h.seen = true;
    h.lastSeenAt = state.time;
  } else if (!h.seen && state.time - h.lastSeenAt > 1.4) {
    h.target = 0.5;
    if (h.mode) {
      h.mode = null;
      h.expanded = false;
      updateHandStatus();
    }
  }
  h.open += (h.target - h.open) * Math.min(1, dt * 14);
  // Keep the openness bar alive every frame, even across brief tracking gaps.
  if (dom.handMeterFill) dom.handMeterFill.style.transform = `scaleX(${clamp(h.open, 0, 1).toFixed(3)})`;
  if (h.seen) {
    updateHandStatus();
    if (h.open > HAND_OPEN_ENTER && h.mode !== 'open') {
      if (state.time - h.lastEventAt > HAND_EVENT_COOLDOWN) {
        h.lastEventAt = state.time;
        h.mode = 'open';
        h.expanded = true;
        handOpenEvent();
      }
    } else if (h.open < HAND_CLOSE_ENTER && h.mode !== 'closed') {
      if (state.time - h.lastEventAt > HAND_EVENT_COOLDOWN) {
        h.lastEventAt = state.time;
        h.mode = 'closed';
        h.expanded = false;
        handCloseEvent();
      }
    }
    if (!h.simulated) {
      const dx = h.x - 0.5;
      if (Math.abs(dx) > 0.17) {
        const k = Math.min(1, (Math.abs(dx) - 0.17) / 0.28);
        state.yawTarget -= Math.sign(dx) * k * 0.9 * dt;
        state.lastInteract = state.time;
      }
    }
  } else if (dom.handPanel) {
    dom.handPanel.classList.remove('is-open', 'is-closed');
  }
}
