// Checks the extension's label matcher picks the right autofill key for address, ZIP and
// education labels as real application forms word them, using the default patterns the
// backend seeds. Run: node tests/tools/autofill_match_new_fields.test.mjs
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Load the matcher exactly as the extension does (it attaches itself to window).
const sandbox = { window: {} };
vm.runInNewContext(readFileSync(path.join(root, 'extension/lib/autofill_match.js'), 'utf8'), sandbox);
const { matchFieldKey } = sandbox.window.__autofillMatch;

// The default patterns, read from the backend's seed so this test can't drift from them.
const patterns = JSON.parse(execFileSync('python3', ['-c', `
import ast, json, sys
src = open(sys.argv[1]).read()
tree = ast.parse(src)
for node in ast.walk(tree):
    if isinstance(node, ast.Call) and getattr(node.func, 'attr', '') == 'dumps' and node.args \
            and isinstance(node.args[0], ast.Dict) \
            and any(isinstance(k, ast.Constant) and k.value == 'first_name' for k in node.args[0].keys):
        print(json.dumps(ast.literal_eval(node.args[0]))); break
`, path.join(root, 'backend/seed.py')], { encoding: 'utf8' }));

// The answer schema (which Persona node each key lives in), from the backend.
const schema = JSON.parse(execFileSync('python3', ['-c',
  'import sys, json; sys.path.insert(0, sys.argv[1]); from backend.autofill_schema import ANSWER_SCHEMA; print(json.dumps(ANSWER_SCHEMA))',
  root], { encoding: 'utf8' }));

