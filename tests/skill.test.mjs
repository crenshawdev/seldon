import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const skillPath = join(root, 'skills', 'seldon', 'SKILL.md');
const agentPath = join(root, 'agents', 'readiness.md');

// D-02's grant, in full. Anything that writes and isn't on this list is a security change, not a tidy-up.
const GRANT = [
  'Read',
  'Glob',
  'Grep',
  'Edit(.planning/seldon/**)',
  'Bash(node ${CLAUDE_PLUGIN_ROOT}/lib/check.mjs:*)',
];

function readSkill() {
  const text = readFileSync(skillPath, 'utf8').replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  assert.equal(lines[0], '---', 'SKILL.md does not open with frontmatter');
  const end = lines.indexOf('---', 1);
  assert.ok(end > 0, 'SKILL.md frontmatter is never closed');
  return { front: lines.slice(1, end), body: lines.slice(end + 1).join('\n') };
}

// Reads the block-list form only; an inline or flow value is a form this refuses to guess at.
function allowedTools(front) {
  const at = front.findIndex((line) => /^allowed-tools:/.test(line));
  assert.ok(at !== -1, 'SKILL.md frontmatter has no allowed-tools field');
  const rest = front[at].slice('allowed-tools:'.length).trim();
  assert.equal(rest, '', `allowed-tools is not a block list, one entry per line: ${rest}`);
  const entries = [];
  for (const line of front.slice(at + 1)) {
    if (!/^\s/.test(line)) break;
    const item = /^\s+-\s+(.+?)\s*$/.exec(line);
    assert.ok(item, `allowed-tools has a line that isn't a list entry: ${line.trim()}`);
    entries.push(item[1]);
  }
  assert.ok(entries.length > 0, 'allowed-tools is empty');
  return entries;
}

test('allowed-tools grants exactly D-02\'s five entries', () => {
  const entries = allowedTools(readSkill().front);
  for (const entry of entries) {
    assert.ok(GRANT.includes(entry), `allowed-tools grants an entry D-02 doesn't: ${entry}`);
  }
  for (const entry of GRANT) {
    assert.ok(entries.includes(entry), `allowed-tools is missing D-02's entry: ${entry}`);
  }
});

// The skill's grant doesn't limit which agent it starts, so the agent's own frontmatter is the only thing keeping it to Read.
test('the readiness agent gets Read and nothing that writes or runs a command', () => {
  const lines = readFileSync(agentPath, 'utf8').replace(/\r\n/g, '\n').split('\n');
  assert.equal(lines[0], '---', 'agents/readiness.md does not open with frontmatter');
  const end = lines.indexOf('---', 1);
  assert.ok(end > 0, 'agents/readiness.md frontmatter is never closed');
  const front = lines.slice(1, end);
  const field = (name) => {
    const found = front.filter((line) => line.startsWith(`${name}:`));
    assert.equal(found.length, 1, `agents/readiness.md has ${found.length} ${name} lines, not 1`);
    return found[0].slice(name.length + 1).trim();
  };
  assert.equal(field('tools'), 'Read', 'the readiness agent\'s tools are not exactly Read');
  assert.equal(field('disallowedTools'), 'Write, Edit, Bash', 'the readiness agent\'s disallowedTools are not exactly Write, Edit, Bash');
});

// If the body's command drifts from the grant, the check prompts or gets refused mid-run.
test('every check command in the body starts with the Bash rule\'s command', () => {
  const { front, body } = readSkill();
  const rule = allowedTools(front).find((entry) => entry.startsWith('Bash('));
  assert.ok(rule?.endsWith(':*)'), `the Bash rule isn't a prefix rule: ${rule}`);
  const prefix = rule.slice('Bash('.length, -':*)'.length);
  for (const [command] of body.matchAll(/node\s+\S*lib\/check\.mjs/g)) {
    assert.equal(command, prefix, `the body runs the check without the plugin root: ${command}`);
  }
  assert.ok(body.includes(`${prefix} --brief .planning/seldon`), `the body never runs: ${prefix} --brief .planning/seldon`);
  // The project's folder, not the design's: the IDs live in Cadence's file, whichever design is open.
  assert.ok(body.split('\n').includes(`${prefix} --ids .planning`), `no body line is exactly: ${prefix} --ids .planning`);
  // Which Cadence path is the script's answer, so a step never decides it by looking for a file itself.
  assert.ok(body.split('\n').includes(`${prefix} --cadence .planning`), `no body line is exactly: ${prefix} --cadence .planning`);
  // Any mention, however it's worded, is a step looking for the old path's file instead of asking the check.
  assert.ok(!body.includes('PROJECT.md'), 'the skill still names PROJECT.md, so a step may decide the path by looking for it');
});

