---
'@samizdata/mozaic': minor
---

Lines that survive newsprint. New tokens for line widths and the ink of rules: `--mz-stroke-grid`, `--mz-stroke-axis`, `--mz-stroke-rule`, `--mz-color-rule` and `--mz-rule-dash`, used by gridlines, axes, `RefLine`, `Arrow`, `Callout`, `LineEndLabels` leaders, the `Hemicycle` majority line and `StripChart`. On screen they keep today's look. In print the base style now draws gridlines in 40% black at 0.5 pt (instead of the style's pale grid colour), axis lines in dark grey at 0.5 pt, and reference lines and arrows in pure black at 1 pt with longer dashes, so they no longer break up or vanish on the press. `RefLine`'s `dash` and `stroke` now default to these tokens. A style that wants other print lines sets these tokens in `theme.print.tokens`.
