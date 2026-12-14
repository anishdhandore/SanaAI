// extension/lib/answer_memory.js — pure, no DOM. Loaded after lib/autofill_match.js.
// Answers the user gave on earlier forms ("saved answers", from the Persona's Q&A
// bank): which one fits a question on this form, which option an answer means, and
// which questions are never saved, sent to Claude or filled from memory at all.
(function () {
  const M = window.__autofillMatch;

  // Words that don't change what a question asks ("your pronouns" = "pronouns").
  const FILLER = new Set(('a an the your you yours please what which who is are was were do does did ' +
    'of to in for on that we with be will would have has by at or and can could i my me any ' +
    'enter provide list select').split(' '));
  // Two questions are the same when their remaining words overlap this much, and both
  // have enough words that the overlap means something (short labels must match exactly).
  const SAME_QUESTION = 0.7;
  const MIN_FUZZY_WORDS = 4;

  function normalizeQuestion(text) {
    return M.normalizeLabel(text);
  }

  function _words(norm) {
    return new Set(norm.split(' ').filter(w => w && !FILLER.has(w)));
  }

  // The saved answer for `question`, or null: the same words exactly, else the
  // closest saved question that shares most of its words (the same Greenhouse
  // question with another company's name in it).
  function findSaved(question, saved) {
    const q = normalizeQuestion(question);
    if (!q || !Array.isArray(saved)) return null;
    const qw = _words(q);
    let best = null, bestScore = 0;
    for (const s of saved) {
      if (!s || !s.question || !s.answer) continue;
      const n = normalizeQuestion(s.question);
      if (n === q) return s.answer;
      const sw = _words(n);
      if (sw.size === qw.size && [...sw].every(w => qw.has(w))) {
        if (1 > bestScore) { best = s.answer; bestScore = 1; }
        continue;
      }
      if (qw.size < MIN_FUZZY_WORDS || sw.size < MIN_FUZZY_WORDS) continue;
      let inter = 0;
      sw.forEach(w => { if (qw.has(w)) inter++; });
      const score = inter / (qw.size + sw.size - inter);
      if (score >= SAME_QUESTION && score > bestScore) { best = s.answer; bestScore = score; }
    }
    return best;
  }

  // The option an answer means: its exact text, else the option it covers most
  // closely as whole words ("No" -> "No, I will not require sponsorship", never
  // "I do not know"). Returns an index or null.
  function answerToOption(answer, optionTexts) {
    const a = M.normalizeLabel(answer);
    if (!a || !Array.isArray(optionTexts)) return null;
    const exact = optionTexts.findIndex(t => M.normalizeLabel(t) === a);
    if (exact >= 0) return exact;
    const opt = M.matchOption(answer, optionTexts, { [answer]: [answer] });
    return opt ? opt.index : null;
  }

  // Identity, money and secrets: never saved from a form, sent to Claude or filled.
  const SENSITIVE = / (ssn|social security|social insurance|password|passcode|passport|driver s licen[cs]e|drivers licen[cs]e|licen[cs]e number|bank|routing|account number|credit card|debit card|card number|cvv|tax id|national id|date of birth|birth date|birthdate|dob|maiden name) /;
  function isSensitive(question) {
    return SENSITIVE.test(' ' + M.normalizeLabel(question) + ' ');
  }

  // Statements the applicant agrees to (privacy notice, terms, "my answers are true").
  // Ticked only when the user turned that on; never saved or sent to Claude.
  const AGREEMENT = / (i agree|i acknowledge|acknowledge that|i consent|consent to|i certify|certify that|i attest|i have read|terms and conditions|terms of use|privacy policy|privacy notice|by checking this box|by submitting|your acknowledgement|your acknowledgment|acknowledgement and agreement|acknowledgment and agreement) /;
  function isAgreement(question) {
    return AGREEMENT.test(' ' + M.normalizeLabel(question) + ' ');
  }

  // A checkbox's own label that agrees ("Acknowledge/Agree", "I consent"): the box
  // under a notice is an agreement whatever the notice says.
  const AGREE_LABEL = /^(i )?(acknowledge|acknowledged|agree|accept|consent|confirm|certify|understand)( |$)/;
  function isAgreeLabel(label) {
    return AGREE_LABEL.test(M.normalizeLabel(label));
  }

  const AGREE_OPTION = /^(yes|i agree|agree|i acknowledge|acknowledge|acknowledged|i accept|accept|i consent|consent|i understand|understood|i certify|i confirm|confirm)( |$)/;
  const REFUSE = / (not|don t|do not|disagree|decline) /;
  // The option of an agreement dropdown/radio that agrees, or null.
  function agreeOptionIndex(optionTexts) {
    const i = (optionTexts || []).findIndex(t => {
      const n = M.normalizeLabel(t);
      return AGREE_OPTION.test(n) && !REFUSE.test(' ' + n + ' ');
    });
    return i >= 0 ? i : null;
  }

  window.__answerMemory = { normalizeQuestion, findSaved, answerToOption, isSensitive, isAgreement, isAgreeLabel, agreeOptionIndex };
})();