test('the designs check is the body\'s one way to find a design document or a title, and the rules name it', () => {
  const { front, body } = readSkill();
  const prefix = allowedTools(front).find((entry) => entry.startsWith('Bash(')).slice('Bash('.length, -':*)'.length);
  // .planning/seldon and never the working folder's path: it lists every design.
  assert.ok(body.split('\n').includes(`${prefix} --designs .planning/seldon`), `no body line is exactly: ${prefix} --designs .planning/seldon`);
  const rule = body.split('\n- ').find((item) => item.startsWith('The only commands you run are'));
  assert.ok(rule, 'the rules no longer list the commands the skill runs');
  assert.match(rule.replace(/\s+/g, ' '), /^The only commands you run are nine: .*the designs check in "Designs and the working folder".*the files check in "Listing files"/);
  // Sections 4 and 15 search other files, so they may name Grep. Any other mention is an old lookup come back.
  const mentions = body.slice(body.indexOf('\n<process>\n')).split(/\n(?=## )/)
    .flatMap((section) => {
      const lookup = /^## (?:4|15)\. /.test(section) ? /\bGlob\b/ : /\b(?:Glob|Grep)\b/;
      return section.split('\n').filter((line) => lookup.test(line));
    });
  assert.deepEqual(mentions, [
    'Never Read, Grep or Glob for Cadence\'s files to decide it. On any line other',
    '  yourself, and never Read, Grep or Glob inside Cadence\'s requirements files or',
  ]);
});

// Whole lines, so a stray /cad- command of any form shows up here, not just another --brief one.
test('the handoff gives the same one command on every Cadence path and on a new project', () => {
  const { body } = readSkill();
  const start = body.indexOf('\n## 23. The handoff\n');
  assert.ok(start !== -1, 'SKILL.md has no "## 23. The handoff" heading');
  const end = body.indexOf('\n## ', start + 1);
  const section = body.slice(start, end === -1 ? undefined : end);
  const arm = (answer) => {
    const at = section.indexOf(`- **\`${answer}\`:**`);
    assert.ok(at !== -1, `the handoff has no arm for ${answer}`);
    const next = section.indexOf('\n- **', at + 1);
    return section.slice(at, next === -1 ? undefined : next);
  };
  const commands = (text) => text.split('\n').filter((line) => line.includes('/cad-'));
  const built = /^ {2}If Cadence has already built this design, there's nothing to hand off\.$/m;
  for (const answer of ['cadence: none', 'cadence: agile', 'cadence: old']) {
    assert.deepEqual(commands(arm(answer)), ['  /cad-agile --brief .planning/seldon'], `the arm for ${answer} isn't the one command`);
  }
  assert.match(arm('cadence: agile'), built);
  assert.match(arm('cadence: old'), built);
  assert.doesNotMatch(arm('cadence: none'), built);
});

// The path goes into a shell command, so what it may hold is spelled out, and so is what happens when it can't be listed.
test('the files check is defined once, with what becomes of a leading ~ and a single quote in a path', () => {
  const { front, body } = readSkill();
  const prefix = allowedTools(front).find((entry) => entry.startsWith('Bash(')).slice('Bash('.length, -':*)'.length);
  assert.ok(body.split('\n').includes(`${prefix} --files .`), `no body line is exactly: ${prefix} --files .`);
  const heading = '\n### Listing files\n';
  const start = body.indexOf(heading);
  assert.ok(start !== -1, 'SKILL.md has no "### Listing files" heading');
  const part = body.slice(start + heading.length).split(/\n##+ /)[0].replace(/\s+/g, ' ');
  for (const phrase of [
    'A leading `~` is first written out as the full home path',
    'Any other goes in single quotes',
    "the path holds a single quote, don't run the check on that folder",
    "say in one sentence that it couldn't be listed, never that nothing was there",
  ]) {
    assert.ok(part.includes(phrase), `"Listing files" never says: ${phrase}`);
  }
});

test('the design folder step lists with the files check and works without Grep', () => {
  const { body } = readSkill();
  const start = body.indexOf('\n## 4. The design folder\n');
  assert.ok(start !== -1, 'SKILL.md has no "## 4. The design folder" heading');
  const section = body.slice(start, body.indexOf('\n## ', start + 1)).replace(/\s+/g, ' ');
  for (const phrase of ['run the files check on `docs/design`', 'When the session has no Grep, read the listed files']) {
    assert.ok(section.includes(phrase), `the design folder step never says: ${phrase}`);
  }
});

// A model that lists the project with a shell command trips the eval's no-shell trace, so the files check does the listing.
test('the spine step lists the project with the files check, works without Grep and never runs ls, find or git ls-files', () => {
  const { body } = readSkill();
  const heading = '\n## 15. The spine step\n';
  const start = body.indexOf(heading);
  assert.ok(start !== -1, 'SKILL.md has no "## 15. The spine step" heading');
  const paragraph = body.slice(start + heading.length).replace(/^\s+/, '').split(/\n[ \t]*\n/)[0].replace(/\s+/g, ' ');
  for (const phrase of ['List the project with the files check, as "Listing files" says', 'When the session has no Grep, pick files from the list by name and Read those']) {
    assert.ok(paragraph.includes(phrase), `the spine step's first paragraph never says: ${phrase}`);
  }
  assert.doesNotMatch(paragraph, /\bGlob\b/, 'the spine step\'s first paragraph looks files up with Glob again');
  for (const listing of ['`ls`', '`find`', '`git ls-files`']) {
    assert.ok(paragraph.includes(listing), `the spine step's first paragraph never rules out the shell listing ${listing}`);
  }
  // The bans are on shell listings, not on the checks, which are the only commands this step runs.
  assert.ok(paragraph.includes('the path check'), 'the spine step\'s first paragraph no longer sends the Cadence question to the path check');
});

// The loader pastes this run's arguments over every token, so one in prose reads "look at ``" on a bare /seldon.
test('$ARGUMENTS appears once, on its own line inside the seldon-arguments markers', () => {
  const text = readFileSync(skillPath, 'utf8').replace(/\r\n/g, '\n');
  assert.equal(text.split('$ARGUMENTS').length - 1, 1, 'SKILL.md holds $ARGUMENTS other than exactly once');
  const lines = text.split('\n');
  const at = lines.findIndex((line) => line.includes('$ARGUMENTS'));
  assert.equal(lines[at], '$ARGUMENTS', `$ARGUMENTS shares its line with other text: ${lines[at]}`);
  assert.equal(lines[at - 1], '<seldon-arguments>', 'the line before $ARGUMENTS is not <seldon-arguments>');
  assert.equal(lines[at + 1], '</seldon-arguments>', 'the line after $ARGUMENTS is not </seldon-arguments>');
  // The prose says "the block above", so the block has to stay where that prose can see it.
  const heading = lines.indexOf('## 1. Where the conversation stands');
  const look = lines.findIndex((line) => line.startsWith('Before anything else, look at this run\'s arguments'));
  assert.ok(heading !== -1, 'SKILL.md has no "## 1. Where the conversation stands" heading');
  assert.ok(look !== -1, 'SKILL.md has no line starting "Before anything else, look at this run\'s arguments"');
  assert.ok(heading < at - 1, 'the <seldon-arguments> block sits before section 1\'s heading');
  assert.ok(at - 1 < look, 'the <seldon-arguments> block sits after "Before anything else, look at this run\'s arguments"');
});
