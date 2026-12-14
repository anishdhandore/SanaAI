// Run: node tests/tools/answer_memory.test.mjs
// extension/lib/answer_memory.js: which saved answer fits a question, which option an
// answer means, and which questions are never saved, asked about or filled.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const sandbox = { window: {} };
vm.createContext(sandbox);
for (const f of ['extension/lib/autofill_match.js', 'extension/lib/answer_memory.js']) {
  vm.runInContext(readFileSync(path.join(root, f), 'utf8'), sandbox);
}
const A = sandbox.window.__answerMemory;

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const SAVED = [
  { question: 'How did you hear about this job?', answer: 'LinkedIn' },
  { question: 'Will you now or in the future require DigitalOcean to sponsor an immigration case in order to employ you?', answer: 'No' },
  { question: 'Pronouns', answer: 'he/him' },
  { question: 'Preferred Last Name', answer: 'Rivera' },
];

test('same question, other punctuation and a required star', () => {
  assert.equal(A.findSaved('How did you hear about this job? *', SAVED), 'LinkedIn');
});
test('same question at another company', () => {
  assert.equal(A.findSaved('Will you now or in the future require Acme Corp to sponsor an immigration case in order to employ you?', SAVED), 'No');
});
test('a filler word more or less', () => {
  assert.equal(A.findSaved('Your pronouns', SAVED), 'he/him');
  assert.equal(A.findSaved('How did you hear about us?', SAVED), null);   // "us" vs "this job": a different question
});
test('a different short question is not the same one', () => {
  assert.equal(A.findSaved('Preferred Name', SAVED), null);
  assert.equal(A.findSaved('Preferred First Name', SAVED), null);
});
test('nothing saved, nothing found', () => {
  assert.equal(A.findSaved('Pronouns', []), null);
  assert.equal(A.findSaved('', SAVED), null);
});

test('answer to option: exact text, then whole words', () => {
  assert.equal(A.answerToOption('LinkedIn', ['Select...', 'Indeed', 'LinkedIn', 'Referral']), 2);
  assert.equal(A.answerToOption('linkedin', ['Job board', 'LinkedIn Jobs', 'LinkedIn (social post)']), 1);
  assert.equal(A.answerToOption('No', ['Yes', 'No, I will not require sponsorship', 'I do not know']), 1);
  assert.equal(A.answerToOption('Glassdoor', ['Indeed', 'LinkedIn']), null);
});

test('sensitive questions are never saved or asked about', () => {
  for (const q of ['Social Security Number', 'SSN (last 4)', 'Password', 'Passport number',
                   "Driver's license number", 'Bank account number', 'Date of birth', 'Credit card number']) {
    assert.equal(A.isSensitive(q), true, q);
  }
  for (const q of ['How did you hear about this job?', 'Preferred Name', 'Pronouns']) {
    assert.equal(A.isSensitive(q), false, q);
  }
});

test('agreement statements are recognised', () => {
  for (const q of ['I agree to the Privacy Policy', 'I acknowledge that the information I provided is accurate',
                   'Yes, I have read and consent to the terms and conditions',
                   'By checking this box, I certify that my answers are true',
                   'I understand and agree to the candidate privacy notice']) {
    assert.equal(A.isAgreement(q), true, q);
  }
  for (const q of ['Are you legally authorized to work in the United States?', 'How did you hear about this job?',
                   'Preferred Name']) {
    assert.equal(A.isAgreement(q), false, q);
  }
});

test('agreement worded as nouns (Greenhouse GDPR notice)', () => {
  assert.equal(A.isAgreement('GDPR Notification: Please read the applicable GDPR Notification at the bottom of this page and confirm your acknowledgement and agreement here.'), true);
  assert.equal(A.isAgreement('Please confirm your acknowledgment'), true);
  // a question that merely uses "agree" is still a question
  assert.equal(A.isAgreement('Do you agree to work onsite four days a week?'), false);
});

test("a checkbox's own label that agrees", () => {
  for (const l of ['Acknowledge/Agree', 'I agree', 'Accept', 'I consent', 'Confirm']) assert.equal(A.isAgreeLabel(l), true, l);
  for (const l of ['Yes', 'No', 'Remote', 'I am 18 or older']) assert.equal(A.isAgreeLabel(l), false, l);
});

test('the option that agrees', () => {
  assert.equal(A.agreeOptionIndex(['Select...', 'I acknowledge', 'I do not acknowledge']), 1);
  assert.equal(A.agreeOptionIndex(['No', 'Yes']), 1);
  assert.equal(A.agreeOptionIndex(['Option A', 'Option B']), null);
});

let failed = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log(`ok   ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}\n     ${e.message}`); }
}
if (failed) { console.log(`\n${failed} of ${tests.length} failed`); process.exit(1); }
console.log(`\nall ${tests.length} passed`);
