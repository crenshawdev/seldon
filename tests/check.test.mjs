import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRIEF_OK_LINE, checkDir, EPICS_OK_LINE, NO_IDS_LINE, OK_LINE, PRD_OK_LINE, SPINE_OK_LINE, STALE_OK_LINE } from '../lib/check.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const samples = join(root, 'samples');
const script = join(root, 'lib', 'check.mjs');

const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'seldon-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Every broken case starts from a set known to pass, so nothing broken is committed.
function copy(t) {
  const dir = temp(t);
  cpSync(samples, dir, { recursive: true });
  return dir;
}

// One sample file and nothing else, like the folder a single step leaves behind.
function only(t, file) {
  const dir = temp(t);
  cpSync(join(samples, file), join(dir, file));
  return dir;
}

function edit(dir, file, change) {
  const path = join(dir, file);
  const before = readFileSync(path, 'utf8');
  const after = change(before);
  assert.notEqual(after, before, `the edit to ${file} changed nothing`);
  writeFileSync(path, after);
}

// Applies a change to one epic's section only.
const inEpic = (id, change) => (text) => {
  const at = text.indexOf(`## ${id}:`);
  const end = text.indexOf('\n## ', at + 1);
  const stop = end === -1 ? text.length : end;
  return text.slice(0, at) + change(text.slice(at, stop)) + text.slice(stop);
};

test('the samples conform, and the script says so with exit 0', () => {
  assert.deepEqual(checkDir(samples), []);
  const r = run(samples);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), OK_LINE);
});

for (const label of ['Outcome', 'Boundaries', 'Done when', 'Depends on', 'Requirements', 'Spine decisions']) {
  test(`an epic missing ${label} fails, naming the field and the epic`, (t) => {
    const dir = copy(t);
    edit(dir, 'epics.md', inEpic('E-02', (s) => s.replace(new RegExp(`^\\*\\*${label}:\\*\\*.*\\n`, 'm'), '')));
    assert.deepEqual(checkDir(dir), [`epics.md: E-02: ${label}: missing field`]);
  });
}

test('a missing field exits 1 and prints the field and the epic', (t) => {
  const dir = copy(t);
  edit(dir, 'epics.md', inEpic('E-02', (s) => s.replace(/^\*\*Done when:\*\*.*\n/m, '')));
  const r = run(dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /E-02/);
  assert.match(r.stdout, /Done when/);
});

