# Seldon's document format

This is the contract for the four documents Seldon writes. Cadence's reader is built against it, and `node lib/check.mjs <dir>` enforces it. `samples/` in this repository holds one complete set that conforms. Seldon also writes one more file, `architecture.md`, but only when the user asks for it, and this contract gives it no shape (see "Location and ownership").

## Location and ownership

Seldon writes the four documents of the contract, all in `.planning/seldon/`. A project's first design sits at the top of that folder:

- `.planning/seldon/brief.md`
- `.planning/seldon/prd.md`
- `.planning/seldon/spine.md`
- `.planning/seldon/epics.md`

That design stays at the top, and Seldon never moves it into a named folder.

Each later body of work gets its own named design, in its own folder, `.planning/seldon/<name>/`. That folder holds the same four files, `.planning/seldon/<name>/brief.md` and the rest, under every rule in this document. A name is made of lowercase letters, digits and hyphens.

It writes nothing outside `.planning/seldon/`. A design folder the project already has, such as `docs/design/`, is read as input and never written to. Cadence stays the only writer of its own files.

### The architecture document

Seldon also writes one more file, `architecture.md`, and only when the user asks for it with `/seldon architecture`. It's the one file Seldon writes only on request.

It sits in its design's folder, beside the spine it expands on: `.planning/seldon/architecture.md` for the top-level design, `.planning/seldon/<name>/architecture.md` for a named one.

- It expands on the spine's decisions by their S- IDs, drawing on the brief, the PRD and the spine.
- It adds no decision and no ID of its own, so the spine's S- IDs stay the only decisions a reader locks.
- This document defines no shape for it, and no check reads it. The full check ignores it, as it ignores any other file in the folder.
- It carries no stamp and sits outside the chain of stamps, so nothing ever reports it stale (see "Stamps").

## Rules for every file

- The file is UTF-8 Markdown. Lines end in `\n`, and a reader also accepts `\r\n`.
- The first non-blank line is a `# ` title.
- A line that starts with `## ` is a section heading. A section runs from its heading to the next `## ` heading or the end of the file, and its body is everything in between, `### ` subheadings included.
- A body is empty when it has no non-blank line. No section is empty.
- Headings are read line by line, with no Markdown parser, so a line inside a code block that starts with `## ` still counts as a heading. Seldon never starts a code-block line with `## `.
- Each file allows only the `## ` sections its own rules name, and no heading appears twice.
- Section names are matched exactly, with ASCII punctuation (`What's different` uses a straight `'`).

## brief.md

The brief has these eight `## ` sections, written in this order:

1. `## Problem`
2. `## Solution`
3. `## Who it serves`
4. `## What's different`
5. `## Success criteria`
6. `## Scope`
7. `## What it refuses`
8. `## Vision`

Each one is present and not empty. A reader finds a section by its name, not its position.

### Refusals

`## What it refuses` names what the product won't do, and why. Each refusal is a `- ` bullet that says what it won't do, then `because` and the reason, in the same bullet:

```
- It won't send invoices, because treasurers already invoice from their bank.
```

One shape means a reader always finds the reason in the same place. The check requires the section present and not empty, like every brief section, and doesn't read its bullets.

A refusal is never a guess, so this section never carries `[ASSUMPTION]`. When the user says the project refuses nothing, the section holds their own words on a quoted line instead, with no bullet:

```
> it doesn't refuse anything, it's a toy for my kids
```

## prd.md

The PRD has these five `## ` sections, written in this order:

1. `## Requirements`
2. `## Non-functional requirements`
3. `## User journeys`
4. `## Non-goals`
5. `## MVP scope`

Each one is present and not empty.

### Requirement bullets

Every line in `## Requirements` and `## Non-functional requirements` that starts with `- ` at column 0 is a requirement, and has exactly this form:

```
- **CAT-01**: <one line>
```

- Only the ID goes inside the bold span. The colon, a space and the text follow it outside the span. `- **CAT-01:** text` and `- CAT-01: text` are both wrong.
- The text after `: ` is one line and not empty.
- The form is Cadence's `## Active` bullet, so a requirement carries into Cadence's `REQUIREMENTS.md` unchanged.

Other lines in these sections, such as prose and indented lines, are not requirements, and Seldon doesn't write indented bullets there.

In `## Requirements`, every requirement sits under a `### <Category>` subheading, so no requirement comes before the section's first `### ` line. `## Non-functional requirements` uses the same bullet form, and its bullets need no subheading.

Each of the two sections holds at least one requirement in this form. Prose and `### ` lines alone don't count, so a section without one fails the check, for example `prd.md: Requirements: no "- **CAT-01**: text" requirement`. A missing or empty section is reported as that instead, with no second line.

### Requirement IDs

A requirement ID is a prefix, a dash and a number:

