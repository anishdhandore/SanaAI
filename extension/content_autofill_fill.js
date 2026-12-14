// extension/content_autofill_fill.js — structured application autofill (DOM layer).
// Loaded after lib/autofill_match.js (window.__autofillMatch available).
(function () {
  'use strict';

  // Inlined app mark (same asset as the in-field draft). Inlined rather than
  // chrome.runtime.getURL('icons/…') so it renders without a full reinstall to
  // register web_accessible_resources, and inside strict-CSP ATS pages.
  const NAV_ICON = 'data:image/png;base64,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';

  // Build a text signature for a control from every label source we can find.
  function labelText(el) {
    const parts = [];
    if (el.id) {
      const forLbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (forLbl) parts.push(forLbl.textContent);
    }
    if (el.getAttribute && el.getAttribute('aria-label')) parts.push(el.getAttribute('aria-label'));
    const alby = el.getAttribute && el.getAttribute('aria-labelledby');
    if (alby) alby.split(/\s+/).forEach(id => { const n = document.getElementById(id); if (n) parts.push(n.textContent); });
    const anc = el.closest && el.closest('label');
    if (anc) parts.push(anc.textContent);
    if (el.name) parts.push(el.name);
    if (el.id) parts.push(el.id);
    if (el.placeholder) parts.push(el.placeholder);
    const fs = el.closest && el.closest('fieldset');
    if (fs) { const lg = fs.querySelector('legend'); if (lg) parts.push(lg.textContent); }
    // Workday: the question sits in the enclosing formField-* container as a
    // label/legend, and the field's data-automation-id (gender/veteranStatus/
    // ethnicityDropdown/hispanicOrLatino) is itself a strong signal.
    const ff = el.closest && el.closest('[data-automation-id^="formField-"]');
    if (ff) {
      const lbl = ff.querySelector('label, legend');
      if (lbl) parts.push(lbl.textContent);
      parts.push(ff.getAttribute('data-automation-id') || '');
    }
    if (el.getAttribute && el.getAttribute('data-automation-id')) parts.push(el.getAttribute('data-automation-id'));
    // Ashby wraps each question in a [data-field-path] container with the question
    // text as a leading label/heading — a single-checkbox yes/no ("Are you
    // authorized to work…") otherwise contributes only its UUID path here, so the
    // matcher never sees the question. Pull the wrapper's question text + path.
    const dfp = el.closest && el.closest('[data-field-path]');
    if (dfp) {
      const q = dfp.querySelector('label:not([for]), legend, [class*="title" i], [class*="label" i], [class*="question" i], h1, h2, h3, h4');
      if (q && q.textContent) parts.push(q.textContent);
      parts.push(dfp.getAttribute('data-field-path') || '');
    }
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  // Returns [{el, kind, signature, optionEls?, optionTexts?}].
  // kind ∈ 'text' | 'textarea' | 'select' | 'radioGroup' | 'checkbox'.
  // The question text + path shared by a group of controls (a checkbox multi-select
  // or radio set). Ashby renders the group question as the wrapper's leading label.
  function containerSignature(container) {
    const parts = [];
    const q = container.querySelector('label:not([for]), legend, [class*="title" i], [class*="label" i], [class*="question" i], h1, h2, h3, h4');
    if (q && q.textContent) parts.push(q.textContent);
    if (container.getAttribute) parts.push(container.getAttribute('data-field-path') || '');
    return parts.join(' ').replace(/\s+/g, ' ').trim();
  }

  // Rendered and on the page: display:none, visibility:hidden, zero-size and off-screen
  // fields are all invisible to the user, so they are invisible to the filler too.
  function isVisible(el) {
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) {
      // Ashby (and other styled forms) draw their own circle or box over a transparent
      // radio/checkbox: it is there, and its visible label is what the user clicks.
      if (!_transparentChoice(el)) return false;
    }
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    // Page coordinates, not viewport ones: a field the user has scrolled past is
    // still on the page (viewport-relative, it was skipped for being "above" it).
    const left = r.left + window.scrollX, top = r.top + window.scrollY;
    const doc = document.documentElement;
    return left + r.width > 0 && top + r.height > 0 && left < doc.scrollWidth + 1 && top < doc.scrollHeight + 1;
  }

  function _transparentChoice(el) {
    const type = (el.type || '').toLowerCase();
    if (type !== 'radio' && type !== 'checkbox') return false;
    if (!el.checkVisibility({ visibilityProperty: true })) return false;   // display:none / hidden: really hidden
    let lbl = null;
    if (el.id) { try { lbl = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); } catch (e) { /* bad id */ } }
    lbl = lbl || (el.closest && el.closest('label'));
    return !!(lbl && lbl.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && lbl.getBoundingClientRect().height >= 2);
  }

  function discoverFields(root) {
    root = root || document;
    const out = [];
    const seenRadioNames = new Set();
    // Group checkboxes that share a question container ([data-field-path] or
    // fieldset) — an Ashby "select all that apply" (ethnicity, sexual orientation)
    // is N sibling checkboxes, not one boolean. A lone checkbox stays boolean.
    const cbGroups = new Map();
    root.querySelectorAll('input[type="checkbox"]').forEach(cb => {
      if (cb.disabled || cb.readOnly || !isVisible(cb)) return;
      const container = cb.closest('[data-field-path], fieldset') || cb;
      let g = cbGroups.get(container); if (!g) { g = []; cbGroups.set(container, g); } g.push(cb);
    });
    const emittedContainers = new Set();
    // Ashby's Yes/No questions are two buttons over a hidden checkbox: a choice
    // between the buttons, read and filled like a radio group.
    root.querySelectorAll('[data-field-path]').forEach(wrap => {
      const btns = Array.from(wrap.querySelectorAll('button[data-option]'))
        .filter(b => !b.disabled && isVisible(b) && b.closest('[data-field-path]') === wrap);
      if (btns.length < 2) return;
      out.push({ el: btns[0].parentElement || btns[0], kind: 'radioGroup', buttons: true, signature: containerSignature(wrap),
                 optionEls: btns, optionTexts: btns.map(b => (b.textContent || '').replace(/\s+/g, ' ').trim()) });
    });
    root.querySelectorAll('input, textarea, select').forEach(el => {
      if (el.disabled || el.readOnly) return;
      // a field the user cannot see is not a field to fill: an off-screen or display:none
      // form on a hostile page would otherwise collect the persona silently
      if (!isVisible(el)) return;
      const type = (el.type || '').toLowerCase();
      if (el.tagName === 'TEXTAREA') { out.push({ el, kind: 'textarea', signature: labelText(el) }); return; }
      if (el.tagName === 'SELECT') {
        const optionEls = Array.from(el.options);
        out.push({ el, kind: 'select', signature: labelText(el), optionEls, optionTexts: optionEls.map(o => o.textContent.trim()) });
        return;
      }
      if (['hidden', 'submit', 'button', 'file', 'password', 'image', 'reset'].includes(type)) return;
      if (type === 'checkbox') {
        const container = el.closest('[data-field-path], fieldset') || el;
        const g = cbGroups.get(container);
        if (g && g.length >= 2) {
          if (emittedContainers.has(container)) return;
          emittedContainers.add(container);
          out.push({ el: g[0], kind: 'checkboxGroup', signature: containerSignature(container),
                     optionEls: g, optionTexts: g.map(c => labelText(c) || c.value) });
          return;
        }
        out.push({ el, kind: 'checkbox', signature: labelText(el) });
        return;
      }
      if (type === 'radio') {
        if (!el.name || seenRadioNames.has(el.name)) return;
        seenRadioNames.add(el.name);
        const group = Array.from(root.querySelectorAll(`input[type="radio"][name="${CSS.escape(el.name)}"]`));
        // Group question: fieldset legend / heading label (Ashby uses a
        // question-title label, no <legend>), the data-field-path (Ashby EEO ids
        // like _systemfield_eeoc_gender), and the name — joined so the matcher
        // can find "gender"/"veteran"/etc. wherever the platform put it.
        const fs = el.closest('fieldset');
        let head = '';
        if (fs) { const lg = fs.querySelector('legend, [class*="question-title"], [class*="heading"]'); if (lg) head = lg.textContent || ''; }
        const pathWrap = el.closest('[data-field-path]');
        const fieldPath = pathWrap ? (pathWrap.getAttribute('data-field-path') || '') : '';
        const signature = (head + ' ' + fieldPath + ' ' + (el.name || '')).replace(/\s+/g, ' ').trim();
        out.push({ el, kind: 'radioGroup', signature, optionEls: group, optionTexts: group.map(r => labelText(r) || r.value) });
        return;
      }
      if (['text', 'email', 'tel', 'url', 'search', ''].includes(type)) {
        // A custom dropdown (react-select etc.) renders a text input that declares
        // itself a combobox; typing does nothing, so route it to the driver.
        const combo = window.__autofillCombobox;
        if (combo && combo.isComboWidget(el)) out.push({ el, kind: 'customDropdown', signature: labelText(el) });
        else out.push({ el, kind: 'text', signature: labelText(el) });
      }
    });
    // Supplementary: element-based comboboxes with no <input> (role=combobox on a
    // non-input). react-select uses an input (caught above); some libraries don't.
    const combo = window.__autofillCombobox;
    if (combo) {
      root.querySelectorAll(combo.COMBO_WIDGET).forEach(el => {
        const tag = el.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (out.some(f => f.el === el)) return;
        out.push({ el, kind: 'customDropdown', signature: labelText(el) });
      });
    }
    return out;
  }

  // Write a value through the native setter so React/Angular controlled inputs
  // notice it, then fire input+change.
  function setNativeValue(el, value) {
    let proto;
    if (el.tagName === 'TEXTAREA') proto = window.HTMLTextAreaElement.prototype;
    else if (el.tagName === 'SELECT') proto = window.HTMLSelectElement.prototype;
    else proto = window.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function _answeredPicker(el) {
    const field = el.closest && el.closest('[data-automation-id^="formField"]');
    return !!(field && field.querySelector('[data-automation-id="selectedItem"]'));
  }

  function _isBlank(v) {
    return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
  }

  // fields: from discoverFields(). config: /api/autofill/config payload.
  // Returns [{el, field, key, action:'fill'|'flag', value?|checked?|optionIndex?, reason?}].
  function buildPlan(fields, config) {
    const M = window.__autofillMatch;
    const patterns = (config && config.field_patterns) || {};
    const syn = (config && config.option_synonyms) || {};
    const schema = (config && config.schema) || {};
    const answers = (config && config.answers) || {};
    // Split-phone: a separate country-code selector (its label mentions phone +
    // country/code) next to the number field means the number field wants the
    // national number, not the full "+.." one. Then fill phone with phone_national.
    const splitPhone = fields.some(f => {
      const s = M.normalizeLabel(f.signature || '');
      return (s.indexOf('phone') >= 0 && (s.indexOf('country') >= 0 || s.indexOf('code') >= 0)) || s.indexOf('dial code') >= 0;
    });
    const plan = [];
    const matched = new Set();
    fields.forEach(f => {
      // The search box of a multi-select that already shows a choice (Workday's
      // Country Phone Code chip) isn't a field to type an answer into.
      if (f.kind === 'text' && _answeredPicker(f.el)) return;
      const key = M.matchFieldKey(f.signature, patterns, config.schema);
      if (!key) return; // unrecognized field — never touch it
      matched.add(f);
      let val = answers[key];
      if (key === 'phone' && splitPhone && typeof answers.phone_national === 'string') val = answers.phone_national;
      if (_isBlank(val)) { plan.push({ el: f.el, field: f, key, action: 'flag', reason: 'no-answer' }); return; }
      const spec = schema[key] || {};
      if (f.kind === 'text' || f.kind === 'textarea') {
        // Some forms render a yes/no or choice question as a plain text input
        // (e.g. "Are you over 18?"). Type the word rather than flagging: booleans
        // become Yes/No; an enum types its first option synonym (e.g. "Male").
        let tv = val;
        if (typeof tv === 'boolean') tv = tv ? 'Yes' : 'No';
        else if (spec.kind === 'enum') {
          const s = (syn[key] || {})[val];
          if (s && s.length) tv = s[0].replace(/\b\w/g, c => c.toUpperCase());
        }
        if (typeof tv === 'string') plan.push({ el: f.el, field: f, key, action: 'fill', value: tv });
        else plan.push({ el: f.el, field: f, key, action: 'flag', reason: 'type-mismatch' });
        return;
      }
      if (f.kind === 'checkbox') {
        if (typeof val === 'boolean') plan.push({ el: f.el, field: f, key, action: 'fill', checked: val });
        else plan.push({ el: f.el, field: f, key, action: 'flag', reason: 'type-mismatch' });
        return;
      }
      if (f.kind === 'checkboxGroup') {
        // Multi-select: check the option(s) matching the answer, leave the rest.
        const vals = Array.isArray(val) ? val : [val];
        const idx = [];
        vals.forEach(v => {
          const opt = (typeof v === 'boolean' || spec.kind === 'bool')
            ? M.boolToOption(!!v, f.optionTexts, syn._bool || {})
            : M.matchOption(v, f.optionTexts, syn[key] || {});
          if (opt && idx.indexOf(opt.index) < 0) idx.push(opt.index);
        });
        if (!idx.length) { plan.push({ el: f.el, field: f, key, action: 'flag', reason: 'no-option' }); return; }
        plan.push({ el: f.el, field: f, key, action: 'fill', checkIndices: idx });
        return;
      }
      if (f.kind === 'select' || f.kind === 'radioGroup') {
        let opt;
        if (typeof val === 'boolean' || spec.kind === 'bool') opt = M.boolToOption(!!val, f.optionTexts, syn._bool || {});
        else opt = M.matchOption(val, f.optionTexts, syn[key] || {});
        if (!opt) { plan.push({ el: f.el, field: f, key, action: 'flag', reason: 'no-option' }); return; }
        plan.push({ el: f.el, field: f, key, action: 'fill', optionIndex: opt.index });
        return;
      }
      if (f.kind === 'customDropdown') {
        // Options aren't in the DOM until the widget is opened, so defer option
        // matching to run time via a picker the combobox driver calls with the
        // live option texts.
        const pick = (optionTexts) => {
          let opt;
          if (typeof val === 'boolean' || spec.kind === 'bool') opt = M.boolToOption(!!val, optionTexts, syn._bool || {});
          else opt = M.matchOption(val, optionTexts, syn[key] || {});
          if (opt) return opt.index;
          // A city search lists every place of that name: take the one in your
          // state/country, not merely the shortest ("Springfield, Jamaica").
          if (key === 'city' && typeof val === 'string') {
            const a = (config && config.answers) || {};
            return M.pickPlace(val, optionTexts, { state: a.state, country: a.country });
          }
          // Fallback for free-text answers (country/city) with no enum synonyms:
          // pick the option whose text contains the answer.
          // Several can contain it ("United States of America", "United States Minor
          // Outlying Islands"): the shortest is the closest.
          if (typeof val === 'string') {
            const nv = M.normalizeLabel(val);
            let best = -1;
            if (nv) optionTexts.forEach((t, i) => {
              const nt = M.normalizeLabel(t);
              if (nt.includes(nv) && (best < 0 || nt.length < M.normalizeLabel(optionTexts[best]).length)) best = i;
            });
            if (best >= 0) return best;
          }
          return null;
        };
        // Free-text fields (city/country/location) are searchable typeaheads whose
        // options render only after typing — type the answer to filter. Enum/bool
        // fields have short static lists, so never type (would filter to nothing).
        const searchText = (spec.kind === 'text' && typeof val === 'string') ? val : null;
        plan.push({ el: f.el, field: f, key, action: 'combobox', pick, searchText });
        return;
      }
    });

    // Decline-unknown-self-ID policy: for a diversity/self-ID question the persona
    // doesn't cover (pronouns, marital status, a company-specific identity Q),
    // select its "I prefer not to answer" / "decline to self-identify" option so
    // nothing is left blank. Gated on the setting; only fires on option fields that
    // both look demographic AND offer a decline option.
    if (config && config.decline_self_id) {
      const DEMO = /gender|identity|transgender|sexual|orientation|\brace\b|ethnic|ancestry|\bage\b|disab|veteran|pronoun|hispanic|latin|lgbt|national|religio|marital|neurodiver/i;
      const DECLINE = ['prefer not to answer', 'prefer not to say', 'decline to self', 'decline to answer',
                       'i decline', 'do not wish', "don't wish", 'choose not to'];
      const isDecline = (t) => { const n = M.normalizeLabel(t); return DECLINE.some(d => n.includes(M.normalizeLabel(d))); };
      fields.forEach(f => {
        if (matched.has(f)) return;
        if (f.kind !== 'radioGroup' && f.kind !== 'select' && f.kind !== 'checkboxGroup') return;
        const opts = f.optionTexts || [];
        const demographic = DEMO.test(f.signature || '') || opts.some(t => DEMO.test(t));
        if (!demographic) return;
        const di = opts.findIndex(isDecline);
        if (di < 0) return;
        if (f.kind === 'checkboxGroup') plan.push({ el: f.el, field: f, key: '_decline_self_id', action: 'fill', checkIndices: [di] });
        else plan.push({ el: f.el, field: f, key: '_decline_self_id', action: 'fill', optionIndex: di });
      });
    }
    return plan;
  }

  // The visible clickable label for a control. Ashby (and many React ATS) hide the
  // real <input type=radio/checkbox> and render a styled <label>; clicking the
  // hidden input sets .checked but doesn't drive the library's toggle, so we click
  // the label instead. Handles label[for=id] and an ancestor <label>.
  function labelFor(el) {
    if (el.id) { try { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return l; } catch (e) { /* bad id */ } }
    return el.closest && el.closest('label');
  }
  function _setCheckedNative(el, want) {
    const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'checked');
    if (desc && desc.set) desc.set.call(el, want); else el.checked = want;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // Escalating strategy: click the label, then the input, then force checked — stop
  // as soon as the control reflects the desired state. Returns whether it stuck.
  // A radio, or an option button that shows its choice with aria-pressed (Ashby Yes/No).
  function isChosen(el) {
    return el.tagName === 'BUTTON' ? el.getAttribute('aria-pressed') === 'true' : !!el.checked;
  }
  function selectRadio(el) {
    // The page marks the button pressed on its next render, so the click is the answer.
    if (el.tagName === 'BUTTON') { if (!isChosen(el)) el.click(); return true; }
    const lbl = labelFor(el);
    if (!el.checked && lbl) lbl.click();
    if (!el.checked) try { el.click(); } catch (e) { /* ignore */ }
    if (!el.checked) _setCheckedNative(el, true);
    return !!el.checked;
  }
  function toggleCheckbox(el, want) {
    if (el.checked === want) return true;
    const lbl = labelFor(el);
    if (lbl) lbl.click();
    if (el.checked !== want) try { el.click(); } catch (e) { /* ignore */ }
    if (el.checked !== want) _setCheckedNative(el, want);
    return el.checked === want;
  }

  // Executes fills; returns {filled:[], flagged:[]}. Never submits. Radio/checkbox
  // writes are verified against the control's actual state so a fill that didn't
  // take (hidden input, custom widget) is flagged, not miscounted as filled.
  function applyPlan(plan) {
    const filled = [], flagged = [];
    const flag = (item, reason) => flagged.push({ el: item.el, field: item.field, key: item.key, action: 'flag', reason });
    plan.forEach(item => {
      if (item.action === 'flag') { flagged.push(item); return; }
      const f = item.field;
      try {
        if (f.kind === 'text' || f.kind === 'textarea') {
          setNativeValue(item.el, item.value);
        } else if (f.kind === 'checkbox') {
          if (!toggleCheckbox(item.el, item.checked)) { flag(item, 'fill-error'); return; }
        } else if (f.kind === 'checkboxGroup') {
          let allok = true;
          (item.checkIndices || []).forEach(i => { if (!toggleCheckbox(f.optionEls[i], true)) allok = false; });
          if (!allok) { flag(item, 'fill-error'); return; }
        } else if (f.kind === 'select') {
          setNativeValue(item.el, f.optionEls[item.optionIndex].value);
        } else if (f.kind === 'radioGroup') {
          if (!selectRadio(f.optionEls[item.optionIndex])) { flag(item, 'fill-error'); return; }
        }
        filled.push(item);
      } catch (e) {
        flag(item, 'fill-error');
      }
    });
    return { filled, flagged };
  }

  window.__autofillFill = { discoverFields, labelText, buildPlan, applyPlan, setNativeValue, isChosen };

  if (window.__AUTOFILL_DEBUG) {
    // Manual-debug aid: dump discovered fields when the user sets the flag.
    console.table(discoverFields().map(f => ({ signature: f.signature, kind: f.kind })));
  }

  // --- structured autofill runner + floating button ---
  const STRUCTURED_TOGGLE_KEY = 'structuredAutofillEnabled';
  const STRUCTURED_TRIGGER_KEY = 'structuredAutofillTrigger';
  let _host = null;
  let _trigger = 'click';   // set from extension storage in initStructured
  let _els = null, _undoSnapshot = null, _undoWork = null, _started = false;
  const TICK_AGREEMENTS_KEY = 'autofillTickAgreements';
  const ASK_CLAUDE_KEY = 'autofillAskClaude';
  let _learner = null;   // smart_fill's answer learner, once the button is up

  function looksLikeApplication() {
    if (document.querySelector('input[type="file"]')) return true;
    return discoverFields().length >= 3;
  }

  // Faint blue tint on a filled field so the user sees what was touched.
  function tintField(el) {
    try {
      el.style.transition = 'background-color .4s ease';
      const prev = el.style.backgroundColor;
      el.style.backgroundColor = 'rgba(70,110,230,0.06)';
      setTimeout(() => { el.style.backgroundColor = prev; }, 4000);
    } catch (e) { /* ignore */ }
  }

  function getConfig() {
    return new Promise(resolve => {
      chrome.runtime.sendMessage({ type: 'autofill_config' }, resp => {
        resolve(resp && resp.config ? resp.config : null);
      });
    });
  }

  // Capture each field's prior value so a fill can be undone (a high-stakes write
  // into someone else's form). Native controls restore exactly; comboboxes best-effort.
  function snapshot(items) {
    return items.map(p => {
      const el = p.el, f = p.field, rec = { el, kind: f.kind };
      try {
        if (f.kind === 'text' || f.kind === 'textarea' || f.kind === 'select') rec.value = el.value;
        else if (f.kind === 'checkbox') rec.checked = el.checked;
        else if (f.kind === 'checkboxGroup') { rec.optionEls = f.optionEls || []; rec.states = rec.optionEls.map(c => c.checked); }
        else if (f.kind === 'radioGroup') { rec.optionEls = f.optionEls || []; rec.prevChecked = rec.optionEls.find(isChosen) || null; }
        else if (f.kind === 'customDropdown') { rec.input = el.tagName === 'INPUT' ? el : (el.querySelector && el.querySelector('input')); rec.value = rec.input ? rec.input.value : ''; }
      } catch (e) { /* ignore */ }
      return rec;
    });
  }
  function undo(snap) {
    const sx = window.scrollX, sy = window.scrollY;  // pin viewport (clicks scroll off-screen controls into view)
    (snap || []).forEach(rec => {
      try {
        if (rec.kind === 'text' || rec.kind === 'textarea' || rec.kind === 'select') setNativeValue(rec.el, rec.value || '');
        else if (rec.kind === 'checkbox') { if (rec.el.checked !== rec.checked) rec.el.click(); }
        else if (rec.kind === 'checkboxGroup') { (rec.optionEls || []).forEach((c, i) => { if (c.checked !== rec.states[i]) toggleCheckbox(c, rec.states[i]); }); }
        else if (rec.kind === 'radioGroup') {
          if (rec.prevChecked) rec.prevChecked.click();
          else { const on = (rec.optionEls || []).find(b => b.tagName === 'BUTTON' && isChosen(b)); if (on) on.click(); }  // Ashby: a second press clears it
        }
        else if (rec.kind === 'customDropdown' && rec.input) setNativeValue(rec.input, rec.value || '');
      } catch (e) { /* ignore */ }
    });
    if (window.scrollX !== sx || window.scrollY !== sy) window.scrollTo(sx, sy);
  }

  function fillablePlan(config) {
    return buildPlan(discoverFields(), config).filter(p => p.action === 'fill' || p.action === 'combobox' || p.action === 'flag');
  }
  // Past jobs count as one step each when the page has a work-history form.
  function _workJobs(config) {
    const wh = window.__autofillWorkHistory;
    const jobs = (config && config.work_history) || [];
    return (wh && jobs.length && wh.hasWorkHistoryForm()) ? jobs : [];
  }
  // Degrees from the résumé, one Education entry each, when the page has that list.
  function _eduEntries(config) {
    const wh = window.__autofillWorkHistory;
    const list = (config && config.education_history) || [];
    return (wh && list.length && wh.hasEducationForm()) ? list : [];
  }
  // The rules fill one answer per field; inside an Education list that would put the
  // first degree into every entry, so those fields are left to the list pass.
  function _ruleItems(plan, config) {
    const wh = window.__autofillWorkHistory;
    if (!wh || !_eduEntries(config).length) return plan;
    return plan.filter(p => !(p.el && p.el.closest && p.el.closest('[aria-labelledby="Education-section"]')));
  }
  // Portfolio / GitHub links for a "Websites" list (Workday), not yet on the page.
  function _webLinks(config) {
    const wh = window.__autofillWorkHistory;
    const a = (config && config.answers) || {};
    if (!wh || !wh.hasWebsitesForm()) return [];
    const onPage = Array.from(document.querySelectorAll('input')).map(i => (i.value || '').toLowerCase());
    const bare = u => u.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
    return [a.portfolio, a.github].filter(u => typeof u === 'string' && u.trim()
      && !onPage.some(v => v && bare(v) === bare(u)));
  }
  // The résumé file set in JobNavigator, fetched once per page (null when none).
  let _resumeFile = null;
  function _resumeBox() {
    const ra = window.__resumeAttach;
    if (!ra || !_resumeFile) return null;
    const box = ra.findResumeInput();
    return box && !ra.alreadyAttached(box, _resumeFile.name) ? box : null;
  }
  async function _attachResume(onStage) {
    if (!_resumeBox()) return 'none';
    if (onStage) onStage('attaching');
    try { return await window.__resumeAttach.attachResume(_resumeFile); } catch (e) { return 'error'; }
  }
  function _fieldCount() {
    if (!_cfgCache) return 0;
    return (_resumeBox() ? 1 : 0) + (_skillsToAdd() ? 1 : 0) + _ruleItems(fillablePlan(_cfgCache), _cfgCache).filter(p => p.action === 'fill' || p.action === 'combobox').length
      + _workJobs(_cfgCache).length + _eduEntries(_cfgCache).length + _webLinks(_cfgCache).length;
  }

  // The popup's switches for the questions the Persona doesn't cover.
  function smartSettings() {
    return new Promise(resolve => {
      try {
        chrome.storage.sync.get([TICK_AGREEMENTS_KEY, ASK_CLAUDE_KEY], (s) => resolve({
          tickAgreements: !!(s && s[TICK_AGREEMENTS_KEY]),
          askClaude: !(s && s[ASK_CLAUDE_KEY] === false),   // on unless turned off
        }));
      } catch (e) { resolve({ tickAgreements: false, askClaude: true }); }
    });
  }

  // Fill one plan item (text/option/checkbox, or a dropdown through the combobox
  // driver); returns whether it took.
  async function execItem(item) {
    if (item.action === 'combobox') {
      try { const combo = window.__autofillCombobox; return combo ? (await combo.fillCombobox(item.el, item.pick, item.searchText)) === 'filled' : false; } catch (e) { return false; }
    }
    return applyPlan([item]).filled.length > 0;
  }

  // Workday's Skills box, when it is still empty: Claude turns the résumé's skills
  // into standard names for this role (or the backend falls back to the résumé's
  // own list), then each is searched and added.
  function _skillsToAdd() {
    const sk = window.__autofillSkills;
    return !!(sk && sk.hasSkillsForm() && !sk.chosenSkills().length);
  }
  async function _fillSkills(smart, settings, result, onProgress, onStage, keepScroll) {
    if (!_skillsToAdd() || !smart || !smart.post) return;
    if (onStage) onStage(settings.askClaude ? 'asking' : 'skills');
    const resp = await smart.post('/api/autofill/skills', settings.askClaude ? smart.pageJob() : { no_claude: true });
    const skills = (resp && resp.data && resp.data.skills) || [];
    if (resp && resp.error) result.claudeError = result.claudeError || resp.error;
    if (!skills.length) return;
    const start = result.filled.length;
    result.total += skills.length;
    if (onStage) onStage('skills', { done: 0, total: skills.length });
    const r = await window.__autofillSkills.fillSkills(skills, (n) => {
      keepScroll();
      if (onStage) onStage('skills', { done: n, total: skills.length });
    });
    keepScroll();
    // Skills already in the box were skipped: they aren't counted as missed.
    result.total -= skills.length - r.tried;
    r.added.forEach(name => result.filled.push({ key: 'skill', name }));
    if (onProgress) onProgress(start + r.filled, result.total);
  }

  async function runFill(onProgress, onStage) {
    const config = await ensureConfig();
    if (!config) return { filled: [], flagged: [], total: 0, byClaude: 0, error: 'no config' };
    const smart = window.__autofillSmart;
    const settings = await smartSettings();
    if (_learner) _learner.pause();   // the extension's own answers aren't the user's
    // The résumé goes in first: some sites read it and fill fields with their own
    // guesses, and the Persona's answers below should be the ones that stay.
    const resumeStatus = await _attachResume(onStage);
    const fields = discoverFields();
    const plan = _ruleItems(buildPlan(fields, config).filter(p => p.action === 'fill' || p.action === 'combobox' || p.action === 'flag'), config);
    // Questions the Persona doesn't cover: answers saved from earlier forms, and
    // agreement ticks when turned on; what is still blank goes to Claude last.
    const rest = smart ? smart.planRest(fields, plan, config, settings) : { items: [], forClaude: [] };
    // A question the rules matched but had no answer for (flagged) and a saved
    // answer fills is answered, not flagged.
    const answeredLater = new Set(rest.items.map(i => i.el));
    const steps = plan.filter(p => !(p.action === 'flag' && answeredLater.has(p.el))).concat(rest.items);
    const fillable = steps.filter(p => p.action === 'fill' || p.action === 'combobox');
    _undoSnapshot = snapshot(fillable);
    _undoWork = null;
    const jobs = _workJobs(config);
    const links = _webLinks(config);
    const edus = _eduEntries(config);
    const result = { filled: [], flagged: [], total: fillable.length + jobs.length + edus.length + links.length, byClaude: 0, resume: resumeStatus };
    let done = 0;
    // Filling focuses/clicks controls that may be off-screen, and the browser
    // scrolls each into view — so the page visibly jumps around as it fills. Pin
    // the viewport: capture the scroll position up front and restore it after
    // every action (the scroll happens synchronously on click/focus, so restoring
    // right after cancels the jump). The user stays where they were.
    const sx = window.scrollX, sy = window.scrollY;
    const keepScroll = () => { if (window.scrollX !== sx || window.scrollY !== sy) window.scrollTo(sx, sy); };
    for (const item of steps) {
      if (item.action === 'flag') { result.flagged.push(item); continue; }
      if (await execItem(item)) { result.filled.push(item); tintField(item.el); } else result.flagged.push(item);
      keepScroll();
      done++; if (onProgress) onProgress(done, result.total);
      await new Promise(res => setTimeout(res, 90));
      keepScroll();
    }
    if (jobs.length) {
      const base = done;
      const wr = await window.__autofillWorkHistory.fillWorkHistory(jobs, (n) => {
        keepScroll(); if (onProgress) onProgress(base + n, result.total);
      });
      keepScroll();
      _undoWork = wr.undo;
      // A job counts as filled when its entry on the page has a title — whether
      // this run wrote it or it was already there.
      const withTitle = window.__autofillWorkHistory.workdayBlocks()
        .filter(p => ((document.getElementById(p + '--jobTitle') || {}).value || '').trim()).length;
      for (let i = 0; i < Math.min(withTitle, jobs.length); i++) result.filled.push({ key: 'work_history' });
      wr.undo.forEach(r => { if (!r.toggled) tintField(r.el); });
    }
    if (edus.length) {
      const base = done + jobs.length;
      const er = await window.__autofillWorkHistory.fillEducation(edus, (n) => {
        keepScroll(); if (onProgress) onProgress(base + n, result.total);
      });
      keepScroll();
      _undoWork = (_undoWork || []).concat(er.undo);
      for (let i = 0; i < er.filled; i++) result.filled.push({ key: 'education' });
      er.undo.forEach(r => tintField(r.el));
    }
    if (links.length) {
      const changes = await window.__autofillWorkHistory.fillWebsites(links);
      keepScroll();
      _undoWork = (_undoWork || []).concat(changes);
      changes.forEach(r => { result.filled.push({ key: 'website' }); tintField(r.el); });
    }
    await _fillSkills(smart, settings, result, onProgress, onStage, keepScroll);
    const forClaude = rest.forClaude.filter(c => document.contains(c.f.el));
    if (smart && settings.askClaude && forClaude.length) {
      if (onStage) onStage('asking');
      const asked = await smart.askClaude(forClaude);
      keepScroll();
      if (asked.error) result.claudeError = asked.error;
      if (asked.items.length) {
        _undoSnapshot = _undoSnapshot.concat(snapshot(asked.items));
        result.total += asked.items.length;
        for (const item of asked.items) {
          if (await execItem(item)) { result.filled.push(item); result.byClaude++; smart.markForReview(item.field); }
          else result.flagged.push(item);
          keepScroll();
          await new Promise(res => setTimeout(res, 90));
          keepScroll();
        }
      }
    }
    if (_learner) _learner.rebase();
    return result;
  }

  const PILL_CSS = `
    .row { display:flex; align-items:center; gap:8px; }
    .undo { display:none; align-items:center; font:600 12.5px "Helvetica Neue",Helvetica,Arial,sans-serif; color:#57534C; background:#fff; border:1px solid #E4E1DB; border-radius:999px; padding:8px 13px; cursor:pointer; box-shadow:0 2px 8px rgba(26,25,23,0.10); }
    .pill { display:flex; align-items:center; gap:8px; font:600 13.5px "Helvetica Neue",Helvetica,Arial,sans-serif; color:#fff; border:none; border-radius:999px; padding:10px 16px 10px 11px; cursor:pointer; background:oklch(0.52 0.15 282); box-shadow:0 2px 6px rgba(26,25,23,0.12),0 8px 22px rgba(37,64,143,0.22); }
    .pill:hover { background:oklch(0.46 0.15 282); }
    .pill.filling { background:oklch(0.62 0.09 282); cursor:default; }
    .pill.done { background:oklch(0.52 0.13 150); }
    .mark { width:22px; height:22px; border-radius:999px; box-shadow:0 0 0 1.5px rgba(255,255,255,0.28); display:block; }
    .spin { width:14px; height:14px; border-radius:999px; border:2px solid rgba(255,255,255,.4); border-top-color:#fff; animation:afspin .7s linear infinite; display:none; }
    @keyframes afspin { to { transform:rotate(360deg); } }
    .ck { width:11px; height:7px; border-left:2px solid #fff; border-bottom:2px solid #fff; transform:rotate(-45deg); margin:0 3px -2px; display:none; }
    .count { font-family:'SF Mono',ui-monospace,Menlo,monospace; font-size:10.5px; color:rgba(255,255,255,0.6); }
    .pill.filling .count { color:rgba(255,255,255,0.75); }
    .pill.filling .mark, .pill.done .mark { display:none; }
    .pill.filling .spin { display:block; }
    .pill.done .ck { display:inline-block; }
  `;

  function mountButton(initialDone) {
    if (!_host) {
      _host = document.createElement('div');
      // An embedded form (Greenhouse inside a company careers page) usually sits
      // in a frame stretched to the form's full height, so "bottom of the frame"
      // is thousands of pixels down. Pin the button to the frame's top instead,
      // where it shows as soon as the form scrolls into view.
      const inSubframe = window !== window.top;
      _host.style.cssText = 'position:fixed;' + (inSubframe ? 'top' : 'bottom') + ':16px;right:16px;z-index:2147483647;';
      const shadow = _host.attachShadow({ mode: 'open' });
      const style = document.createElement('style'); style.textContent = PILL_CSS;
      const row = document.createElement('div'); row.className = 'row';
      row.innerHTML =
        '<button class="undo" id="af-undo">Undo</button>' +
        '<button class="pill idle" id="af-pill">' +
        '<img class="mark" src="' + NAV_ICON + '" alt="">' +
        '<span class="spin"></span><span class="ck"></span>' +
        '<span class="label" id="af-label">Fill form</span>' +
        '<span class="count" id="af-count"></span></button>';
      shadow.append(style, row);
      _els = { pill: shadow.getElementById('af-pill'), label: shadow.getElementById('af-label'), count: shadow.getElementById('af-count'), undo: shadow.getElementById('af-undo') };
      _els.pill.addEventListener('click', onFillClick);
      _els.undo.addEventListener('click', onUndoClick);
      document.documentElement.appendChild(_host);
      _markPage();
      _setState('idle');
    }
    if (initialDone) _setState('done', initialDone);
  }

  function _setState(s, data) {
    if (!_els) return;
    _state = s;
    _els.pill.className = 'pill ' + s;
    _els.undo.style.display = 'none';
    if (s === 'idle') { _els.label.textContent = 'Fill form'; _els.count.textContent = String(_fieldCount()); _els.pill.disabled = false; }
    else if (s === 'filling') { _els.label.textContent = 'Filling…'; _els.count.textContent = data ? (data.done + '/' + data.total) : ''; _els.pill.disabled = true; }
    else if (s === 'skills') { _els.pill.className = 'pill filling'; _els.label.textContent = 'Adding skills…'; _els.count.textContent = data ? (data.done + '/' + data.total) : ''; _els.pill.disabled = true; }
    else if (s === 'attaching') { _els.pill.className = 'pill filling'; _els.label.textContent = 'Attaching résumé…'; _els.count.textContent = ''; _els.pill.disabled = true; }
    else if (s === 'asking') { _els.pill.className = 'pill filling'; _els.label.textContent = 'Asking Claude…'; _els.count.textContent = ''; _els.pill.disabled = true; }
    else if (s === 'done') {
      const f = data.filled, t = data.total;
      let label = (f < t) ? (f + ' of ' + t + ' fields filled') : (f + ' fields filled');
      if (data.resume === 'attached') label += ' · résumé attached';
      else if (data.resume === 'error') label += ' · résumé not attached';
      if (data.byClaude) label += ' · ' + data.byClaude + ' by Claude, check the yellow ones';
      else if (data.claudeError === 'extension reloaded') label += ' · extension was reloaded, refresh this page';
      else if (data.claudeError) label += ' · Claude unavailable';
      _els.label.textContent = label;
      _els.pill.title = data.claudeError ? ('Claude step: ' + data.claudeError) : '';
      _els.count.textContent = ''; _els.pill.disabled = false; _els.undo.style.display = 'flex';
    }
  }

  async function onFillClick() {
    if (_els && _els.pill.disabled) return;
    _setState('filling', { done: 0, total: _fieldCount() });
    const r = await runFill((done, total) => _setState('filling', { done, total }), (stage, data) => _setState(stage, data));
    _markPage();   // filling can redraw controls; compare later steps with the page as filled
    _setState('done', _doneData(r));
  }
  function onUndoClick() {
    if (_undoWork && window.__autofillWorkHistory) window.__autofillWorkHistory.undoWorkHistory(_undoWork);
    _undoWork = null;
    undo(_undoSnapshot); _setState('idle');
  }

  async function autoFill() {
    const r = await runFill();
    mountButton(_doneData(r));
    _markPage();
  }
  function _doneData(r) {
    return { filled: r.filled.length, total: r.total, byClaude: r.byClaude || 0, claudeError: r.claudeError, resume: r.resume };
  }

  // An answer the user gave was saved: use it for the rest of this page too, and say so.
  function onLearned(question, answer) {
    if (_cfgCache) {
      const key = window.__answerMemory.normalizeQuestion(question);
      const kept = (_cfgCache.saved_answers || []).filter(a => window.__answerMemory.normalizeQuestion(a.question) !== key);
      _cfgCache = { ..._cfgCache, saved_answers: kept.concat([{ question, answer }]) };
    }
    if (!_els || _els.pill.disabled) return;
    const prev = _els.label.textContent;
    _els.label.textContent = 'Saved your answer for next time';
    setTimeout(() => { if (_els && !_els.pill.disabled && _els.label.textContent === 'Saved your answer for next time') _els.label.textContent = prev; }, 2500);
  }

  let _cfgCache; let _cfgDone = false;
  function ensureConfig() {
    if (_cfgDone) return Promise.resolve(_cfgCache);
    return getConfig().then(async (c) => {
      // The résumé file set in JobNavigator, fetched once per page when the config names one.
      const ra = window.__resumeAttach;
      _resumeFile = (ra && c && c.resume_file) ? await ra.loadFile(c.resume_file) : null;
      _cfgCache = c; _cfgDone = true; return c;
    });
  }

  // ── Multi-page applications ────────────────────────────────────────────────
  // Workday, Oracle and others show the next step of the application in the same
  // page. The fields the button was counting are then gone, so its "N fields
  // filled" no longer describes anything: reset it to Fill form for the new step.
  let _state = 'idle';
  let _pageEls = [], _pageHref = '';
  const BUSY_STATES = new Set(['filling', 'attaching', 'asking', 'skills']);
  const PAGE_GONE_SHARE = 0.5;    // this share of the step's fields gone = a new step
  const WATCH_DEBOUNCE_MS = 700;

  function _pageFields() {
    return discoverFields().map(f => f.el).concat(Array.from(document.querySelectorAll('input[type="file"]')));
  }
  function _markPage() { _pageEls = _pageFields(); _pageHref = location.href; }
  function _pageChanged() {
    if (location.href !== _pageHref) return true;
    if (!_pageEls.length) return _pageFields().length > 0;
    const gone = _pageEls.filter(el => !el.isConnected).length;
    return gone >= _pageEls.length * PAGE_GONE_SHARE;
  }
  // Show the button only while the step has something to fill, or a result to undo.
  function _showButton() {
    if (!_host) return;
    _host.style.display = (_state === 'idle' && _fieldCount() === 0) ? 'none' : '';
  }
  async function _onNewPage() {
    _markPage();
    _undoSnapshot = null; _undoWork = null;
    if (_trigger === 'auto' && _fieldCount() > 0) {
      _setState('filling', { done: 0, total: _fieldCount() });
      await autoFill();
    } else {
      _setState('idle');
    }
    _showButton();
  }
  // Runs after the page's DOM settles: mounts the button once there is a form,
  // then resets it for each new step and keeps the idle count current.
  async function _watchPage() {
    if (!_started) { await tryMount(); return; }
    if (BUSY_STATES.has(_state)) return;
    if (_pageChanged()) { await _onNewPage(); return; }
    if (_state === 'idle') _setState('idle');
    _showButton();
  }

  async function tryMount() {
    if (_started) return true;                      // already acting in this frame
    if (!looksLikeApplication()) return false;      // no fillable form in this frame yet
    const config = await ensureConfig();
    if (!config) return false;
    // Only act in a frame that has at least one fillable matched field — avoids
    // duplicate buttons across iframes / unrelated frames (all_frames:true).
    const hasFillable = buildPlan(discoverFields(), config).some(p => p.action === 'fill' || p.action === 'combobox')
      || _workJobs(config).length > 0 || _eduEntries(config).length > 0 || _webLinks(config).length > 0
      || !!_resumeBox() || _skillsToAdd();
    if (!hasFillable) return false;
    _started = true;
    if (window.__autofillSmart && !_learner) _learner = window.__autofillSmart.startLearning(() => _cfgCache, onLearned);
    // 'auto' fills on load then shows the button in its done/Undo state; 'click'
    // shows the idle button and fills on click. ('off' never reaches here.)
    if (_trigger === 'auto') autoFill(); else mountButton();
    return true;
  }

  let _watcher = null;
  function _startWatching() {
    if (_watcher) return;
    let t = null;
    const kick = () => { clearTimeout(t); t = setTimeout(() => { _watchPage(); }, WATCH_DEBOUNCE_MS); };
    // SPA forms (Workday, Oracle, Ashby) render after load and swap steps in place,
    // so watch for DOM changes and in-app navigation for as long as the switch is on.
    _watcher = { obs: new MutationObserver(kick), kick };
    try { _watcher.obs.observe(document.documentElement, { childList: true, subtree: true }); } catch (e) { /* ignore */ }
    window.addEventListener('popstate', kick);
    window.addEventListener('hashchange', kick);
  }
  function _stopWatching() {
    if (!_watcher) return;
    try { _watcher.obs.disconnect(); } catch (e) { /* ignore */ }
    window.removeEventListener('popstate', _watcher.kick);
    window.removeEventListener('hashchange', _watcher.kick);
    _watcher = null;
  }

  function initStructured() {
    chrome.storage.sync.get([STRUCTURED_TOGGLE_KEY, STRUCTURED_TRIGGER_KEY], (cfg) => {
      if (!cfg[STRUCTURED_TOGGLE_KEY]) return;     // feature off
      _trigger = cfg[STRUCTURED_TRIGGER_KEY] === 'auto' ? 'auto' : 'click';
      tryMount();
      _startWatching();
    });
  }

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', initStructured);
  else initStructured();

  // React to the popup toggling the mode (Off / On click / Auto) without needing
  // a page reload: mount the button when enabled, remove it when turned Off.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (!changes[STRUCTURED_TOGGLE_KEY] && !changes[STRUCTURED_TRIGGER_KEY]) return;
    chrome.storage.sync.get([STRUCTURED_TOGGLE_KEY, STRUCTURED_TRIGGER_KEY], (cfg) => {
      _trigger = cfg[STRUCTURED_TRIGGER_KEY] === 'auto' ? 'auto' : 'click';
      if (!cfg[STRUCTURED_TOGGLE_KEY]) { _stopWatching(); if (_host) { _host.remove(); _host = null; } _els = null; _started = false; return; }
      tryMount();
      _startWatching();
    });
  });
})();
