// Attaches the résumé file set in JobNavigator (Résumés › Sent with applications) to an
// application form's résumé upload box, byte for byte, the way a drag-and-drop would.
// The background worker fetches it; here it is { name, type, size, b64, savedAt }.
(function () {
  if (window.__resumeAttach) return;

  const RESUME_WORDS = /\b(resume|cv|curriculum vitae)\b/i;
  // Upload boxes for something other than the résumé.
  const OTHER_WORDS = /\b(cover\s*letter|transcript|portfolio|writing\s*sample|work\s*sample|certificat\w*|reference|letter of|additional|other\s+(document|file|attachment)s?|supporting|photo|headshot|id\s*card|passport)\b/i;
  const CONTEXT_MAX = 400;          // characters of surrounding text worth reading
  const SETTLE_MIN_MS = 1500;       // let the site start its upload
  const SETTLE_MAX_MS = 8000;       // give up waiting for the file name to show
  const POLL_MS = 250;

  const sleep = (ms) => new Promise(r => setTimeout(r, ms));

  // Which upload a box is for, from the words around it: 'resume', 'other' or 'unknown'.
  // A box naming both (e.g. "Resume / Cover letter") counts as the résumé box.
  function classifyUpload(text) {
    // Accents off first: \b treats "é" as a non-word character, so "résumé" would not match.
    const t = String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
    if (RESUME_WORDS.test(t)) return 'resume';
    if (OTHER_WORDS.test(t)) return 'other';
    return 'unknown';
  }

  // The nearest surrounding text that still reads as one question, not the whole form.
  function _containerText(input) {
    let node = input.parentElement, best = '';
    for (let depth = 0; node && depth < 6; depth++, node = node.parentElement) {
      const txt = (node.innerText || node.textContent || '').trim();
      if (txt.length > CONTEXT_MAX) break;
      if (txt) best = txt;
    }
    return best;
  }

  function _labelText(input) {
    const parts = [];
    if (input.id) {
      try { document.querySelectorAll(`label[for="${CSS.escape(input.id)}"]`).forEach(l => parts.push(l.textContent)); } catch (e) { /* bad id */ }
    }
    const wrap = input.closest && input.closest('label');
    if (wrap) parts.push(wrap.textContent);
    (input.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean).forEach(id => {
      const el = document.getElementById(id);
      if (el) parts.push(el.textContent);
    });
    // Workday's upload sits in a section headed by an id ending "-section".
    const section = input.closest && input.closest('[aria-labelledby]');
    if (section) {
      const head = document.getElementById(section.getAttribute('aria-labelledby'));
      if (head && (head.textContent || '').length < 80) parts.push(head.textContent);
    }
    return parts.join(' ');
  }

  // What the input itself and its label say it is for.
  function _ownContext(input) {
    return [
      input.getAttribute('aria-label'), input.name, input.id,
      input.getAttribute('data-automation-id'), input.getAttribute('data-testid'),
      _labelText(input),
    ].filter(Boolean).join(' ');
  }
  // Everything that says what a file input is for, its own words first.
  function uploadContext(input) {
    return _ownContext(input) + ' ' + _containerText(input);
  }

  // A box that takes documents (not only images or videos).
  function _takesDocuments(input) {
    const accept = (input.getAttribute('accept') || '').toLowerCase();
    if (!accept) return true;
    return /pdf|\.doc|application\/|\*/.test(accept);
  }

  // The file input to put the résumé in, or null. With several boxes it must be
  // named a résumé box; a lone document box counts unless it's named for something else.
  function findResumeInput(root) {
    const doc = root || document;
    const inputs = Array.from(doc.querySelectorAll('input[type="file"]')).filter(i => !i.disabled && _takesDocuments(i));
    if (!inputs.length) return null;
    // Its own name or label first: a nearby block of text can cover two boxes.
    const own = inputs.map(el => ({ el, kind: classifyUpload(_ownContext(el)) }));
    const named = own.find(s => s.kind === 'resume');
    if (named) return named.el;
    const near = own.filter(s => s.kind !== 'other').map(s => ({ el: s.el, kind: classifyUpload(_containerText(s.el)) }));
    const nearby = near.find(s => s.kind === 'resume');
    if (nearby) return nearby.el;
    if (inputs.length === 1 && near.length === 1 && near[0].kind === 'unknown') return near[0].el;
    return null;
  }

  const SHOWN_FILE = /\w\.(pdf|docx?|rtf|txt|odt)\b/i;
  // True when the box already holds a file, or the site already shows one by it
  // (this file, or one the user picked themselves, which is left alone).
  function alreadyAttached(input, fileName) {
    if (input.files && input.files.length) return true;
    const near = _containerText(input).toLowerCase();
    const stem = String(fileName || '').toLowerCase().replace(/\.[a-z0-9]+$/, '');
    return !!(stem && near.includes(stem)) || SHOWN_FILE.test(near);
  }

  function _fileFrom(stored) {
    const bin = atob(stored.b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], stored.name, { type: stored.type || 'application/pdf', lastModified: stored.savedAt || Date.now() });
  }

  // The file named in the autofill config's resume_file, fetched from JobNavigator; null when none.
  function loadFile(meta) {
    if (!meta || !meta.filename) return Promise.resolve(null);
    return new Promise(resolve => {
      try {
        chrome.runtime.sendMessage({ type: 'autofill_resume_file' }, (resp) => {
          if (chrome.runtime.lastError || !resp || resp.error || !resp.b64) { resolve(null); return; }
          const savedAt = Date.parse(meta.updated_at || '') || Date.now();
          resolve({ name: meta.filename, type: meta.mime || resp.type, size: resp.size, b64: resp.b64, savedAt });
        });
      } catch (e) { resolve(null); }
    });
  }

  // Put the file in the box and tell the page, as a user's pick or drop would.
  function _setFiles(input, file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Wait until the page shows the file name near the box (its upload took), within limits.
  async function _settle(input, fileName) {
    const stem = fileName.toLowerCase().replace(/\.[a-z0-9]+$/, '');
    const start = Date.now();
    await sleep(SETTLE_MIN_MS);
    while (Date.now() - start < SETTLE_MAX_MS) {
      const box = input.isConnected ? input : null;
      const text = box ? _containerText(box).toLowerCase() : document.body.innerText.toLowerCase();
      if (text.includes(stem)) return true;
      await sleep(POLL_MS);
    }
    return false;
  }

  // Attach the stored résumé if the page has a résumé box that is still empty.
  // Returns 'attached', 'shown' (already there), 'none' (no box or no file) or 'error'.
  async function attachResume(file) {
    if (!file) return 'none';
    const input = findResumeInput();
    if (!input) return 'none';
    if (alreadyAttached(input, file.name)) return 'shown';
    try {
      _setFiles(input, _fileFrom(file));
    } catch (e) {
      return 'error';
    }
    await _settle(input, file.name);
    return 'attached';
  }

  window.__resumeAttach = { classifyUpload, uploadContext, findResumeInput, alreadyAttached, loadFile, attachResume };
})();
