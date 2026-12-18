/* ==========================================================================
   A note for a friend — a dedication carried by a shareable greeting image
   (and, optionally, by a link that opens the letter automatically).
   ========================================================================== */

const NOTE_DEFAULT = {
  to: '远方的朋友',
  from: 'LUMIÈRE',
  msg: '愿今夜的星光，替你照亮来路。',
};
const NOTE_LIMITS = { to: 16, from: 16, msg: 90 };

let noteState = { ...NOTE_DEFAULT, shared: false, autoOpened: false };
let noteLastFocus = null;
let noteCardBlob = null;
let noteCardUrl = '';
let noteCardName = 'lumiere-note.png';
let noteCardReopen = false;

function cleanNoteText(value, max) {
  const spaced = String(value == null ? '' : value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/\r/g, '');
  return Array.from(spaced).slice(0, max).join('').trim();
}

function currentNote() {
  return {
    to: cleanNoteText(dom.noteToInput && dom.noteToInput.value, NOTE_LIMITS.to) || NOTE_DEFAULT.to,
    from: cleanNoteText(dom.noteFromInput && dom.noteFromInput.value, NOTE_LIMITS.from) || NOTE_DEFAULT.from,
    msg: cleanNoteText(dom.noteMsgInput && dom.noteMsgInput.value, NOTE_LIMITS.msg) || NOTE_DEFAULT.msg,
  };
}

function noteFromUrl() {
  let sp;
  try { sp = new URLSearchParams(location.search); } catch (_) { return null; }
  const hasAny = sp.has('to') || sp.has('from') || sp.has('msg');
  if (!hasAny) return null;
  return {
    to: cleanNoteText(sp.get('to'), NOTE_LIMITS.to) || NOTE_DEFAULT.to,
    from: cleanNoteText(sp.get('from'), NOTE_LIMITS.from) || NOTE_DEFAULT.from,
    msg: cleanNoteText(sp.get('msg'), NOTE_LIMITS.msg) || NOTE_DEFAULT.msg,
    shared: true,
  };
}

function syncNoteCard() {
  const n = noteState;
  if (dom.noteTo) dom.noteTo.textContent = n.to;
  if (dom.noteMsg) dom.noteMsg.textContent = n.msg;
  if (dom.noteFrom) dom.noteFrom.textContent = '— ' + n.from;
  if (dom.noteCard) {
    dom.noteCard.setAttribute('aria-label', `给朋友的寄语：致 ${n.to}，${n.msg}，点击读信或写一封`);
    dom.noteCard.classList.toggle('is-shared', !!n.shared);
  }
}

function syncNoteLetter() {
  const n = currentNote();
  if (dom.letterTo) dom.letterTo.textContent = n.to;
  if (dom.letterBody) dom.letterBody.textContent = n.msg;
  if (dom.letterSign) dom.letterSign.textContent = '— ' + n.from;
  if (dom.noteCount) dom.noteCount.textContent = `${Array.from(dom.noteMsgInput.value).length} / ${NOTE_LIMITS.msg}`;
}

function syncNoteInputs() {
  if (dom.noteToInput) dom.noteToInput.value = noteState.to;
  if (dom.noteFromInput) dom.noteFromInput.value = noteState.from;
  if (dom.noteMsgInput) dom.noteMsgInput.value = noteState.msg;
  syncNoteLetter();
}

function persistNoteDraft() {
  const n = currentNote();
  storageSet('note', n);
  noteState = { ...noteState, ...n };
  syncNoteCard();
  syncNoteLetter();
}

function openNoteDialog(fromLink = false) {
  if (!dom.noteDialog || dom.noteDialog.open) return;
  if (state.panelOpen) closePanel();
  if (typeof cancelPointerInteraction === 'function') cancelPointerInteraction();
  syncNoteInputs();
  noteLastFocus = document.activeElement;
  dom.noteDialog.showModal();
  if (fromLink) dom.noteDialog.classList.add('is-shared');
  else dom.noteDialog.classList.remove('is-shared');
  dom.noteClose.focus({ preventScroll: true });
}

