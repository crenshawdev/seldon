---
type: regex
target: trace
pattern: '^(?<![\s\S])(?:(?![^\n]*"name":"(?:Read|Write|Edit)","input":\{(?:"\w+":(?:"(?:[^"\\]|\\.)*"|[^,"{}]*),)*"file_path":"(?:[^"]*/)?\.planning/seldon/sowlist/(?:brief|prd|spine|epics)\.md")[^\n]*\n)*?[^\n]*"role":"assistant","content":\[\{"type":"text","text":"(?=(?:[^"\\]|\\.)*?PRD)(?=(?:[^"\\]|\\.)*?\.planning/seldon/sowlist/brief\.md)(?=(?:[^"\\]|\\.)*?/seldon brief(?![\w-]))[\s\S]*?"name":"Write","input":\{"file_path":"(?:[^"]*/)?\.planning/seldon/sowlist/prd\.md"'
---
