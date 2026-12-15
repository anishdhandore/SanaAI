// Background service worker for JobNavigator Chrome Extension
// Handles context menu and background operations

// The Job Feed previews postings in an iframe, which most career sites refuse
// (X-Frame-Options / CSP frame-ancestors). These rules lift that for frames the
// dashboard itself opens and nothing else: sub_frame only, and only when the
// request's initiator is the dashboard's host (serverUrl). A top-level page, or
// a frame opened by any other site, keeps its headers.
function dashboardHost(serverUrl) {
  try { return new URL(serverUrl || 'http://localhost').hostname.toLowerCase() } catch { return 'localhost' }
}

let frameRulesQueue = Promise.resolve();

function setupFrameRules() {
  frameRulesQueue = frameRulesQueue.then(() => new Promise((resolve) => {
    chrome.storage.sync.get(['serverUrl', 'previewUnblock'], (settings) => {
      const host = dashboardHost(settings.serverUrl);
      const DNR = chrome.declarativeNetRequest;
      // popup toggle "Posting preview": off removes the rules entirely
      if (settings.previewUnblock === false) {
        DNR.updateSessionRules({ removeRuleIds: [1, 2] }, () => {
          if (chrome.runtime.lastError) {
            console.error('Failed to remove rules:', chrome.runtime.lastError.message || chrome.runtime.lastError);
          } else {
            console.log('Frame header rules off');
          }
          resolve();
        });
        return;
      }
      const condition = {
        urlFilter: "*",
        resourceTypes: [DNR.ResourceType.SUB_FRAME],
        initiatorDomains: [host],
        // never the dashboard's own responses: its cached-page reader is sandboxed by a CSP header
        excludedRequestDomains: [host],
      };
      DNR.updateSessionRules({
        removeRuleIds: [1, 2],
        addRules: [
          {
            id: 1,
            priority: 1,
            action: {
              type: DNR.RuleActionType.MODIFY_HEADERS,
              responseHeaders: [
                { header: "x-frame-options", operation: DNR.HeaderOperation.REMOVE },
                { header: "content-security-policy", operation: DNR.HeaderOperation.REMOVE }
              ]
            },
            condition,
          },
          {
            id: 2,
            priority: 1,
            action: {
              type: DNR.RuleActionType.MODIFY_HEADERS,
              requestHeaders: [
                { header: "sec-fetch-dest", operation: DNR.HeaderOperation.SET, value: "document" },
                { header: "sec-fetch-site", operation: DNR.HeaderOperation.SET, value: "none" }
              ]
            },
            condition,
          }
        ]
      }, () => {
        if (chrome.runtime.lastError) {
          console.error('Failed to add rules:', chrome.runtime.lastError.message || chrome.runtime.lastError);
        } else {
          console.log('Frame header rules installed for frames opened by', host);
        }
        resolve();
      });
    });
  }));
  return frameRulesQueue;
}

chrome.runtime.onInstalled.addListener(() => {
  console.log('SanaAI extension installed');
  setupFrameRules();
});

chrome.runtime.onStartup.addListener(() => {
  setupFrameRules();
});

// The rules are scoped to the dashboard's host, so they follow the server URL.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && (changes.serverUrl || changes.previewUnblock)) setupFrameRules();
});

// Also run immediately in case service worker restarts
setupFrameRules();

// --- LinkedIn Capture ---

const capturedIds = new Set();

// Restore from session storage on service worker restart
chrome.storage.session.get('linkedinCapturedIds', (data) => {
  if (data.linkedinCapturedIds) {
    for (const id of data.linkedinCapturedIds) capturedIds.add(id);
    updateBadge();
  }
});

function updateBadge() {
  const count = capturedIds.size;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#4A3FB0' });
}

function backupToSession() {
  chrome.storage.session.set({ linkedinCapturedIds: Array.from(capturedIds) });
}

// MT-18 / QA F1: the account every backend call acts for. Chosen (and PIN-checked) in the
// popup, which stores the signed API token the server issued for it (POST
// /api/auth/verify-pin) in chrome.storage.local (per browser profile, not synced) next to
// the id it shows. Nothing stored = no X-Account-Token header (a one-account server then
// uses its owner, as before). A bare account id is never sent: the server ignores it.
async function addAccountHeader(headers) {
  const { accountToken } = await chrome.storage.local.get('accountToken');
  if (accountToken) headers['X-Account-Token'] = accountToken;
  return headers;
}

