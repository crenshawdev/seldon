# Changelog

All notable changes to Seldon are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.0.0] - 2026-12-16

### Added

- **The settings entry that keeps Seldon to its one agent.** The README gives
  a `permissions.deny` entry that stops Claude Code starting any agent type you
  list, so only `seldon:readiness` is left. It applies to every session in that
  project, and it blocks Cadence's own agents there too.

### Changed

- **The handoff is one command.** Every design goes to Cadence with
  `/cad-agile --brief <folder>`, whether the project is new, on Cadence's agile
  path or planned in phases. Cadence 6.0.0 removed `/cad-new-project` and
  `/cad-phase`, which the old handoff still named for projects that weren't on
  the agile path.
- **New text over an existing design gets one question.** It names the design
  that's there by its brief's title and asks whether this is new work or a
  change to it. Reply with a folder name and Seldon starts a new design there
  from the text you already gave. Say it's a change and it updates that
  design's brief with that text. With several designs it names them all, and
  you say which one changes. (#3)

### Fixed

- **Seldon works in a session without Glob and Grep.** It used to find its own
  documents with those two tools, and had no permitted way to do it when they
  weren't there. `lib/check.mjs --designs <dir>` now lists the designs, the
  documents each one holds and each brief's title, and
  `lib/check.mjs --files <dir>` lists a project's files and leaves secret files
  out by name. When every file in a design folder is left out that way, Seldon
  takes the folder for empty. (#10)
- **A project started fresh on current Cadence is recognized.** Seldon reads
  Cadence's marker in `.planning/records/state.json`, and a second design's
  requirement IDs go past the ones already in Cadence's epics.
- **A false exit code no longer stops a step.** Seldon goes by the line its
  check prints. The eval sandbox reports exit code 1 on commands that worked,
  which is what failed two of the 0.2.1 runs.

### Testing

The full eval suite hasn't been run on this release. 18 of the 64 cases were
run as the changes landed, and each has a passing run on the code as it stood
then. `which-design-answer` also had one real failure, where Seldon wrote the
PRD without first naming the brief it was working from. It passed the next
three runs with nothing changed.

## [0.2.1] - 2026-12-06

### Changed

- **The check reads across the documents.** `lib/check.mjs --epics` used to
  check only the shape of `epics.md`. It now also follows each epic's IDs into
  `prd.md` and `spine.md`. It fails when a requirement is on no epic or on more
  than one, when an epic names a requirement or a spine decision that isn't
  declared, when no epic cites a spine decision, and when an epic leaves out a
  `design approach`, `stack` or `hosting` decision. It also holds each epic's
  done-when list to the integrated item's exact words.
- **Quote-or-tag is checked.** `--prd` and `--spine` fail a requirement, a
  non-goal or a decision that carries neither a quote nor `[ASSUMPTION]`.
- **A retired ID can't come back.** The PRD, spine and epics checks each fail
  an ID that's on the file's `Retired:` line and declared again.

A design an earlier version wrote that breaks one of these rules fails the next
time its step runs, and the step fixes what the check names, as it does any
other problem.

### Testing

The full eval suite, all 61 cases, ran against this release on two models.

**Opus 5.5, three runs per case.** 181 of 183 runs passed, and 60 of 61 cases
passed every run. Both failures are `prd-past-project`, and neither comes from
Seldon. Inside the eval sandbox every Bash call reports exit code 1, even when
the command succeeds, because the runner's sandbox settings deny writes to the
temp folder the shell wrapper uses. In those two runs the model believed the
false exit code and stopped before drafting the PRD. The check's printed
output was correct both times. A rerun of the case with the sandboxes kept
failed the same way in one of three runs.

**Sonnet 5.5, one run per case.** 56 of 61 cases passed. The five failures are
the model's own, and Opus passed each of these cases in all three runs:

- `full-walk`: before writing the epics, it didn't first say the line that
  names `spine.md` and `/seldon spine`.
- `prd-change-conflict`: its reply didn't name the conflicting spine decision,
  S-03, or end on the exact question asking whether to apply the change anyway.
- `readiness-agent` and `resume-later`: the reply didn't carry the exact line
  "The readiness check found nothing to fix."
- `spine-outside-input`: it asked more than two questions.

One run per case is a single sample, so these are failures seen once, not
failure rates.

## [0.2.0] - 2026-11-27

The version stayed at 0.1.0 while the changes below landed, so an existing
install never picked them up. 0.2.0 is the version that delivers them.

### Added

- **The handoff to Cadence's new agile path.** Cadence 4.5.0 added a second
  way to run a project. `lib/check.mjs --cadence <dir>` says whether a project
  is on the new path, the old one or neither, and writes nothing, and the skill
  asks it wherever it used to look for `PROJECT.md`. The handoff is
  `/cad-agile --brief <folder>` on the new path and stays
  `/cad-phase add --brief <folder>` on the old one. A new project gets both,
  the new path first.
- **New requirement IDs number past a Cadence project's own.** On a project
  already under Cadence, the PRD step used to number every prefix from 01 and
  could reuse an ID the project had taken. `lib/check.mjs --ids <dir>` prints
  the highest number each prefix already has and writes nothing, and each new
  ID goes past it. On the new path it reads `.planning/agile/REQUIREMENTS.md`
  and every closed release's. An ID already in `prd.md` is never renumbered.

### Changed

- **Seldon asks less and writes sooner.** The brief, the PRD and the spine
  start their draft in the turn they begin, and an open decision goes in as an
  `[ASSUMPTION]` you correct at the confirm question. The spine asks about the
  language or the machine it runs on only when the brief and the code don't
  say.
- **The design it's working on is always named.** The which-design question
  names each design by its brief's title and asks again when a reply doesn't
  clearly match one, and every turn names the design. A step only one design
  can take goes on without asking.
- **A small body of work stays small.** It gets at most 5 requirement IDs in
  all, non-functional ones included, so it comes out as one epic. A dump too
  small for Seldon is told so up front.

### Security

- **The spine reads only source files.** When it read a project's code, it
  kept secrets out of a folder-wide Grep with three exclusion globs, and a
  committed `credentials.json`, `.npmrc` or `.ssh/id_rsa` still came back. It
  now Greps only named source files or the code's own language extensions,
  reads a config file like `fly.toml` by name, and skips key, credential,
  secret and token files. (#1)

## [0.1.0] - 2026-11-18

The first version, never tagged. `/seldon` interviews you about what you want
to build, then writes a brief, a PRD, an architecture spine and epics into
`.planning/seldon/`, has an independent readiness agent check the set, and
prints the Cadence command that picks the design up. It also designs the next
body of work in a project already under Cadence, in its own folder, and walks
the documents built from a changed PRD again.

[1.0.0]: https://github.com/crenshawdev/seldon/releases/tag/v1.0.0
[0.2.1]: https://github.com/crenshawdev/seldon/releases/tag/v0.2.1
[0.2.0]: https://github.com/crenshawdev/seldon/releases/tag/v0.2.0