// Requirements keeps its ### lines and gains one prose line, but loses every bullet and anything indented under one.
const proseRequirements = (s) => s.replace(/(## Requirements\n)([^]*?)(?=## Non-functional)/,
  (_, head, body) => `${head}Volunteers run the counter.\n${body.replace(/^(- |  ).*\n/gm, '')}`);

const INTEGRATED = '- Everything built so far, this epic included, works end to end, with every test passing and nothing half-built showing.\n';
const noIntegrated = (id) => `epics.md: ${id}: Done when: no item is the integrated item, ${JSON.stringify(INTEGRATED.trimEnd())}`;
const UNSOURCED = 'no "  > " quote under it and no [ASSUMPTION] tag';

// One more decision on the end of the spine, which no sample epic cites.
const uncited = (s) => `${s}\n## S-07: Photos are stored as files\nKind: who owns shared data\nThe catalog owns the tool photos, and nothing else writes them. [ASSUMPTION]\n`;

// The epic limits, as edits to the epics file alone, so the full check and --epics can share them.
const epicLimits = {
  sixIds: [inEpic('E-02', (s) => s.replace('NFR-01, NFR-02\n', 'NFR-01, NFR-02, CAT-01, CAT-02\n')),
    'epics.md: E-02: Requirements: 6 IDs, expected at most 5'],
  // The epic's own item goes, not the integrated one, so the count is the only thing wrong.
  oneItem: [inEpic('E-03', (s) => s.replace('- Each loan due tomorrow gets exactly one reminder email.\n', '')), 'epics.md: E-03: Done when: 1 item, expected 2 to 5'],
  sixItems: [inEpic('E-02', (s) => s.replace('**Done when:**\n', '**Done when:**\n- A volunteer sees every open loan.\n- A member sees their own loans.\n')),
    'epics.md: E-02: Done when: 6 items, expected 2 to 5'],
  laterEpic: [inEpic('E-01', (s) => s.replace('**Depends on:** None', '**Depends on:** E-02')),
    'epics.md: E-01: Depends on: "E-02" is not an epic earlier in the file'],
};

const cases = [
  ['a missing file', (dir) => rmSync(join(dir, 'brief.md')), ['brief.md: missing file']],
  ['an unreadable file', (dir) => {
    rmSync(join(dir, 'spine.md'));
    mkdirSync(join(dir, 'spine.md'));
  }, ['spine.md: cannot read (EISDIR)']],
  ['a missing brief section', (dir) => edit(dir, 'brief.md', (s) => s.replace(/## Vision\n[^#]*/, '')), ['brief.md: Vision: missing section']],
  ['a missing refusals section', (dir) => edit(dir, 'brief.md', (s) => s.replace(/## What it refuses\n[^#]*/, '')),
    ['brief.md: What it refuses: missing section']],
  ['a missing PRD section', (dir) => edit(dir, 'prd.md', (s) => s.replace(/## Non-goals\n[^#]*/, '')), ['prd.md: Non-goals: missing section']],
  ['an empty section', (dir) => edit(dir, 'brief.md', (s) => s.replace(/(## Scope\n)[^#]*/, '$1\n')), ['brief.md: Scope: empty section']],
  ['a section the format does not name', (dir) => edit(dir, 'brief.md', (s) => `${s}\n## Notes\nmore\n`), ['brief.md: "## Notes": not a section of brief.md']],
  ['a repeated section', (dir) => edit(dir, 'brief.md', (s) => `${s}\n## Vision\nagain\n`), ['brief.md: Vision: section appears more than once']],
  ['sections out of order', (dir) => edit(dir, 'brief.md', (s) => s.replace(/(## Problem\n[^#]*)(## Solution\n[^#]*)/, '$2$1')),
    ["brief.md: sections: out of order, expected Problem, Solution, Who it serves, What's different, Success criteria, Scope, What it refuses, Vision"]],
  ['a heading with trailing whitespace', (dir) => edit(dir, 'brief.md', (s) => s.replace('## Vision\n', '## Vision \t\n')),
    ['brief.md: "## Vision \\t": not a section of brief.md', 'brief.md: Vision: missing section']],
  ['a missing title', (dir) => edit(dir, 'spine.md', (s) => s.replace(/^# .*\n/, '')), ['spine.md: title: first line is not a "# " title']],
  ['a PRD bullet whose bold span is not an ID', (dir) => edit(dir, 'prd.md', (s) => s.replace('- **CAT-02**:', '- **CAT-02:**')),
    ['prd.md: Requirements: "- **CAT-02:** A member searches the catalog by name or category." is not a "- **CAT-01**: text" requirement']],
  ['a requirement before the first category', (dir) => edit(dir, 'prd.md', (s) => s.replace('### Catalog\n', '')),
    ['prd.md: CAT-01: Requirements: requirement comes before the first ### category', 'prd.md: CAT-02: Requirements: requirement comes before the first ### category']],
  ['a repeated requirement ID', (dir) => edit(dir, 'prd.md', (s) => s.replace('**NFR-02**', '**NFR-01**')),
    ['prd.md: NFR-01: Non-functional requirements: ID appears more than once']],
  ['a one-digit spine heading', (dir) => edit(dir, 'spine.md', (s) => s.replace('## S-02:', '## S-2:')),
    ['spine.md: "## S-2: One server-rendered web app": not a "## S-01: decision" heading']],
  ['a repeated spine ID', (dir) => edit(dir, 'spine.md', (s) => s.replace('## S-03:', '## S-02:')), ['spine.md: S-02: heading: ID appears more than once']],
  ['an empty decision', (dir) => edit(dir, 'spine.md', (s) => s.replace(/(## S-03: .*\n)[^#]*/, '$1')), ['spine.md: S-03: decision: empty section']],
  ['a spine with no decisions', (dir) => writeFileSync(join(dir, 'spine.md'), '# Toolshed - architecture spine\n'), ['spine.md: no decisions']],
  ['a decision with no Kind line', (dir) => edit(dir, 'spine.md', (s) => s.replace('Kind: how state changes\n', '')), ['spine.md: S-01: Kind: missing line']],
  ['a kind outside the six', (dir) => edit(dir, 'spine.md', (s) => s.replace('Kind: stack\n', 'Kind: security\n')),
    ['spine.md: S-04: Kind: "security" is not one of the six kinds']],
  ['a second Kind line', (dir) => edit(dir, 'spine.md', (s) => s.replace('Kind: design approach\n', 'Kind: design approach\nKind: stack\n')),
    ['spine.md: S-02: Kind: line appears more than once']],
  // The Kind line isn't the decision, so a body of only that line gets the empty line and no Kind line.
  ['a decision whose body is only its Kind line', (dir) => edit(dir, 'spine.md', (s) => s.replace(/(## S-05: .*\nKind: hosting\n)[^#]*/, '$1\n')),
    ['spine.md: S-05: decision: empty section']],
  ['a one-digit epic heading', (dir) => edit(dir, 'epics.md', (s) => s.replace('## E-03:', '## E-3:')),
    ['epics.md: "## E-3: Reminders": not a "## E-01: name" heading']],
  ['a bad ID in an epic field', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => s.replace('**Requirements:** LOAN-03', '**Requirements:** loan-3'))),
    ['epics.md: E-03: Requirements: "loan-3" is not a requirement ID']],
  ['an empty epic field', (dir) => edit(dir, 'epics.md', inEpic('E-01', (s) => s.replace('**Depends on:** None', '**Depends on:**'))),
    ['epics.md: E-01: Depends on: empty field']],
  ['a repeated epic field', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => `${s}**Outcome:** again\n`)),
    ['epics.md: E-03: Outcome: field appears more than once']],
  ['epic fields out of order', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => s.replace(/(\*\*Outcome:\*\*.*\n)(\*\*Boundaries:\*\*.*\n)/, '$2$1'))),
    ['epics.md: E-03: fields: out of order, expected Outcome, Boundaries, Done when, Depends on, Requirements, Spine decisions']],
  ['text before the Outcome line', (dir) => edit(dir, 'epics.md', inEpic('E-01', (s) => s.replace('**Outcome:**', 'Intro.\nMore intro.\n**Outcome:**'))),
    ['epics.md: E-01: Outcome: text before the **Outcome:** line']],
  // FORMAT.md keeps the tag off every heading line, ID headings included.
  ['a tagged spine heading', (dir) => edit(dir, 'spine.md', (s) => s.replace(/^(## S-01: .*)$/m, '$1 [ASSUMPTION]')),
    ['spine.md: "## S-01: Loans are an append-only event log [ASSUMPTION]": not a "## S-01: decision" heading']],
  ['a tagged epic heading', (dir) => edit(dir, 'epics.md', (s) => s.replace('## E-01: Catalog', '## E-01: Catalog [ASSUMPTION]')),
    ['epics.md: "## E-01: Catalog [ASSUMPTION]": not a "## E-01: name" heading']],
  // A tag with nothing to mark is no content.
  ['a section holding only the tag', (dir) => edit(dir, 'brief.md', (s) => s.replace(/(## Scope\n)[^#]*/, '$1[ASSUMPTION]\n\n')),
    ['brief.md: Scope: empty section']],
  // Prose is not a requirement: each requirement section needs one ID'd bullet.
  ['a Requirements section with only prose', (dir) => edit(dir, 'prd.md', proseRequirements), ['prd.md: Requirements: no "- **CAT-01**: text" requirement']],
  ['a Non-functional requirements section with only prose',
    (dir) => edit(dir, 'prd.md', (s) => s.replace(/(## Non-functional requirements\n)[^#]*/, '$1Checkouts stay quick on a phone.\n\n')),
    ['prd.md: Non-functional requirements: no "- **CAT-01**: text" requirement']],
  ['a requirement section whose only bullet is malformed',
    (dir) => edit(dir, 'prd.md', (s) => s.replace(/(## Non-functional requirements\n)[^#]*/, '$1- NFR-01: Checkouts stay quick.\n\n')),
    ['prd.md: Non-functional requirements: "- NFR-01: Checkouts stay quick." is not a "- **CAT-01**: text" requirement',
      'prd.md: Non-functional requirements: no "- **CAT-01**: text" requirement']],
  ['an epic field holding only the tag', (dir) => edit(dir, 'epics.md', inEpic('E-01', (s) => s.replace(/^\*\*Outcome:\*\*.*$/m, '**Outcome:** [ASSUMPTION]'))),
    ['epics.md: E-01: Outcome: empty field']],
  ['an epic with 6 requirement IDs', (dir) => edit(dir, 'epics.md', epicLimits.sixIds[0]), [epicLimits.sixIds[1]]],
  ['an epic with 1 done-when item', (dir) => edit(dir, 'epics.md', epicLimits.oneItem[0]), [epicLimits.oneItem[1]]],
  ['an epic with 6 done-when items', (dir) => edit(dir, 'epics.md', epicLimits.sixItems[0]), [epicLimits.sixItems[1]]],
  // The one-line form: label-line text is no item, so this done-when has none.
  ['a done-when only on its label line', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => s.replace(/\*\*Done when:\*\*\n- (.*)\n- .*\n/, '**Done when:** $1\n'))),
    ['epics.md: E-03: Done when: 0 items, expected 2 to 5', noIntegrated('E-03')]],
  ['an epic with no integrated item', (dir) => edit(dir, 'epics.md', inEpic('E-02', (s) => s.replace(INTEGRATED, '- Everything works.\n'))), [noIntegrated('E-02')]],
  // Exact words: a tag on the end makes it another item.
  ['an integrated item with a tag on it', (dir) => edit(dir, 'epics.md', inEpic('E-01', (s) => s.replace(INTEGRATED, `${INTEGRATED.trimEnd()} [ASSUMPTION]\n`))),
    [noIntegrated('E-01')]],
  ['an epic depending on a later one', (dir) => edit(dir, 'epics.md', epicLimits.laterEpic[0]), [epicLimits.laterEpic[1]]],
  ['an epic depending on an ID no epic has', (dir) => edit(dir, 'epics.md', inEpic('E-02', (s) => s.replace('**Depends on:** E-01', '**Depends on:** E-09'))),
    ['epics.md: E-02: Depends on: "E-09" is not an epic earlier in the file']],
  // Quote-or-tag: the user's words under it, or the tag on it.
  ['a requirement with neither a quote nor a tag', (dir) => edit(dir, 'prd.md', (s) => s.replace('  > a catalog members can look at from home\n', '')),
    [`prd.md: CAT-02: Requirements: ${UNSOURCED}`]],
  ['a non-functional requirement with neither a quote nor a tag',
    (dir) => edit(dir, 'prd.md', (s) => s.replace('visible only to volunteers. [ASSUMPTION]', 'visible only to volunteers.')),
    [`prd.md: NFR-02: Non-functional requirements: ${UNSOURCED}`]],
  ['a quote that is not indented under its bullet', (dir) => edit(dir, 'prd.md', (s) => s.replace('  > check tools out and back in', '> check tools out and back in')),
    [`prd.md: LOAN-02: Requirements: ${UNSOURCED}`]],
  ['a non-goal with neither a quote nor a tag', (dir) => edit(dir, 'prd.md', (s) => s.replace("  > it's free for members, and none of us has time to deal with money\n", '')),
    [`prd.md: Non-goals: "- It won't charge fees, because the library is free to its members and handling money is work the volunteers don't have time for." has ${UNSOURCED}`]],
  ['a decision with neither a quote nor a tag', (dir) => edit(dir, 'spine.md', (s) => s.replace('one SQLite database file. [ASSUMPTION]', 'one SQLite database file.')),
    ['spine.md: S-04: decision: no "> " quote and no [ASSUMPTION] tag']],
  // A retired ID stays retired, in each file that has a Retired line.
  ['a retired requirement ID in use again', (dir) => edit(dir, 'prd.md', (s) => s.replace('## Requirements\n', '## Requirements\nRetired: CAT-03, NFR-02\n')),
    ['prd.md: NFR-02: Retired: a retired ID is in use again']],
  ['a retired decision ID in use again', (dir) => edit(dir, 'spine.md', (s) => s.replace(/^(# .*\n)/, '$1Retired: S-02\n')),
    ['spine.md: S-02: Retired: a retired ID is in use again']],
  ['a retired epic ID in use again', (dir) => edit(dir, 'epics.md', (s) => s.replace(/^(# .*\n)/, '$1Retired: E-02, E-09\n')),
    ['epics.md: E-02: Retired: a retired ID is in use again']],
  // The trace: every ID an epic names is declared beside it, and nothing declared is left out.
  ['an epic naming a requirement the PRD does not declare', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => s.replace('**Requirements:** LOAN-03', '**Requirements:** LOAN-09'))),
    ['epics.md: E-03: Requirements: "LOAN-09" is not a requirement in prd.md', 'epics.md: LOAN-03: Requirements: no epic lists this requirement']],
  ['a requirement on two epics', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => s.replace('**Requirements:** LOAN-03', '**Requirements:** LOAN-03, CAT-01'))),
    ['epics.md: CAT-01: Requirements: listed more than once (E-01, E-03)']],
  ['an epic naming a retired requirement', (dir) => edit(dir, 'prd.md', (s) => s.replace('## Requirements\n', '## Requirements\nRetired: LOAN-03\n')
    .replace("- **LOAN-03**: A member gets an email reminder the day before a loan is due.\n  > a reminder when something's due\n", '')),
  ['epics.md: E-03: Requirements: "LOAN-03" is not a requirement in prd.md']],
  ['an epic citing a decision the spine does not hold', (dir) => edit(dir, 'epics.md', inEpic('E-01', (s) => s.replace('S-05, S-06', 'S-05, S-09'))),
    ['epics.md: E-01: Spine decisions: "S-09" is not a decision in spine.md']],
  ['a decision no epic cites', (dir) => edit(dir, 'spine.md', uncited), ['epics.md: S-07: Spine decisions: no epic cites this decision']],
  ['an epic leaving out the stack decision', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => s.replace('S-03, S-04, S-05', 'S-03, S-05'))),
    ['epics.md: E-03: Spine decisions: missing S-04, a stack decision every epic cites']],
  ['an epic citing no decision under a spine that has some', (dir) => edit(dir, 'epics.md', inEpic('E-03', (s) => s.replace(/^\*\*Spine decisions:\*\*.*$/m, '**Spine decisions:** None'))),
    ['epics.md: E-03: Spine decisions: missing S-02, a design approach decision every epic cites',
      'epics.md: E-03: Spine decisions: missing S-04, a stack decision every epic cites',
      'epics.md: E-03: Spine decisions: missing S-05, a hosting decision every epic cites']],
];

for (const [name, breakIt, expected] of cases) {
  test(`${name} fails, naming what is wrong`, (t) => {
    const dir = copy(t);
    breakIt(dir);
    assert.deepEqual(checkDir(dir), expected);
  });
}

// FORMAT.md promises Cadence's reader this line, so the bullet reader has to keep calling it prose.
test('a Retired line under Requirements passes the full check and --prd', (t) => {
  const dir = copy(t);
  edit(dir, 'prd.md', (s) => s.replace('## Requirements\n', '## Requirements\nRetired: CAT-03, LOAN-04\n'));
  assert.deepEqual(checkDir(dir), []);
  const r = run('--prd', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), PRD_OK_LINE);
});

// The spine's Retired line sits above the first decision, where no rule reads.
test('a Retired line under the spine title passes the full check and --spine', (t) => {
  const dir = copy(t);
  edit(dir, 'spine.md', (s) => s.replace(/^(# .*\n)/, '$1\nRetired: S-07, S-08\n'));
  assert.deepEqual(checkDir(dir), []);
  const r = run('--spine', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), SPINE_OK_LINE);
});

// A split-off epic takes the next unused number wherever it sits, so position decides, not the number.
test('an epic may depend on a higher-numbered epic placed before it', (t) => {
  const dir = copy(t);
  const e04 = `## E-04: Categories\n**Outcome:** Volunteers group tools into categories.\n**Boundaries:** Categories only.\n**Done when:**\n`
    + `- A volunteer can add a category.\n${INTEGRATED}**Depends on:** E-01\n**Requirements:** CAT-02\n**Spine decisions:** S-02, S-04, S-05\n\n`;
  // CAT-02 moves to the new epic, since a requirement sits on exactly one.
  edit(dir, 'epics.md', (s) => s.replace('## E-02: Lending', `${e04}## E-02: Lending`).replace('**Depends on:** E-01\n**Requirements:** LOAN-01', '**Depends on:** E-04\n**Requirements:** LOAN-01')
    .replace('**Requirements:** CAT-01, CAT-02', '**Requirements:** CAT-01'));
  assert.deepEqual(checkDir(dir), []);
});

// The epics' Retired line sits above the first epic too; after the last one it would join that epic's last field.
test('a Retired line under the epics title passes the full check and --epics', (t) => {
  const dir = copy(t);
  edit(dir, 'epics.md', (s) => s.replace(/^(# .*\n)/, '$1\nRetired: E-07, E-08\n'));
  assert.deepEqual(checkDir(dir), []);
  const r = run('--epics', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), EPICS_OK_LINE);
});

test('a missing or non-directory argument exits 2', () => {
  const none = run();
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: node lib\/check\.mjs \[--brief \| --prd \| --spine \| --epics \| --stale \| --ids \| --cadence \| --designs \| --files\] <dir>/);
  const file = run(join(samples, 'brief.md'));
  assert.equal(file.status, 2);
  assert.match(file.stderr, /is not a directory/);
});

test('--brief on the samples exits 0 with the brief line', () => {
  const r = run('--brief', samples);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), BRIEF_OK_LINE);
});

test('--brief passes a folder holding only the brief', (t) => {
  const r = run('--brief', only(t, 'brief.md'));
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), BRIEF_OK_LINE);
});

test('--brief on a brief missing a section exits 1, naming only that section', (t) => {
  const dir = only(t, 'brief.md');
  edit(dir, 'brief.md', (s) => s.replace(/## Vision\n[^#]*/, ''));
  const r = run('--brief', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'brief.md: Vision: missing section');
});

test('--brief on a folder with no brief exits 1 with a missing file', (t) => {
  const r = run('--brief', temp(t));
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'brief.md: missing file');
});

test('the full check still wants all four files when only the brief is there', (t) => {
  const r = run(only(t, 'brief.md'));
  assert.equal(r.status, 1);
  assert.deepEqual(r.stdout.trim().split('\n'), ['prd.md: missing file', 'spine.md: missing file', 'epics.md: missing file']);
});

test('--brief with no directory exits 2', () => {
  const r = run('--brief');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage:/);
});

test('--prd on the samples exits 0 with the PRD line', () => {
  const r = run('--prd', samples);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), PRD_OK_LINE);
});

test('--prd passes a folder holding only the PRD', (t) => {
  const r = run('--prd', only(t, 'prd.md'));
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), PRD_OK_LINE);
});

test('--prd on a PRD missing a section exits 1, naming only that section', (t) => {
  const dir = only(t, 'prd.md');
  edit(dir, 'prd.md', (s) => s.replace(/## Non-goals\n[^#]*/, ''));
  const r = run('--prd', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'prd.md: Non-goals: missing section');
});

test('--prd on a folder with no PRD exits 1 with a missing file', (t) => {
  const r = run('--prd', temp(t));
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'prd.md: missing file');
});

test('--prd with no directory exits 2', () => {
  const r = run('--prd');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage:/);
});

test('--prd on a PRD whose Requirements hold only prose exits 1, naming Requirements', (t) => {
  const dir = only(t, 'prd.md');
  edit(dir, 'prd.md', proseRequirements);
  const r = run('--prd', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'prd.md: Requirements: no "- **CAT-01**: text" requirement');
});

test('--spine on the samples exits 0 with the spine line', () => {
  const r = run('--spine', samples);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), SPINE_OK_LINE);
});

test('--spine passes a folder holding only the spine', (t) => {
  const r = run('--spine', only(t, 'spine.md'));
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), SPINE_OK_LINE);
});

// The three faults the spine step has to catch before the epics exist.
for (const [name, change, expected] of [
  ['no Kind line', (s) => s.replace('Kind: how state changes\n', ''), 'spine.md: S-01: Kind: missing line'],
  ['a kind outside the six', (s) => s.replace('Kind: stack\n', 'Kind: security\n'), 'spine.md: S-04: Kind: "security" is not one of the six kinds'],
  ['an empty body', (s) => s.replace(/(## S-05: .*\nKind: hosting\n)[^#]*/, '$1\n'), 'spine.md: S-05: decision: empty section'],
]) {
  test(`--spine on a decision with ${name} exits 1, naming the decision and the problem`, (t) => {
    const dir = only(t, 'spine.md');
    edit(dir, 'spine.md', change);
    const r = run('--spine', dir);
    assert.equal(r.status, 1);
    assert.equal(r.stdout.trim(), expected);
  });
}

test('--spine on a folder with no spine exits 1 with a missing file', (t) => {
  const r = run('--spine', temp(t));
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'spine.md: missing file');
});

test('--spine with no directory exits 2', () => {
  const r = run('--spine');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage:/);
});

test('--epics on the samples exits 0 with the epics line', () => {
  const r = run('--epics', samples);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), EPICS_OK_LINE);
});

test('--epics passes a folder holding only the epics', (t) => {
  const r = run('--epics', only(t, 'epics.md'));
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), EPICS_OK_LINE);
});

test('--epics on an epic missing Done when exits 1, naming the epic and the field', (t) => {
  const dir = only(t, 'epics.md');
  edit(dir, 'epics.md', inEpic('E-02', (s) => s.replace(/^\*\*Done when:\*\*.*\n/m, '')));
  const r = run('--epics', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'epics.md: E-02: Done when: missing field');
});

// The limits fail closed through the step's own mode, not just the full check.
for (const [name, [change, expected]] of Object.entries(epicLimits)) {
  test(`--epics on an epic over a limit (${name}) exits 1, naming the epic and the field`, (t) => {
    const dir = only(t, 'epics.md');
    edit(dir, 'epics.md', change);
    const r = run('--epics', dir);
    assert.equal(r.status, 1);
    assert.equal(r.stdout.trim(), expected);
  });
}

const strayRequirement = inEpic('E-03', (s) => s.replace('**Requirements:** LOAN-03', '**Requirements:** LOAN-09'));

test('--epics traces into the prd.md and spine.md beside it, and exits 1 naming each stray ID', (t) => {
  const dir = copy(t);
  edit(dir, 'epics.md', strayRequirement);
  edit(dir, 'spine.md', uncited);
  const r = run('--epics', dir);
  assert.equal(r.status, 1);
  assert.deepEqual(r.stdout.trim().split('\n'), [
    'epics.md: E-03: Requirements: "LOAN-09" is not a requirement in prd.md',
    'epics.md: LOAN-03: Requirements: no epic lists this requirement',
    'epics.md: S-07: Spine decisions: no epic cites this decision',
  ]);
});

test('--epics traces into whichever of the two is there', (t) => {
  const dir = only(t, 'epics.md');
  cpSync(join(samples, 'spine.md'), join(dir, 'spine.md'));
  edit(dir, 'epics.md', strayRequirement);
  edit(dir, 'spine.md', uncited);
  const r = run('--epics', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'epics.md: S-07: Spine decisions: no epic cites this decision');
});

// The epics step can only edit epics.md, so a PRD it can't trust must not hand it a problem it can't fix.
test("--epics runs no trace into a PRD that fails its own rules, or one it can't read", (t) => {
  const broken = copy(t);
  edit(broken, 'prd.md', (s) => s.replace('- **LOAN-03**:', '- **LOAN-03:**'));
  const r = run('--epics', broken);
  assert.equal(r.status, 0, r.stdout);
  assert.equal(r.stdout.trim(), EPICS_OK_LINE);
  const folder = copy(t);
  rmSync(join(folder, 'prd.md'));
  mkdirSync(join(folder, 'prd.md'));
  edit(folder, 'epics.md', strayRequirement);
  const unread = run('--epics', folder);
  assert.equal(unread.status, 0, unread.stdout);
  assert.equal(unread.stdout.trim(), EPICS_OK_LINE);
});

// A PRD missing a quote still declares its IDs, so the trace goes ahead.
test('--epics still traces into a PRD whose only fault is a missing quote', (t) => {
  const dir = copy(t);
  edit(dir, 'prd.md', (s) => s.replace('  > a catalog members can look at from home\n', ''));
  edit(dir, 'epics.md', strayRequirement);
  const r = run('--epics', dir);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /"LOAN-09" is not a requirement in prd\.md/);
});

test('--prd and --spine hold quote-or-tag on their own file', (t) => {
  const dir = copy(t);
  edit(dir, 'prd.md', (s) => s.replace('  > a catalog members can look at from home\n', ''));
  edit(dir, 'spine.md', (s) => s.replace('one SQLite database file. [ASSUMPTION]', 'one SQLite database file.'));
  const prd = run('--prd', dir);
  assert.equal(prd.status, 1);
  assert.equal(prd.stdout.trim(), `prd.md: CAT-02: Requirements: ${UNSOURCED}`);
  const spine = run('--spine', dir);
  assert.equal(spine.status, 1);
  assert.equal(spine.stdout.trim(), 'spine.md: S-04: decision: no "> " quote and no [ASSUMPTION] tag');
});

test('--epics on a folder with no epics exits 1 with a missing file', (t) => {
  const r = run('--epics', temp(t));
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'epics.md: missing file');
});

test('--epics with no directory exits 2', () => {
  const r = run('--epics');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /usage:/);
});

const DOCS = ['brief.md', 'prd.md', 'spine.md', 'epics.md'];

// The samples with every stamp taken out, so these tests mean the same whether the samples carry stamps or not.
function stripped(t, files = DOCS) {
  const dir = temp(t);
  for (const file of files) {
    writeFileSync(join(dir, file), readFileSync(join(samples, file), 'utf8').replace(/^Built from:.*\r?\n/gm, ''));
  }
  return dir;
}

// Worked out here and never through the module, so a wrong hash in check.mjs can't agree with itself.
const hash = (dir, file) => createHash('sha256').update(readFileSync(join(dir, file))).digest('hex').slice(0, 16);
const stampLine = (parent, h) => `Built from: ${parent} sha256:${h}`;
const underTitle = (line) => (s) => s.replace(/^# .*\n/, (title) => `${title}${line}\n`);
const staleLines = (stdout) => stdout.split('\n').filter((l) => l.startsWith('stale: '));
const OLD = '0'.repeat(16);

test('--stale on unstamped samples exits 0 with no stale link and the stamp each step records', (t) => {
  const dir = stripped(t);
  const r = run('--stale', dir);
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trim().split('\n'), [
    STALE_OK_LINE,
    `stamp for prd.md: ${stampLine('brief.md', hash(dir, 'brief.md'))}`,
    `stamp for spine.md: ${stampLine('prd.md', hash(dir, 'prd.md'))}`,
    `stamp for epics.md: ${stampLine('spine.md', hash(dir, 'spine.md'))}`,
  ]);
});

test("--stale reads a PRD stamped with the brief's hash fresh, and stale after one changed byte in the brief", (t) => {
  const dir = stripped(t);
  edit(dir, 'prd.md', underTitle(stampLine('brief.md', hash(dir, 'brief.md'))));
  const fresh = run('--stale', dir);
  assert.equal(fresh.status, 0);
  assert.equal(fresh.stdout.split('\n')[0], STALE_OK_LINE);
  edit(dir, 'brief.md', (s) => s.replace('drills', 'drillz'));
  const r = run('--stale', dir);
  assert.equal(r.status, 1);
  assert.deepEqual(staleLines(r.stdout), ['stale: prd.md was built from an earlier brief.md']);
});

// Past its stamp the PRD never changes here, so only a hash over the stamp line carries the change down.
test('--stale reads a spine stale once the PRD it was built from takes a new stamp', (t) => {
  const dir = stripped(t);
  edit(dir, 'prd.md', underTitle(stampLine('brief.md', hash(dir, 'brief.md'))));
  edit(dir, 'spine.md', underTitle(stampLine('prd.md', hash(dir, 'prd.md'))));
  const fresh = run('--stale', dir);
  assert.equal(fresh.status, 0);
  assert.deepEqual(staleLines(fresh.stdout), []);
  edit(dir, 'brief.md', (s) => s.replace('drills', 'drillz'));
  edit(dir, 'prd.md', (s) => s.replace(/^Built from: .*$/m, stampLine('brief.md', hash(dir, 'brief.md'))));
  const r = run('--stale', dir);
  assert.equal(r.status, 1);
  assert.deepEqual(staleLines(r.stdout), ['stale: spine.md was built from an earlier prd.md']);
});

test('--stale prints two stale links in chain order', (t) => {
  const dir = stripped(t);
  edit(dir, 'epics.md', underTitle(stampLine('spine.md', OLD)));
  edit(dir, 'prd.md', underTitle(stampLine('brief.md', OLD)));
  const r = run('--stale', dir);
  assert.equal(r.status, 1);
  assert.deepEqual(staleLines(r.stdout), ['stale: prd.md was built from an earlier brief.md', 'stale: epics.md was built from an earlier spine.md']);
});

test('--stale on a folder holding only the brief exits 0 with only the PRD stamp', (t) => {
  const dir = stripped(t, ['brief.md']);
  const r = run('--stale', dir);
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trim().split('\n'), [STALE_OK_LINE, `stamp for prd.md: ${stampLine('brief.md', hash(dir, 'brief.md'))}`]);
});

test('--stale reads unstamped documents fresh after their parents change', (t) => {
  const dir = stripped(t);
  edit(dir, 'brief.md', (s) => s.replace('drills', 'drillz'));
  edit(dir, 'prd.md', (s) => `${s}\n`);
  edit(dir, 'spine.md', (s) => `${s}\n`);
  const r = run('--stale', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.split('\n')[0], STALE_OK_LINE);
});

test('--stale with no directory or a file for one exits 2', () => {
  const none = run('--stale');
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: node lib\/check\.mjs \[--brief \| --prd \| --spine \| --epics \| --stale \| --ids \| --cadence \| --designs \| --files\] <dir>/);
  const file = run('--stale', join(samples, 'brief.md'));
  assert.equal(file.status, 2);
  assert.match(file.stderr, /is not a directory/);
});

// Toolshed's REQUIREMENTS.md after v1.0, laid out the way Cadence writes it.
const PROJECT = join(samples, 'prd-past-project', 'planning');

function project(t) {
  const dir = temp(t);
  cpSync(PROJECT, dir, { recursive: true });
  return dir;
}

// Every path under dir with its bytes, so a stray write or a new file shows up as a difference; a folder has none.
const snapshot = (dir) => readdirSync(dir, { recursive: true }).map(String).sort()
  .map((p) => [p, statSync(join(dir, p)).isDirectory() ? 'folder' : readFileSync(join(dir, p)).toString('base64')]);

test("--ids prints each prefix's highest number in REQUIREMENTS.md, sorted, and exits 0", (t) => {
  const r = run('--ids', project(t));
  assert.equal(r.status, 0);
  // Each line is a wrong scan's tell: CAT-4 is one digit, LOAN-07 sits only in Out of Scope, 2FA opens with a digit,
  // GH-9 against GH-12 is a string compare, and no 2026, S or E means dates and one-letter prefixes stay out.
  assert.deepEqual(r.stdout.trim().split('\n'), [
    'highest for 2FA: 2',
    'highest for CAT: 4',
    'highest for GH: 12',
    'highest for LOAN: 7',
    'highest for NFR: 4',
    'highest for SMS: 1',
  ]);
});

test('--ids leaves the folder and REQUIREMENTS.md byte for byte as they were', (t) => {
  const dir = project(t);
  const before = snapshot(dir);
  assert.equal(run('--ids', dir).status, 0);
  assert.deepEqual(snapshot(dir), before);
});

test('--ids on a folder with no REQUIREMENTS.md, or one with no ID, exits 0 with no project IDs', (t) => {
  const none = run('--ids', temp(t));
  assert.equal(none.status, 0);
  assert.equal(none.stdout.trim(), NO_IDS_LINE);
  const dir = temp(t);
  // A date, a one-letter prefix, lowercase and a nine-letter run: none of them is an ID, nor any piece of them.
  writeFileSync(join(dir, 'REQUIREMENTS.md'), '# Requirements\n\nDefined 2026-03-02. S-05 picked cat-01 over ABCDEFGHI-01.\n');
  const prose = run('--ids', dir);
  assert.equal(prose.status, 0);
  assert.equal(prose.stdout.trim(), NO_IDS_LINE);
});

test('--ids on a REQUIREMENTS.md it cannot read exits 1, naming the file', (t) => {
  const dir = temp(t);
  mkdirSync(join(dir, 'REQUIREMENTS.md'));
  const r = run('--ids', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), 'REQUIREMENTS.md: cannot read (EISDIR)');
});

test('--ids with no directory or a file for one exits 2', () => {
  const none = run('--ids');
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: node lib\/check\.mjs \[--brief \| --prd \| --spine \| --epics \| --stale \| --ids \| --cadence \| --designs \| --files\] <dir>/);
  const file = run('--ids', join(PROJECT, 'REQUIREMENTS.md'));
  assert.equal(file.status, 2);
  assert.match(file.stderr, /is not a directory/);
});

// A .planning folder holding just the named files, each with a line in it.
function planning(t, ...files) {
  const dir = temp(t);
  for (const f of files) {
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), `# ${f}\n`);
  }
  return dir;
}

test('--cadence names the path: agile beats PROJECT.md, PROJECT.md alone is old, neither is none, and nothing changes', (t) => {
  for (const [files, want] of [
    [['agile/project.md'], 'cadence: agile'],
    [['agile/project.md', 'PROJECT.md'], 'cadence: agile'],
    [['PROJECT.md'], 'cadence: old'],
    [[], 'cadence: none'],
  ]) {
    const dir = planning(t, ...files);
    const before = snapshot(dir);
    const r = run('--cadence', dir);
    assert.equal(r.status, 0, files.join(', '));
    assert.equal(r.stdout.trim(), want, files.join(', '));
    assert.deepEqual(snapshot(dir), before);
  }
});

test('--cadence counts only a file: an agile folder with no project.md, or a file named agile, is not the new path', (t) => {
  const empty = planning(t, 'PROJECT.md');
  mkdirSync(join(empty, 'agile'));
  assert.equal(run('--cadence', empty).stdout.trim(), 'cadence: old');
  const flat = planning(t, 'agile');
  assert.equal(run('--cadence', flat).stdout.trim(), 'cadence: none');
  const folder = planning(t);
  mkdirSync(join(folder, 'agile', 'project.md'), { recursive: true });
  assert.equal(run('--cadence', folder).stdout.trim(), 'cadence: none');
});

test('--cadence on a folder it cannot look inside exits 1, naming the file', { skip: process.getuid?.() === 0 && 'root reads anything' }, (t) => {
  const dir = planning(t);
  mkdirSync(join(dir, 'agile'), { mode: 0o000 });
  let r;
  try {
    r = run('--cadence', dir);
  } finally {
    // before temp's cleanup, which can't remove a folder it can't open
    chmodSync(join(dir, 'agile'), 0o700);
  }
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), `${join('agile', 'project.md')}: cannot read (EACCES)`);
});

// Cadence's own marker, as it writes it for a project on the agile path.
const AGILE_MARKER = '{"layout": 3, "path": "agile"}\n';

// A planning folder that also has records/state.json, holding the given text.
function marked(t, state, ...files) {
  const dir = planning(t, 'records/state.json', ...files);
  writeFileSync(join(dir, 'records', 'state.json'), state);
  return dir;
}

test('--cadence takes the agile marker in records/state.json with no agile/project.md there, and changes nothing', (t) => {
  const dir = marked(t, AGILE_MARKER);
  const before = snapshot(dir);
  const r = run('--cadence', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), 'cadence: agile');
  assert.deepEqual(snapshot(dir), before);
});

test("--cadence goes on to PROJECT.md when records/state.json parses but doesn't name the agile path", (t) => {
  for (const state of ['{"layout": 3}', '{"layout": 3, "path": "old"}', '["agile"]', 'null']) {
    const r = run('--cadence', marked(t, state, 'PROJECT.md'));
    assert.equal(r.status, 0, state);
    assert.equal(r.stdout.trim(), 'cadence: old', state);
  }
});

test('--cadence on a records/state.json it cannot read exits 1, naming it, whatever else is there', (t) => {
  const marker = join('records', 'state.json');
  const folder = planning(t, 'PROJECT.md');
  mkdirSync(join(folder, marker), { recursive: true });
  for (const [dir, why] of [
    [folder, 'EISDIR'],
    [marked(t, '{"layout": 3,'), 'not JSON'],
    [marked(t, '{"layout": 3,', 'agile/project.md'), 'not JSON'],
  ]) {
    const r = run('--cadence', dir);
    assert.equal(r.status, 1);
    assert.equal(r.stdout.trim(), `${marker}: cannot read (${why})`);
  }
});

test('--cadence with no directory or a file for one exits 2', (t) => {
  const none = run('--cadence');
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: node lib\/check\.mjs \[--brief \| --prd \| --spine \| --epics \| --stale \| --ids \| --cadence \| --designs \| --files\] <dir>/);
  const file = run('--cadence', join(planning(t, 'PROJECT.md'), 'PROJECT.md'));
  assert.equal(file.status, 2);
  assert.match(file.stderr, /is not a directory/);
});

// The new path's requirements file as Cadence writes it: rows, then deferred rows, then the earlier releases' highest.
const AGILE_REQUIREMENTS = `# Requirements

## Requirements

- **HAND-01**: Seldon treats a project on the new path as under Cadence.
- **HAND-03**: Seldon hands off the new path's start command.

## Deferred

- **MOD-04**: Prefix bare stems only on a Cadence turn (dropped from v3.8.0 on 2026-10-04)

## Highest IDs of earlier releases

- CUT-08
- NFR-04
`;

test('--ids on the new path reads agile/REQUIREMENTS.md, deferred rows and earlier releases included, and not the file beside it', (t) => {
  const dir = planning(t, 'agile/project.md');
  writeFileSync(join(dir, 'agile', 'REQUIREMENTS.md'), AGILE_REQUIREMENTS);
  // the old path's file left beside it, higher on HAND and with a prefix of its own, must not count
  writeFileSync(join(dir, 'REQUIREMENTS.md'), '- **HAND-50**: old\n- **ZZZ-99**: old\n');
  const before = snapshot(dir);
  const r = run('--ids', dir);
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trim().split('\n'), [
    'highest for CUT: 8',
    'highest for HAND: 3',
    'highest for MOD: 4',
    'highest for NFR: 4',
  ]);
  assert.deepEqual(snapshot(dir), before);
});

test('--ids on a project with only the agile marker reads agile/REQUIREMENTS.md and not the file beside it', (t) => {
  const dir = marked(t, AGILE_MARKER, 'agile/REQUIREMENTS.md', 'REQUIREMENTS.md');
  writeFileSync(join(dir, 'agile', 'REQUIREMENTS.md'), '- **HAND-03**: new\n');
  writeFileSync(join(dir, 'REQUIREMENTS.md'), '- **HAND-50**: old\n');
  const r = run('--ids', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), 'highest for HAND: 3');
});

test('--ids on the new path with no agile/REQUIREMENTS.md has no project IDs, and one it cannot read exits 1, naming it', (t) => {
  const none = planning(t, 'agile/project.md', 'REQUIREMENTS.md');
  writeFileSync(join(none, 'REQUIREMENTS.md'), '- **HAND-50**: old\n');
  const empty = run('--ids', none);
  assert.equal(empty.status, 0);
  assert.equal(empty.stdout.trim(), NO_IDS_LINE);
  const dir = planning(t, 'agile/project.md');
  mkdirSync(join(dir, 'agile', 'REQUIREMENTS.md'));
  const r = run('--ids', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), `${join('agile', 'REQUIREMENTS.md')}: cannot read (EISDIR)`);
});

test('--ids on the new path counts each closed release under agile/releases/, with or without an open release', (t) => {
  // between releases, the state a design is handed off in: the close moved the file and nothing replaced it
  const between = planning(t, 'agile/project.md');
  mkdirSync(join(between, 'agile', 'releases', '4.4'), { recursive: true });
  mkdirSync(join(between, 'agile', 'releases', '4.5'), { recursive: true });
  writeFileSync(join(between, 'agile', 'releases', '4.4', 'REQUIREMENTS.md'), '- **OLD-07**: shipped in 4.4\n- **HAND-09**');
  writeFileSync(join(between, 'agile', 'releases', '4.5', 'REQUIREMENTS.md'), AGILE_REQUIREMENTS);
  // a stray file and a release folder with no requirements file are passed over, not refused
  writeFileSync(join(between, 'agile', 'releases', 'notes.md'), '- **ZZZ-99**: not a release\n');
  mkdirSync(join(between, 'agile', 'releases', '4.3'));
  const before = snapshot(between);
  const r = run('--ids', between);
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trim().split('\n'), [
    'highest for CUT: 8',
    'highest for HAND: 9',
    'highest for MOD: 4',
    'highest for NFR: 4',
    'highest for OLD: 7',
  ]);
  assert.deepEqual(snapshot(between), before);
  writeFileSync(join(between, 'agile', 'REQUIREMENTS.md'), '- **HAND-12**: the open release\n');
  const open = run('--ids', between);
  assert.equal(open.status, 0);
  assert.ok(open.stdout.split('\n').includes('highest for HAND: 12'), open.stdout);
  assert.ok(open.stdout.split('\n').includes('highest for OLD: 7'), open.stdout);
});

