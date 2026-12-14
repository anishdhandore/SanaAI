// Checks autofill tells a résumé upload box from other upload boxes by the words
// application forms use around them. Run: node tests/tools/resume_attach.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(path.join(root, 'extension/lib/resume_attach.js'), 'utf8'), sandbox);
const { classifyUpload } = sandbox.window.__resumeAttach;

const cases = [
  // Résumé boxes, as Greenhouse, Lever, Ashby and Workday word them.
  ['Resume/CV* Attach Dropbox Google Drive Enter manually', 'resume'],
  ['resume-upload-input resume', 'resume'],
  ['_systemfield_resume Resume Upload File', 'resume'],
  ['Résumé', 'resume'],
  ['RÉSUMÉ / CV', 'resume'],
  ['resumeUpload', 'resume'],
  ['cvFile Upload your CV', 'resume'],
  ['Curriculum Vitae', 'resume'],
  ['Resume/CV Upload a file or drag and drop here', 'resume'],
  ['Resume or cover letter', 'resume'],
  // Other boxes.
  ['Cover Letter Attach Dropbox Google Drive', 'other'],
  ['cover_letter', 'other'],
  ['Unofficial transcript', 'other'],
  ['Portfolio or work sample', 'other'],
  ['Additional documents', 'other'],
  ['Profile photo', 'other'],
  // Nothing to go on.
  ['Upload file', 'unknown'],
  ['file-upload-input-ref', 'unknown'],
  ['', 'unknown'],
  // Words that merely contain the letters.
  ['Resumed operations in CVS pharmacy', 'unknown'],
];

let failed = 0;
for (const [text, want] of cases) {
  const got = classifyUpload(text);
  try { assert.equal(got, want); } catch (e) { failed++; console.error(`FAIL ${JSON.stringify(text)}: got ${got}, want ${want}`); }
}
console.log(`${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
