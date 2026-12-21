---
'@samizdata/mozaic': patch
---

SVG exports write each line of header and footer text as one `<text>` that flows from where the browser aligned it (its inline runs, such as a bold "Note:" or a linked source, as `<tspan>`s), instead of one positioned `<tspan>` per word. Where the web font is missing (an SVG renderer, a print designer's machine), the fallback font keeps its own word spacing instead of piling words on top of each other.