const cases = [
  // address
  ['Address Line 1', 'address_line1'],
  ['Street Address*', 'address_line1'],
  // Workday signatures include the input's id, e.g. City is 'address--city'
  ['City address--city formField-city', 'city'],
  ['Address Line 1 address--addressLine1', 'address_line1'],
  ['Postal Code address--postalCode', 'postal_code'],
  ['Phone Extension phoneNumber--extension', 'phone_extension'],
  ['Phone Device Type phoneNumber--phoneType', 'phone_device_type'],
  ['Phone Number phoneNumber--phoneNumber', 'phone'],
  // a past job's Location is about that job, not the applicant's home city
  ['Location workExperience-1--location formField-location', null],
  ['Company workExperience-1--companyName', null],
  ['Location', 'city'],
  ['Address Line 2 (optional)', 'address_line2'],
  ['Apartment, suite, etc.', 'address_line2'],
  ['Postal Code', 'postal_code'],
  ['ZIP Code', 'postal_code'],
  ['Zip/Postal Code', 'postal_code'],
  // existing fields must not be stolen by the new "address" pattern
  ['Email Address', 'email'],
  ['E-mail address', 'email'],
  ['Email', 'email'],
  ['City', 'city'],
  ['Phone Number', 'phone'],
  // education
  ['School or University', 'school'],
  ['University', 'school'],
  ['College / Institution', 'school'],
  ['Degree', 'degree'],
  ['Highest level of education', 'degree'],
  ['Field of Study', 'field_of_study'],
  ['What is your major?', 'field_of_study'],
  ['Overall Result (GPA)', 'gpa'],
  ['Cumulative GPA', 'gpa'],
  ['Graduation Date', 'graduation_date'],
  ['Expected graduation year', 'graduation_date'],
  // free-text questions that only share a word with a pattern must stay untouched
  ['Describe a major project you led', null],
  ['How much experience do you have with G Suite?', null],
  // Snap's Workday questions: long questions mention words that are short field
  // names without asking for them.
  ['This position requires employees to work onsite at the office at least four days per week and the company provides reasonable accommodations to enable team members to meet this requirement. Other than for reasons related to your religion, a disability, or a medical condition, are you able to meet this requirement?', null],
  ['Do you currently live in or are you able to relocate to the location this job is advertised in? (Snap may provide relocation assistance)', 'willing_to_relocate'],
  ['4. Are you eligible for any visa classification based on your home country’s bilateral agreement with the United States (e.g., E-3 (Australia), TN (Canada and Mexico) or H-1B1 (Chile and Singapore) visas)?', null],
  ['3. Did you answer "No" to Question 1 (you are not legally authorized to work in the United States) or "Yes" to Question 2 (you will need Snap to sponsor you for a visa)?', null],
  ['1. Are you legally authorized to work in the United States?', 'authorized_us'],
  ['2. Will you need Snap to sponsor you for a visa to work legally in the United States, now or in the future (meaning you will need visa sponsorship by an employer in order to work in the United States)?', 'requires_sponsorship_now'],
  // self-ID questions keep their demographic answers even when long
  ['Please check one of the boxes below to tell us whether you have a disability or have ever had one in the past', 'disability_status'],
  ['Disability Status', 'disability_status'],
  ['What is your veterans status?', 'veteran_status'],
  // Snap Q2: its fine print mentions "question 3", which isn't a cross-reference
  ['2. Will you need Snap to sponsor you for a visa to work legally in the United States, now or in the future (meaning you will need visa sponsorship by an employer in order to work in the United States)? Candidates in F1 OPT/CPT status should answer "Yes" to Question 3', 'requires_sponsorship_now'],
  // spousal-status follow-up uses "work authorization" but isn't that question
  ['Is your current U.S. work authorization based on your status as a spouse of an H-1B, L-1, or E-1/E-2/E-3 visa holder? For example, do you hold H-4, L-2, or E-1/E-2/E-3 spousal status?', null],
  ['If you answered Yes to the previous question, please explain', null],
  // a short Workday label repeated in its signature is still a short label
  ['Phone Device Type* Phone Device Type Landline Required phoneType phoneNumber--phoneType Phone Device Type* formField-phoneType', 'phone_device_type'],
  ['First Name* firstName name--legalName--firstName First Name* formField-legalName--firstName', 'first_name'],
  ['Tell us about a time you showed discipline', null],
  // Greenhouse's standard wording: the company name sits between "require" and "sponsor"
  ['Will you now or in the future require DigitalOcean to sponsor an immigration case in order to employ you?', 'requires_sponsorship_now'],
  ['Will you now or in the future require Acme Corp to sponsor an immigration case in order to employ you? question_70436390', 'requires_sponsorship_now'],
  ['Will you require us to sponsor your visa?', 'requires_sponsorship_now'],
  // the name you go by: your first name unless the Q&A bank says otherwise
  ['Preferred Name* Preferred Name preferred_name', 'first_name'],
  ['Preferred First Name', 'first_name'],
  ['Preferred Last Name', 'last_name'],
  // Ashby (Snowflake): "work authorization" inside a sponsorship question
  ['Will you require company sponsorship now or in the future to maintain or extend your current work authorization status? 4be0b74a-be2d-4a72-9', 'requires_sponsorship_now'],
  ['Does your work authorization require employer sponsorship?', 'requires_sponsorship_now'],
  ['For Snowflake to anticipate possible immigration timelines and obligations, could you confirm you are currently authorized to work in the country where this position is located? a3cc08ef', 'authorized_us'],
  ['Are you legally authorized to work in the United States?', 'authorized_us'],
  // relocation, as Ashby words it
  ['In office attendance is an essential function for this role and necessary to enable effective teamwork and collaboration. Do you currently reside within commuting distance or are you open to relocation to the local Snowflake office(s) designated in this post? 4c8e248b', 'willing_to_relocate'],
  ['Are you open to relocating?', 'willing_to_relocate'],
];

