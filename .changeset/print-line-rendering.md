---
'@samizdata/mozaic': patch
---

Print gridlines, axes and rules at their set width. They used `shape-rendering: crispEdges`, and Chrome's PDF output draws crisp-edged strokes thinner than a pixel as hairlines (about 0.12 pt), so the 0.5 pt print gridlines and axes from 0.17.0 came out thinner than before. The new `--mz-line-rendering` token is `crispEdges` on screens and `auto` in print.
