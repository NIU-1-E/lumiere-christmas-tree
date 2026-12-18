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
  dom.handToggle.addEventListener('click', () => { toggleHand(); });
  if (dom.handPanelClose) dom.handPanelClose.addEventListener('click', () => stopHandTracking(false));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (state.hand.active || state.hand.starting)) stopHandTracking(true);
  });
  syncHandUI();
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
  syncHandUI();

  if (dom.handPanel) {
    dom.handPanel.hidden = false;
    requestAnimationFrame(() => dom.handPanel.classList.add('is-on'));
    setHandStatus('正在唤醒摄像头…', true);
  }

  let stream = null;
  try {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('CAMERA_UNSUPPORTED');
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    });
    h.stream = stream;
    const video = dom.handVideo;
    h.video = video;
    video.muted = true;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    video.srcObject = stream;
    try { await video.play(); } catch (_) { /* autoplay policies let a muted stream play */ }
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
      minHandDetectionConfidence: 0.52,
      minHandPresenceConfidence: 0.52,
      minTrackingConfidence: 0.52,
    };
    let detector = null;
    let lastErr = null;
    const bases = [loadedBase, ...HAND_VENDOR_CDN.filter((b) => b !== loadedBase), localBase];
    for (const base of bases) {
      try {
        const vision = await mod.FilesetResolver.forVisionTasks(base + 'wasm');
        const modelPath = base + 'hand_landmarker.task';
        try {
          detector = await mod.HandLandmarker.createFromOptions(vision, {
            ...opts, baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
          });
        } catch (_gpuErr) {
          detector = await mod.HandLandmarker.createFromOptions(vision, {
            ...opts, baseOptions: { modelAssetPath: modelPath, delegate: 'CPU' },
          });
        }
        break;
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
    h.lastVideoTime = -1;
    h.busy = false;
    h.mode = null;
    h.expanded = false;
    h.runId = (h.runId || 0) + 1;
    setHandStatus('等待手掌入镜…', true);
    syncHandUI();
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
  if (dom.handCanvas) {
    const ctx = dom.handCanvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, dom.handCanvas.width, dom.handCanvas.height);
  }
  if (dom.handPanel) {
    dom.handPanel.classList.remove('is-on');
    dom.handPanel.hidden = true;
  }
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
    if (dist(0, tips[k]) > dist(0, pips[k]) * 1.10) extended++;
  }
  const spread = clamp((sum / 4 - 1.10) / (1.86 - 1.10), 0, 1);
  const open = clamp(spread * 0.68 + (extended / 4) * 0.32, 0, 1);
  return open < 0.16 ? 0 : open > 0.84 ? 1 : open;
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
  if (!h.seen) { setHandStatus('等待手掌入镜…', true); return; }
  if (h.open > 0.66) setHandStatus('张掌 · 放  /  Star dust', false);
  else if (h.open < 0.34) setHandStatus('握拳 · 收  /  Gather', false);
  else setHandStatus('缓缓握拳或张掌…', false);
}

function handApplyLandmarks(lm) {
  const h = state.hand;
  if (h.simulated) return;
  if (!lm) {
    if (h.seen) {
      h.seen = false;
      setHandStatus('等待手掌入镜…', true);
    }
    drawHandOverlay(null);
    return;
  }
  const raw = computeHandOpenness(lm);
  if (raw === null) return;
  h.seen = true;
  h.lastSeenAt = state.time;
  h.raw = h.raw === null ? raw : h.raw + (raw - h.raw) * 0.48;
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
  if (nowMs - h.lastDetectAt < 55) return;
  h.lastDetectAt = nowMs;
  const v = h.video;
  if (v.readyState < 2 || !v.videoWidth) return;
  if (v.currentTime === h.lastVideoTime) return;
  h.lastVideoTime = v.currentTime;
  if (h.busy) return;
  h.busy = true;
  try {
    const res = h.detector.detectForVideo(v, nowMs);
    handApplyLandmarks(res && res.landmarks && res.landmarks.length ? res.landmarks[0] : null);
  } catch (_err) {
    // A dropped frame is harmless; the loop keeps trying while camera is active.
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
    h.open += (0.5 - h.open) * Math.min(1, dt * 4);
    if (Math.abs(h.open - 0.5) < 0.002) h.open = 0.5;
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
  h.open += (h.target - h.open) * Math.min(1, dt * 6.5);
  if (h.seen) {
    if (h.open > 0.78 && h.mode !== 'open') {
      h.mode = 'open';
      h.expanded = true;
      handOpenEvent();
      updateHandStatus();
    } else if (h.open < 0.24 && h.mode !== 'closed') {
      h.mode = 'closed';
      h.expanded = false;
      handCloseEvent();
      updateHandStatus();
    }
    if (!h.simulated) {
      const dx = h.x - 0.5;
      if (Math.abs(dx) > 0.17) {
        const k = Math.min(1, (Math.abs(dx) - 0.17) / 0.28);
        state.yawTarget -= Math.sign(dx) * k * 0.9 * dt;
        state.lastInteract = state.time;
      }
    }
  }
}
