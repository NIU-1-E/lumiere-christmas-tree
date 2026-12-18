/* ==========================================================================
   A note for a friend — a shareable dedication carried by the link.
   The note never touches the tree or local wish state; it lives in the URL
   (?to=&from=&msg=), so a friend opens the link and reads it first thing.
   ========================================================================== */

const NOTE_DEFAULT = {
  to: '远方的朋友',
  from: 'LUMIÈRE',
  msg: '愿今夜的星光，替你照亮来路。',
};
const NOTE_LIMITS = { to: 16, from: 16, msg: 90 };

let noteState = { ...NOTE_DEFAULT, shared: false, autoOpened: false, link: '' };
let noteLastFocus = null;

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
  const to = cleanNoteText(sp.get('to'), NOTE_LIMITS.to) || NOTE_DEFAULT.to;
  const from = cleanNoteText(sp.get('from'), NOTE_LIMITS.from) || NOTE_DEFAULT.from;
  const msg = cleanNoteText(sp.get('msg'), NOTE_LIMITS.msg) || NOTE_DEFAULT.msg;
  return { to, from, msg, shared: true };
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
  if (dom.noteLinkRow) dom.noteLinkRow.hidden = !noteState.link;
  if (dom.noteLink) dom.noteLink.value = noteState.link || '';
  dom.noteDialog.showModal();
  if (fromLink) dom.noteDialog.classList.add('is-shared');
  else dom.noteDialog.classList.remove('is-shared');
  dom.noteClose.focus({ preventScroll: true });
}

function closeNoteDialog() {
  if (dom.noteDialog && dom.noteDialog.open) dom.noteDialog.close();
}

async function copyNoteLink(text) {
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

async function shareNote() {
  if (!dom.noteDialog) return;
  const n = currentNote();
  noteState = { ...noteState, ...n, shared: false };
  persistNoteDraft();
  let url;
  try {
    url = new URL(location.href);
    url.searchParams.set('to', n.to);
    url.searchParams.set('from', n.from);
    url.searchParams.set('msg', n.msg);
    url.hash = '';
    history.replaceState(null, '', url.toString());
    noteState.link = url.toString();
  } catch (_) {
    noteState.link = location.href;
  }
  if (dom.noteLinkRow) dom.noteLinkRow.hidden = false;
  if (dom.noteLink) dom.noteLink.value = noteState.link;
  const copied = await copyNoteLink(noteState.link);
  if (copied) {
    showToast('分享链接已复制 · 发给朋友吧', 2600);
  } else {
    showToast('链接已生成 · 请复制下方链接', 2600);
    if (dom.noteLink) { dom.noteLink.focus({ preventScroll: true }); dom.noteLink.select(); }
  }
}

function resetNote() {
  noteState = { ...NOTE_DEFAULT, shared: false, autoOpened: true, link: '' };
  try { localStorage.removeItem('lumiere.note'); } catch (_) {}
  try {
    const url = new URL(location.href);
    url.searchParams.delete('to');
    url.searchParams.delete('from');
    url.searchParams.delete('msg');
    history.replaceState(null, '', url.toString());
  } catch (_) {}
  if (dom.noteLinkRow) dom.noteLinkRow.hidden = true;
  if (dom.noteLink) dom.noteLink.value = '';
  syncNoteInputs();
  syncNoteCard();
  showToast('已恢复默认寄语');
}

function initNote() {
  if (!dom.noteDialog) return;
  const fromUrl = noteFromUrl();
  let saved = null;
  try { saved = storageGet('note', null); } catch (_) {}
  if (fromUrl) noteState = { ...fromUrl, autoOpened: false, link: '' };
  else if (saved && typeof saved === 'object') {
    noteState = {
      to: cleanNoteText(saved.to, NOTE_LIMITS.to) || NOTE_DEFAULT.to,
      from: cleanNoteText(saved.from, NOTE_LIMITS.from) || NOTE_DEFAULT.from,
      msg: cleanNoteText(saved.msg, NOTE_LIMITS.msg) || NOTE_DEFAULT.msg,
      shared: false, autoOpened: true, link: '',
    };
  } else {
    noteState = { ...NOTE_DEFAULT, shared: false, autoOpened: true, link: '' };
  }
  syncNoteCard();
  syncNoteInputs();

  if (dom.noteCard) dom.noteCard.addEventListener('click', () => openNoteDialog(false));
  for (const input of [dom.noteToInput, dom.noteFromInput, dom.noteMsgInput]) {
    if (input) input.addEventListener('input', persistNoteDraft);
  }
  if (dom.noteShare) dom.noteShare.addEventListener('click', shareNote);
  if (dom.noteCopy) dom.noteCopy.addEventListener('click', async () => {
    if (!dom.noteLink || !dom.noteLink.value) return;
    const ok = await copyNoteLink(dom.noteLink.value);
    showToast(ok ? '链接已复制' : '请长按选中链接复制', 1800);
    if (ok) { dom.noteLink.focus({ preventScroll: true }); dom.noteLink.select(); }
  });
  if (dom.noteClear) dom.noteClear.addEventListener('click', resetNote);
  if (dom.noteClose) dom.noteClose.addEventListener('click', closeNoteDialog);
  dom.noteDialog.addEventListener('click', (e) => {
    if (e.target === dom.noteDialog) closeNoteDialog();
  });
  dom.noteDialog.addEventListener('close', () => {
    if (noteLastFocus && document.contains(noteLastFocus)) noteLastFocus.focus({ preventScroll: true });
    else if (dom.noteCard) dom.noteCard.focus({ preventScroll: true });
  });
}

function onRevealNote() {
  if (!noteState.shared || noteState.autoOpened) return;
  noteState.autoOpened = true;
  let tries = 0;
  const tick = () => {
    tries += 1;
    if (state.fatal || noteState.autoOpened === false) return;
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