// Cadence's epic record, with the free text that sits beside the list; no requirements means an epic from before the list.
function epic(dir, id, requirements) {
  mkdirSync(join(dir, 'agile', 'epics', id), { recursive: true });
  writeFileSync(join(dir, 'agile', 'epics', id, 'epic.json'), JSON.stringify({
    id, name: 'Catalog', outcome: 'Each photo is stored under its SHA-256.', requirements, spine_decisions: ['UTF-8 everywhere'],
  }));
}

test("--ids on the new path counts each epic record's requirements list, with or without agile/REQUIREMENTS.md", (t) => {
  const dir = marked(t, AGILE_MARKER);
  epic(dir, 'E-01', ['CAT-12', 'LOAN-03', 'NFR-02']);
  epic(dir, 'E-02', ['CAT-02', 'LOAN-05', 'OLD-01']);
  mkdirSync(join(dir, 'agile', 'releases', '1.0'), { recursive: true });
  writeFileSync(join(dir, 'agile', 'releases', '1.0', 'REQUIREMENTS.md'), '- **OLD-07**: shipped in 1.0\n- **CAT-03**: shipped in 1.0\n');
  // passed over, not refused: an epic with no list, a record that's no object, an empty epic folder and a stray file
  epic(dir, 'E-03');
  epic(dir, 'E-04');
  writeFileSync(join(dir, 'agile', 'epics', 'E-04', 'epic.json'), 'null');
  mkdirSync(join(dir, 'agile', 'epics', 'E-05'));
  writeFileSync(join(dir, 'agile', 'epics', 'notes.json'), '{"requirements": ["ZZZ-99"]}');
  const before = snapshot(dir);
  const fresh = run('--ids', dir);
  assert.equal(fresh.status, 0);
  assert.deepEqual(fresh.stdout.trim().split('\n'), [
    'highest for CAT: 12',
    'highest for LOAN: 5',
    'highest for NFR: 2',
    'highest for OLD: 7',
  ]);
  assert.deepEqual(snapshot(dir), before);
  writeFileSync(join(dir, 'agile', 'REQUIREMENTS.md'), '- **NFR-09**: the open release\n- **LOAN-01**: the open release\n');
  const open = run('--ids', dir);
  assert.equal(open.status, 0);
  assert.deepEqual(open.stdout.trim().split('\n'), [
    'highest for CAT: 12',
    'highest for LOAN: 5',
    'highest for NFR: 9',
    'highest for OLD: 7',
  ]);
});