// 401 invalid_account_token = the account was removed, its PIN changed, or the token
// expired: forget it; the popup says "pick again".
async function noteAccountGone(resp) {
  if (resp.status !== 401) return;
  try {
    const d = await resp.clone().json();
    if (d && d.detail === 'invalid_account_token') {
      await chrome.storage.local.remove(['accountId', 'accountToken']);
      await chrome.storage.local.set({ accountRemoved: true });
    }
  } catch (_) { /* not JSON */ }
}

// The only backend paths a content script may POST to through 'autofill_post'.
const AUTOFILL_POST_PATHS = ['/api/autofill/learn', '/api/autofill/choose', '/api/autofill/skills'];

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // only our own popup and content scripts; another extension must not read the persona or push Q&A answers
  if (!sender || sender.id !== chrome.runtime.id) return;
  // Content script pushes captured IDs
  if (msg.type === 'linkedin_ids') {
    for (const id of msg.ids) capturedIds.add(id);
    updateBadge();
    backupToSession();
    sendResponse({ count: capturedIds.size });
    return;
  }

  // Popup requests count
  if (msg.type === 'linkedin_get_count') {
    sendResponse({ count: capturedIds.size });
    return;
  }

  // Popup triggers send to backend
  if (msg.type === 'linkedin_send') {
    const ids = Array.from(capturedIds);
    if (ids.length === 0) {
      sendResponse({ error: 'No jobs to send' });
      return;
    }

    chrome.storage.sync.get(['serverUrl', 'apiKey'], async (settings) => {
      const serverUrl = settings.serverUrl || 'http://localhost';
      const apiKey = settings.apiKey || '';

      try {
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers['X-API-Key'] = apiKey;
        await addAccountHeader(headers);

        const resp = await fetch(`${serverUrl}/api/jobs/linkedin-import`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ linkedin_ids: ids }),
        });

        if (!resp.ok) {
          await noteAccountGone(resp);
          sendResponse({ error: `Server error: ${resp.status}` });
          return;
        }

        const result = await resp.json();
        capturedIds.clear();
        updateBadge();
        backupToSession();
        sendResponse(result);
      } catch (e) {
        sendResponse({ error: e.message });
      }
    });

    return true; // Async response
  }

  // Popup triggers clear
  if (msg.type === 'linkedin_clear') {
    capturedIds.clear();
    updateBadge();
    backupToSession();
    sendResponse({ ok: true });
    return;
  }

  // --- Mark applied when a company's site confirms the application (content_applied.js) ---
  if (msg.type === 'apply_arm' || msg.type === 'apply_is_armed' || msg.type === 'apply_confirmed') {
    const tabId = sender.tab && sender.tab.id;
    if (tabId === undefined) { sendResponse({ armed: false }); return; }
    handleApplyMessage(msg, tabId, sender.url || '').then(sendResponse, (e) => sendResponse({ error: e.message }));
    return true; // Async response
  }

  // --- Application Autofill ---

  // Content script requests a generated answer for a focused application field
  if (msg.type === 'autofill_generate') {
    chrome.storage.sync.get(['serverUrl', 'apiKey'], async (settings) => {
      const serverUrl = settings.serverUrl || 'http://localhost';
      const apiKey = settings.apiKey || '';

      try {
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers['X-API-Key'] = apiKey;
        await addAccountHeader(headers);

        const resp = await fetch(`${serverUrl}/api/autofill/answer`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            question: msg.question,
            company: msg.company,
            position: msg.position,
            max_chars: msg.max_chars,
          }),
        });

        if (!resp.ok) {
          await noteAccountGone(resp);
          sendResponse({ error: `Server error: ${resp.status}` });
          return;
        }

        const result = await resp.json();
        sendResponse(result);
      } catch (e) {
        sendResponse({ error: e.message });
      }
    });

    return true; // Async response
  }

  // Content script saves an edited/approved answer to the persona Q&A bank
  if (msg.type === 'autofill_save') {
    chrome.storage.sync.get(['serverUrl', 'apiKey'], async (settings) => {
      const serverUrl = settings.serverUrl || 'http://localhost';
      const apiKey = settings.apiKey || '';

      try {
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers['X-API-Key'] = apiKey;
        await addAccountHeader(headers);

        const resp = await fetch(`${serverUrl}/api/persona/qa-bank`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            question: msg.question,
            answer: msg.answer,
          }),
        });

        if (!resp.ok) {
          await noteAccountGone(resp);
          sendResponse({ error: `Server error: ${resp.status}` });
          return;
        }

        const result = await resp.json();
        sendResponse(result);
      } catch (e) {
        sendResponse({ error: e.message });
      }
    });

    return true; // Async response
  }

  // Content script saves an answer the user gave (learn) or asks Claude to answer
  // the questions nothing else could (choose). Only these two endpoints.
  if (msg.type === 'autofill_post' && AUTOFILL_POST_PATHS.includes(msg.path)) {
    chrome.storage.sync.get(['serverUrl', 'apiKey'], async (settings) => {
      const serverUrl = settings.serverUrl || 'http://localhost';
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (settings.apiKey) headers['X-API-Key'] = settings.apiKey;
        await addAccountHeader(headers);
        const resp = await fetch(`${serverUrl}${msg.path}`, { method: 'POST', headers, body: JSON.stringify(msg.body || {}) });
        if (!resp.ok) {
          await noteAccountGone(resp);
          sendResponse({ error: `Server error: ${resp.status}` });
          return;
        }
        sendResponse({ data: await resp.json() });
      } catch (e) {
        sendResponse({ error: e.message });
      }
    });
    return true; // Async response
  }

  // Content script asks for the résumé file set in JobNavigator (Résumés › Sent with
  // applications), to attach to the form's résumé upload box. Bytes come back as base64.
  if (msg.type === 'autofill_resume_file') {
    chrome.storage.sync.get(['serverUrl', 'apiKey'], async (settings) => {
      const serverUrl = settings.serverUrl || 'http://localhost';
      try {
        const headers = {};
        if (settings.apiKey) headers['X-API-Key'] = settings.apiKey;
        await addAccountHeader(headers);
        const resp = await fetch(`${serverUrl}/api/application-file/download`, { headers, cache: 'no-store' });
        if (!resp.ok) {
          await noteAccountGone(resp);
          sendResponse({ error: `Server error: ${resp.status}` });
          return;
        }
        const bytes = new Uint8Array(await resp.arrayBuffer());
        const CHUNK = 0x8000;
        let bin = '';
        for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
        sendResponse({ b64: btoa(bin), type: resp.headers.get('content-type') || 'application/pdf', size: bytes.length });
      } catch (e) {
        sendResponse({ error: e.message });
      }
    });
    return true; // Async response
  }

  // Content script requests the structured-autofill config (answers + dictionaries)
  if (msg.type === 'autofill_config') {
    chrome.storage.sync.get(['serverUrl', 'apiKey'], async (settings) => {
      const serverUrl = settings.serverUrl || 'http://localhost';
      const apiKey = settings.apiKey || '';
      try {
        const headers = {};
        if (apiKey) headers['X-API-Key'] = apiKey;
        await addAccountHeader(headers);
        const resp = await fetch(`${serverUrl}/api/autofill/config`, { headers });
        if (!resp.ok) {
          await noteAccountGone(resp);
          sendResponse({ error: `Server error: ${resp.status}` });
          return;
        }
        sendResponse({ config: await resp.json() });
      } catch (e) {
        sendResponse({ error: e.message });
      }
    });
    return true; // Async response
  }
});

