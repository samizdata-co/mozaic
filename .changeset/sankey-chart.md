---
'@samizdata/mozaic': minor
---

New `SankeyChart` recipe: a Sankey (alluvial) diagram of paths through two or more columns (who → what was proposed → what happened), with bands coloured by one column so readers can follow each group to where it ended up, node names and totals above each node, column titles, and a tooltip on hover or keyboard focus. Its layout is the new `sankeyLayout` transform (with `sankeyLinkPath` for the band shapes).
