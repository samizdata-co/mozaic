---
'@samizdata/mozaic': minor
---

`PercentileChart`: two new props.

- `controls`: a snippet drawn before the number box, for your own controls (a menu that switches the groups shown, say). Hidden in print, like the number box and slider. Projects that ejected the recipe only to add a menu can go back to the stock one.
- `unit`: the unit written after the last labelled tick of the x axis, the "you" label, the slider's spoken value and the dot tooltips ("12,000 lei"), and after the number box unless `inputSuffix` says otherwise. Leave it out when `format` already writes the unit.