let failed = 0;
for (const [label, want] of cases) {
  const got = matchFieldKey(label, patterns, schema);
  try {
    assert.equal(got, want);
    console.log(`ok   ${JSON.stringify(label)} -> ${got}`);
  } catch {
    failed++;
    console.log(`FAIL ${JSON.stringify(label)} -> ${got} (expected ${want})`);
  }
}
// dropdown options: an exact option text beats one that only contains the synonym
const { matchOption } = sandbox.window.__autofillMatch;
const optionCases = [
  [['Arkansas', 'Kansas'], { KS: ['kansas'] }, 'KS', 1],
  [['West Virginia', 'Virginia'], { VA: ['virginia'] }, 'VA', 1],
  [['Alabama', 'California'], { CA: ['california'] }, 'CA', 1],
  [['Landline', 'Mobile'], { mobile: ['mobile', 'cell'] }, 'mobile', 1],
  // Snap's veteran list: "not a protected veteran" must not pick the option that says
  // you ARE a veteran; the option the synonym covers most closely wins.
  [['Select One', 'I IDENTIFY AS ONE OR MORE OF THE CLASSIFICATIONS OF PROTECTED VETERANS LISTED ABOVE',
    'I IDENTIFY AS A VETERAN, JUST NOT A PROTECTED VETERAN', 'I AM NOT A VETERAN', 'I DO NOT WISH TO SELF-IDENTIFY'],
   { not_protected_veteran: ['not a protected veteran', 'not a veteran', 'no'] }, 'not_protected_veteran', 3],
  [['I identify as a protected veteran', 'I am not a protected veteran', "I don't wish to answer"],
   { not_protected_veteran: ['not a protected veteran', 'not a veteran', 'no'] }, 'not_protected_veteran', 1],
  // whole words: "no" is not inside "not", "male" not inside "female"
  [["Yes - I'm authorized", 'No - I will require sponsorship', 'I do not know'], { false: ['no', 'false'] }, 'false', 1],
  [['Female', 'Male'], { male: ['male', 'man'] }, 'male', 1],
  // degree spellings from the backend
  [['GED', 'B.S.', 'M.A.', 'M.S.', 'MBA', 'PhD'], { "Master's": ['m.s.', 'ms', 'master of science', "master's", 'master'] }, "Master's", 3],
];
for (const [opts, syns, val, want] of optionCases) {
  const got = matchOption(val, opts, syns);
  const idx = got ? got.index : null;
  if (idx === want) console.log(`ok   option ${val} -> ${opts[idx]}`);
  else { failed++; console.log(`FAIL option ${val} -> ${idx === null ? null : opts[idx]} (expected ${opts[want]})`); }
}
// city typeaheads list every place with that name: the one in your state/country wins
const { pickPlace } = sandbox.window.__autofillMatch;
const placeCases = [
  // Greenhouse "Location (City)": the shortest name is the wrong country
  [['Springfield, Jamaica', 'Springfield, Missouri, United States', 'Springfield, Illinois, United States'],
   'Springfield', { state: 'IL', country: 'United States' }, 2],
  [['Springfield, Jamaica', 'Springfield, MO, USA', 'Springfield, IL, USA'],
   'Springfield', { state: 'Illinois', country: 'USA' }, 2],
  // no state known: the country still rules out Guatemala
  [['Springfield, Jamaica', 'Springfield, Illinois, United States'],
   'Springfield', { country: 'United States' }, 1],
  // nothing to go on: shortest containing name, as before
  [['Springfield, Illinois', 'Springfield'], 'Springfield', {}, 1],
  // the city must be a whole word of the option
  [['Marcoshire', 'Boston'], 'Marcos', {}, null],
];
for (const [opts, city, place, want] of placeCases) {
  const idx = pickPlace(city, opts, place);
  if (idx === want) console.log(`ok   place ${city} -> ${idx === null ? null : opts[idx]}`);
  else { failed++; console.log(`FAIL place ${city} -> ${idx === null ? null : opts[idx]} (expected ${want === null ? null : opts[want]})`); }
}
const total = cases.length + optionCases.length + placeCases.length;
if (failed) { console.log(`\n${failed} of ${total} failed`); process.exit(1); }
console.log(`\nall ${total} passed`);
