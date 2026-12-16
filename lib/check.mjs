// node lib/check.mjs <dir>, or --brief <dir> / --prd <dir> / --spine <dir> / --epics <dir> for that one file alone
// (--epics also traces its IDs into the prd.md and spine.md beside it),
// or --stale <dir> for the links whose parent moved on, or --ids <dir> for each prefix's highest number in the
// project's requirements files and epic records, or --cadence <dir> for which Cadence path the project is on,
// or --designs <dir> for the designs in .planning/seldon/, the documents each one holds and its brief's title,
// or --files <dir> for the files in a folder and below it, or its folders with their counts when that's too long,
// with the secret ones left out by name -
// mirrors docs/FORMAT.md, and nothing past it.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const OK_LINE = 'seldon check: all four documents conform';
export const BRIEF_OK_LINE = 'seldon check: brief.md conforms';
export const PRD_OK_LINE = 'seldon check: prd.md conforms';
export const SPINE_OK_LINE = 'seldon check: spine.md conforms';
export const EPICS_OK_LINE = 'seldon check: epics.md conforms';
export const STALE_OK_LINE = 'seldon check: no stale link';
export const NO_IDS_LINE = 'seldon check: no project IDs';
export const NO_DESIGN_LINE = 'seldon check: no design';
export const NO_FILES_LINE = 'seldon check: no files';

const BRIEF_SECTIONS = ['Problem', 'Solution', 'Who it serves', "What's different", 'Success criteria', 'Scope', 'What it refuses', 'Vision'];
const PRD_SECTIONS = ['Requirements', 'Non-functional requirements', 'User journeys', 'Non-goals', 'MVP scope'];
const FIELDS = ['Outcome', 'Boundaries', 'Done when', 'Depends on', 'Requirements', 'Spine decisions'];
const KINDS = ['design approach', 'boundaries', 'how state changes', 'who owns shared data', 'stack', 'hosting'];
const KIND = 'Kind: ';
// Every part is built on these three kinds, so every epic cites them.
const EVERY_EPIC = ['design approach', 'stack', 'hosting'];
const RETIRED = 'Retired: ';
const INTEGRATED = '- Everything built so far, this epic included, works end to end, with every test passing and nothing half-built showing.';

// Cadence's REQ_ID_EXACT, narrowed to Seldon's two-or-more-digit numbers.
const REQ_ID = /^(?=[A-Z0-9]{2,8}-)[A-Z0-9]*[A-Z][A-Z0-9]*-\d{2,}$/;
// The same admission shape unanchored, any digit count; the lookbehind stops a 9-letter run passing as its last 8.
const PROJECT_ID = /(?<![\w-])((?=[A-Z0-9]*[A-Z])[A-Z0-9]{2,8})-(\d+)(?!\w)/g;
const SPINE_ID = /^S-\d{2,}$/;
const EPIC_ID = /^E-\d{2,}$/;
const BULLET = /^- \*\*([^*]*)\*\*: \S/;
const LABEL = new RegExp(`^\\*\\*(${FIELDS.join('|')}):\\*\\*(.*)$`);

const ID_FIELDS = {
  'Depends on': { re: EPIC_ID, none: true, what: 'an epic ID' },
  Requirements: { re: REQ_ID, none: false, what: 'a requirement ID' },
  'Spine decisions': { re: SPINE_ID, none: true, what: 'a spine ID' },
};

