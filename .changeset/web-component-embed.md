---
'@samizdata/mozaic': minor
---

Optional web component embed. `defineChartElements()` from `@samizdata/mozaic/embed` registers a project's charts for `<mozaic-chart project chart locale theme>`, which draws them in a Shadow DOM in the host page: no iframe, no resizing script, the page's CSS kept out and `rem` kept at the reader's font size. `elementConfig()` from the new `@samizdata/mozaic/vite` builds them into one classic script (`element.js`), and `elementCode()` writes the snippet. Iframes stay the default; projects opt in (see the embedding guide). Tooltips and legends that stay open after a tap, and the embed code's chart title, now also work inside a shadow root.
