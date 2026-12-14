// Checks autofill picks the user's school from a Workday school search, using results
// shaped like a real Workday search's (spelling variants of one school), and never a different campus.
// Run: node tests/tools/school_pick.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sandbox = { window: {}, document: { querySelector: () => null, querySelectorAll: () => [] } };
vm.createContext(sandbox);
for (const f of ['extension/lib/autofill_match.js', 'extension/lib/work_history.js']) {
  vm.runInContext(readFileSync(path.join(root, f), 'utf8'), sandbox);
}
const { pickSchool } = sandbox.window.__autofillWorkHistory;

const SEARCH = [
  'Northern State Lakeside University', 'Northern State Univerisity, Lakeside',
  'Northern State University , Lakeside', 'Northern State University - Lakeside',
  'Northern State University -Lakeside', 'Northern State University Lakeside',
  'Northern State University Lakeside (NSUL)', 'Northern State University Lakeside (Semester Abroad)',
  'Northern State University, Lakeside',
];
const BROAD = [
  'Alumna 2009)\t \t\t  Northern State University Hillcrest', 'BS - Northern State University',
  'Northern\t  Polytechnic\t  State\t  University', 'Northern\t  State\t  University\t  Hillcrest',
];

const cases = [
  ['Northern State University Lakeside', SEARCH, 5],
  ['Northern State University, Lakeside', SEARCH, 8],
  // No exact spelling: the first result that is the same name once punctuation is ignored.
  ['Northern State University Lakeside', SEARCH.slice(0, 5).concat(['Northern State University , Lakeside (NSUL)']), 2],
  ['Northern State University Lakeside', BROAD, null],
  ['Stanford University', ['Stanford University', 'Stanford University Graduate School of Business'], 0],
  ['', SEARCH, null],
];

let failed = 0;
for (const [school, texts, want] of cases) {
  const got = pickSchool(school, texts);
  try { assert.equal(got, want); } catch (e) { failed++; console.error(`FAIL ${school}: got ${got} (${texts[got]}), want ${want}`); }
}
console.log(`${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
