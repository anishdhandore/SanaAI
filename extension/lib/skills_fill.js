// Workday's Skills box ("Type to Add Skills"): a search over Workday's own skills list,
// one skill at a time. The skill names come from the backend (/api/autofill/skills:
// the résumé's skills as standard names, most relevant to the role first).
(function () {
  if (window.__autofillSkills) return;

  const SECTION = '[aria-labelledby="Skills-section"]';
  const combo = () => window.__autofillCombobox;
  const key = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const baseName = (t) => t.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const inParens = (t) => { const m = t.match(/\(([^)]*)\)/); return m ? m[1].trim() : ''; };

  function section() { return document.querySelector(SECTION); }
  function skillsInput() {
    const sec = section();
    return sec ? sec.querySelector('input:not([type="hidden"]):not([type="checkbox"])') : null;
  }
  function hasSkillsForm() { return !!skillsInput(); }
  function chosenSkills() {
    const sec = section();
    return sec ? Array.from(sec.querySelectorAll('[data-automation-id="selectedItem"]')).map(n => (n.textContent || '').trim()).filter(Boolean) : [];
  }

  // The search result that is this skill, or null. Workday's names add a bracket
  // ("Python (Programming Language)", "Amazon Web Services (AWS)") or a suffix
  // ("React.js"); a longer different skill ("JavaScript" for "Java") never counts.
  function pickSkill(skill, texts) {
    const s = key(skill);
    if (!s) return null;
    const list = (texts || []).map((t, i) => ({ i, t: key(t) }));
    const tiers = [
      c => c.t === s,
      c => baseName(c.t) === s,
      c => inParens(c.t) === s,
      c => c.t.startsWith(s) && !/[a-z0-9]/.test(c.t.charAt(s.length)),
    ];
    for (const test of tiers) {
      const hits = list.filter(test).sort((a, b) => a.t.length - b.t.length);
      if (hits.length) return hits[0].i;
    }
    return null;
  }

  const sameSkill = (a, b) => { const x = key(a), y = key(b); return x === y || baseName(y) === x || inParens(y) === x; };

  // Typed text left in the box when the last search found nothing.
  function _clearSearch(input) {
    if (!input || !input.value) return;
    try {
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(input, '');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (e) { /* ignore */ }
  }

  // Add each skill not already in the box. Returns { filled, tried, added }.
  async function fillSkills(skills, onEach) {
    const out = { filled: 0, tried: 0, added: [] };
    if (!combo() || !Array.isArray(skills)) return out;
    for (const skill of skills) {
      const input = skillsInput();
      if (!input) break;
      if (chosenSkills().some(c => sameSkill(skill, c))) continue;
      out.tried++;
      let r = 'error';
      try { r = await combo().fillCombobox(input, texts => pickSkill(skill, texts), skill); } catch (e) { /* skip this one */ }
      if (r === 'filled') { out.filled++; out.added.push(skill); }
      if (onEach) onEach(out.tried);
    }
    _clearSearch(skillsInput());
    return out;
  }

  window.__autofillSkills = { hasSkillsForm, chosenSkills, pickSkill, fillSkills };
})();