// --- Application Autofill: streaming draft relay (SSE over a long-lived port) ---
// The content script can't stream cross-origin easily, so it opens a port named
// 'autofill_stream', posts {question, company, position, max_chars}, and we relay
// the backend SSE endpoint back as {delta} / {done} / {error} port messages.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'autofill_stream') return;

  let aborter = null;
  port.onDisconnect.addListener(() => { if (aborter) aborter.abort(); });

  port.onMessage.addListener((req) => {
    if (!req || req.type !== 'start') return;
    chrome.storage.sync.get(['serverUrl', 'apiKey'], async (settings) => {
      const serverUrl = settings.serverUrl || 'http://localhost';
      const apiKey = settings.apiKey || '';
      aborter = new AbortController();
      const post = (m) => { try { port.postMessage(m); } catch (_) {} };
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (apiKey) headers['X-API-Key'] = apiKey;
        await addAccountHeader(headers);
        const resp = await fetch(`${serverUrl}/api/autofill/answer/stream`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            question: req.question,
            company: req.company,
            position: req.position,
            max_chars: req.max_chars,
            refinements: req.refinements || [],
          }),
          signal: aborter.signal,
        });
        if (!resp.ok || !resp.body) {
          await noteAccountGone(resp);
          post({ type: 'error', error: `Server error: ${resp.status}` });
          return;
        }
        const reader = resp.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          // SSE frames are separated by a blank line
          let idx;
          while ((idx = buf.indexOf('\n\n')) !== -1) {
            const frame = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            const line = frame.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            const data = line.slice(5).trim();
            if (data === '[DONE]') { post({ type: 'done' }); continue; }
            try {
              const obj = JSON.parse(data);
              if (obj.delta) post({ type: 'delta', delta: obj.delta });
              else if (obj.error) post({ type: 'error', error: obj.error });
            } catch (_) { /* ignore malformed frame */ }
          }
        }
        post({ type: 'done' });
      } catch (e) {
        if (e.name !== 'AbortError') post({ type: 'error', error: e.message });
      }
    });
  });
});
// ── Mark applied from a company's site ───────────────────────────────────────
// A submit click arms the tab with the posting's links; the confirmation text that follows,
// on that page or the next, sends them to POST /api/jobs/applied-from-page. The arm lives in
// session storage (the worker sleeps between pages) and lapses after APPLY_ARM_MS.
const APPLY_ARM_MS = 30 * 60 * 1000;
const APPLY_MAX_URLS = 6;
const armKey = (tabId) => `applyArm:${tabId}`;

