// extension/lib/autofill_match.js — pure, no DOM. Loaded before content_autofill_fill.js.
(function () {
  function normalizeLabel(s) {
    return (s || '')
      .toLowerCase()
      .replace(/['']/g, "'")
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  // A field inside a past-job entry (Workday's workExperience-1--location) asks
  // about that job, not about you; lib/work_history.js fills those from the résumé.
  const PAST_JOB = / (workexperience|work experience|employment history|previous employer) /;

  // A question that points at other questions ("Did you answer No to Question 1 or
  // Yes to Question 2?") can't be answered from one Persona value.
  // (Not a bare "to question 3": instructions inside a question say that too —
  // "candidates on OPT should answer Yes to question 3".)
  const CROSS_REFERENCE = / (did you answer|your answer to|if you answered|answered (yes|no) to) /;
  // A question about the kind or basis of a visa ("is your work authorization based
  // on your status as a spouse of an H-1B holder?", "are you eligible for an E-3 visa
  // classification?") isn't the yes/no authorization or sponsorship question, though
  // it uses the same words.
  const SPONSORSHIP = / (sponsor|sponsorship|sponsoring) /;
  const VISA_DETAIL = / (spouse|spousal|based on your status|visa classification|which visa|type of visa|what visa) /;
  // Long, sentence-style questions mention words that are also short field names
  // ("relocate to the location", "a disability, or a medical condition") without
  // asking for them. Personal details are asked with short labels, so in a long
  // question they are never the answer; self-ID wording is the one exception.
  const LONG_QUESTION_WORDS = 14;
  const PERSONAL_NODES = new Set(['contact', 'demographics']);
  const SELF_ID = / (identify|self identification|voluntary|eeo|gender|race|ethnicity|veteran|have a disability|disability status) /;

  function blockedInLongQuestion(key, sig, schema) {
    const spec = schema && schema[key];
    if (!spec || !PERSONAL_NODES.has(spec.node)) return false;
    // Distinct words: a signature repeats a short label several times (label,
    // aria-label, id, container id), which must not make it look long.
    if (new Set(sig.split(' ')).size < LONG_QUESTION_WORDS) return false;
    return !(spec.node === 'demographics' && SELF_ID.test(' ' + sig + ' '));
  }

  function matchFieldKey(signature, fieldPatterns, schema) {
    const sig = normalizeLabel(signature);
    if (!sig) return null;
    if (CROSS_REFERENCE.test(' ' + sig + ' ') || VISA_DETAIL.test(' ' + sig + ' ')) return null;
    let best = null, bestLen = 0;
    for (const key in fieldPatterns) {
      for (const syn of fieldPatterns[key]) {
        const n = normalizeLabel(syn);
        if (!n) continue;
        // Whole words, plural allowed ("veterans status" for "veteran").
        const padded = ' ' + sig + ' ';
        if ((padded.includes(' ' + n + ' ') || padded.includes(' ' + n + 's ')) && n.length > bestLen && !blockedInLongQuestion(key, sig, schema)) {
          best = key; bestLen = n.length;
        }
      }
    }
    if (best && PAST_JOB.test(' ' + sig + ' ')) return null;
    // "Will you require sponsorship … to maintain your current work authorization?"
    // asks about sponsorship; its "work authorization" must not make it the
    // authorized-to-work question, whose answer is the opposite.
    if (best === 'authorized_us' && SPONSORSHIP.test(' ' + sig + ' ')) {
      return fieldPatterns.requires_sponsorship_now ? 'requires_sponsorship_now' : null;
    }
    return best;
  }

  function matchOption(canonicalValue, optionTexts, synonymsForKey) {
    if (!canonicalValue || !synonymsForKey) return null;
    const syns = (synonymsForKey[canonicalValue] || []).map(normalizeLabel).filter(Boolean);
    // Whole words only ("no" is not in "I do not know", "male" not in "Female").
    // Among the options that contain a synonym, the one it covers most closely wins:
    // "I am not a veteran" over "I identify as a veteran, just not a protected
    // veteran", and an exact option ("Kansas") over a longer one ("West Virginia").
    let best = null, bestScore = 0;
    optionTexts.forEach((txt, i) => {
      const n = normalizeLabel(txt);
      if (!n) return;
      for (const syn of syns) {
        if (!(' ' + n + ' ').includes(' ' + syn + ' ')) continue;
        const score = syn.length / n.length + syn.length / 1e4;   // coverage, then length
        if (score > bestScore) { best = { index: i, text: txt }; bestScore = score; }
      }
    });
    return best;
  }

  function boolToOption(boolValue, optionTexts, boolSynonyms) {
    const key = boolValue ? 'true' : 'false';
    return matchOption(key, optionTexts, boolSynonyms);
  }

  const US_STATES = {
    AL: 'alabama', AK: 'alaska', AZ: 'arizona', AR: 'arkansas', CA: 'california', CO: 'colorado',
    CT: 'connecticut', DE: 'delaware', DC: 'district of columbia', FL: 'florida', GA: 'georgia',
    HI: 'hawaii', ID: 'idaho', IL: 'illinois', IN: 'indiana', IA: 'iowa', KS: 'kansas',
    KY: 'kentucky', LA: 'louisiana', ME: 'maine', MD: 'maryland', MA: 'massachusetts',
    MI: 'michigan', MN: 'minnesota', MS: 'mississippi', MO: 'missouri', MT: 'montana',
    NE: 'nebraska', NV: 'nevada', NH: 'new hampshire', NJ: 'new jersey', NM: 'new mexico',
    NY: 'new york', NC: 'north carolina', ND: 'north dakota', OH: 'ohio', OK: 'oklahoma',
    OR: 'oregon', PA: 'pennsylvania', RI: 'rhode island', SC: 'south carolina', SD: 'south dakota',
    TN: 'tennessee', TX: 'texas', UT: 'utah', VT: 'vermont', VA: 'virginia', WA: 'washington',
    WV: 'west virginia', WI: 'wisconsin', WY: 'wyoming',
  };
  const US_NAMES = ['united states', 'united states of america', 'usa', 'us'];

  // The words that place a city: the state as abbreviation and full name, and the
  // country with its common spellings.
  function _placeHints(place) {
    const hints = [];
    const state = normalizeLabel((place && place.state) || '');
    if (state) {
      const abbr = Object.keys(US_STATES).find(k => k.toLowerCase() === state || US_STATES[k] === state);
      hints.push(state);
      if (abbr) hints.push(abbr.toLowerCase(), US_STATES[abbr]);
    }
    const country = normalizeLabel((place && place.country) || '');
    if (country) hints.push(...(US_NAMES.includes(country) ? US_NAMES : [country]));
    return [...new Set(hints)];
  }

  // A city typeahead lists every place of that name ("Springfield, Jamaica",
  // "Springfield, Illinois, United States"). Among the options that contain the
  // city as whole words, the one naming the most of your state/country wins, then
  // the shortest. Returns an index or null.
  function pickPlace(city, optionTexts, place) {
    const c = normalizeLabel(city || '');
    if (!c) return null;
    const hints = _placeHints(place);
    let best = null, bestHits = -1, bestLen = Infinity;
    optionTexts.forEach((txt, i) => {
      const padded = ' ' + normalizeLabel(txt) + ' ';
      if (!padded.includes(' ' + c + ' ')) return;
      const rest = padded.replace(' ' + c + ' ', ' ');
      const hits = hints.filter(h => rest.includes(' ' + h + ' ')).length;
      if (hits > bestHits || (hits === bestHits && padded.length < bestLen)) {
        best = i; bestHits = hits; bestLen = padded.length;
      }
    });
    return best;
  }

  window.__autofillMatch = { normalizeLabel, matchFieldKey, matchOption, boolToOption, pickPlace };
})();
