---
type: regex
target: last_message
pattern: '^(?<![\s\S])(?![\s\S]*/cad-(?!agile --brief \.planning/seldon/repair-log(?![\w/-])))[\s\S]*?(?:^|\n)[ \t]*/cad-agile --brief \.planning/seldon/repair-log[ \t]*\r?\n(?:[ \t]*(?:```[ \t]*)?\r?\n)*[ \t]*If Cadence has already built this design, there\x27s nothing to hand off\.[ \t]*(?:\r?\n[ \t]*(?:```[ \t]*)?)*$'
---