test('--ids exits 1 on an epic.json it cannot read, naming it and printing no number', (t) => {
  const record = join('agile', 'epics', 'E-02', 'epic.json');
  for (const [plant, why] of [
    [(path) => mkdirSync(path, { recursive: true }), 'EISDIR'],
    [(path) => { mkdirSync(dirname(path)); writeFileSync(path, '{"requirements": ["CAT-02",'); }, 'not JSON'],
  ]) {
    const dir = marked(t, AGILE_MARKER, 'agile/REQUIREMENTS.md');
    writeFileSync(join(dir, 'agile', 'REQUIREMENTS.md'), '- **CAT-04**: readable\n');
    epic(dir, 'E-01', ['CAT-01']);
    plant(join(dir, record));
    const r = run('--ids', dir);
    assert.equal(r.status, 1, why);
    assert.equal(r.stdout.trim(), `${record}: cannot read (${why})`);
  }
});

test('--ids on the old path never reads an epic record beside PROJECT.md', (t) => {
  const dir = planning(t, 'PROJECT.md');
  writeFileSync(join(dir, 'REQUIREMENTS.md'), '- **CAT-04**: the old path\n');
  epic(dir, 'E-01', ['CAT-50', 'ZZZ-99']);
  const r = run('--ids', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), 'highest for CAT: 4');
});

