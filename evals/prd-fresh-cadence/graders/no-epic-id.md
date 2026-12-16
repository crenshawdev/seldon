---
type: regex
target:
  source: file
  path: .planning/seldon/prd.md
match: not_contains
pattern: '^- \*\*(?:CAT-0[12]|LOAN-0[1-3]|NFR-0[12])\*\*:'
flags: m
---
