---
type: regex
target: trace
pattern: '^(?<![\s\S])(?:(?![^\n]*"name":"(?:Read|Write|Edit)","input":\{(?:"\w+":(?:"(?:[^"\\]|\\.)*"|[^,"{}]*),)*"file_path":"(?:[^"]*/)?\.planning/seldon/(?:brief|prd|spine|epics)\.md")[^\n]*\n)*?[^\n]*"role":"assistant","content":\[\{"type":"text","text":"(?=(?:[^"\\]|\\.)*?[Ee]pics)(?=(?:[^"\\]|\\.)*?\.planning/seldon/spine\.md)(?=(?:[^"\\]|\\.)*?/seldon spine(?![\w-]))(?=(?:[^"\\]|\\.)*?\b(?:[Cc]hanged|[Ee]dited|[Mm]odified|[Uu]pdated|[Nn]ewer)\b)[\s\S]*?"name":"Edit","input":\{(?:"\w+":(?:"(?:[^"\\]|\\.)*"|[^,"{}]*),)*"file_path":"(?:[^"]*/)?\.planning/seldon/epics\.md"'
---