function closeNoteDialog() {
  if (dom.noteDialog && dom.noteDialog.open) dom.noteDialog.close();
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) { /* fall through to selection copy */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

function buildWebNoteLink() {
  const n = currentNote();
  try {
    const url = new URL(location.href);
    url.searchParams.set('to', n.to);
    url.searchParams.set('from', n.from);
    url.searchParams.set('msg', n.msg);
    url.hash = '';
    history.replaceState(null, '', url.toString());
    return url.toString();
  } catch (_) {
    return location.href;
  }
}

async function copyWebNoteLink() {
  persistNoteDraft();
  const link = buildWebNoteLink();
  const ok = await copyText(link);
  if (ok) showToast('网页链接已复制 · 朋友打开会自动展开寄语', 2700);
  else showToast('链接已写入地址栏 · 可手动复制', 2400);
}

function saveNoteImage() {
  if (!noteCardUrl) return;
  try {
    const a = document.createElement('a');
    a.href = noteCardUrl;
    a.download = noteCardName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('寄语图片已保存到相册 / 下载', 2200);
  } catch (_) {
    showToast('请长按图片保存', 2200);
  }
}

async function shareNoteImageFile() {
  if (!noteCardBlob) return;
  try {
    const file = new File([noteCardBlob], noteCardName, { type: 'image/png' });
    if (!navigator.canShare || !navigator.canShare({ files: [file] })) {
      showToast('当前浏览器请长按图片保存 / 发送', 2300);
      return;
    }
    await navigator.share({ files: [file], title: '给朋友的星夜寄语', text: '一封来自冬夜的寄语' });
  } catch (err) {
    if (err && err.name !== 'AbortError') showToast('分享没有完成，可长按图片保存', 2200);
  }
}

async function makeNoteImage() {
  if (!dom.noteShare || dom.noteShare.disabled) return;
  dom.noteShare.disabled = true;
  const oldLabel = dom.noteShare.textContent;
  dom.noteShare.textContent = '正在绘制…';
  try {
    persistNoteDraft();
    const n = currentNote();
    const blob = await composeNoteCardBlob(n);
    if (noteCardUrl) { try { URL.revokeObjectURL(noteCardUrl); } catch (_) {} }
    noteCardBlob = blob;
    noteCardUrl = URL.createObjectURL(blob);
    noteCardName = noteCardFileName(n.to);
    if (dom.noteCardImg) dom.noteCardImg.src = noteCardUrl;
    let canShare = false;
    try {
      const file = new File([blob], noteCardName, { type: 'image/png' });
      canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    } catch (_) {}
    if (dom.noteCardShare) dom.noteCardShare.hidden = !canShare;
    closeNoteDialog();
    if (dom.cardDialog) {
      dom.cardDialog.showModal();
      dom.noteCardSave.focus({ preventScroll: true });
    }
    if (dom.noteCardImg) {
      try { await dom.noteCardImg.decode(); } catch (_) {}
    }
  } catch (err) {
    console.error('Note image generation failed', err);
    showToast('图片生成失败，请再试一次', 2400);
  } finally {
    dom.noteShare.disabled = false;
    dom.noteShare.textContent = oldLabel;
  }
}

function resetNote() {
  noteState = { ...NOTE_DEFAULT, shared: false, autoOpened: true };
  try { localStorage.removeItem('lumiere.note'); } catch (_) {}
  try {
    const url = new URL(location.href);
    url.searchParams.delete('to');
    url.searchParams.delete('from');
    url.searchParams.delete('msg');
    history.replaceState(null, '', url.toString());
  } catch (_) {}
  syncNoteInputs();
  syncNoteCard();
  showToast('已恢复默认寄语');
}

function initNote() {
  if (!dom.noteDialog) return;
  const fromUrl = noteFromUrl();
  let saved = null;
  try { saved = storageGet('note', null); } catch (_) {}
  if (fromUrl) noteState = { ...fromUrl, autoOpened: false };
  else if (saved && typeof saved === 'object') {
    noteState = {
      to: cleanNoteText(saved.to, NOTE_LIMITS.to) || NOTE_DEFAULT.to,
      from: cleanNoteText(saved.from, NOTE_LIMITS.from) || NOTE_DEFAULT.from,
      msg: cleanNoteText(saved.msg, NOTE_LIMITS.msg) || NOTE_DEFAULT.msg,
      shared: false, autoOpened: true,
    };
  } else {
    noteState = { ...NOTE_DEFAULT, shared: false, autoOpened: true };
  }
  syncNoteCard();
  syncNoteInputs();

  if (dom.noteCard) dom.noteCard.addEventListener('click', () => openNoteDialog(false));
  for (const input of [dom.noteToInput, dom.noteFromInput, dom.noteMsgInput]) {
    if (input) input.addEventListener('input', persistNoteDraft);
  }
  if (dom.noteShare) dom.noteShare.addEventListener('click', makeNoteImage);
  if (dom.noteShareLink) dom.noteShareLink.addEventListener('click', copyWebNoteLink);
  if (dom.noteClear) dom.noteClear.addEventListener('click', resetNote);
  if (dom.noteClose) dom.noteClose.addEventListener('click', closeNoteDialog);
  dom.noteDialog.addEventListener('click', (e) => {
    if (e.target === dom.noteDialog) closeNoteDialog();
  });
  dom.noteDialog.addEventListener('close', () => {
    if (noteLastFocus && document.contains(noteLastFocus)) noteLastFocus.focus({ preventScroll: true });
    else if (dom.noteCard) dom.noteCard.focus({ preventScroll: true });
  });

  if (dom.cardDialog) {
    dom.cardDialog.addEventListener('click', (e) => {
      if (e.target === dom.cardDialog) { noteCardReopen = false; dom.cardDialog.close(); }
    });
    dom.cardDialog.addEventListener('close', () => {
      if (noteCardReopen) { noteCardReopen = false; openNoteDialog(false); return; }
      if (dom.noteCard) dom.noteCard.focus({ preventScroll: true });
    });
    if (dom.noteCardSave) dom.noteCardSave.addEventListener('click', saveNoteImage);
    if (dom.noteCardShare) dom.noteCardShare.addEventListener('click', shareNoteImageFile);
    if (dom.noteCardBack) dom.noteCardBack.addEventListener('click', () => {
      noteCardReopen = true;
      dom.cardDialog.close();
    });
  }
}

function onRevealNote() {
  if (!noteState.shared || noteState.autoOpened) return;
  noteState.autoOpened = true;
  let tries = 0;
  const tick = () => {
    tries += 1;
    if (state.fatal) return;
    const ready = state.assembly >= 0.985 || state.reducedMotion || tries > 120;
    if (ready) {
      if (!dom.noteDialog || dom.noteDialog.open) return;
      openNoteDialog(true);
      showToast('一封来自朋友的寄语，已为你展开', 2200);
      return;
    }
    setTimeout(tick, 100);
  };
  setTimeout(tick, 500);
}
