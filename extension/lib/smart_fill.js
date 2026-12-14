// extension/lib/smart_fill.js — the questions the Persona rules leave blank.
// Loaded after content_autofill_fill.js (uses window.__autofillFill at run time).
//
//   planRest     fills them from answers the user gave on earlier forms, and ticks
//                agreement statements when the user turned that on;
//   askClaude    sends what is still blank, with its options, to Claude;
//   startLearning  watches the user answer such a question and saves the answer,
//                so the next form with it is filled.
// Text areas (essay questions) are left to the in-field Draft button. Sensitive
// questions (SSN, passwords, date of birth…) are never saved, sent or filled.
(function () {
  'use strict';
  const A = window.__answerMemory;
  const F = () => window.__autofillFill;
  const C = () => window.__autofillCombobox;

  const MAX_ANSWER_CHARS = 300;
  const PLACEHOLDER = /^(select|choose|please select|please choose|--|—|none selected)/i;
  const LEARN_SCAN_MS = 3000;
  const LEARN_DEBOUNCE_MS = 700;
  const REVIEW_COLOR = '#E0A100';

  const clean = (t) => (t || '').replace(/\s+/g, ' ').replace(/\s*\*+\s*$/, '').trim();

  // The question as the user reads it (not ids or input names).
  function questionText(f) {
    const el = f.el;
    const grouped = f.kind === 'radioGroup' || f.kind === 'checkboxGroup';
    const tries = [];
    // A lone checkbox under a heading ("GDPR Notification: … confirm your
    // acknowledgement" over a box labelled "Acknowledge/Agree"): the heading asks.
    if (f.kind === 'checkbox') {
      const box = el.closest && el.closest('fieldset');
      if (box && box.querySelectorAll('input[type="checkbox"]').length === 1) {
        const lg = box.querySelector('legend'); if (lg) tries.push(lg.textContent);
      }
    }
    if (!grouped && el.id) {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) tries.push(l.textContent);
    }
    const alby = el.getAttribute && el.getAttribute('aria-labelledby');
    if (alby && !grouped) alby.split(/\s+/).forEach(id => { const n = document.getElementById(id); if (n) tries.push(n.textContent); });
    const fs = el.closest && el.closest('fieldset');
    if (fs) { const lg = fs.querySelector('legend'); if (lg) tries.push(lg.textContent); }
    const wd = el.closest && el.closest('[data-automation-id^="formField-"]');
    if (wd) { const l = wd.querySelector('label, legend'); if (l) tries.push(l.textContent); }
    const ash = el.closest && el.closest('[data-field-path]');
    if (ash) { const l = ash.querySelector('label:not([for]), legend, [class*="title" i], [class*="question" i]'); if (l) tries.push(l.textContent); }
    if (!grouped) {
      const own = el.closest && el.closest('label');
      if (own && f.kind !== 'checkbox') tries.push(own.textContent);
      if (f.kind === 'checkbox' && own) tries.push(own.textContent);
      if (el.getAttribute && el.getAttribute('aria-label')) tries.push(el.getAttribute('aria-label'));
      if (el.placeholder) tries.push(el.placeholder);
    }
    const q = tries.map(clean).find(t => t && t.length <= 300);
    return q || '';
  }

  // What the field holds now, as text ('' when nothing is chosen).
  function readAnswer(f) {
    const el = f.el;
    try {
      if (f.kind === 'text' || f.kind === 'textarea') return (el.value || '').trim();
      if (f.kind === 'select') {
        const o = el.options[el.selectedIndex];
        if (!o || o.value === '' || PLACEHOLDER.test(o.textContent.trim())) return '';
        return o.textContent.trim();
      }
      if (f.kind === 'radioGroup') {
        const i = (f.optionEls || []).findIndex(r => (r.tagName === 'BUTTON' ? r.getAttribute('aria-pressed') === 'true' : r.checked));
        return i >= 0 ? _optionLabel(f, i) : '';
      }
      if (f.kind === 'checkbox') return el.checked ? 'Yes' : 'No';
      if (f.kind === 'checkboxGroup') {
        return (f.optionEls || []).map((c, i) => (c.checked ? _optionLabel(f, i) : null)).filter(Boolean).join('; ');
      }
      if (f.kind === 'customDropdown') {
        const shown = C() ? C().displayedValues(el) : [];
        if (shown.length) return shown.join('; ');
        if (el.tagName === 'BUTTON') {
          const t = clean(el.textContent);
          return t && !PLACEHOLDER.test(t) ? t : '';
        }
        return '';
      }
    } catch (e) { /* ignore */ }
    return '';
  }

  // A radio/checkbox's own label ("Yes"), not the ids and names its signature carries.
  function _optionLabel(f, i) {
    return _ownLabel(f.optionEls[i]) || clean(f.optionTexts[i]);
  }

  // The choices as the user reads them: a radio/checkbox's own label, not the ids,
  // names and question its signature carries ("I am a U.S. person usp-0 A U.S. person is…").
  function _choices(f) {
    if (f.kind === 'radioGroup' || f.kind === 'checkboxGroup') return (f.optionEls || []).map((_, i) => _optionLabel(f, i));
    return f.optionTexts || [];
  }

  function isBlank(f) {
    const v = readAnswer(f);
    return !v || (f.kind === 'checkbox' && v === 'No');
  }

  // A plan item (the shape content_autofill_fill.js executes) that puts `answer` in
  // field `f`, or null when the answer doesn't fit the field.
  function itemFor(f, answer, source) {
    const base = { el: f.el, field: f, key: '_' + source, source };
    if (f.kind === 'text') return { ...base, action: 'fill', value: answer };
    if (f.kind === 'select' || f.kind === 'radioGroup') {
      const i = A.answerToOption(answer, _choices(f));
      return i == null ? null : { ...base, action: 'fill', optionIndex: i };
    }
    if (f.kind === 'checkbox') {
      if (/^(yes|true|checked)$/i.test(answer.trim())) return { ...base, action: 'fill', checked: true };
      if (/^(no|false|unchecked)$/i.test(answer.trim())) return { ...base, action: 'fill', checked: false };
      return null;
    }
    if (f.kind === 'checkboxGroup') {
      const idx = answer.split(/\s*;\s*/).map(a => A.answerToOption(a, _choices(f))).filter(i => i != null);
      return idx.length ? { ...base, action: 'fill', checkIndices: [...new Set(idx)] } : null;
    }
    if (f.kind === 'customDropdown') {
      return { ...base, action: 'combobox', pick: (texts) => A.answerToOption(answer, texts), searchText: null };
    }
    return null;
  }

  function agreeItem(f) {
    const base = { el: f.el, field: f, key: '_agreement', source: 'agreement' };
    if (f.kind === 'checkbox') return { ...base, action: 'fill', checked: true };
    if (f.kind === 'select' || f.kind === 'radioGroup') {
      const i = A.agreeOptionIndex(_choices(f));
      return i == null ? null : { ...base, action: 'fill', optionIndex: i };
    }
    if (f.kind === 'customDropdown') return { ...base, action: 'combobox', pick: (texts) => A.agreeOptionIndex(texts), searchText: null };
    return null;
  }

  function _ownLabel(el) {
    const l = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || (el.closest && el.closest('label'));
    return l ? clean(l.textContent) : '';
  }

  // Fields this module may answer: not filled by the Persona rules, not an essay box,
  // not an email/phone/password input, with a readable question that isn't sensitive.
  function _open(fields, rulePlan) {
    const covered = new Set(rulePlan.filter(p => p.action === 'fill' || p.action === 'combobox').map(p => p.el));
    const out = [];
    fields.forEach(f => {
      if (covered.has(f.el) || f.kind === 'textarea') return;
      // Past jobs, degrees, websites and skills are the résumé's, filled entry by
      // entry elsewhere: not questions to save, remember or ask Claude about.
      const wh = window.__autofillWorkHistory;
      if ((wh && wh.inListSection && wh.inListSection(f.el)) || (f.el.closest && f.el.closest('[aria-labelledby="Skills-section"]'))) return;
      if (f.kind === 'text' && ['email', 'tel', 'password', 'number', 'date'].includes((f.el.type || '').toLowerCase())) return;
      const q = questionText(f);
      // A long legal statement next to a checkbox has no short question; its full
      // label still says whether it is an agreement.
      const agreement = A.isAgreement(q || f.signature || '') ||
        (f.kind === 'checkbox' && A.isAgreeLabel(_ownLabel(f.el)));
      if ((!q && !agreement) || A.isSensitive(q || f.signature || '')) return;
      out.push({ f, q, agreement });
    });
    return out;
  }

  // Items for what saved answers (and, when on, agreement ticks) can fill now; the rest
  // of the blank questions come back as `forClaude`.
  function planRest(fields, rulePlan, config, settings) {
    const saved = (config && config.saved_answers) || [];
    const items = [], forClaude = [];
    _open(fields, rulePlan).forEach(({ f, q, agreement }) => {
      if (agreement) {
        if (settings && settings.tickAgreements && isBlank(f)) { const it = agreeItem(f); if (it) items.push(it); }
        return;  // never filled from memory or by Claude
      }
      if (!isBlank(f)) return;  // the user or the site already answered it
      const ans = A.findSaved(q, saved);
      const it = ans ? itemFor(f, ans, 'saved') : null;
      if (it) items.push(it); else forClaude.push({ f, q });
    });
    return { items, forClaude };
  }

  // After the extension is reloaded, a page opened before it keeps the old script,
  // which can no longer reach the extension: say so rather than blaming Claude.
  const RELOADED = 'extension reloaded';
  const _reloadedMsg = (m) => (/context invalidated|receiving end does not exist/i.test(String(m || '')) ? RELOADED : m);
  function _post(path, body) {
    return new Promise(resolve => {
      try {
        if (!chrome.runtime || !chrome.runtime.id) { resolve({ error: RELOADED }); return; }
        chrome.runtime.sendMessage({ type: 'autofill_post', path, body }, resp => {
          if (chrome.runtime.lastError) { resolve({ error: _reloadedMsg(chrome.runtime.lastError.message) }); return; }
          resolve(resp || { error: 'no response' });
        });
      } catch (e) { resolve({ error: _reloadedMsg(String(e && e.message || e)) }); }
    });
  }

  function _ldJob() {
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const j = JSON.parse(s.textContent);
        const o = Array.isArray(j) ? j.find(x => x['@type'] === 'JobPosting') : j;
        if (o && o['@type'] === 'JobPosting') return o;
      } catch (e) { /* ignore */ }
    }
    return null;
  }
  // Company and role, for Claude's context ("Job Application for X at Y" on Greenhouse).
  function pageJob() {
    const ld = _ldJob();
    const gh = /^Job Application for (.+) at (.+)$/.exec(document.title || '');
    const og = (p) => { const m = document.querySelector(`meta[property="${p}"]`); return m ? m.content : ''; };
    return {
      company: (ld && ld.hiringOrganization && ld.hiringOrganization.name) || (gh && gh[2]) || og('og:site_name') || location.hostname.replace(/^www\./, ''),
      position: (ld && ld.title) || (gh && gh[1]) || og('og:title') || document.title,
    };
  }

  async function _optionsFor(f) {
    if (f.kind === 'select' || f.kind === 'radioGroup' || f.kind === 'checkboxGroup') {
      return _choices(f).map(clean).filter(t => t && !PLACEHOLDER.test(t));
    }
    if (f.kind === 'checkbox') return ['Yes', 'No'];
    if (f.kind === 'customDropdown') {
      const sx = window.scrollX, sy = window.scrollY;
      const texts = C() && C().readOptions ? await C().readOptions(f.el) : [];
      if (window.scrollX !== sx || window.scrollY !== sy) window.scrollTo(sx, sy);
      return texts.map(clean).filter(t => t && !PLACEHOLDER.test(t));
    }
    return null;  // free text
  }

  // Ask Claude to answer the blank questions. Returns {items, error}: plan items for
  // the answers that fit their field.
  async function askClaude(forClaude) {
    const asked = [];
    for (const c of forClaude) {
      const options = await _optionsFor(c.f);
      if (c.f.kind === 'customDropdown' && !(options && options.length)) continue;  // typeahead with nothing listed
      asked.push({ c, q: { id: 'q' + asked.length, question: c.q, options } });
    }
    if (!asked.length) return { items: [] };
    const job = pageJob();
    const resp = await _post('/api/autofill/choose', { questions: asked.map(a => a.q), company: job.company, position: job.position });
    if (resp.error || !resp.data) return { items: [], error: resp.error || 'no answer' };
    const answers = resp.data.answers || {};
    const items = [];
    asked.forEach(({ c, q }) => {
      const ans = answers[q.id];
      if (typeof ans !== 'string' || !ans) return;
      const it = itemFor(c.f, ans, 'claude');
      if (it) items.push(it);
    });
    return { items };
  }

  // Outline a field Claude answered, until the user touches it.
  function markForReview(f) {
    const el = f.el;
    const box = (el.closest && (el.closest('fieldset') || el.closest('[class*="select__control"]') ||
      el.closest('[data-automation-id^="formField-"]'))) || el;
    try {
      const prev = { outline: box.style.outline, offset: box.style.outlineOffset, title: box.title };
      box.style.outline = '2px solid ' + REVIEW_COLOR;
      box.style.outlineOffset = '2px';
      box.title = 'Answered by Claude. Please check it.';
      const clear = () => {
        box.style.outline = prev.outline; box.style.outlineOffset = prev.offset; box.title = prev.title;
        ['change', 'input', 'mousedown'].forEach(t => box.removeEventListener(t, clear, true));
      };
      ['change', 'input', 'mousedown'].forEach(t => box.addEventListener(t, clear, true));
    } catch (e) { /* ignore */ }
  }

  // Save answers the user gives to questions the rules don't cover. A field's value
  // when first seen (blank, or the site's own prefill) is its baseline; a later change
  // made by the user is saved. `pause()` while the extension itself fills, then
  // `rebase()` so its own answers aren't saved as the user's.
  function startLearning(getConfig, onLearned) {
    const base = new WeakMap(), sent = new WeakMap();
    // Every open question seen on this page, by element: a dropdown that has a value
    // collapses its search input and drops out of discoverFields, but its answer is
    // still read from the value it shows.
    const known = new Map();
    let paused = false, timer = null;

    function open() {
      const config = getConfig();
      if (!config) return [];
      const fields = F().discoverFields();
      _open(fields, F().buildPlan(fields, config)).filter(o => !o.agreement).forEach(o => known.set(o.f.el, o));
      for (const el of [...known.keys()]) if (!document.contains(el)) known.delete(el);
      return [...known.values()];
    }
    function scan(learn) {
      if (paused) return;
      open().forEach(({ f, q }) => {
        const v = readAnswer(f);
        if (!base.has(f.el)) { base.set(f.el, v); return; }
        if (!learn || v === base.get(f.el)) return;
        base.set(f.el, v);
        if (!v || (f.kind === 'checkbox' && v === 'No') || v.length > MAX_ANSWER_CHARS || sent.get(f.el) === v) return;
        sent.set(f.el, v);
        _post('/api/autofill/learn', { question: q, answer: v }).then(r => { if (r && r.data && onLearned) onLearned(q, v); });
      });
    }
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => scan(true), LEARN_DEBOUNCE_MS); };
    ['change', 'focusout', 'click'].forEach(t => document.addEventListener(t, soon, true));
    setInterval(() => scan(false), LEARN_SCAN_MS);
    scan(false);
    return {
      pause() { paused = true; clearTimeout(timer); },
      rebase() {
        paused = false;
        open().forEach(({ f }) => base.set(f.el, readAnswer(f)));
      },
    };
  }

  window.__autofillSmart = { questionText, readAnswer, planRest, askClaude, markForReview, startLearning, pageJob, post: _post };
})();