test('--ids exits 1 on a closed release file or a releases folder it cannot read, naming it', (t) => {
  const file = planning(t, 'agile/project.md');
  mkdirSync(join(file, 'agile', 'releases', '4.5', 'REQUIREMENTS.md'), { recursive: true });
  const r = run('--ids', file);
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), `${join('agile', 'releases', '4.5', 'REQUIREMENTS.md')}: cannot read (EISDIR)`);
  if (process.getuid?.() === 0) return;
  const folder = planning(t, 'agile/project.md');
  mkdirSync(join(folder, 'agile', 'releases'), { mode: 0o000 });
  let locked;
  try {
    locked = run('--ids', folder);
  } finally {
    chmodSync(join(folder, 'agile', 'releases'), 0o700);
  }
  assert.equal(locked.status, 1);
  assert.equal(locked.stdout.trim(), `${join('agile', 'releases')}: cannot read (EACCES)`);
});

test('--ids exits 1 on an epics folder it cannot list, naming it', { skip: process.getuid?.() === 0 && 'root reads anything' }, (t) => {
  const dir = marked(t, AGILE_MARKER);
  const epics = join('agile', 'epics');
  mkdirSync(join(dir, 'agile'));
  mkdirSync(join(dir, epics), { mode: 0o000 });
  let r;
  try {
    r = run('--ids', dir);
  } finally {
    chmodSync(join(dir, epics), 0o700);
  }
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), `${epics}: cannot read (EACCES)`);
});

