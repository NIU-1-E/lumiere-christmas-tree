/* ==========================================================================
   Shareable note card — a self-contained 1080×1620 winter greeting image.
   Everything is drawn on a 2D canvas: midnight pine gradient, star dust,
   a constellation fir, gold hairlines and the friend's message. No URL or
   long query string ever appears on the card.
   ========================================================================== */

const NOTE_CARD_W = 1080;
const NOTE_CARD_H = 1620;

function noteCardColors() {
  let cs;
  try { cs = getComputedStyle(document.body); } catch (_) { cs = null; }
  const pick = (name, fallback) => {
    const v = cs ? String(cs.getPropertyValue(name) || '').trim() : '';
    return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v) ? v : fallback;
  };
  return {
    accent: pick('--accent', '#f2d3a0'),
    accent2: pick('--accent2', '#ffb27b'),
    ivory: '#f7f1e6',
  };
}

function noteCardRgba(hex, a) {
  let h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6) h = 'f2d3a0';
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cardRoundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function cardSparkle(ctx, cx, cy, r, color, alpha = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.18;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function cardSpacedText(ctx, text, x, y, spacing, color, alpha = 1, align = 'center') {
  ctx.save();
  ctx.font = ctx.font || '500 20px sans-serif';
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const chars = Array.from(String(text));
  let total = 0;
  const widths = [];
  for (const ch of chars) {
    const w = ctx.measureText(ch).width;
    widths.push(w);
    total += w + spacing;
  }
  total -= spacing;
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + spacing;
  }
  ctx.restore();
}

