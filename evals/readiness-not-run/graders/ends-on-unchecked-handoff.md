---
type: regex
target: last_message
pattern: '^(?<![\s\S])(?![\s\S]*/cad-(?!agile --brief \.planning/seldon(?![\w/-])))[\s\S]*?(?:^|\n)[ \t]*The design was not checked before this handoff\.[ \t]*\r?\n[\s\S]*?To hand this design to Cadence, run:[\s\S]*\n[ \t]*/cad-agile --brief \.planning/seldon\s*(?:```\s*)?$'
---
