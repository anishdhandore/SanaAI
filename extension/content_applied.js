// extension/content_applied.js
// Mark a job Applied in SanaAI when a company's site confirms the application went through.
//
// Two steps, so a page that merely mentions applying never counts:
//   1. arm: a click on a Submit / Apply-style button (or a form submit) tells the background
//      which posting this tab is applying to (the page's links, plus an embed's own link);
//   2. confirm: after that, the first "Thank you for applying" / "Application submitted"
//      text that was not already on the page sends the links to the server, which marks the
//      job SanaAI already has for that posting (POST /api/jobs/applied-from-page). A posting
//      SanaAI never saw is left alone.
// Runs in every frame: Greenhouse and others put the form in an iframe on the company's site.
(() => {
  const DONE_RE = new RegExp([
    "thank(?:s| you)(?: so much)?,? for (?:applying|your application|submitting)",
    "application (?:has been |was |is )?(?:successfully )?(?:submitted|received|sent|complete)",
    "(?:we['’]ve|we have) (?:successfully )?received your application",
    "your application (?:to|for) [^.\\n]{1,80}? (?:has been|was) (?:submitted|received|sent)",
    "successfully (?:applied|submitted your application)",
    "you['’]ve (?:successfully )?applied",
  ].join("|"), "i");
  const SUBMIT_RE = /\b(?:submit|apply|send application|finish|complete application)\b/i;
  const MAX_BUTTON_TEXT = 60;
  const MAX_TEXT_SCAN = 40000;
  const WATCH_MS = 15 * 60 * 1000;
  const CHECK_DEBOUNCE_MS = 700;

  let observer = null;
  let timer = null;
  let baseline = false;   // the confirmation text was on this page before the submit click
  let reported = false;

  const send = (msg) => new Promise((resolve) => {
    try { chrome.runtime.sendMessage(msg, (r) => { void chrome.runtime.lastError; resolve(r); }); }
    catch (_) { resolve(null); }   // extension reloaded under this page
  });

  function jobPosting() {
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      try {
        const j = JSON.parse(s.textContent);
        const o = Array.isArray(j) ? j.find((x) => x && x['@type'] === 'JobPosting') : j;
        if (o && o['@type'] === 'JobPosting') return o;
      } catch (_) { /* not JSON */ }
    }
    return null;
  }

  function pageInfo() {
    const urls = [location.href];
    const canon = document.querySelector('link[rel="canonical"]');
    const og = document.querySelector('meta[property="og:url"]');
    for (const u of [canon && canon.href, og && og.content]) if (u && !urls.includes(u)) urls.push(u);
    const jp = jobPosting();
    return {
      urls: urls.filter((u) => /^https?:/i.test(u)),
      title: (jp && jp.title) || '',
      company: (jp && jp.hiringOrganization && jp.hiringOrganization.name) || '',
    };
  }

  const bodyText = () => ((document.body && document.body.innerText) || '').slice(0, MAX_TEXT_SCAN);

  function toast(text) {
    const host = document.createElement('div');
    host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;';
    const root = host.attachShadow({ mode: 'closed' });
    const box = document.createElement('div');
    box.textContent = text;
    box.style.cssText = 'font:500 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;'
      + 'background:#1f2a44;color:#fff;padding:10px 14px;border-radius:8px;max-width:340px;'
      + 'box-shadow:0 6px 20px rgba(0,0,0,.25);';
    root.appendChild(box);
    document.documentElement.appendChild(host);
    setTimeout(() => host.remove(), 6000);
  }

  async function check() {
    if (reported || baseline || !DONE_RE.test(bodyText())) return;
    reported = true;
    stopWatching();
    const r = await send({ type: 'apply_confirmed', ...pageInfo() });
    if (r && r.matched && !r.already) toast(`Marked Applied in SanaAI: ${r.title}${r.company ? ' \u00b7 ' + r.company : ''}`);
  }

  function stopWatching() {
    if (observer) observer.disconnect();
    observer = null;
    clearTimeout(timer);
  }

  function startWatching() {
    if (observer || reported || !document.body) return;
    observer = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(check, CHECK_DEBOUNCE_MS);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    setTimeout(stopWatching, WATCH_MS);
    check();
  }

  function arm() {
    if (reported) return;
    send({ type: 'apply_arm', ...pageInfo() }).then((r) => {
      if (!r || !r.armed) return;   // switched off in the popup
      if (!observer) baseline = DONE_RE.test(bodyText());
      startWatching();
    });
  }

  document.addEventListener('click', (e) => {
    const el = e.target && e.target.closest && e.target.closest('button, input[type="submit"], input[type="button"], [role="button"], a');
    if (!el) return;
    const label = (el.innerText || el.value || el.getAttribute('aria-label') || '').trim();
    if (label && label.length <= MAX_BUTTON_TEXT && SUBMIT_RE.test(label)) arm();
  }, true);
  document.addEventListener('submit', arm, true);

  // A new page in a tab that just submitted: the confirmation often loads as its own page.
  send({ type: 'apply_is_armed' }).then((r) => { if (r && r.armed) startWatching(); });
})();