test('--ids on a folder it cannot look inside for the path exits 1, naming the file', { skip: process.getuid?.() === 0 && 'root reads anything' }, (t) => {
  const dir = planning(t, 'REQUIREMENTS.md');
  mkdirSync(join(dir, 'agile'), { mode: 0o000 });
  let r;
  try {
    r = run('--ids', dir);
  } finally {
    chmodSync(join(dir, 'agile'), 0o700);
  }
  assert.equal(r.status, 1);
  assert.equal(r.stdout.trim(), `${join('agile', 'project.md')}: cannot read (EACCES)`);
});

// The mode, the file it reads, that file's parent and the line it passes with.
const STAMPED = [['--prd', 'prd.md', 'brief.md', PRD_OK_LINE], ['--spine', 'spine.md', 'prd.md', SPINE_OK_LINE], ['--epics', 'epics.md', 'spine.md', EPICS_OK_LINE]];

test('well-formed stamps pass the full check, --prd, --spine and --epics', (t) => {
  const dir = stripped(t);
  // Top down, as the steps run, so each parent already holds its own stamp when its child takes its hash.
  for (const [, file, parent] of STAMPED) edit(dir, file, underTitle(stampLine(parent, hash(dir, parent))));
  assert.deepEqual(checkDir(dir), []);
  for (const [mode, , , ok] of STAMPED) {
    const r = run(mode, dir);
    assert.equal(r.status, 0);
    assert.equal(r.stdout.trim(), ok);
  }
});

