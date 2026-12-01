---
'@samizdata/mozaic': patch
---

No more "ResizeObserver loop completed with undelivered notifications" errors when a chart changes width. `Chart` and `Plot` watched their own box for the width, and that box changes height when the width changes (titles re-wrap, the plot resizes), so the browser had a notice it couldn't deliver in the same frame. They now measure an empty, zero-height probe inside them instead. `.mz-chart` is now `position: relative`.
