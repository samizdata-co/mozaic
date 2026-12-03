---
'@samizdata/mozaic': minor
---

`PercentileChart`: the reader's result comes first.

- The number box, the `controls` snippet and the `summary` sit in one tinted panel. The summary is set large in the title font, with its percentages underlined, and the percentages at the right of the strips are bigger.
- The number box groups thousands as the reader types, with the locale's separators ("34,432", "12.600"). It takes decimals when `step` does.
- `controls` is drawn after the number box, not before it, and its `<label>` and `<select>` are styled to match: remove your own CSS for them.
- Removed: the slider, with its `min` and `max` props, and the dot per percentile, with `percentileLabel`. The band and the median keep their tooltips. Readers can still click or drag on the strips, now across the whole x domain.
- `readout` can return two lines, split by `\n` ("less than\n65%"): lines with digits are set large, the others small.
- `panelColor`: the panel's background. Defaults to a tint of the style's grid colour.
- The legend is neutral grey and matches the marks.

`typedNumber()` in `@samizdata/mozaic/locale`: group a number's thousands while it is being typed in a text box, keeping the caret in place.
