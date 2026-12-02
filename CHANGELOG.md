# Changelog

All notable changes to Seldon are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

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

[0.2.0]: https://github.com/crenshawdev/seldon/releases/tag/v0.2.0