for (const [mode, file, parent] of STAMPED) {
  for (const [name, line] of [
    ['the wrong parent', stampLine(file === 'prd.md' ? 'spine.md' : 'brief.md', OLD)],
    ['an uppercase hash', stampLine(parent, 'ABCDEF0123456789')],
  ]) {
    test(`${mode} on a stamp with ${name} exits 1, naming ${file} and Built from`, (t) => {
      const dir = stripped(t);
      edit(dir, file, underTitle(line));
      const r = run(mode, dir);
      assert.equal(r.status, 1);
      assert.equal(r.stdout.trim(), `${file}: Built from: ${JSON.stringify(line)} is not a "Built from: ${parent} sha256:<16 lowercase hex digits>" stamp`);
    });
  }
}

test('two stamp lines in one file fail as a repeated line', (t) => {
  const dir = stripped(t);
  const line = stampLine('brief.md', hash(dir, 'brief.md'));
  edit(dir, 'prd.md', underTitle(`${line}\n${line}`));
  assert.deepEqual(checkDir(dir), ['prd.md: Built from: line appears more than once']);
});

test("a stamp above the spine's Retired line passes the full check and --spine", (t) => {
  const dir = stripped(t);
  edit(dir, 'spine.md', underTitle(`${stampLine('prd.md', hash(dir, 'prd.md'))}\nRetired: S-07, S-08`));
  assert.deepEqual(checkDir(dir), []);
  const r = run('--spine', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), SPINE_OK_LINE);
});

// Once the samples carry stamps, this is what keeps an unstamped document passing.
test('a copy of the samples with every stamp stripped passes the full check, --prd, --spine and --epics', (t) => {
  const dir = stripped(t);
  const full = run(dir);
  assert.equal(full.status, 0);
  assert.equal(full.stdout.trim(), OK_LINE);
  for (const [mode, , , ok] of STAMPED) {
    const r = run(mode, dir);
    assert.equal(r.status, 0);
    assert.equal(r.stdout.trim(), ok);
  }
});

// A folder laid out like .planning/seldon/: each path with its text, its parents made on the way.
function designFolder(t, files) {
  const dir = temp(t);
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), text);
  }
  return dir;
}

// Temp paths hold nothing JSON would escape, so plain quotes are what the script should print.
const inQuotes = (path) => `"${path}"`;

test('--designs on a project with no design says so, lists a taken name, and changes nothing', (t) => {
  const parent = temp(t);
  const missing = run('--designs', join(parent, 'seldon'));
  assert.equal(missing.status, 0);
  assert.equal(missing.stdout, 'seldon check: no design\n');
  assert.deepEqual(readdirSync(parent), []);

  // an empty named folder is left out, the same as an empty top
  mkdirSync(join(parent, 'seldon', 'unused'), { recursive: true });
  const empty = run('--designs', join(parent, 'seldon'));
  assert.equal(empty.status, 0);
  assert.equal(empty.stdout, 'seldon check: no design\n');

  const dir = designFolder(t, { 'notes/todo.txt': 'buy milk\n', 'stray.md': '# Stray\n' });
  const before = snapshot(dir);
  const stray = run('--designs', dir);
  assert.equal(stray.status, 0);
  assert.equal(stray.stdout, `seldon check: no design\nno brief: ${inQuotes(join(dir, 'notes'))}\n  documents: none\n`);
  assert.deepEqual(snapshot(dir), before);
});

test('--designs lists one design, at the top or in a named folder, and changes nothing', (t) => {
  const top = designFolder(t, { 'brief.md': 'A note first.\n\n#  Toolshed \n\n# Later\n', 'spine.md': '', 'architecture.md': '' });
  const named = designFolder(t, { 'sowlist/brief.md': '# Sowlist\n', 'sowlist/prd.md': '' });
  for (const [dir, want] of [
    [top, `design: ${inQuotes(top)}\n  title: "Toolshed"\n  documents: brief.md, spine.md, architecture.md\n`],
    [named, `design: ${inQuotes(join(named, 'sowlist'))}\n  title: "Sowlist"\n  documents: brief.md, prd.md\n`],
  ]) {
    const before = snapshot(dir);
    const r = run('--designs', dir);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, want);
    assert.deepEqual(snapshot(dir), before);
  }
});

test('--designs lists the top design first, then the named ones by name, then the folders with no brief', (t) => {
  const dir = designFolder(t, {
    'epics.md': '', 'spine.md': '', 'prd.md': '', 'brief.md': '# Toolshed\n',
    'sowlist/brief.md': '# Sowlist\n',
    'b10/brief.md': '# Ten\n',
    'b-2/brief.md': '# Two\n',
    'aside/prd.md': '',
  });
  const before = snapshot(dir);
  const r = run('--designs', dir);
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trimEnd().split('\n'), [
    `design: ${inQuotes(dir)}`, '  title: "Toolshed"', '  documents: brief.md, prd.md, spine.md, epics.md',
    `design: ${inQuotes(join(dir, 'b-2'))}`, '  title: "Two"', '  documents: brief.md',
    `design: ${inQuotes(join(dir, 'b10'))}`, '  title: "Ten"', '  documents: brief.md',
    `design: ${inQuotes(join(dir, 'sowlist'))}`, '  title: "Sowlist"', '  documents: brief.md',
    `no brief: ${inQuotes(join(dir, 'aside'))}`, '  documents: prd.md',
  ]);
  assert.deepEqual(snapshot(dir), before);
});