- The prefix is 2 to 8 characters, uppercase letters or digits, and has at least one letter. That's Cadence's admission test (`REQ_ID_EXACT` in Cadence's `planning-files.mjs`), so Cadence's audit counts every Seldon requirement.
- The number is two or more digits (`01`, `12`, `104`).
- An ID appears once in `prd.md`, across both sections.
- A dropped requirement's ID is retired and never reused (see "IDs are stable").

Examples: `**CAT-01**`, `**SYNC-03**`, `**NFR-01**`, `**2FA-01**`.

A new requirement ID takes the number one past its prefix's highest in the design, the `Retired:` line included. On a project under Cadence it also goes past the highest its prefix has in Cadence's requirements, as "The project's IDs" reports.

- Gaps aren't filled: with `CAT-01` and `CAT-05` in use, the next is `CAT-06`.
- A prefix in neither starts at `01`.
- The new number has two or more digits, so after `AUTH-7` comes `AUTH-08`.
- An ID already in `prd.md` is never renumbered, even one the project has since come to use.

### Non-goals

Each refusal in the brief's `## What it refuses` carries into `## Non-goals` in the brief refusal's own shape: a `- ` bullet that says what the product won't do, then `because` and the reason. The brief's quote for that refusal sits under it, word for word:

```
- It won't send invoices, because treasurers already invoice from their bank.
  > no invoices, we do those from the bank
```

- The PRD keeps exactly its five sections. Refusals go in `## Non-goals`, never in a section of their own.
- `## Non-goals` can hold other non-goals too, each under the quote-or-tag rule (see "In the PRD", under "The user's own words").
- When the brief refuses nothing, its refusal section holds only the user's quote saying so. No refusal is carried, and Seldon invents none.
- The check requires the section present and not empty, and holds each `- ` bullet in it to the quote-or-tag rule. It reads nothing else in a bullet.

## spine.md

The spine holds one `## ` section per decision, and no other `## ` sections:

```
## S-01: <decision>
Kind: <kind>
<the decision>
```

- The ID is `S`, a dash, then two or more digits. The heading has text after `: `.
- The body states the decision, so it isn't empty.
- An ID appears once. The file has at least one decision.

### The Kind line

Each decision's body holds exactly one line that starts at column 0 with `Kind: `. The rest of that line is exactly one of six kinds, and nothing else goes on it:

- `design approach`
- `boundaries`
- `how state changes`
- `who owns shared data`
- `stack`
- `hosting`

These six are the decisions that would clash if two parts were built separately, and that's all a spine holds. A spine doesn't have to use all six.

- The line can sit anywhere in the body. It names the kind and doesn't state the decision, so the body also holds the decision's text. A body holding nothing but its `Kind:` line, and perhaps the tag, is empty.
- The line is read exactly, like section names: lowercase and spelled as above. A seventh kind, another spelling, a second `Kind:` line or a tag on the line fails the check, for example `spine.md: S-02: Kind: missing line`.

## epics.md

The epics file holds one `## ` section per epic, in build order, and no other `## ` sections:

```
## E-01: <name>
```

- The ID is `E`, a dash, then two or more digits. The heading has text after `: `.
- An ID appears once. The file has at least one epic.

File order is build order, and Cadence's reader takes the epics in file order:

- An epic depends only on epics before it in the file.
- Epics carrying MVP-scope requirements come before the rest.
- E- numbers need not ascend through the file. An epic split off on a rerun takes the next unused number, wherever it sits.

### Epic fields

Each epic carries six fields, each once and in this order. A field starts on a line that begins with its bold label, with the colon inside the bold:

1. `**Outcome:**`
2. `**Boundaries:**`
3. `**Done when:**`
4. `**Depends on:**`
5. `**Requirements:**`
6. `**Spine decisions:**`

- A field's value is the rest of its label line plus every line below it, up to the next label line or the next `## ` heading.
- No value is empty.
- The epic body is the six fields and nothing else, so the first non-blank line under the heading is the `**Outcome:**` line.

`**Done when:**` is always a `- ` list on the lines below its label, one item per bullet:

- An item is a line in the field's value that starts with `- ` at column 0. An indented line continues the bullet above it and isn't an item.
- Text on the label line is no item, so done-when never sits on its label line: one line can't hold the 2 items it needs.
- It holds 2 to 5 items. The limit is Seldon's own, and Cadence carries the items over word for word.
- Every epic is shippable on its own, so one item is the integrated item, in exactly these words:

```
- Everything built so far, this epic included, works end to end, with every test passing and nothing half-built showing.
```

- At least one more item is the epic's own. The integrated item can sit anywhere in the list.
- The check holds one item to those exact words, with nothing else on its line, a tag included. An epic without it fails with a line that starts `epics.md: E-02: Done when: no item is the integrated item` and then gives the words.
- Items are free text, so the tag is allowed in them and not required (see "The [ASSUMPTION] tag").

Three fields hold IDs, written plainly (not bolded) and separated by commas:

| Field | Value |
|---|---|
| `**Depends on:**` | `None`, or one or more epic IDs (`E-01, E-02`) |
| `**Requirements:**` | one or more requirement IDs (`CAT-01, SYNC-03`) |
| `**Spine decisions:**` | `None`, or one or more spine IDs (`S-01, S-02`) |

- `**Requirements:**` holds at most 5 requirement IDs, non-functional ones included, since they share the ID space.
- `**Depends on:**` names only epics whose headings come earlier in the file, or `None`.
- The requirements and spine decisions an epic names are declared in `prd.md` and `spine.md`.

The check reads the spelling of all three ID fields, holds `**Requirements:**` to at most 5 IDs and holds `**Depends on:**` to earlier epics. It also follows the other two fields into `prd.md` and `spine.md` (see "The trace").

### The trace

The epics are the last link in the chain, so every ID in them leads somewhere, and nothing declared above them is left without an epic:

- Every requirement an epic names is declared in `prd.md`, on a requirement bullet. An ID on the PRD's `Retired:` line is no requirement.
- Every requirement `prd.md` declares, non-functional ones included, is on exactly one epic.
- Every spine decision an epic cites is a decision in `spine.md`.
- Every decision in `spine.md` is cited by at least one epic. Cadence plans and builds an epic with the decisions that epic cites and no others, so a decision no epic cites reaches no plan or build.
- Every epic cites every `design approach`, `stack` and `hosting` decision, so those reach every plan and build.

The check holds all five, in the full check and in `--epics`. Each line names the epic, or the ID that was left out:

```
epics.md: E-03: Requirements: "LOAN-09" is not a requirement in prd.md
epics.md: LOAN-03: Requirements: no epic lists this requirement
epics.md: CAT-01: Requirements: listed more than once (E-01, E-03)
epics.md: E-01: Spine decisions: "S-09" is not a decision in spine.md
epics.md: S-07: Spine decisions: no epic cites this decision
epics.md: E-03: Spine decisions: missing S-04, a stack decision every epic cites
```

The trace runs only once `epics.md` passes its own rules, so a missing field is reported as that and not as every ID in it going astray.

It reads `prd.md` and `spine.md` from the same folder, and takes each on its own. A file that isn't there or can't be read isn't traced into. Neither is one that fails a rule of its own other than quote-or-tag, the stamp and the `Retired:` line, because its IDs can't be trusted, and the full check names that file's problems itself.

## IDs are stable

An ID is never renumbered or reused. When a requirement, decision or epic is removed, its ID stays retired. A new requirement ID takes a number past the highest its prefix already has (see "Requirement IDs"), and a new decision or epic takes the next unused number. Everything downstream, Cadence's `REQUIREMENTS.md` and the phases built from the epics, refers to these IDs.

When a rerun drops a requirement, `prd.md` keeps its ID on one prose line directly under `## Requirements`, before the first `### ` category, so it belongs to no category and a reader finds it in one place:

```
Retired: CAT-03, LOAN-02
```

- The IDs are plain, not bold, separated by commas and listed in the order they were retired.
- The line is absent until an ID is retired. A later retirement extends the same line.
- A retired ID is never reused, by a requirement or a non-functional requirement, because IDs carry into Cadence's `REQUIREMENTS.md` unchanged. On a project under Cadence, a new requirement ID never takes a number at or below the project's highest for its prefix either (see "The project's IDs").
- The check's bullet reader takes only `- ` bullets in the requirement sections, so to it this line is prose. The check reads the line for one thing: an ID on it that a requirement bullet still declares fails, as `prd.md: CAT-03: Retired: a retired ID is in use again`.

When a spine rerun drops a decision, `spine.md` keeps its ID on one prose line directly under the `# ` title, or under the stamp line when there is one (see "Stamps"), before the first `## ` decision:

```
Retired: S-03
```

- The rules are the PRD line's: the IDs are plain and separated by commas, in the order they were retired. The line is absent until the first retirement, and a later one extends it.
- A retired ID is never reused, because the epics and the phases built from them cite decisions by ID.
- To the check this is text before the first decision. Below the title it reads two lines there: one that starts with `Built from:`, which it holds to the stamp's form (see "Stamps"), and this one, where an ID a decision still declares fails, as `spine.md: S-03: Retired: a retired ID is in use again`.

When an epics rerun drops an epic, `epics.md` keeps its ID on one prose line directly under the `# ` title, or under the stamp line when there is one, before the first `## ` epic:

```
Retired: E-03
```

- The rules are the spine line's: the IDs are plain and separated by commas, in the order they were retired. The line is absent until the first retirement, and a later one extends it.
- A retired ID is never reused, because Cadence's phases are built from the epics by ID.
- It sits under the title because after the last epic the check would read it as part of that epic's last field.
- To the check this is text before the first epic. Below the title it reads two lines there: one that starts with `Built from:`, which it holds to the stamp's form (see "Stamps"), and this one, where an ID an epic still declares fails, as `epics.md: E-03: Retired: a retired ID is in use again`.

Spine decisions and epics use a one-letter prefix on purpose. Cadence's audit admits only a prefix of 2 to 8 characters before the dash as a requirement ID, so it never counts `S-01` or `E-01` as a requirement.

## Stamps

`prd.md`, `spine.md` and `epics.md` each record the file they were built from, on one stamp line:

```
Built from: brief.md sha256:0d4f6a2c9e81b357
```

- Each file names its parent by bare file name, never by path: `prd.md` names `brief.md`, `spine.md` names `prd.md`, and `epics.md` names `spine.md`. The parent is the file of that name in the same design folder, so a design is only ever compared within its own folder.
- The hash is the first 16 lowercase hex digits of the SHA-256 of the parent's whole file, byte for byte, its own stamp line included. That's what carries a change down the chain: a changed brief means a rerun gives the PRD a new stamp, the new stamp gives the PRD a new hash, and the spine built from the old PRD reads stale.
- The line sits directly under the `# ` title, above a `Retired:` line when the file has one, and always before the first `## ` heading.
- The line is exact: `Built from:`, a space, the parent's name, a space, `sha256:` and the 16 digits, with nothing after them, no tag and no trailing space. A file holds at most one.
- Seldon writes the stamp on every write of the file, when it creates the file and on every rerun, a rerun that changes nothing else included. It never works the hash out itself: it copies the stamp `node lib/check.mjs --stale <dir>` prints for that file (see "Stale links").

A link is stale when the parent's current hash differs from the one in the child's stamp. Any change to the parent counts, a hand edit or a whitespace-only change included, because the hash is over raw bytes. A document with no stamp reads fresh, so a document written before stamps existed reads fresh until a rerun stamps it.

`brief.md` and `architecture.md` carry no stamp. The brief starts the chain, so it has no parent, and `architecture.md` sits outside the chain (see "The architecture document").

A reader skips the stamp line. It records where the document came from and isn't part of the document's content: it's no requirement, decision or epic, and nothing in it carries into Cadence.

## The [ASSUMPTION] tag

On the fast path Seldon drafts with guesses, and it tags each one so a reader can tell a guess from what the user said.

- The tag is spelled exactly `[ASSUMPTION]`, uppercase, in square brackets. No other spelling counts.
- It goes inline, right after the guessed text it marks.
- It goes only in free text: prose or a bullet's text in a section body, or the value of a free-text epic field (`**Outcome:**`, `**Boundaries:**`, `**Done when:**`).
- It never goes inside an ID-list field (`**Depends on:**`, `**Requirements:**`, `**Spine decisions:**`), on a `## ` heading line, on a spine decision's `Kind:` line, inside a bold field label or inside a requirement's bold ID span. The check reads all of those exactly, so a tag there fails it. `**Depends on:** None [ASSUMPTION]` is reported as not an epic ID, for example. A guessed ID is noted in free text instead.

Tagged text is a guess Seldon made that the user hasn't confirmed, and a reader treats it as one to confirm. Untagged text is the user's own, or a design document's or the existing code's when its quote names a source file (see "The user's own words").

In the free-text places above, `lib/check.mjs` never rejects the tag. It requires one only where the quote-or-tag rule holds and there's no quote: on a PRD requirement or non-goal, and in a spine decision (see "The user's own words"). The tag on its own isn't text, so a section body or field holding only the tag is empty.

```
A treasurer closes the month in under ten minutes. [ASSUMPTION]
```

## The user's own words

When Seldon writes an item in `brief.md` from the user's own words, the item keeps the exact phrase it came from, word for word, on a quoted line directly under it. No paraphrase, no summary and no tidied wording.

- The user's own words are anything the user wrote, in the dump or in a reply to a question Seldon asked.
- An item quotes only the phrase it came from, never the whole dump.
- The quoted line starts with `> `. Under a `- ` bullet it's indented two spaces, `  > `, so it stays with its bullet.
- A phrase that runs over several lines keeps its line breaks, and each line starts the same way.
- When one answer feeds several items, each item quotes the part of it that item rests on, as one run of the user's exact words.
- An item with no source words is a guess, so it carries `[ASSUMPTION]` and no quote.

In `brief.md` the check neither requires nor rejects a quoted line. To the check it's body text.

```
- It won't take reservations, because a tool goes to whoever is at the counter.
  > no reservations, whoever's at the counter gets the drill
```

This rule covers `brief.md`, `prd.md` and `spine.md` (see "In the PRD" and "In the spine" below).

### Words from a design folder

Seldon also reads a design folder, such as `docs/design/`, and an item it drafts from words there is quoted the same way, word for word. The line right after the quote names the source file, relative to the project root, in parentheses and indented like the quote, so nobody mistakes an old design document for something the user just said:

```
- Members pay their dues once a year.
  > dues are collected annually, every January
  (docs/design/ledger.md)
```

A multi-line quote takes the source line after its last line. A quote with no source line under it is the user's own words. To the check the source line is body text too. The user sees these items before Seldon drafts, when they confirm the path.

### In the PRD

In `prd.md` the rule holds every requirement bullet, in both `## Requirements` and `## Non-functional requirements`, and every non-goal in `## Non-goals`. Each one carries one of two things:

- A `> ` quote directly under it. Under a `- ` bullet the quote is indented two spaces, `  > `, as in the brief.
- An inline `[ASSUMPTION]` tag.

A PRD quote comes from one of two sources:

- The brief's `> ` lines, word for word. A quote is a whole `> ` line or one unbroken run of that line's exact words. Where the brief's quote had a design-file source line under it, the PRD's quote keeps that source line under it too.
- The user's own replies during the PRD step.

The brief's item text is Seldon's wording, not the user's, so it's never a quote source. A requirement with no source words is a guess and carries the tag, never inside the bold ID span (see "The [ASSUMPTION] tag").

`## User journeys` and `## MVP scope` aren't held to this rule.

The check holds it on every requirement bullet and on every `- ` bullet in `## Non-goals`: the bullet's own line carries the tag, or the line right under it starts with `  > `. One with neither fails, for example `prd.md: CAT-02: Requirements: no "  > " quote under it and no [ASSUMPTION] tag`. The check doesn't read where a quote's words came from.

```
- **LEDG-01**: A treasurer records a payment against a member.
  > one place to record each payment
- **NFR-01**: The ledger loads in under a second for 200 members. [ASSUMPTION]
```

### In the spine

In `spine.md` the rule holds every decision. Its body carries one of two things:

- A `> ` quote directly under the decision's text.
- An inline `[ASSUMPTION]` tag, never on the `## ` heading and never on the `Kind:` line.

A spine quote comes from one of three sources, and nowhere else:

- The brief's `> ` lines, word for word. A quote is a whole `> ` line or one unbroken run of that line's exact words. Where the brief's quote had a design-file source line under it, the spine's quote keeps that source line under it too, as the PRD's does.
- The user's replies to the spine step's own questions.
- On a project already under Cadence, on either of its paths as "The project's Cadence path" tells them apart, the project's existing code outside `.planning/`, quoted word for word from the file. The line right after the quote names the file, relative to the project root, in parentheses and indented like the quote, as words from a design folder do.

A convention quoted from the code carries no `[ASSUMPTION]`, because what the code shows isn't a guess.

The brief's item text and the PRD's text are Seldon's wording, not the user's, so neither is ever a quote source.

The check holds the rule on every decision: its body has a line that starts with `> `, or the tag on a line other than the `Kind:` line. One with neither fails, as `spine.md: S-04: decision: no "> " quote and no [ASSUMPTION] tag`. As in the PRD, the check doesn't read where a quote's words came from.

```
## S-01: Payments are the only stored truth
Kind: how state changes
Balances are computed from payments and never stored.
> one place to record each payment
```

```
## S-02: The ledger keeps its data in SQLite
Kind: stack
New work stores its data through better-sqlite3, as the existing code does.
> import Database from 'better-sqlite3';
(src/db.js)
```

## The check

```
node lib/check.mjs <dir>
```

`<dir>` holds the four files: `.planning/seldon/` for the top-level design, `.planning/seldon/<name>/` for a named one, and `samples/` in this repository. This is the full check, and it needs all four.

- It exits 0 when all four conform, and prints one line: `seldon check: all four documents conform`.
- It exits 1 when anything doesn't conform, and prints one line per problem, every problem it finds rather than the first. Each line names the file, then the epic or decision ID when there is one, then the section or field, then what's wrong, for example `epics.md: E-02: Done when: missing field`.
- It exits 2 when the directory argument is missing or isn't a directory.

The check covers what this document defines and nothing more. It holds each epic to the three epic limits: at most 5 requirement IDs, 2 to 5 done-when items, and `**Depends on:**` naming only earlier epics. It holds the integrated item's words, the quote-or-tag rule in the PRD and the spine, and each `Retired:` line. Then it runs the trace from the epics into the PRD and the spine (see "The trace").

In `prd.md`, `spine.md` and `epics.md` it holds a stamp line, when the file has one, to its exact form, and compares no hashes (see "Stamps"). A file with no stamp passes, and so does a stale one. A malformed stamp fails, for example `prd.md: Built from: "Built from: brief.md sha256:ZZ" is not a "Built from: brief.md sha256:<16 lowercase hex digits>" stamp`, and a second stamp line fails as `prd.md: Built from: line appears more than once`.

### The brief alone

```
node lib/check.mjs --brief <dir>
```

This is for a step that has written only the brief and needs to check what it wrote.

- It reads only `<dir>/brief.md` and holds it to the brief rules above. Whether the other three files exist doesn't matter.
- It exits 0 when the brief conforms, and prints one line: `seldon check: brief.md conforms`.
- Otherwise it reports exactly as the full check does. It exits 1 with one line per problem, and prints `brief.md: missing file` when there's no brief. It exits 2 when the directory argument is missing or isn't a directory.

The full check above still needs all four files, so a folder holding only the brief fails it.

### The PRD alone

```
node lib/check.mjs --prd <dir>
```

This is for the PRD step, which has written the PRD and needs to check what it wrote before the spine and epics exist.

- It reads only `<dir>/prd.md` and holds it to the PRD rules above. Whether the other three files exist doesn't matter.
- It holds a stamp line, when the file has one, to its exact form, and compares no hashes (see "Stamps").
- It exits 0 when the PRD conforms, and prints one line: `seldon check: prd.md conforms`.
- Otherwise it reports exactly as the full check does. It exits 1 with one line per problem, and prints `prd.md: missing file` when there's no PRD. It exits 2 when the directory argument is missing or isn't a directory.

The full check above still needs all four files, so a folder holding only the brief and the PRD fails it.

### The spine alone

```
node lib/check.mjs --spine <dir>
```

This is for the spine step, which has written the spine and needs to check what it wrote before the epics exist.

- It reads only `<dir>/spine.md` and holds it to the spine rules above, the `Kind:` line included. Whether the other three files exist doesn't matter.
- It holds a stamp line, when the file has one, to its exact form, and compares no hashes (see "Stamps").
- It exits 0 when the spine conforms, and prints one line: `seldon check: spine.md conforms`.
- Otherwise it reports exactly as the full check does. It exits 1 with one line per problem, and prints `spine.md: missing file` when there's no spine. It exits 2 when the directory argument is missing or isn't a directory.

The full check above still needs all four files, so a folder holding only the brief, the PRD and the spine fails it.

### The epics alone

```
node lib/check.mjs --epics <dir>
```

This is for the epics step, which has written the epics and needs to check what it wrote. The step runs this mode, never the full check.

- It holds `<dir>/epics.md` to the epics rules above, then runs the trace into `<dir>/prd.md` and `<dir>/spine.md`, whichever of them are there (see "The trace"). Every problem it reports is in `epics.md`, the one file the step can fix. Whether the brief exists doesn't matter, and a folder holding only the epics still passes, with no trace.
- It holds a stamp line, when the file has one, to its exact form, and compares no hashes (see "Stamps").
- It exits 0 when the epics conform, and prints one line: `seldon check: epics.md conforms`.
- Otherwise it reports exactly as the full check does. It exits 1 with one line per problem, and prints `epics.md: missing file` when there's no epics file. It exits 2 when the directory argument is missing or isn't a directory.

The full check above still needs all four files, so a folder holding only the epics fails it.

### Stale links

```
node lib/check.mjs --stale <dir>
```

This is for a step about to write `prd.md`, `spine.md` or `epics.md`: it says which documents a changed parent has left behind, and gives the stamp to write.

- It reads whichever of `brief.md`, `prd.md`, `spine.md` and `epics.md` are in `<dir>`, and nothing outside that one folder. It holds none of them to the format rules, which is the other modes' job.
- It checks three links, in chain order: `prd.md` against `brief.md`, `spine.md` against `prd.md`, and `epics.md` against `spine.md`. A link is stale when the child has a stamp, its parent is there, and the parent's current hash differs from the stamp's (see "Stamps"). A missing child, a missing parent or a child with no stamp is never stale, and a malformed or repeated stamp reads as no stamp here.
- It prints one line per stale link, in chain order, for example `stale: prd.md was built from an earlier brief.md`, and exits 1.
- With no stale link it prints one line, `seldon check: no stale link`, and exits 0.
- Either way it then prints, in chain order, the stamp each of `prd.md`, `spine.md` and `epics.md` records when written now, one line for each whose parent is there, whether or not the file itself is there yet. A step copies the stamp after `stamp for <file>: ` into the file it writes.
- It exits 2 when the directory argument is missing or isn't a directory.

It never reports `architecture.md`, which is outside the chain. A folder holding a stamped `prd.md` beside a changed brief and no spine prints:

```
stale: prd.md was built from an earlier brief.md
stamp for prd.md: Built from: brief.md sha256:<hash>
stamp for spine.md: Built from: prd.md sha256:<hash>
```

### The project's IDs

```
node lib/check.mjs --ids <dir>
```

This is for the PRD step on a project under Cadence, with `<dir>` the project's `.planning/`: it says how high each requirement ID prefix already goes there, so a new ID can go past it (see "Requirement IDs").

- It reads Cadence's requirements files and, on Cadence's new path, its epic records, and writes nothing. On that path, where `--cadence` prints `cadence: agile`, the requirements files are the open release's `<dir>/agile/REQUIREMENTS.md` and the `REQUIREMENTS.md` in each folder under `<dir>/agile/releases/`, where a close moves a release's file, so a design made between releases still goes past them. Their deferred rows and lists of earlier releases' highest IDs count like any other. It also reads each epic record there, `<dir>/agile/epics/*/epic.json`, because a project started fresh on that path has no requirements file and its first design's IDs sit only in its epics. Otherwise it reads `<dir>/REQUIREMENTS.md` alone. The other path's files are never read, even when they're there.
- In a requirements file it counts every token in Cadence's admission shape anywhere, in a table cell, a bullet, parentheses or prose: a prefix of 2 to 8 uppercase letters or digits with at least one letter, a dash, and one or more digits. A token is matched whole, so a longer run is never read as a shorter prefix. A date's `2026-03` has no letter and `S-05` has a one-letter prefix, so neither counts.
- In an epic record only the `requirements` list counts. The record's other text doesn't, since an outcome can say `SHA-256`. A record with no such list holds no ID.
- Numbers compare as integers, so `GH-12` is higher than `GH-9`.
- It prints one line per prefix, `highest for <PREFIX>: <n>`, sorted by prefix in code-unit order, and exits 0. Nothing else from a file is printed.
- With none of those files, or no ID in any of them, it prints one line, `seldon check: no project IDs`, and exits 0.
- When one of those files is there but can't be read, it prints `<file>: cannot read (<code>)`, such as `REQUIREMENTS.md: cannot read (EISDIR)` for a folder by that name, and exits 1 with no `highest for` line. An epic record that isn't valid JSON can't be read either: `agile/epics/E-01/epic.json: cannot read (not JSON)`. A `releases` or `epics` folder that can't be listed gets the same line, naming the folder. It does the same when it can't tell which path the project is on, as `--cadence` would say. Unlike "Stale links", it doesn't read that as absent: an ID is never renumbered, so a design numbered without one of them couldn't be put right.
- It exits 2 when the directory argument is missing or isn't a directory.

It's no format check, and `--prd` doesn't hold a PRD to the numbering rule: an ID already in `prd.md` is never renumbered, so a design numbered before the project gained that ID could never pass. A `REQUIREMENTS.md` that goes up to `CAT-4`, `LOAN-07` and `NFR-04` prints:

```
highest for CAT: 4
highest for LOAN: 7
highest for NFR: 4
```

### The project's Cadence path

```
node lib/check.mjs --cadence <dir>
```

This is for a step that asks whether the project is under Cadence, with `<dir>` the project's `.planning/`: it says which of Cadence's two paths the project is on.

- It looks first at Cadence's own marker, `<dir>/records/state.json`, which is `.planning/records/state.json` in a project. That marker is how a project on the agile path, the new one, is recognized: when the file is JSON whose `path` is `"agile"`, it prints `cadence: agile`, whether or not `<dir>/agile/project.md` or `<dir>/PROJECT.md` is there.
- When the marker isn't there or doesn't name the agile path, it still prints `cadence: agile` when `<dir>/agile/project.md` is a file, the new path's project file, whether or not `<dir>/PROJECT.md` is there too.
- Otherwise it prints `cadence: old` when `<dir>/PROJECT.md` is a file, the old path's.
- Otherwise it prints `cadence: none`.
- Each of those exits 0. It reads the contents of `records/state.json` and of no other file, and writes nothing.
- When it can't look for one of those files, for a reason other than the file or its folder not being there, it prints `<file>: cannot read (<code>)`, such as `agile/project.md: cannot read (EACCES)`, and exits 1. A `records/state.json` that is there but can't be read gets the same line and exit 1, whatever else the folder holds, and so does one that isn't valid JSON: `records/state.json: cannot read (not JSON)`.
- It exits 2 when the directory argument is missing or isn't a directory.

### The designs

```
node lib/check.mjs --designs <dir>
```

This is for a step that looks for a design document or needs a design's title, with `<dir>` the project's `.planning/seldon/`, never one named design's folder: it says which designs there are, which documents each one holds and what each brief is titled.

- It looks at `<dir>` itself, then at each folder directly inside it, and no deeper. It opens only the briefs, and writes nothing.
- A folder holding a file named `brief.md` is a design. It prints three lines for each: `design: "<folder>"`, then `  title: "<title>"`, then `  documents: ` and the documents there, separated by commas. The folder is `<dir>` as given, joined with the folder's name.
- The title is the text after `# ` on the brief's first line that starts with `# `. With no such line it prints `  title: none`, with no quotes.
- The documents are whichever of `brief.md`, `prd.md`, `spine.md`, `epics.md` and `architecture.md` are files there, in that order. It lists `architecture.md` when it's there, though this contract gives that file no shape. Any other file is left out.
- After the designs it prints two lines for each folder with no brief: `no brief: "<folder>"`, then its `  documents: ` line, which is `  documents: none` when it holds none of the five. A folder inside `<dir>` is listed when it holds anything at all, because its name is taken, and an empty one is left out. `<dir>` itself is listed only when it holds one of the five.
- In both groups `<dir>` comes first, then the folders inside it, sorted by name in code-unit order.
- With no design its first line is `seldon check: no design`, and any folders with no brief follow it. A `<dir>` that doesn't exist gets that same line, because a new project has no `.planning/seldon/` yet. Only `--files` accepts a missing folder too.
- Each of those exits 0. The folder and the title are quoted as JSON strings, so a quote mark, a control character or a line break in one stays escaped on its line. Nothing else from a file is printed.
- When a folder can't be listed, or a document can't be looked up or a brief can't be read, for a reason other than not being there, it prints only `"<path>": cannot read (<code>)`, such as `".planning/seldon/ledger/brief.md": cannot read (EACCES)`, and exits 1. No entry is printed beside it, since a partial list would make a design look absent.
- It exits 2 when the directory argument is missing, or is there and isn't a directory.

It's no format check: a design whose documents break every rule above is listed like any other. A `.planning/seldon/` with Tally's brief and PRD at the top, a named design in `reminders/` that holds only its brief, and a `notes/` folder holding one text file prints:

```
design: ".planning/seldon"
  title: "Tally"
  documents: brief.md, prd.md
design: ".planning/seldon/reminders"
  title: "Tally reminders"
  documents: brief.md
no brief: ".planning/seldon/notes"
  documents: none
```

### The project's files

```
node lib/check.mjs --files <dir>
```

This is for a step that needs to see which files a folder holds, such as the project's code or a design folder, without a listing tool of its own: it lists `<dir>` and every folder below it, and leaves out secret files by name.

- It prints one line for each file, `file: "<path>"`, sorted by path in code-unit order. The path is `<dir>` as given, joined with the file's place in it, so `--files .` gives `src/tools.mjs`.
- It never lists or enters `.git`, `.planning`, `node_modules` or `.venv`, at any depth, whether it's a file or a folder.
- It leaves out these secret names the same way: `.env*`, `*.env`, `.npmrc`, `.netrc`, `.pypirc`, `.pgpass`, `.htpasswd`, `.git-credentials`, `id_rsa*`, `id_dsa*`, `id_ecdsa*`, `id_ed25519*`, `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.jks`, `*.keystore`, `*.ppk`, `*.kdbx`, `*.tfstate*`, `*.tfvars`, `.ssh`, `.aws` and `.gnupg`.
- It also leaves out a file when its name, or any folder name in its printed path, contains `secret`, `credential`, `password` or `token`, and its extension is `.json`, `.yaml`, `.yml`, `.toml`, `.ini`, `.xml`, `.txt`, `.csv`, `.conf`, `.cfg` or `.properties`, or it has none. A source file with such a name, like `token.mjs`, is listed. The folder names in `<dir>` as given count, so a folder listed on its own, as in `--files secrets`, leaves out the same files `--files .` does. A folder above the project doesn't count, because it isn't in the path.
- `<dir>` itself is always entered, whatever its name. Names compare without regard to case.
- Only names decide, so a secret in a file with an ordinary name is still listed. The output doesn't say what was left out.
- A symlink inside `<dir>` is neither listed nor followed. `<dir>` itself may be one.
- When the `file: ` lines of the whole list, line breaks included, would pass 9,000 characters, it prints one level instead: a `file: ` line for each file directly in `<dir>`, then `folder: "<path>" (<n> files)` for each folder directly in it, both sorted by name in code-unit order. One file reads `(1 file)`. The count is every file the whole list would give below that folder, and a folder with none gets no line. The same command on that folder lists exactly those files, as a whole list or again by folder. One level is printed whole, even when it's over the limit itself.
- With no file to list it prints `seldon check: no files`. A `<dir>` that doesn't exist gets that same line, because a project may have no `docs/design/`.
- Each of those exits 0. A path is quoted as a JSON string, so a quote mark, a control character or a line break in one stays escaped on its line. It opens no file and writes nothing.
- When a folder inside `<dir>` can't be listed, for a reason other than not being there, the run goes on. After the list, or the no-files line, it prints `"<path>": cannot read (<code>)` for each, such as `"data": cannot read (EACCES)`, and exits 1. When `<dir>` itself can't be listed, that line is all it prints.
- It exits 2 when the directory argument is missing, or is there and isn't a directory.

It's no format check either. A project with `package.json`, `server.mjs`, `src/ledger.mjs`, `src/token.mjs`, `src/token.json`, a `.env`, a `certs/site.key` and Cadence's `.planning/` prints, with `--files .`:

```
file: "package.json"
file: "server.mjs"
file: "src/ledger.mjs"
file: "src/token.mjs"
```

## Examples

These are minimal. `samples/` has a complete set.

### brief.md

```markdown
# Tally

## Problem
Small clubs track dues in spreadsheets that drift out of date.
> our dues spreadsheet is always out of date

## Solution
A shared ledger that records each payment once and shows who owes what.
> one place to record each payment that shows who still owes

## Who it serves
Treasurers of clubs with under 200 members.
> treasurers like me, clubs under 200 members

## What's different
It records payments, not balances, so a balance is never typed by hand. [ASSUMPTION]

## Success criteria
A treasurer closes the month in under ten minutes. [ASSUMPTION]

## Scope
Members, dues and payments.
> members, dues, payments, that's it

## What it refuses
- It won't send invoices, because treasurers already invoice from their bank.
  > no invoices, we do those from the bank

## Vision
Every small club's books are right without anyone checking them. [ASSUMPTION]
```

### prd.md

```markdown
# Tally - PRD

## Requirements

### Ledger
- **LEDG-01**: A treasurer records a payment against a member.
  > one place to record each payment

### Members
- **MEMB-01**: A treasurer adds and archives members.
  > members, dues, payments

## Non-functional requirements
- **NFR-01**: The ledger loads in under a second for 200 members. [ASSUMPTION]

## User journeys
The treasurer opens the ledger, records three payments and checks who still owes.

## Non-goals
- It won't send invoices, because treasurers already invoice from their bank.
  > no invoices, we do those from the bank

## MVP scope
LEDG-01 and MEMB-01.
```

### spine.md

```markdown
# Tally - architecture spine

## S-01: Payments are the only stored truth
Kind: how state changes
Balances are computed from payments and never stored.
> one place to record each payment
```

### epics.md

```markdown
# Tally - epics

## E-01: Members
**Outcome:** A treasurer manages the member list.
**Boundaries:** Members only; no payments.
**Done when:**
- A member can be added and archived.
- Everything built so far, this epic included, works end to end, with every test passing and nothing half-built showing.
**Depends on:** None
**Requirements:** MEMB-01
**Spine decisions:** None

## E-02: Ledger
**Outcome:** A treasurer records payments and sees balances.
**Boundaries:** Payments and computed balances.
**Done when:**
- A balance always equals the sum of its payments.
- Everything built so far, this epic included, works end to end, with every test passing and nothing half-built showing.
**Depends on:** E-01
**Requirements:** LEDG-01, NFR-01
**Spine decisions:** S-01
```
