---
'@samizdata/mozaic': minor
---

The `ro` locale groups thousands with a no-break space instead of a dot: "12 600 lei", "1 234,5". This applies everywhere mozaic formats numbers in Romanian: axes, tooltips, tables, recipes, `createLocale('ro')` and `typedNumber()`. Projects that set `definitions.ro.number.thousands` to a space themselves can drop that override. Update any tests that expect "1.000".
