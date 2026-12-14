// Checks autofill picks the right result from Workday's skills search for each résumé
// skill, and none when the search found only different skills.
// Run: node tests/tools/skills_pick.test.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(path.join(root, 'extension/lib/skills_fill.js'), 'utf8'), sandbox);
const { pickSkill } = sandbox.window.__autofillSkills;

const cases = [
  ['Python', ['Python (Programming Language)', 'Python Script', 'Jython'], 0],
  ['Java', ['JavaScript (Programming Language)', 'Java (Programming Language)', 'Java EE'], 1],
  ['Java', ['JavaScript (Programming Language)'], null],
  ['React', ['React Native', 'React.js', 'Reactivity'], 1],
  ['Amazon Web Services', ['Amazon Web Services (AWS)', 'AWS Lambda'], 0],
  ['AWS', ['Amazon Web Services (AWS)', 'AWS Lambda'], 0],
  ['C++', ['C (Programming Language)', 'C++ (Programming Language)'], 1],
  ['C#', ['C# (Programming Language)', 'C++'], 0],
  ['Docker', ['docker'], 0],
  ['PostgreSQL', ['MySQL', 'SQL'], null],
  ['Node.js', ['Node.js', 'Nodemailer'], 0],
  ['', ['Python'], null],
];

let failed = 0;
for (const [skill, texts, want] of cases) {
  const got = pickSkill(skill, texts);
  try { assert.equal(got, want); } catch (e) { failed++; console.error(`FAIL ${skill} in ${JSON.stringify(texts)}: got ${got}, want ${want}`); }
}
console.log(`${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
