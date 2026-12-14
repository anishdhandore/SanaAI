// extension/lib/ats_combobox.js — custom (non-native) combobox driver.
//
// Ported near-verbatim from freehire (https://github.com/strelov1/freehire),
// files extension/lib/combobox.ts + extension/lib/form.ts, which are MIT-licensed:
//
//   MIT License. Copyright (c) strelov1 / freehire contributors.
//   Permission is hereby granted, free of charge, to any person obtaining a copy
//   of this software and associated documentation files (the "Software"), to deal
//   in the Software without restriction... The above copyright notice and this
//   permission notice shall be included in all copies or substantial portions of
//   the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
//
// Adapted to vanilla JS for an MV3 content script: TypeScript types removed,
// cross-file imports inlined, and option-picking delegated to a caller-supplied
// matcher (window.__autofillMatch) so our synonym dictionaries choose the option
// instead of freehire's exact-text equality.
(function () {
  'use strict';

  // The ways a widget declares itself a combobox (freehire form.ts COMBO_WIDGET).
  const COMBO_WIDGET = '[role="combobox"], [aria-autocomplete], [aria-haspopup="listbox"]';
  // react-select's rendered value / placeholder, by emotion class name.
  const VALUE_NODE = '[class*="singleValue"], [class*="single-value"], [class*="multiValue"], [class*="multi-value"]';
  const PLACEHOLDER_NODE = '[class*="placeholder"]';

  const SETTLE_MS = 1000;
  const POLL_MS = 25;

  function text(el) {
    return (el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function _norm(s) {
    // Reuse the shared normalizer when present; fall back to a local copy.
    if (window.__autofillMatch && window.__autofillMatch.normalizeLabel) return window.__autofillMatch.normalizeLabel(s);
    return (s || '').toLowerCase().replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  }

  // A native <select> is never a combobox; custom widgets match the ARIA set.
  function isComboWidget(el) {
    if (el instanceof window.HTMLSelectElement) return false;
    return !!(el.matches && el.matches(COMBO_WIDGET));
  }

  // The pointer sequence a real click produces, dispatched on the element itself
  // (freehire press()) — react-select and friends open on mousedown, and events
  // bubble to the ancestor handler.
  function press(el) {
    if (typeof PointerEvent === 'function') {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, composed: true }));
    }
    for (const type of ['mousedown', 'mouseup', 'click']) {
      el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, button: 0 }));
    }
  }

  // Wait for a condition the widget's framework may only satisfy on a later tick.
  const SLOW_LIST_MS = 3000;
  function settle(holds, limitMs = SETTLE_MS) {
    return new Promise(resolve => {
      let waited = 0;
      const tick = () => {
        if (holds()) return resolve(true);
        waited += POLL_MS;
        if (waited >= limitMs) return resolve(holds());
        setTimeout(tick, POLL_MS);
      };
      tick();
    });
  }

  function isOnScreen(el) {
    if (el.closest('[hidden]')) return false;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility()) return false;
    const view = el.ownerDocument.defaultView;
    if (!view) return true;
    for (let node = el; node; node = node.parentElement) {
      const style = view.getComputedStyle(node);
      if (style.visibility === 'hidden' || style.visibility === 'collapse') return false;
      if (style.opacity === '0') return false;
    }
    return true;
  }

  function expandedState(widget) {
    if (widget.hasAttribute('aria-expanded')) return widget.getAttribute('aria-expanded');
    const owner = widget.closest(
      '[role="combobox"][aria-expanded], [aria-haspopup="listbox"][aria-expanded], [aria-autocomplete][aria-expanded]'
    );
    return owner ? owner.getAttribute('aria-expanded') : null;
  }

  // The listbox a widget declares as its own (resolved by id off aria-controls/
  // aria-owns), so a listbox portalled to document.body is still found.
  function comboListbox(el) {
    const ids = (el.getAttribute('aria-controls') || el.getAttribute('aria-owns') || '').split(/\s+/).filter(Boolean);
    const named = ids.map(id => el.ownerDocument.getElementById(id)).filter(Boolean);
    const listbox = named.find(n => n.getAttribute('role') === 'listbox' || n.querySelector('[role="option"]'));
    return listbox || named[0] || null;
  }

  function comboOptionNodes(el) {
    const listbox = comboListbox(el);
    if (!listbox) return [];
    // [role=option] covers react-select/ARIA; Workday renders options as
    // div[data-automation-id="promptOption"]; Oracle JET (oj-select-single, used
    // by Oracle HCM/ORC) renders .oj-listbox-result — all body-portaled.
    return Array.from(listbox.querySelectorAll(
      '[role="option"], [data-automation-id="promptOption"], .oj-listbox-result, .oj-listbox-option'
    )).filter(isOnScreen);
  }

  // React keeps a widget's real handlers on a __reactProps* key. Workday commits a
  // dropdown selection through onClick, not a bare DOM click — so we fire it as a
  // fallback when press() alone didn't take.
  function _reactProps(el) {
    for (const k in el) { if (k.indexOf('__reactProps') === 0) return el[k]; }
    return null;
  }

  function isOpen(widget) {
    const expanded = expandedState(widget);
    if (expanded !== null) return expanded === 'true';
    const listbox = comboListbox(widget);
    return listbox !== null && isOnScreen(listbox);
  }

  // The values the widget displays (freehire displayedValues) — stops the walk at
  // a second combobox so a neighbour's value can never be reported as ours.
  function displayedValues(widget) {
    for (let el = widget.parentElement; el; el = el.parentElement) {
      if (el.querySelectorAll(COMBO_WIDGET).length > 1) return [];
      const shown = Array.from(el.querySelectorAll(VALUE_NODE));
      if (shown.length) return shown.map(text).filter(Boolean);
      if (el.querySelector(PLACEHOLDER_NODE)) return [];
    }
    return [];
  }

  // Type text into a widget's search input so a searchable combobox filters its
  // options (city/country/location typeaheads render options only after input).
  function _typeInto(input, textVal) {
    const desc = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(input, textVal); else input.value = textVal;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: (textVal.slice(-1) || 'a') }));
  }

  function _searchInput(widget) {
    if (widget.tagName === 'INPUT') return widget;
    return (widget.querySelector && widget.querySelector('input')) || null;
  }

  function _pressEnter(input) {
    const e = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
    input.dispatchEvent(new KeyboardEvent('keydown', e));
    input.dispatchEvent(new KeyboardEvent('keyup', e));
  }

  // The chips a multi-select shows for what is already chosen (Workday "selectedItem").
  function _selectedItems(widget) {
    const field = widget.closest && widget.closest('[data-automation-id^="formField"]');
    return field ? Array.from(field.querySelectorAll('[data-automation-id="selectedItem"]')) : [];
  }

  // Fallback option finder for typeaheads whose listbox isn't linked by
  // aria-controls (e.g. Rippling's Location). Safe because the caller's picker
  // only selects an option whose text matches the typed answer.
  // Options shown anywhere on the page, for a widget that doesn't say which list is
  // its own (Workday's Country button). Not another field's: Workday marks a picked
  // chip ("United States of America (+1)" in Country Phone Code) as an option too.
  function _looseOptions(widget) {
    const own = widget && widget.closest && widget.closest('[data-automation-id^="formField"]');
    return Array.from(document.querySelectorAll(
      '[role="option"], [data-automation-id="promptOption"], .oj-listbox-result, .oj-listbox-option'
    )).filter(o => {
      if (!isOnScreen(o) || o.closest('[data-automation-id="selectedItem"]')) return false;
      const field = o.closest('[data-automation-id^="formField"]');
      return !field || field === own;
    });
  }

  // High-level: open the widget, (optionally type `searchText` to filter a
  // searchable list), read its options, let `pick(optionTexts)` choose an index,
  // click it, and confirm it committed.
  // Returns 'filled' | 'no-option' | 'did-not-open' | 'did-not-commit'.
  async function fillCombobox(widget, pick, searchText) {
    const input = _searchInput(widget);
    if (input && input.focus) { try { input.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    // Wait for the options themselves, not just the open state: Workday marks the
    // button expanded a moment before it renders the list, and a list loaded from
    // the server can take a couple of seconds.
    const hasOptions = () => comboOptionNodes(widget).length > 0 || _looseOptions(widget).length > 0;
    if (!isOpen(widget)) press(widget);
    if (!input || !searchText) await settle(hasOptions, SLOW_LIST_MS);
    if (searchText && input) {
      const before = _selectedItems(widget).length;
      _typeInto(input, searchText);
      // Workday's Field of Study opens on a menu of lists ("Partial List", "All")
      // before any search: options that share no word with the search are not results.
      const words = _norm(searchText).split(' ').filter(w => w.length > 2);
      const optionTexts = () => comboOptionNodes(widget).concat(_looseOptions(widget)).map(n => _norm(text(n)));
      const hasResults = () => optionTexts().some(t => !words.length || words.some(w => (' ' + t + ' ').includes(' ' + w + ' ')));
      // Workday's multi-select boxes never list results before Enter: don't wait for them.
      const listed = _isMultiSearch(widget) ? false : await settle(hasResults);
      // Workday's search boxes (Field of Study, Skills) only search on Enter, and
      // pick the result themselves when the search finds exactly one.
      if (!listed) {
        _pressEnter(input);
        // Workday's search answers from the server, often after more than a second.
        await settle(() => _selectedItems(widget).length > before || hasResults(), SLOW_LIST_MS);
      }
      if (_selectedItems(widget).length > before) {
        await _closeSearch(widget, input);
        return 'filled';
      }
      if (_isMultiSearch(widget)) return _pickSearchResult(widget, input, pick, before);
    }
    const found = await _findOption(widget, pick);
    if (!found) {
      const wasOpen = isOpen(widget);
      // Never leave a list we gave up on covering the next dropdown.
      if (wasOpen) await close(widget);
      return wasOpen ? 'no-option' : 'did-not-open';
    }
    const { nodes, idx } = found;
    const picked = text(nodes[idx]);
    // An option scrolled out of the list's window ignores a synthetic click on
    // Workday (State's "California"), so bring it into view first.
    try { nodes[idx].scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
    press(nodes[idx]);
    const committed = () => displayedValues(widget).length > 0 || _showsPick(widget, picked);
    // Workday-style widgets commit through React's onClick; fire it if the press
    // didn't close the listbox on its own. Harmless (idempotent) for react-select.
    await settle(() => !isOpen(widget) || committed());
    if (isOpen(widget) && !committed()) {
      try { const rp = _reactProps(nodes[idx]); if (rp && rp.onClick) rp.onClick({ preventDefault() {}, stopPropagation() {} }); } catch (e) { /* ignore */ }
      await settle(() => !isOpen(widget) || committed());
    }
    const ok = !isOpen(widget) || committed();
    // Never leave a list open: it covers the next dropdown, which then can't open
    // (Workday keeps a list open when the pick was already selected, e.g. Country).
    if (isOpen(widget)) await close(widget);
    return ok ? 'filled' : 'did-not-commit';
  }

  // Workday's multi-select search boxes (Field of Study, Skills): the results list is
  // put at the end of the page with no link to the box, the box has no open state,
  // and a pick shows as a chip ("selectedItem") in the field.
  function _isMultiSearch(widget) {
    return !!(widget.closest && widget.closest('[data-uxi-widget-type="multiselect"]'));
  }

  async function _closeSearch(widget, input) {
    const showing = () => _looseOptions(widget).length > 0;
    if (!showing()) return;
    const esc = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true };
    input.dispatchEvent(new KeyboardEvent('keydown', esc));
    await settle(() => !showing(), 400);
    if (showing()) { try { input.blur(); } catch (e) { /* ignore */ } press(document.body); await settle(() => !showing(), 400); }
  }

  async function _pickSearchResult(widget, input, pick, before) {
    const found = await _findOption(widget, pick);
    if (!found) { await _closeSearch(widget, input); return 'no-option'; }
    const { nodes, idx } = found;
    // The result row holds the part Workday listens to (its "promptOption"); a press
    // on the row itself is ignored.
    const target = (nodes[idx].querySelector && nodes[idx].querySelector('[data-automation-id="promptOption"]')) || nodes[idx];
    try { target.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
    press(target);
    const chosen = () => _selectedItems(widget).length > before;
    if (!(await settle(chosen))) {
      try { const rp = _reactProps(target); if (rp && rp.onClick) rp.onClick({ preventDefault() {}, stopPropagation() {} }); } catch (e) { /* ignore */ }
      await settle(chosen);
    }
    await _closeSearch(widget, input);
    return chosen() ? 'filled' : 'did-not-commit';
  }

  // Workday shows the chosen value as the button's own text ("California"), not
  // in react-select's value node — so a button now reading the pick has committed.
  function _showsPick(widget, picked) {
    if (!picked) return false;
    const own = _norm(widget.getAttribute('aria-label') || '') + ' ' + _norm(text(widget));
    return (' ' + own + ' ').includes(' ' + _norm(picked) + ' ');
  }

  // Long lists (Workday's State, Country) only render the options inside the list's
  // visible window, so "California" isn't in the DOM until the list scrolls. Read the
  // visible options; when none is the answer, scroll the list one page and look again.
  const MAX_LIST_PAGES = 40;
  async function _findOption(widget, pick) {
    let listbox = null;
    for (let page = 0; page < MAX_LIST_PAGES; page++) {
      let nodes = comboOptionNodes(widget);
      if (!nodes.length) nodes = _looseOptions(widget);
      if (!nodes.length) return null;
      const idx = pick(nodes.map(text));
      if (idx != null && idx >= 0 && nodes[idx]) return { nodes, idx };
      listbox = listbox || _scrollableAncestor(nodes[nodes.length - 1]);
      if (!listbox) return null;
      const before = listbox.scrollTop;
      listbox.scrollTop = before + Math.max(listbox.clientHeight - 20, 40);
      if (listbox.scrollTop === before) return null;            // reached the end
      await new Promise(res => setTimeout(res, 60));            // let it render the next rows
    }
    return null;
  }

  function _scrollableAncestor(el) {
    for (let n = el && el.parentElement; n && n !== document.body; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 4) {
        const oy = getComputedStyle(n).overflowY;
        if (oy === 'auto' || oy === 'scroll') return n;
      }
    }
    return null;
  }

  // Close an open widget the way a user would: Escape on the focused control, then
  // a second press on the widget if the list is still showing.
  async function close(widget) {
    const target = document.activeElement && document.activeElement !== document.body
      ? document.activeElement : widget;
    const esc = { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true };
    target.dispatchEvent(new KeyboardEvent('keydown', esc));
    target.dispatchEvent(new KeyboardEvent('keyup', esc));
    await settle(() => !isOpen(widget));
    if (isOpen(widget)) { press(widget); await settle(() => !isOpen(widget)); }
  }

  // Open a dropdown, read the choices it offers (the first page of a long list),
  // and close it again without picking anything. For asking about a question whose
  // options only exist while it is open.
  async function readOptions(widget) {
    const input = _searchInput(widget);
    if (input && input.focus) { try { input.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    const hasOptions = () => comboOptionNodes(widget).length > 0 || _looseOptions(widget).length > 0;
    if (!isOpen(widget)) press(widget);
    await settle(hasOptions, SLOW_LIST_MS);
    let nodes = comboOptionNodes(widget);
    if (!nodes.length) nodes = _looseOptions(widget);
    const texts = nodes.map(text).filter(Boolean);
    if (isOpen(widget)) await close(widget);
    if (input && input.blur) { try { input.blur(); } catch (e) { /* ignore */ } }
    return texts;
  }

  window.__autofillCombobox = {
    COMBO_WIDGET, isComboWidget, press, settle, isOpen, comboListbox,
    comboOptionNodes, displayedValues, fillCombobox, isOnScreen, readOptions,
  };
})();
