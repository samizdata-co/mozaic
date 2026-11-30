<!-- section: Publish -->

# Print and export

The same chart file renders for print. Print mode:

- uses a fixed width in millimetres (`mm(55)` converts to CSS pixels),
- applies the style's print tokens (sizes in points),
- drops interactive parts: tooltips, pointer areas, buttons, data tables.

```svelte
<script>
	import { mm } from '@samizdata/mozaic/core';
</script>

<MyChart style={theme} locale="ro" medium="print" width={mm(55)} />
```

The preview page and the docs gallery have a print switch.

## Lines in print

Newsprint loses thin lines that look fine on screen. Pale tints are printed as a screen of dots, and a line a quarter of a millimetre wide is about one dot wide, so it breaks up or disappears. Near-black greys are printed in all four inks, and on a newspaper press those are slightly out of register, so a thin dashed line in them comes out faint and fuzzy.

Print mode therefore replaces the style's line tokens with ones that survive the press, without changing the web version:

| Token                                 | Screen (base)      | Print                         |
| ------------------------------------- | ------------------ | ----------------------------- |
| `--mz-color-grid`, `--mz-stroke-grid` | style's grid, 1 px | `#999999` (40% black), 0.5 pt |
| `--mz-color-axis`, `--mz-stroke-axis` | style's axis, 1 px | `#666666`, 0.5 pt             |
| `--mz-color-rule`, `--mz-stroke-rule` | text colour, 1 px  | `#000000`, 1 pt               |
| `--mz-rule-dash`                      | `4 3`              | `4pt 2pt`                     |
| `--mz-line-rendering`                 | `crispEdges`       | `auto`                        |

Rules are reference lines (`RefLine`, quadrant lines in `ScatterChart`) and annotation arrows (`Arrow`, `Callout`). Grids use the grid tokens, axis lines and tick marks the axis tokens. `--mz-line-rendering` is the `shape-rendering` of gridlines, axes and rules: on screens they snap to whole pixels, but in print they must not, because Chrome's PDF output draws crisp-edged strokes thinner than a pixel as hairlines, whatever their width. A style can set different values in `theme.print.tokens`, for better paper or a press that needs heavier lines.

Keep lines that must be seen in grey or black rather than a colour tint. If lines still break up, ask the production desk how they convert the RGB PDF: pure black should go to the black plate only.

## mozaic export

```bash
pnpm build
pnpm export          # = mozaic export build
```

The `mozaic` command comes with `@samizdata/mozaic`. For every embed listed in `build/embed/manifest.json`, `mozaic export` opens the page in a headless Chromium and writes:

| File                | What                                                               |
| ------------------- | ------------------------------------------------------------------ |
| `web.png`           | the chart at 640 px, 2× resolution, for social media and fallbacks |
| `web.svg`           | the whole chart (title, plot, footer) as one SVG                   |
| `print-<width>.svg` | the chart at each print width, editable in Illustrator or Inkscape |
| `print-<width>.pdf` | vector PDF at the exact size, fonts embedded                       |

Options: `--out <dir>`, `--only <slug,slug>`, `--formats svg,pdf,png`, `--web-width <px>` and `--browser <path>`.

### Browser

The exporter uses, in order: `--browser`, `$MOZAIC_BROWSER`, Playwright's Chromium (`pnpm dlx playwright install chromium`), any other Chromium in Playwright's cache, then common system locations. It tries each until one starts.

## SVG details

`figureToSvg(figure)` (from `@samizdata/mozaic/export`, also behind the SVG buttons) converts the rendered chart:

- SVG layers are copied with computed styles inlined, so no CSS is needed.
- HTML text (title, subtitle, legend, footer) becomes SVG `<text>`, one element per rendered line with words positioned exactly, so it stays editable.
- Elements with a background colour (legend swatches) become rectangles.

If the designer does not have the fonts, open the SVG or PDF and convert text to outlines in Illustrator or Inkscape.

The download buttons under a chart (`<Chart download>`, see [Embedding](../embedding/)) add 20 px of space around it (`figureToSvg(figure, { padding })` for your own). Their PNGs embed the web fonts the chart uses, so the text looks as it does on the page; the SVGs name the fonts without embedding them.

## Colour

Exports are RGB. Print palettes are chosen to survive conversion; colour management (CMYK, PDF/X) is left to the print designer.