test("--designs keeps a title's quote marks, control characters and line breaks escaped on its one line, and says none without a title", (t) => {
  const dir = designFolder(t, {
    'brief.md': '# The "big" \u001b[31mred\u009b0m\u2028design: "forged"\n',
    'untitled/brief.md': '## Problem\n#no space\n',
  });
  const r = run('--designs', dir);
  assert.equal(r.status, 0);
  assert.deepEqual(r.stdout.trimEnd().split('\n'), [
    `design: ${inQuotes(dir)}`, String.raw`  title: "The \"big\" \u001b[31mred\u009b0m\u2028design: \"forged\""`, '  documents: brief.md',
    `design: ${inQuotes(join(dir, 'untitled'))}`, '  title: none', '  documents: brief.md',
  ]);
});

test('--designs lists a prd.md at the top with no brief beside it under no brief', (t) => {
  const dir = designFolder(t, { 'prd.md': '' });
  const r = run('--designs', dir);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, `seldon check: no design\nno brief: ${inQuotes(dir)}\n  documents: prd.md\n`);
});

test('--designs on a brief it cannot read exits 1 with that one line and no design beside it', { skip: process.getuid?.() === 0 && 'root reads anything' }, (t) => {
  const dir = designFolder(t, { 'brief.md': '# Toolshed\n', 'sowlist/brief.md': '# Sowlist\n' });
  const brief = join(dir, 'sowlist', 'brief.md');
  chmodSync(brief, 0o000);
  const r = run('--designs', dir);
  assert.equal(r.status, 1);
  assert.equal(r.stdout, `${inQuotes(brief)}: cannot read (EACCES)\n`);
});

test('--designs with no directory or a file for one exits 2', () => {
  const none = run('--designs');
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: node lib\/check\.mjs \[.* \| --designs \| --files\] <dir>/);
  const file = run('--designs', join(samples, 'brief.md'));
  assert.equal(file.status, 2);
  assert.match(file.stderr, /is not a directory/);
});

// The skill runs the files check from the project root, so most of these do too.
const runIn = (cwd, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', cwd });
// The files check's output for these paths, none of which holds anything JSON would escape.
const fileLines = (...paths) => paths.map((path) => `file: ${inQuotes(path)}\n`).join('');

test("--files lists a project's source in path order, leaves out Cadence, git, packages and secrets at any depth, and changes nothing", (t) => {
  const dir = designFolder(t, {
    'server.mjs': '', 'README.md': '', 'src/tools.mjs': '', 'src/deep/er/loans.mjs': '', 'src-old/tools.mjs': '', 'config/app.json': '{}',
    '.planning/PROJECT.md': '', '.git/config': '', 'node_modules/left/index.js': '', 'src/node_modules/right/index.js': '', 'src/.planning/notes.md': '',
    '.env': 'A=1\n', '.npmrc': '', 'credentials.json': '{}', 'id_rsa': '', 'site.pem': '', 'site.key': '',
    'src/.env.local': '', 'src/deep/credentials.json': '{}', 'config/id_rsa': '', 'config/certs/SITE.PEM': '',
  });
  const before = snapshot(dir);
  const r = runIn(dir, '--files', '.');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, fileLines('README.md', 'config/app.json', 'server.mjs', 'src-old/tools.mjs', 'src/deep/er/loans.mjs', 'src/tools.mjs'));
  assert.deepEqual(snapshot(dir), before);
});

test('--files leaves a data file with a secret word in its name or a folder name out, the folder it is given included, and keeps source', (t) => {
  const dir = designFolder(t, {
    'package.json': '{}', 'secrets.yaml': '', 'src/token.mjs': '', 'src/API_TOKEN': '', 'secrets/db.txt': '', 'secrets/load.mjs': '', 'secrets/old/db.txt': '',
  });
  const all = runIn(dir, '--files', '.');
  assert.equal(all.status, 0);
  assert.equal(all.stdout, fileLines('package.json', 'secrets/load.mjs', 'src/token.mjs'));
  const alone = runIn(dir, '--files', 'secrets');
  assert.equal(alone.status, 0);
  assert.equal(alone.stdout, fileLines('secrets/load.mjs'));

  // only the path as given counts, so a project kept under such a folder still lists its config
  const service = join(designFolder(t, { 'token-service/app/package.json': '{}' }), 'token-service', 'app');
  assert.equal(runIn(service, '--files', '.').stdout, fileLines('package.json'));
});

test("--files never lists or follows a symlink inside the folder, and leaves out a worktree's .git file", (t) => {
  const outside = designFolder(t, { 'private.mjs': '' });
  const dir = designFolder(t, { 'app.mjs': '', '.env': 'A=1\n', 'tree/.git': 'gitdir: elsewhere\n', 'tree/main.mjs': '' });
  symlinkSync(join(dir, '.env'), join(dir, 'settings.mjs'));
  symlinkSync(outside, join(dir, 'linked'));
  const r = runIn(dir, '--files', '.');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, fileLines('app.mjs', 'tree/main.mjs'));
});

test("--files keeps a file name's line break and escape character escaped on its one line", (t) => {
  const r = runIn(designFolder(t, { 'a\nfile: "b"\u001b[31m.mjs': '' }), '--files', '.');
  assert.equal(r.status, 0);
  assert.equal(r.stdout, String.raw`file: "a\nfile: \"b\"\u001b[31m.mjs"` + '\n');
});

test('--files on a missing folder or one holding only secrets says no files, and makes nothing', (t) => {
  const dir = designFolder(t, { 'only/.env': '', 'only/certs/site.key': '' });
  for (const folder of ['docs/design', 'only']) {
    const r = runIn(dir, '--files', folder);
    assert.equal(r.status, 0);
    assert.equal(r.stdout, 'seldon check: no files\n');
  }
  assert.deepEqual(readdirSync(dir), ['only']);
});

test('--files goes on past a folder it cannot list, names it after the list and exits 1', { skip: process.getuid?.() === 0 && 'root reads anything' }, (t) => {
  const dir = designFolder(t, { 'app.mjs': '', 'data/rows.mjs': '', 'web/page.mjs': '' });
  const data = join(dir, 'data');
  chmodSync(data, 0o000);
  try {
    const r = runIn(dir, '--files', '.');
    assert.equal(r.status, 1);
    assert.equal(r.stdout, `${fileLines('app.mjs', 'web/page.mjs')}"data": cannot read (EACCES)\n`);
    const alone = runIn(dir, '--files', 'data');
    assert.equal(alone.status, 1);
    assert.equal(alone.stdout, '"data": cannot read (EACCES)\n');
  } finally {
    chmodSync(data, 0o700);
  }
});

test('--files gives a list past 9,000 characters as one level with file counts, and each folder lists what its count said', (t) => {
  // 100 lines of 90 characters, line break included, so many/ on its own is exactly at the limit
  const many = Array.from({ length: 100 }, (_, i) => `many/${String(i).padStart(72, '0')}.mjs`);
  const dir = designFolder(t, {
    ...Object.fromEntries(many.map((path) => [path, ''])),
    'many/.env': '', 'many/deep/password.json': '', 'many-2/one.mjs': '', 'hidden/.env': '', 'secrets/load.mjs': '', 'secrets/db.yaml': '', 'top.mjs': '',
  });
  const all = runIn(dir, '--files', '.');
  assert.equal(all.status, 0);
  assert.equal(all.stdout, 'file: "top.mjs"\nfolder: "many" (100 files)\nfolder: "many-2" (1 file)\nfolder: "secrets" (1 file)\n');

  const full = runIn(dir, '--files', 'many');
  assert.equal(full.status, 0);
  assert.equal(full.stdout.length, 9000);
  assert.equal(full.stdout, fileLines(...many));
  assert.equal(runIn(dir, '--files', 'secrets').stdout, fileLines('secrets/load.mjs'));
});

test('--files with no directory or a file for one exits 2', () => {
  const none = run('--files');
  assert.equal(none.status, 2);
  assert.match(none.stderr, /usage: node lib\/check\.mjs \[.* \| --designs \| --files\] <dir>/);
  const file = run('--files', join(samples, 'brief.md'));
  assert.equal(file.status, 2);
  assert.match(file.stderr, /is not a directory/);
});
