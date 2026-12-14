// extension/lib/work_history.js — fills a form's past-job entries from the résumé.
//
// The general filler matches one answer per field; work history is a list (one
// entry per job), so it gets its own pass. Today it knows Workday's "My
// Experience" page, where each job is a block of inputs whose ids share a prefix
// ("workExperience-10--jobTitle", "...--companyName", ...) and "Add Another" adds
// a block. It fills only empty fields, so a second run never overwrites what the
// user typed, and it records what it changed so Undo can put it back.
(function () {
  'use strict';

  const WAIT_MS = 2500;
  const POLL_MS = 50;

  const sleep = ms => new Promise(res => setTimeout(res, ms));

  async function waitFor(holds) {
    for (let waited = 0; waited < WAIT_MS; waited += POLL_MS) {
      if (holds()) return true;
      await sleep(POLL_MS);
    }
    return holds();
  }

  function setValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, 'value');
    try { el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    if (desc && desc.set) desc.set.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
    try { el.blur(); } catch (e) { /* ignore */ }
  }

  // --- Workday ---------------------------------------------------------------

  // Each job block's id prefix, in page order ("workExperience-10").
  function workdayBlocks() {
    return Array.from(document.querySelectorAll('input[id^="workExperience-"][id$="--jobTitle"]'))
      .map(el => el.id.slice(0, -'--jobTitle'.length));
  }

  // The "Add Another" (or "Add", when the list is still empty) in a Workday section.
  function workdayAddButton(sectionId) {
    const section = document.querySelector('[aria-labelledby="' + sectionId + '"]');
    if (!section) return null;
    return Array.from(section.querySelectorAll('button'))
      .find(b => /^\s*add( another)?\s*$/i.test(b.textContent || '')) || null;
  }

  // Click a section's Add until listBlocks() has `count` entries (or it stops growing).
  async function ensureBlocks(sectionId, listBlocks, count) {
    let blocks = listBlocks();
    while (blocks.length < count) {
      const add = workdayAddButton(sectionId);
      if (!add) break;
      const before = blocks.length;
      add.click();
      if (!(await waitFor(() => listBlocks().length > before))) break;
      blocks = listBlocks();
    }
    return blocks;
  }

  // Website boxes ("webAddress-507--url") in the Websites section.
  function workdayWebsiteInputs() {
    return Array.from(document.querySelectorAll('input[id^="webAddress-"][id$="--url"]'));
  }

  function byId(prefix, suffix) {
    return document.getElementById(prefix + '--' + suffix);
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  // Fill one empty text field; returns an undo record, or null if left alone.
  function fillText(el, value) {
    if (!el || value == null || value === '' || (el.value || '').trim() !== '') return null;
    setValue(el, String(value));
    return { el, prev: '' };
  }

  // Workday's month and year boxes are one date widget that reads keystrokes, so a
  // value written into each box is shown but fails validation ("Invalid Date:
  // 02/"). The widget does accept a pasted "MM/YYYY", so paste the whole date.
  const DATE_SETTLE_MS = 300;
  async function fillDate(prefix, which, month, year) {
    const m = byId(prefix, which + '-dateSectionMonth-input');
    const y = byId(prefix, which + '-dateSectionYear-input');
    if (!m || !year || (m.value || '').trim() || (y && (y.value || '').trim())) return [];
    const textVal = month ? pad2(month) + '/' + year : String(year);
    try { m.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    const data = new DataTransfer();
    data.setData('text/plain', textVal);
    m.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await sleep(DATE_SETTLE_MS);
    try { if (document.activeElement) document.activeElement.blur(); } catch (e) { /* ignore */ }
    await sleep(DATE_SETTLE_MS);
    const changes = [{ el: m, prev: '' }];
    if (y) changes.push({ el: y, prev: '' });
    return changes;
  }

  async function fillWorkdayBlock(prefix, job) {
    const changes = [];
    changes.push(fillText(byId(prefix, 'jobTitle'), job.title));
    changes.push(fillText(byId(prefix, 'companyName'), job.company));
    changes.push(fillText(byId(prefix, 'location'), job.location));
    changes.push(...(await fillDate(prefix, 'startDate', job.start_month, job.start_year)));
    const current = byId(prefix, 'currentlyWorkHere');
    if (job.current && current && !current.checked) {
      current.click();
      changes.push({ el: current, toggled: true });
      await waitFor(() => !byId(prefix, 'endDate-dateSectionYear-input'));
    } else if (!job.current) {
      changes.push(...(await fillDate(prefix, 'endDate', job.end_month, job.end_year)));
    }
    changes.push(fillText(byId(prefix, 'roleDescription'), job.description));
    return changes.filter(Boolean);
  }

  async function fillWorkday(jobs, onStep) {
    const result = { filled: 0, total: 0, undo: [] };
    // One block per job: add the missing ones first.
    const blocks = await ensureBlocks('Work-Experience-section', workdayBlocks, jobs.length);
    for (let i = 0; i < jobs.length && i < blocks.length; i++) {
      const changes = await fillWorkdayBlock(blocks[i], jobs[i]);
      result.undo.push(...changes);
      result.filled += changes.length;
      if (onStep) onStep(i + 1, jobs.length);
      await sleep(90);
    }
    result.total = result.filled;
    return result;
  }

  // --- Workday education -------------------------------------------------------

  // Each degree block's id prefix, in page order ("education-9").
  // Each Education entry's id prefix ("education-11"). Its School box is a text field
  // on some Workday sites (--schoolName) and a search box on others (--school); the
  // Degree dropdown (--degree) is on both.
  const EDU_FIELD_IDS = /^(education-\d+)--(schoolName|school|degree)$/;
  function educationBlocks() {
    const out = [];
    document.querySelectorAll('[id^="education-"]').forEach(el => {
      const m = el.id.match(EDU_FIELD_IDS);
      if (m && !out.includes(m[1])) out.push(m[1]);
    });
    return out;
  }

  const combo = () => window.__autofillCombobox;
  const match = () => window.__autofillMatch;

  // The Degree dropdown ("Select One" until chosen): pick the option that is one of
  // the degree's spellings ("M.S.", "Master of Science", "Master's Degree").
  async function fillDegree(prefix, edu) {
    const btn = byId(prefix, 'degree');
    if (!btn || !edu.degree || !combo()) return null;
    if (!/select one/i.test(btn.getAttribute('aria-label') || btn.textContent || '')) return null;  // already chosen
    const syn = { [edu.degree]: [edu.degree].concat(edu.degree_aliases || []) };
    const pick = texts => {
      const o = match().matchOption(edu.degree, texts, syn);
      return o ? o.index : null;
    };
    let r = await combo().fillCombobox(btn, pick, null);
    // Right after "Add", Workday can open the new entry's list before it is filled in.
    if (r !== 'filled') { await sleep(600); r = await combo().fillCombobox(btn, pick, null); }
    return r === 'filled' ? { el: btn, combobox: true } : null;
  }

  // The option naming the field of study: the same words, else the one sharing
  // the most of them ("Computer Science" -> "Computer and Information Sciences").
  function pickField(field, texts) {
    const M = match();
    const o = M.matchOption(field, texts, { [field]: [field] });
    if (o) return o.index;
    const want = new Set(M.normalizeLabel(field).split(' ').filter(w => w.length > 2));
    let best = null, bestHits = 0;
    texts.forEach((t, i) => {
      const hits = M.normalizeLabel(t).split(' ').filter(w => want.has(w) || want.has(w.replace(/s$/, ''))).length;
      if (hits > bestHits) { best = i; bestHits = hits; }
    });
    return bestHits >= Math.min(2, want.size) ? best : null;
  }

  // The school among a search's results: the same name ignoring punctuation and
  // spacing ("Northern State University, Lakeside"), else the shortest result
  // holding every word of it. A different campus ("... Hillcrest") never counts.
  function pickSchool(school, texts) {
    const n = t => match().normalizeLabel(String(t || '').replace(/\([^)]*\)/g, ' '));
    const want = n(school);
    if (!want) return null;
    const raw = t => String(t || '').toLowerCase().replace(/\s+/g, ' ').trim();
    const list = texts.map((t, i) => ({ i, t: n(t), full: match().normalizeLabel(t), raw: raw(t) }));
    const exact = list.find(c => c.raw === raw(school))
      || list.find(c => c.full === match().normalizeLabel(school)) || list.find(c => c.t === want);
    if (exact) return exact.i;
    const words = want.split(' ').filter(w => w.length > 1);
    const holding = list.filter(c => words.every(w => (' ' + c.t + ' ').includes(' ' + w + ' ')))
      .sort((a, b) => a.t.length - b.t.length);
    return holding.length ? holding[0].i : null;
  }

  // The school: typed into a text field, or searched and picked in a search box.
  async function fillSchool(prefix, edu) {
    const text = byId(prefix, 'schoolName');
    if (text) return fillText(text, edu.school);
    const input = byId(prefix, 'school');
    if (!input || !edu.school || !combo()) return null;
    const box = input.closest('[data-automation-id^="formField"]');
    if (box && box.querySelector('[data-automation-id="selectedItem"]')) return null;  // already chosen
    const r = await combo().fillCombobox(input, texts => pickSchool(edu.school, texts), edu.school);
    return r === 'filled' ? { el: input, combobox: true } : null;
  }

  // Field of Study is a search box: type the field, then pick the closest result.
  async function fillFieldOfStudy(prefix, edu) {
    const input = byId(prefix, 'fieldOfStudy');
    if (!input || !edu.field_of_study || !combo()) return null;
    const box = input.closest('[data-automation-id^="formField"]');
    if (box && box.querySelector('[data-automation-id="selectedItem"]')) return null;  // already chosen
    const r = await combo().fillCombobox(input, texts => pickField(edu.field_of_study, texts), edu.field_of_study);
    return r === 'filled' ? { el: input, combobox: true } : null;
  }

  async function fillYear(prefix, which, year) {
    const y = byId(prefix, which + '-dateSectionYear-input');
    if (!y || !year || (y.value || '').trim()) return null;
    try { y.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    const data = new DataTransfer();
    data.setData('text/plain', String(year));
    y.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    await sleep(DATE_SETTLE_MS);
    try { if (document.activeElement) document.activeElement.blur(); } catch (e) { /* ignore */ }
    await sleep(DATE_SETTLE_MS);
    return { el: y, prev: '' };
  }

  async function fillEducationBlock(prefix, edu) {
    const changes = [await fillSchool(prefix, edu)];
    changes.push(await fillDegree(prefix, edu));
    changes.push(await fillFieldOfStudy(prefix, edu));
    changes.push(await fillYear(prefix, 'firstYearAttended', edu.start_year));
    changes.push(await fillYear(prefix, 'lastYearAttended', edu.end_year));
    changes.push(fillText(byId(prefix, 'gradeAverage'), edu.gpa));
    return changes.filter(Boolean);
  }

  // One Education entry per degree, added with "Add" when the list is empty.
  async function fillEducation(entries, onStep) {
    if (!Array.isArray(entries) || !entries.length || !hasEducationForm()) return { filled: 0, undo: [] };
    const blocks = await ensureBlocks('Education-section', educationBlocks, entries.length);
    const result = { filled: 0, undo: [] };
    for (let i = 0; i < entries.length && i < blocks.length; i++) {
      const changes = await fillEducationBlock(blocks[i], entries[i]);
      result.undo.push(...changes.filter(c => !c.combobox));
      if (changes.length) result.filled++;
      if (onStep) onStep(i + 1, entries.length);
      await sleep(90);
    }
    return result;
  }

  function hasEducationForm() {
    return !!document.querySelector('[aria-labelledby="Education-section"]');
  }

  // Portfolio / GitHub into the Websites list. A link already on the page (in any
  // box, e.g. the LinkedIn field) is not added twice; empty boxes are reused.
  function _sameUrl(a, b) {
    const n = u => (u || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/+$/, '');
    return n(a) !== '' && n(a) === n(b);
  }
  async function fillWorkdayWebsites(urls) {
    const onPage = Array.from(document.querySelectorAll('input')).map(i => i.value);
    const todo = (urls || []).filter(u => u && !onPage.some(v => _sameUrl(v, u)));
    if (!todo.length || !document.querySelector('[aria-labelledby="Websites-section"]')) return [];
    const filledCount = workdayWebsiteInputs().filter(i => (i.value || '').trim()).length;
    const inputs = await ensureBlocks('Websites-section', workdayWebsiteInputs, filledCount + todo.length);
    const empty = inputs.filter(i => !(i.value || '').trim());
    const changes = [];
    todo.forEach((u, i) => { if (empty[i]) changes.push(fillText(empty[i], u)); });
    return changes.filter(Boolean);
  }

  // --- public ----------------------------------------------------------------

  // Job entries on the page, or Workday's empty Work Experience list with its "Add".
  function hasWorkHistoryForm() {
    return workdayBlocks().length > 0 || !!document.querySelector('[aria-labelledby="Work-Experience-section"]');
  }

  // A field inside one of Workday's list sections (a past job, a degree, a website):
  // the list passes here fill those, entry by entry, not the one-answer-per-field filler.
  const LIST_SECTIONS = ['Work-Experience-section', 'Education-section', 'Websites-section'];
  function inListSection(el) {
    return LIST_SECTIONS.some(id => el && el.closest && el.closest('[aria-labelledby="' + id + '"]'));
  }

  function hasWebsitesForm() {
    return !!document.querySelector('[aria-labelledby="Websites-section"]');
  }

  // Returns { filled, total, undo } — undo is passed back to undoWorkHistory().
  async function fillWorkHistory(jobs, onStep) {
    if (!Array.isArray(jobs) || !jobs.length || !hasWorkHistoryForm()) return { filled: 0, total: 0, undo: [] };
    return fillWorkday(jobs, onStep);
  }

  // Returns the undo records of the website boxes it filled.
  async function fillWebsites(urls) {
    return hasWebsitesForm() ? fillWorkdayWebsites(urls) : [];
  }

  function undoWorkHistory(records) {
    (records || []).slice().reverse().forEach(r => {
      try {
        if (r.combobox) return;   // a dropdown pick: left for the user to change
        if (r.toggled) { if (r.el.isConnected) r.el.click(); }
        else if (r.el.isConnected) setValue(r.el, r.prev);
      } catch (e) { /* ignore */ }
    });
  }

  window.__autofillWorkHistory = {
    hasWorkHistoryForm, hasWebsitesForm, hasEducationForm, fillWorkHistory, fillWebsites, fillEducation,
    undoWorkHistory, workdayBlocks, educationBlocks, inListSection, pickSchool,
  };
})();