// JSON quoting so a stray control character in a document never reaches the terminal raw.
// JSON leaves DEL, the C1 controls and the two Unicode line breaks as they are, so those get escaped here.
const quote = (s) => JSON.stringify(s).replace(/[\u007f-\u009f\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
// The tag marks text, it isn't text: a body or field holding only the tag is empty.
const TAG = '[ASSUMPTION]';
const empty = (s) => s.replaceAll(TAG, '').trim() === '';
const blank = (lines) => lines.every(empty);

function parse(file, text, problems) {
  const lines = text.split(/\r?\n/);
  const first = lines.find((l) => l.trim() !== '') ?? '';
  if (!first.startsWith('# ')) problems.push(`${file}: title: first line is not a "# " title`);
  const sections = [];
  let cur = null;
  for (const line of lines) {
    if (line.startsWith('## ')) {
      // No trim: FORMAT.md matches names exactly, so "## Vision " is not Vision.
      cur = { heading: line.slice(3), body: [] };
      sections.push(cur);
    } else if (cur) {
      cur.body.push(line);
    }
  }
  return sections;
}

// Child and parent, in chain order. The brief has no parent, and architecture.md is no link at all.
const CHAIN = [['prd.md', 'brief.md'], ['spine.md', 'prd.md'], ['epics.md', 'spine.md']];
const PARENT = Object.fromEntries(CHAIN);
const STAMP = 'Built from:';
const STAMP_FORM = Object.fromEntries(CHAIN.map(([child, parent]) =>
  [child, new RegExp(`^${STAMP} ${parent.replace('.', '\\.')} sha256:([0-9a-f]{16})$`)]));

// Raw bytes, stamp line and all, so a parent's new stamp is a new hash and the change rides down the chain.
const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 16);

// The lines above the first ##, where the stamp and a spine's or epics' Retired line sit.
function preamble(text) {
  const lines = text.split(/\r?\n/);
  const end = lines.findIndex((l) => l.startsWith('## '));
  return lines.slice(0, end === -1 ? lines.length : end);
}

// Every line above the first ## that claims to be a stamp, well-formed or not.
const stampLines = (text) => preamble(text).filter((l) => l.startsWith(STAMP));

// A retired ID stays retired: Cadence's files and the phases already built still point at it.
function checkRetired(file, lines, declared, problems) {
  const retired = lines.filter((l) => l.startsWith(RETIRED)).flatMap((l) => l.slice(RETIRED.length).split(',').map((x) => x.trim()));
  for (const id of retired) {
    if (declared.has(id)) problems.push(`${file}: ${id}: Retired: a retired ID is in use again`);
  }
}

// The hash a child's one well-formed stamp holds; none, a bad one or two all read unstamped, and unstamped is fresh.
function stampedHash(child, text) {
  const lines = stampLines(text);
  return lines.length === 1 ? (STAMP_FORM[child].exec(lines[0])?.[1] ?? null) : null;
}

// Exact, like a Kind line, and only when present: no stamp passes. Hashes are --stale's business, not this.
function checkStamp(file, text, problems) {
  const lines = stampLines(text);
  if (lines.length > 1) problems.push(`${file}: Built from: line appears more than once`);
  for (const line of lines) {
    if (!STAMP_FORM[file].test(line)) {
      problems.push(`${file}: Built from: ${quote(line)} is not a "${STAMP} ${PARENT[file]} sha256:<16 lowercase hex digits>" stamp`);
    }
  }
}

function checkNamed(file, text, names, problems) {
  const found = new Map();
  for (const s of parse(file, text, problems)) {
    if (!names.includes(s.heading)) problems.push(`${file}: ${quote('## ' + s.heading)}: not a section of ${file}`);
    else if (found.has(s.heading)) problems.push(`${file}: ${s.heading}: section appears more than once`);
    else found.set(s.heading, s);
  }
  for (const name of names) {
    const s = found.get(name);
    if (!s) problems.push(`${file}: ${name}: missing section`);
    else if (blank(s.body)) problems.push(`${file}: ${name}: empty section`);
  }
  // Order only means something once every section is there, same as the epic fields.
  const order = [...found.keys()];
  if (order.length === names.length && order.some((n, i) => n !== names[i])) {
    problems.push(`${file}: sections: out of order, expected ${names.join(', ')}`);
  }
  return found;
}

// Reports each bad bullet; true when the section holds at least one well-formed requirement.
function checkBullets(section, name, needsCategory, ids, problems) {
  let inCategory = false;
  let any = false;
  for (const line of section.body) {
    if (line.startsWith('### ')) inCategory = true;
    if (!line.startsWith('- ')) continue;
    const m = BULLET.exec(line);
    if (!m || !REQ_ID.test(m[1])) {
      problems.push(`prd.md: ${name}: ${quote(line)} is not a "- **CAT-01**: text" requirement`);
      continue;
    }
    any = true;
    if (needsCategory && !inCategory) problems.push(`prd.md: ${m[1]}: ${name}: requirement comes before the first ### category`);
    if (ids.has(m[1])) problems.push(`prd.md: ${m[1]}: ${name}: ID appears more than once`);
    ids.add(m[1]);
  }
  return any;
}

// The half of the PRD rules that declares IDs, apart so the trace can read them without caring about quotes.
function prdIds(text, problems) {
  const found = checkNamed('prd.md', text, PRD_SECTIONS, problems);
  const ids = new Set();
  for (const name of ['Requirements', 'Non-functional requirements']) {
    const s = found.get(name);
    if (!s) continue;
    // A prd.md rule, so the full check and --prd both apply it; an empty section already has its line.
    if (!checkBullets(s, name, name === 'Requirements', ids, problems) && !blank(s.body)) {
      problems.push(`prd.md: ${name}: no "- **CAT-01**: text" requirement`);
    }
  }
  return { found, ids };
}

// Quote-or-tag: a requirement or non-goal either shows the user's words under it or owns up to being a guess.
function checkSourced(found, problems) {
  for (const name of ['Requirements', 'Non-functional requirements', 'Non-goals']) {
    const body = found.get(name)?.body ?? [];
    body.forEach((line, i) => {
      if (!line.startsWith('- ') || line.includes(TAG) || (body[i + 1] ?? '').startsWith('  > ')) return;
      const id = BULLET.exec(line)?.[1];
      if (name === 'Non-goals') problems.push(`prd.md: Non-goals: ${quote(line)} has no "  > " quote under it and no ${TAG} tag`);
      // A malformed bullet already has its line, and it's no requirement to hold to this.
      else if (id && REQ_ID.test(id)) problems.push(`prd.md: ${id}: ${name}: no "  > " quote under it and no ${TAG} tag`);
    });
  }
}

function checkPrd(text, problems) {
  // In each file's own check, so the full check and that file's mode both hold the stamp, as with the bullets below.
  checkStamp('prd.md', text, problems);
  const { found, ids } = prdIds(text, problems);
  checkSourced(found, problems);
  checkRetired('prd.md', found.get('Requirements')?.body ?? [], ids, problems);
}

// Spine and epics share one shape: every ## heading is "<ID>: <text>", each ID once, at least one.
function idSections(file, text, prefix, kind, example, problems) {
  // The lookahead keeps the tag out of the heading, as exact matching does for brief and PRD names.
  const head = new RegExp(`^(${prefix}-\\d{2,}): (?!.*\\[ASSUMPTION\\])\\S`);
  const sections = parse(file, text, problems);
  if (sections.length === 0) problems.push(`${file}: no ${kind}`);
  const seen = new Set();
  const out = [];
  for (const s of sections) {
    const m = head.exec(s.heading);
    if (!m) {
      problems.push(`${file}: ${quote('## ' + s.heading)}: not a "${example}" heading`);
    } else if (seen.has(m[1])) {
      problems.push(`${file}: ${m[1]}: heading: ID appears more than once`);
    } else {
      seen.add(m[1]);
      out.push({ id: m[1], body: s.body });
    }
  }
  return out;
}

// The half of the spine rules that declares IDs and kinds, apart for the trace as prdIds is.
function spineDecisions(text, problems) {
  const out = [];
  for (const { id, body } of idSections('spine.md', text, 'S', 'decisions', '## S-01: decision', problems)) {
    const kinds = body.filter((l) => l.startsWith(KIND));
    const rest = body.filter((l) => !l.startsWith(KIND));
    // The Kind line names the decision without stating it, so alone it's an empty body, and one line says so.
    if (blank(rest)) {
      problems.push(`spine.md: ${id}: decision: empty section`);
      continue;
    }
    if (kinds.length === 0) problems.push(`spine.md: ${id}: Kind: missing line`);
    if (kinds.length > 1) problems.push(`spine.md: ${id}: Kind: line appears more than once`);
    // Exact, like section names: no trim, no case folding, and a tag on the line makes it no kind.
    for (const line of kinds) {
      const kind = line.slice(KIND.length);
      if (!KINDS.includes(kind)) problems.push(`spine.md: ${id}: Kind: ${quote(kind)} is not one of the six kinds`);
    }
    out.push({ id, kind: kinds[0]?.slice(KIND.length), rest });
  }
  return out;
}

function checkSpine(text, problems) {
  checkStamp('spine.md', text, problems);
  const decisions = spineDecisions(text, problems);
  for (const { id, rest } of decisions) {
    // Quote-or-tag, as in the PRD. The Kind line can't carry the tag, so it doesn't count here either.
    if (!rest.some((l) => l.startsWith('> ') || l.includes(TAG))) problems.push(`spine.md: ${id}: decision: no "> " quote and no ${TAG} tag`);
  }
  checkRetired('spine.md', preamble(text), new Set(decisions.map((d) => d.id)), problems);
}

// earlier: the epic IDs whose headings sit above this one, the only ones Depends on may name.
function checkEpic(id, body, earlier, problems) {
  const where = `epics.md: ${id}`;
  const fields = [];
  let cur = null;
  let stray = false;
  for (const line of body) {
    const m = LABEL.exec(line);
    if (m) {
      cur = { label: m[1], value: [m[2]] };
      fields.push(cur);
    } else if (cur) {
      cur.value.push(line);
    } else if (line.trim() !== '' && !stray) {
      stray = true;
      problems.push(`${where}: Outcome: text before the **Outcome:** line`);
    }
  }
  const found = new Map();
  for (const f of fields) {
    if (found.has(f.label)) problems.push(`${where}: ${f.label}: field appears more than once`);
    else found.set(f.label, f);
  }
  // What the trace follows into prd.md and spine.md.
  const named = { Requirements: [], 'Spine decisions': [] };
  for (const label of FIELDS) {
    const f = found.get(label);
    if (!f) {
      problems.push(`${where}: ${label}: missing field`);
      continue;
    }
    const value = f.value.join(' ').trim();
    if (empty(value)) {
      problems.push(`${where}: ${label}: empty field`);
      continue;
    }
    if (label === 'Done when') {
      // Only column-0 bullets below the label count: label-line text and indented lines are no items.
      const items = f.value.slice(1).filter((l) => l.startsWith('- '));
      const n = items.length;
      if (n < 2 || n > 5) problems.push(`${where}: Done when: ${n} ${n === 1 ? 'item' : 'items'}, expected 2 to 5`);
      // Exact words, so Cadence's reader finds the same line on every epic.
      if (!items.includes(INTEGRATED)) problems.push(`${where}: Done when: no item is the integrated item, ${quote(INTEGRATED)}`);
    }
    const ids = ID_FIELDS[label];
    if (!ids || (ids.none && value === 'None')) continue;
    const items = value.split(',').map((x) => x.trim());
    if (Object.hasOwn(named, label)) named[label] = items;
    if (label === 'Requirements' && items.length > 5) problems.push(`${where}: Requirements: ${items.length} IDs, expected at most 5`);
    for (const item of items) {
      if (!ids.re.test(item)) problems.push(`${where}: ${label}: ${quote(item)} is not ${ids.what}`);
      else if (label === 'Depends on' && !earlier.includes(item)) problems.push(`${where}: Depends on: ${quote(item)} is not an epic earlier in the file`);
    }
  }
  const order = [...found.keys()];
  if (order.length === FIELDS.length && order.some((l, i) => l !== FIELDS[i])) {
    problems.push(`${where}: fields: out of order, expected ${FIELDS.join(', ')}`);
  }
  return { id, requirements: named.Requirements, decisions: named['Spine decisions'] };
}

// A parent's IDs, or null when it isn't there or its own rules already fail: tracing into a broken file blames the epics for it.
function declaredIn(read, text) {
  if (text === null) return null;
  const scratch = [];
  const got = read(text, scratch);
  return scratch.length === 0 ? got : null;
}

// The trace: every ID an epic names is declared beside it, and nothing declared there is left without an epic.
function trace(epics, sibling, problems) {
  const prd = declaredIn(prdIds, sibling('prd.md'));
  if (prd) {
    const on = new Map([...prd.ids].map((id) => [id, []]));
    for (const epic of epics) {
      for (const id of epic.requirements) {
        if (on.has(id)) on.get(id).push(epic.id);
        else problems.push(`epics.md: ${epic.id}: Requirements: ${quote(id)} is not a requirement in prd.md`);
      }
    }
    for (const [id, where] of on) {
      if (where.length === 0) problems.push(`epics.md: ${id}: Requirements: no epic lists this requirement`);
      if (where.length > 1) problems.push(`epics.md: ${id}: Requirements: listed more than once (${where.join(', ')})`);
    }
  }
  const spine = declaredIn(spineDecisions, sibling('spine.md'));
  if (spine) {
    const cited = new Set();
    for (const epic of epics) {
      for (const id of epic.decisions) {
        if (spine.some((d) => d.id === id)) cited.add(id);
        else problems.push(`epics.md: ${epic.id}: Spine decisions: ${quote(id)} is not a decision in spine.md`);
      }
      for (const d of spine) {
        if (EVERY_EPIC.includes(d.kind) && !epic.decisions.includes(d.id)) {
          problems.push(`epics.md: ${epic.id}: Spine decisions: missing ${d.id}, a ${d.kind} decision every epic cites`);
        }
      }
    }
    for (const d of spine) {
      if (!cited.has(d.id)) problems.push(`epics.md: ${d.id}: Spine decisions: no epic cites this decision`);
    }
  }
}

function checkEpics(text, problems, sibling) {
  const before = problems.length;
  checkStamp('epics.md', text, problems);
  // File order is build order, by position and never by number; a heading bad only past its ID still declares it.
  const declared = text.split(/\r?\n/).flatMap((l) => /^## (E-\d{2,}):/.exec(l)?.slice(1) ?? []);
  const epics = [];
  for (const { id, body } of idSections('epics.md', text, 'E', 'epics', '## E-01: name', problems)) {
    epics.push(checkEpic(id, body, declared.slice(0, declared.indexOf(id)), problems));
  }
  checkRetired('epics.md', preamble(text), new Set(epics.map((e) => e.id)), problems);
  // Only once the file's own rules pass: a missing field would otherwise read as every ID in it going astray.
  if (problems.length === before) trace(epics, sibling, problems);
}

const CHECKS = {
  'brief.md': (text, problems) => checkNamed('brief.md', text, BRIEF_SECTIONS, problems),
  'prd.md': checkPrd,
  'spine.md': checkSpine,
  'epics.md': checkEpics,
};

// Every problem in the named files, one line each; empty means they conform.
function checkFiles(dir, files) {
  const problems = [];
  // For the trace. Unreadable is as good as absent, as in --stale: the file's own check names why.
  const sibling = (file) => {
    try {
      return readFileSync(join(dir, file), 'utf8');
    } catch {
      return null;
    }
  };
  for (const file of files) {
    let text;
    try {
      text = readFileSync(join(dir, file), 'utf8');
    } catch (err) {
      problems.push(`${file}: ${err.code === 'ENOENT' ? 'missing file' : `cannot read (${err.code})`}`);
      continue;
    }
    CHECKS[file](text, problems, sibling);
  }
  return problems;
}

// The full check: all four files, whatever else the folder holds or lacks.
export function checkDir(dir) {
  return checkFiles(dir, Object.keys(CHECKS));
}

function isDir(p) {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

// A one-file mode: the file it reads and the line it passes with.
const MODES = {
  '--brief': [['brief.md'], BRIEF_OK_LINE],
  '--prd': [['prd.md'], PRD_OK_LINE],
  '--spine': [['spine.md'], SPINE_OK_LINE],
  '--epics': [['epics.md'], EPICS_OK_LINE],
};

// The stale check: several files and no format rule, so it sits beside MODES rather than in it.
function checkStale(dir) {
  const bytes = {};
  for (const file of ['brief.md', ...CHAIN.map(([child]) => child)]) {
    try {
      bytes[file] = readFileSync(join(dir, file));
    } catch {
      // Unreadable is as good as absent here: no hash to compare, and the full check names why.
      bytes[file] = null;
    }
  }
  const stale = [];
  const stamps = [];
  for (const [child, parent] of CHAIN) {
    if (!bytes[parent]) continue;
    const now = hashOf(bytes[parent]);
    stamps.push(`stamp for ${child}: ${STAMP} ${parent} sha256:${now}`);
    const was = bytes[child] && stampedHash(child, bytes[child].toString('utf8'));
    if (was && was !== now) stale.push(`stale: ${child} was built from an earlier ${parent}`);
  }
  console.log([...(stale.length ? stale : [STALE_OK_LINE]), ...stamps].join('\n'));
  return stale.length ? 1 : 0;
}

// Which Cadence path the project is on, or the line saying why we couldn't look.
// Cadence's own marker comes first: a project started fresh on the agile path may have no agile/project.md yet.
// A switch archives PROJECT.md, but a stray copy beside agile/ still means agile.
function cadencePath(dir) {
  const marker = join('records', 'state.json');
  try {
    if (JSON.parse(readFileSync(join(dir, marker), 'utf8'))?.path === 'agile') return { path: 'agile' };
  } catch (err) {
    // A parse error has no code, and its message quotes the file, so we say only what's wrong.
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') return { error: `${marker}: cannot read (${err.code ?? 'not JSON'})` };
  }
  for (const [file, path] of [[join('agile', 'project.md'), 'agile'], ['PROJECT.md', 'old']]) {
    try {
      if (statSync(join(dir, file)).isFile()) return { path };
    } catch (err) {
      if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') return { error: `${file}: cannot read (${err.code})` };
    }
  }
  return { path: 'none' };
}

// Only the list counts: an epic's outcome can say "SHA-256", and that's no ID. Epics from before the list have none.
function epicIds(json) {
  const list = JSON.parse(json)?.requirements;
  return Array.isArray(list) ? list.join('\n') : '';
}

// The project's IDs: Cadence's requirements files and, on the agile path, its epic records. They're outside the
// design folder with no format rule, so it sits beside MODES too.
function checkIds(dir) {
  const at = cadencePath(dir);
  if (at.error) {
    console.log(at.error);
    return 1;
  }
  const files = ['REQUIREMENTS.md'];
  if (at.path === 'agile') {
    files[0] = join('agile', 'REQUIREMENTS.md');
    // A close moves the release's file to releases/<version>/, and a design is mostly handed off between releases.
    // A project started fresh has no requirements file at all, and its first design's IDs sit only in its epics.
    for (const [parent, name] of [[join('agile', 'releases'), 'REQUIREMENTS.md'], [join('agile', 'epics'), 'epic.json']]) {
      try {
        for (const entry of readdirSync(join(dir, parent), { withFileTypes: true })) {
          if (entry.isDirectory()) files.push(join(parent, entry.name, name));
        }
      } catch (err) {
        if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') {
          console.log(`${parent}: cannot read (${err.code})`);
          return 1;
        }
      }
    }
  }
  let text = '';
  for (const file of files) {
    try {
      // the newline keeps one file's last token from running into the next file's first
      const raw = readFileSync(join(dir, file), 'utf8');
      text += `${basename(file) === 'epic.json' ? epicIds(raw) : raw}\n`;
    } catch (err) {
      // Not --stale's leniency: an ID is never renumbered, so numbering blind past a file we couldn't read is for good.
      if (err.code !== 'ENOENT') {
        // as in cadencePath: a parse error has no code, and its message quotes the file
        console.log(`${file}: cannot read (${err.code ?? 'not JSON'})`);
        return 1;
      }
    }
  }
  const highest = new Map();
  for (const [, prefix, digits] of text.matchAll(PROJECT_ID)) {
    // BigInt, so GH-12 beats GH-9 and a twenty-digit number still prints as itself.
    const n = BigInt(digits);
    if (!highest.has(prefix) || n > highest.get(prefix)) highest.set(prefix, n);
  }
  const prefixes = [...highest.keys()].sort();
  console.log(prefixes.length ? prefixes.map((p) => `highest for ${p}: ${highest.get(p)}`).join('\n') : NO_IDS_LINE);
  return 0;
}

function checkCadence(dir) {
  const at = cadencePath(dir);
  console.log(at.error ?? `cadence: ${at.path}`);
  return at.error ? 1 : 0;
}

// What a design folder can hold, in the order the steps write it.
const DESIGN_DOCS = [...Object.keys(CHECKS), 'architecture.md'];

// Null when the path isn't there. Any other failure is thrown with its path, and ends the whole list.
function look(read, path) {
  try {
    return read(path);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw Object.assign(err, { at: path });
  }
}

// The designs in .planning/seldon/: the folder itself, then the folders in it. No format rule, so it sits beside MODES too.
function checkDesigns(dir) {
  const designs = [];
  const others = [];
  try {
    // stat follows a symlink, so a linked design folder counts like any other
    const named = (look(readdirSync, dir) ?? []).sort().map((name) => join(dir, name))
      .filter((path) => look(statSync, path)?.isDirectory());
    for (const folder of [dir, ...named]) {
      const held = look(readdirSync, folder) ?? [];
      const docs = DESIGN_DOCS.filter((file) => look(statSync, join(folder, file))?.isFile());
      const documents = `  documents: ${docs.join(', ') || 'none'}`;
      if (docs.includes('brief.md')) {
        const title = String(look(readFileSync, join(folder, 'brief.md')) ?? '').split(/\r?\n/).find((l) => l.startsWith('# '));
        designs.push(`design: ${quote(folder)}`, `  title: ${title ? quote(title.slice(2).trim()) : 'none'}`, documents);
      } else if (docs.length || (folder !== dir && held.length)) {
        // Anything in a named folder means that name is taken.
        others.push(`no brief: ${quote(folder)}`, documents);
      }
    }
  } catch (err) {
    // Nothing printed beside it: a partial list would read as a design that isn't there.
    console.log(`${quote(err.at)}: cannot read (${err.code})`);
    return 1;
  }
  console.log([...(designs.length ? designs : [NO_DESIGN_LINE]), ...others].join('\n'));
  return 0;
}

// Never listed or entered, whether it's a file or a folder: in a worktree .git is a file.
const SKIPPED = /^(?:\.git|\.planning|node_modules|\.venv)$/i;
// Names that hold a secret whatever folder they sit in.
const SECRET_NAMES = [
  /^\.env/i, /\.env$/i, /^\.(?:npmrc|netrc|pypirc|pgpass|htpasswd|git-credentials|ssh|aws|gnupg)$/i, /^id_(?:rsa|dsa|ecdsa|ed25519)/i,
  /\.(?:pem|key|p12|pfx|jks|keystore|ppk|kdbx|tfvars)$/i, /\.tfstate/i,
];
// A secret word only counts on a data file: token.mjs is source the spine step needs, token.json isn't.
const SECRET_WORD = /secret|credential|password|token/i;
const DATA_EXT = /^\.?(?:json|yaml|yml|toml|ini|xml|txt|csv|conf|cfg|properties)?$/i;

// Claude Code cuts the middle out of output past about 10,000 characters when it reads the command as failed.
const LIST_LIMIT = 9000;

// One level instead of the whole list: the files right here, then each folder with how many files are below it.
function byFolder(dir, files) {
  const counts = new Map();
  for (const path of files.filter((f) => f.includes('/'))) {
    const name = path.slice(0, path.indexOf('/'));
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [
    ...files.filter((f) => !f.includes('/')).map((name) => `file: ${quote(join(dir, name))}`),
    // Sorted again, because by path many-2/ comes before many/.
    ...[...counts.keys()].sort().map((name) => `folder: ${quote(join(dir, name))} (${counts.get(name)} file${counts.get(name) === 1 ? '' : 's'})`),
  ];
}

// The files in a folder and below it. Only names decide what's left out, so no file is ever opened.
function checkProjectFiles(dir) {
  const files = [];
  const unread = [];
  // Paths inside dir, which grows as the loop finds folders; '' is dir itself.
  const folders = [''];
  for (const folder of folders) {
    const at = folder ? join(dir, folder) : dir;
    try {
      for (const entry of look((path) => readdirSync(path, { withFileTypes: true }), at) ?? []) {
        const path = folder ? `${folder}/${entry.name}` : entry.name;
        if (SKIPPED.test(entry.name) || SECRET_NAMES.some((name) => name.test(entry.name))) continue;
        // A symlink is neither of these, and stays out: it can leave the project, loop or rename a .env.
        if (entry.isDirectory()) folders.push(path);
        // The word is looked for in the printed path, so a folder listed on its own leaves out what the whole list did.
        else if (entry.isFile() && !(SECRET_WORD.test(join(dir, path)) && DATA_EXT.test(extname(entry.name)))) files.push(path);
      }
    } catch (err) {
      unread.push(`${quote(at)}: cannot read (${err.code})`);
    }
  }
  files.sort();
  let lines = files.map((path) => `file: ${quote(join(dir, path))}`);
  // + 1 for each line break
  if (lines.reduce((sum, line) => sum + line.length + 1, 0) > LIST_LIMIT) lines = byFolder(dir, files);
  // With dir itself unreadable there's nothing to say about files, not even that there are none.
  const rootUnread = unread.length > 0 && folders.length === 1;
  console.log([...(lines.length || rootUnread ? lines : [NO_FILES_LINE]), ...unread.sort()].join('\n'));
  return unread.length ? 1 : 0;
}

export function main(args) {
  // Only an exact token switches mode; anything else first is the directory, as before.
  // hasOwn, so a folder named "constructor" is still just a folder.
  const mode = Object.hasOwn(MODES, args[0]) ? MODES[args[0]] : null;
  const stale = args[0] === '--stale';
  const ids = args[0] === '--ids';
  const cadence = args[0] === '--cadence';
  const designs = args[0] === '--designs';
  const list = args[0] === '--files';
  const [files, ok] = mode ?? [Object.keys(CHECKS), OK_LINE];
  const dir = mode || stale || ids || cadence || designs || list ? args[1] : args[0];
  // A new project has no .planning/seldon/ or docs/design/ yet, so --designs and --files take a folder that isn't there.
  if (!dir || (!isDir(dir) && !((designs || list) && !existsSync(dir)))) {
    console.error(dir ? `check: ${quote(dir)} is not a directory` : 'usage: node lib/check.mjs [--brief | --prd | --spine | --epics | --stale | --ids | --cadence | --designs | --files] <dir>');
    return 2;
  }
  if (stale) return checkStale(dir);
  if (ids) return checkIds(dir);
  if (cadence) return checkCadence(dir);
  if (designs) return checkDesigns(dir);
  if (list) return checkProjectFiles(dir);
  const problems = checkFiles(dir, files);
  console.log(problems.length === 0 ? ok : problems.join('\n'));
  return problems.length === 0 ? 0 : 1;
}

// realpath both sides: an installed plugin path through a symlink must still run, not exit 0 silently.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