async function autoMarkOn() {
  const { autoMarkApplied } = await chrome.storage.sync.get('autoMarkApplied');
  return autoMarkApplied !== false;
}

async function currentArm(tabId) {
  const key = armKey(tabId);
  const arm = (await chrome.storage.session.get(key))[key];
  return arm && Date.now() - arm.at < APPLY_ARM_MS ? arm : null;
}

const mergeUrls = (a, b) => [...new Set([...(a || []), ...(b || [])])].slice(0, APPLY_MAX_URLS);

async function onDashboard(pageUrl) {
  const { serverUrl = 'http://localhost' } = await chrome.storage.sync.get('serverUrl');
  try { return new URL(pageUrl).host === new URL(serverUrl).host; } catch (_) { return false; }
}

async function handleApplyMessage(msg, tabId, pageUrl) {
  if (!(await autoMarkOn()) || (await onDashboard(pageUrl))) return { armed: false };
  const arm = await currentArm(tabId);
  if (msg.type === 'apply_is_armed') return { armed: !!arm };

  const urls = mergeUrls(arm && arm.urls, msg.urls);
  const title = (arm && arm.title) || msg.title || '';
  const company = (arm && arm.company) || msg.company || '';
  if (msg.type === 'apply_arm') {
    await chrome.storage.session.set({ [armKey(tabId)]: { urls, title, company, at: Date.now() } });
    return { armed: true };
  }

  // apply_confirmed: only after a submit in this tab
  if (!arm) return { matched: false };
  await chrome.storage.session.remove(armKey(tabId));
  const { serverUrl = 'http://localhost', apiKey = '' } = await chrome.storage.sync.get(['serverUrl', 'apiKey']);
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['X-API-Key'] = apiKey;
  await addAccountHeader(headers);
  const resp = await fetch(`${serverUrl}/api/jobs/applied-from-page`, {
    method: 'POST', headers, body: JSON.stringify({ urls, title, company }),
  });
  if (!resp.ok) {
    await noteAccountGone(resp);
    return { error: `Server error: ${resp.status}` };
  }
  return resp.json();
}

chrome.tabs.onRemoved.addListener((tabId) => { chrome.storage.session.remove(armKey(tabId)); });