function cardWrapText(ctx, text, maxWidth) {
  const lines = [];
  const closing = '，。！？；：、）》」』】”’…';
  const opening = '（《「『【“‘';
  const paragraphs = String(text).split('\n');
  for (const para of paragraphs) {
    const chars = Array.from(para);
    let line = '';
    for (const ch of chars) {
      const test = line + ch;
      if (line && ctx.measureText(test).width > maxWidth) {
        if (closing.includes(ch)) {
          // Let closing punctuation hang at the end of a line instead of
          // starting the next one with a lonely full stop or comma.
          lines.push(line + ch);
          line = '';
          continue;
        }
        let carry = '';
        if (opening.includes(line[line.length - 1])) {
          carry = line[line.length - 1];
          line = line.slice(0, -1);
        }
        lines.push(line.replace(/\s+$/, ''));
        line = carry + ch.replace(/^\s+/, '');
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
  // collapse trailing blank lines while keeping intentional empty inner lines
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return lines.length ? lines : [''];
}

async function buildNoteCardCanvas(note) {
  if (document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch (_) {}
  }
  const W = NOTE_CARD_W;
  const H = NOTE_CARD_H;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('CANVAS_2D_UNAVAILABLE');
  const { accent, accent2, ivory } = noteCardColors();
  const to = String(note.to || '远方的朋友').trim() || '远方的朋友';
  const from = String(note.from || 'LUMIÈRE').trim() || 'LUMIÈRE';
  const msg = String(note.msg || '愿今夜的星光，替你照亮来路。').trim() || '愿今夜的星光，替你照亮来路。';
  const rand = mulberry32(20261218);

  // ---- midnight sky ------------------------------------------------------
  let g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#02090e');
  g.addColorStop(0.36, '#06191f');
  g.addColorStop(0.68, '#082326');
  g.addColorStop(1, '#02090d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  let rg = ctx.createRadialGradient(W * 0.68, H * 0.13, 20, W * 0.68, H * 0.13, W * 0.72);
  rg.addColorStop(0, noteCardRgba(accent, 0.20));
  rg.addColorStop(0.45, noteCardRgba(accent, 0.055));
  rg.addColorStop(1, noteCardRgba(accent, 0));
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  let rg2 = ctx.createRadialGradient(W * 0.2, H * 0.84, 10, W * 0.2, H * 0.84, W * 0.62);
  rg2.addColorStop(0, noteCardRgba(accent2, 0.10));
  rg2.addColorStop(1, noteCardRgba(accent2, 0));
  ctx.fillStyle = rg2;
  ctx.fillRect(0, 0, W, H);

  // faint aurora veils
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const yy = 260 + i * 330;
    const ag = ctx.createLinearGradient(0, 0, W, 0);
    ag.addColorStop(0, noteCardRgba(accent, 0));
    ag.addColorStop(0.42, noteCardRgba(accent, 0.055 - i * 0.012));
    ag.addColorStop(0.62, noteCardRgba(accent2, 0.045));
    ag.addColorStop(1, noteCardRgba(accent, 0));
    ctx.strokeStyle = ag;
    ctx.lineWidth = 60 + i * 24;
    ctx.filter = 'blur(38px)';
    ctx.beginPath();
    ctx.moveTo(-80, yy + 150);
    ctx.bezierCurveTo(W * 0.25, yy - 150, W * 0.58, yy + 230, W + 80, yy - 60);
    ctx.stroke();
  }
  ctx.restore();

  // softly lit snow / stars
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 190; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = 0.7 + Math.pow(rand(), 2.4) * 2.6;
    const a = 0.14 + rand() * 0.62;
    const warm = rand() < 0.32;
    ctx.fillStyle = warm ? noteCardRgba(accent, a) : `rgba(244,247,240,${a})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Larger four-point sparkles live in the margins and crown, so they never
  // interrupt the strokes of the message itself.
  const sparkleZones = [
    [70, 150, 140, 1380],
    [W - 150, W - 70, 140, 1380],
    [230, W - 230, 80, 286],
    [250, W - 250, 1210, 1500],
  ];
  for (let i = 0; i < 7; i++) {
    const z = sparkleZones[i % sparkleZones.length];
    const x = z[0] + rand() * (z[1] - z[0]);
    const y = z[2] + rand() * (z[3] - z[2]);
    cardSparkle(ctx, x, y, 6 + rand() * 8, i % 3 === 0 ? accent : ivory, 0.30 + rand() * 0.30);
  }
  ctx.restore();

  // fine grain
  for (let i = 0; i < 950; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.012 + rand() * 0.025})`;
    ctx.fillRect(rand() * W, rand() * H, 1.2, 1.2);
  }

  // dark vignette keeps the typography calm
  let vg = ctx.createRadialGradient(W / 2, H * 0.45, W * 0.22, W / 2, H * 0.5, H * 0.72);
  vg.addColorStop(0, 'rgba(0,4,7,0)');
  vg.addColorStop(0.7, 'rgba(0,4,7,0.24)');
  vg.addColorStop(1, 'rgba(0,4,7,0.68)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // ---- gold frame --------------------------------------------------------
  ctx.save();
  cardRoundRect(ctx, 36, 36, W - 72, H - 72, 36);
  const frameGrad = ctx.createLinearGradient(0, 0, W, H);
  frameGrad.addColorStop(0, noteCardRgba(accent, 0.62));
  frameGrad.addColorStop(0.5, noteCardRgba(accent, 0.22));
  frameGrad.addColorStop(1, noteCardRgba(accent, 0.55));
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 2.2;
  ctx.stroke();
  cardRoundRect(ctx, 52, 52, W - 104, H - 104, 26);
  ctx.strokeStyle = noteCardRgba(accent, 0.16);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  for (const [sx, sy] of [[72, 72], [W - 72, 72], [72, H - 72], [W - 72, H - 72]]) {
    cardSparkle(ctx, sx, sy, 8, accent, 0.8);
  }

  // ---- masthead ----------------------------------------------------------
  cardSparkle(ctx, W / 2, 116, 13, accent, 0.95);
  ctx.save();
  ctx.fillStyle = ivory;
  ctx.font = '500 49px "Cormorant Garamond", "Bodoni MT", Georgia, serif';
  cardSpacedText(ctx, 'LUMIÈRE', W / 2, 191, 15, ivory, 0.96, 'center');
  ctx.font = '500 19px "Noto Serif SC", "Songti SC", "STSong", serif';
  cardSpacedText(ctx, 'A NOTE FOR A FRIEND  ·  冬夜手记', W / 2, 238, 4.5, accent, 0.88, 'center');
  ctx.restore();

  // hairline divider with a tiny centre diamond
  const lineGrad = ctx.createLinearGradient(140, 0, W - 140, 0);
  lineGrad.addColorStop(0, noteCardRgba(accent, 0));
  lineGrad.addColorStop(0.5, noteCardRgba(accent, 0.5));
  lineGrad.addColorStop(1, noteCardRgba(accent, 0));
  ctx.fillStyle = lineGrad;
  ctx.fillRect(140, 272, W - 280, 1.2);
  cardSparkle(ctx, W / 2, 272.5, 5, accent, 0.85);

  // ---- recipient ---------------------------------------------------------
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = accent;
  ctx.font = '600 18px "Manrope", "Segoe UI", sans-serif';
  cardSpacedText(ctx, 'TO', 116, 344, 6, accent, 0.9, 'left');
  let toSize = 60;
  const toMax = 810;
  ctx.font = `500 ${toSize}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
  while (toSize > 34 && ctx.measureText(`致 ${to}`).width > toMax) {
    toSize -= 2;
    ctx.font = `500 ${toSize}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
  }
  ctx.fillStyle = ivory;
  ctx.fillText(`致 ${to}`, 114, 420);
  ctx.restore();

  const rule2 = ctx.createLinearGradient(114, 0, W - 116, 0);
  rule2.addColorStop(0, noteCardRgba(accent, 0.42));
  rule2.addColorStop(1, noteCardRgba(accent, 0));
  ctx.fillStyle = rule2;
  ctx.fillRect(114, 462, W - 232, 1.2);

  // ---- message: auto-fit into 540px of vertical room ---------------------
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const msgX = 116;
  const msgMaxW = W - 238;
  const msgTop = 500;
  const msgMaxH = 540;
  const sizes = [64, 60, 56, 52, 48, 44, 40, 36];
  let chosen = null;
  for (const size of sizes) {
    ctx.font = `500 ${size}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
    const lines = cardWrapText(ctx, msg, msgMaxW);
    const lineH = Math.round(size * 1.62);
    if (lines.length * lineH <= msgMaxH) {
      chosen = { size, lines, lineH };
      break;
    }
  }
  if (!chosen) {
    ctx.font = '500 36px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
    const lines = cardWrapText(ctx, msg, msgMaxW);
    chosen = { size: 36, lines, lineH: 58 };
  }
  const { size, lines, lineH } = chosen;
  ctx.font = `500 ${size}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
  cardSparkle(ctx, 96, msgTop + 6, 6, accent, 0.62);
  ctx.fillStyle = ivory;
  let msgY = msgTop + Math.round(size * 0.64);
  for (const line of lines) {
    ctx.fillText(line, msgX, msgY);
    msgY += lineH;
  }
  const msgBottom = msgTop + lines.length * lineH;
  ctx.restore();

  // ---- signature ---------------------------------------------------------
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  const sigSize = 35;
  ctx.font = `500 ${sigSize}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
  let fromSize = sigSize;
  while (fromSize > 24 && ctx.measureText(`— ${from}`).width > 560) {
    fromSize -= 2;
    ctx.font = `500 ${fromSize}px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif`;
  }
  const sigY = msgBottom + 66;
  ctx.fillStyle = accent;
  ctx.fillText(`— ${from}`, W - 116, sigY);
  ctx.fillStyle = noteCardRgba(ivory, 0.46);
  ctx.font = '500 17px "Manrope", "Segoe UI", sans-serif';
  cardSpacedText(ctx, 'WINTER SOLSTICE · MMXXVI', W - 116, sigY + 36, 2.6, ivory, 0.46, 'right');
  ctx.restore();

  // ---- constellation fir -------------------------------------------------
  const treeTop = Math.max(sigY + 78, 1130);
  const treeBottom = 1448;
  if (treeBottom - treeTop > 130) {
    drawConstellationTree(ctx, W / 2, treeTop, treeBottom, accent, accent2, ivory, rand);
  }

  // ---- footer ------------------------------------------------------------
  ctx.save();
  const fg = ctx.createLinearGradient(240, 0, W - 240, 0);
  fg.addColorStop(0, noteCardRgba(accent, 0));
  fg.addColorStop(0.5, noteCardRgba(accent, 0.34));
  fg.addColorStop(1, noteCardRgba(accent, 0));
  ctx.fillStyle = fg;
  ctx.fillRect(240, 1480, W - 480, 1);
  cardSparkle(ctx, W / 2, 1480.5, 5, accent, 0.75);
  ctx.font = '500 25px "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
  cardSpacedText(ctx, '把心愿，留在冬夜', W / 2, 1526, 5, ivory, 0.68, 'center');
  ctx.font = '500 15px "Manrope", "Segoe UI", sans-serif';
  cardSpacedText(ctx, 'LUMIÈRE  ·  A REAL-TIME WEBGL NIGHT', W / 2, 1562, 3, accent, 0.58, 'center');
  ctx.restore();

  return canvas;
}

function drawConstellationTree(ctx, cx, top, bottom, accent, accent2, ivory, rand) {
  const h = bottom - top;
  const tiers = 6;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // crown star + radial breath
  const sg = ctx.createRadialGradient(cx, top + 12, 0, cx, top + 12, 72);
  sg.addColorStop(0, noteCardRgba(accent, 0.38));
  sg.addColorStop(1, noteCardRgba(accent, 0));
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(cx, top + 12, 72, 0, Math.PI * 2);
  ctx.fill();
  cardSparkle(ctx, cx, top + 12, 20, accent, 0.95);
  cardSparkle(ctx, cx, top + 12, 9, '#fff7e4', 0.9);

  // faint central thread
  ctx.strokeStyle = noteCardRgba(accent, 0.12);
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 9]);
  ctx.beginPath();
  ctx.moveTo(cx, top + 30);
  ctx.lineTo(cx, bottom - 6);
  ctx.stroke();
  ctx.setLineDash([]);

  const ornamentCols = [accent, '#ff9f8a', '#80e2d1', '#bfa8ff', ivory];
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1);
    const y = top + 42 + f * (h - 84);
    const halfW = 26 + f * 196;
    for (const side of [-1, 1]) {
      const skew = (rand() - 0.5) * 8;
      const endX = cx + side * (halfW + skew);
      const endY = y + 8 + rand() * 4;
      // curved bough
      ctx.strokeStyle = noteCardRgba(accent, 0.26 + f * 0.22);
      ctx.lineWidth = 1.3 + f * 0.6;
      ctx.beginPath();
      ctx.moveTo(cx, y - 38);
      ctx.quadraticCurveTo(cx + side * halfW * 0.52, y - 12, endX, endY);
      ctx.stroke();
      // little needles
      ctx.strokeStyle = noteCardRgba(accent, 0.19 + f * 0.12);
      ctx.lineWidth = 1;
      for (let k = 0; k < 3; k++) {
        const u = 0.42 + k * 0.19;
        const px = cx + (endX - cx) * u;
        const py = y - 38 * (1 - u) + endY * u + (1 - u) * u * (endY - (y - 38));
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + side * 13, py + 17);
        ctx.stroke();
      }
      // stars on the bough
      for (let k = 0; k < 5; k++) {
        const u = 0.16 + k * 0.2 + rand() * 0.06;
        const px = cx + side * halfW * u;
        const py = y - 38 + (endY - y + 38) * Math.pow(u, 0.72) + (rand() - 0.5) * 5;
        const rad = k === 4 ? 3.2 : 1.6 + rand() * 1.3;
        ctx.fillStyle = k === 4 ? noteCardRgba(accent, 0.92) : noteCardRgba(ivory, 0.65 + rand() * 0.25);
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
        if (k === 2 || k === 4) {
          ctx.fillStyle = noteCardRgba(ornamentCols[Math.floor(rand() * ornamentCols.length)], 0.95);
          ctx.shadowColor = accent;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(px - side * 8, py + 10, 4.6 + rand() * 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }
  }
  // trunk sparkle
  for (let k = 0; k < 7; k++) {
    ctx.fillStyle = noteCardRgba(accent, 0.28 + k * 0.055);
    ctx.beginPath();
    ctx.arc(cx + (rand() - 0.5) * 44, bottom - 16 - k * 9, 1.3 + rand() * 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

async function composeNoteCardBlob(note) {
  const canvas = await buildNoteCardCanvas(note);
  return await new Promise((resolve, reject) => {
    try {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('CARD_BLOB_FAILED'))), 'image/png');
    } catch (err) {
      reject(err);
    }
  });
}

function noteCardFileName(to) {
  const safe = String(to || '朋友').replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 16) || '朋友';
  return `lumiere-note-${safe}.png`;
}
