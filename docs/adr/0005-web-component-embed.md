# ADR 0005: An optional web component embed

- Status: accepted
- Date: 2026-11-24

## Context

Embeds are prerendered pages in auto-resizing iframes (ADR 0001, PLAN §8). Iframes work on any site and keep
the CMS's CSS out, but the host page must run `embed.js` to resize them, tooltips can't leave the iframe's
box, and every chart loads its own copy of the runtime and fonts. Datawrapper now recommends a script embed
that draws the chart in a Shadow DOM in the host page. Some outlets allow scripts in articles and would
prefer that.

## Decision

- Keep the iframe as the default. Add a web component, `<mozaic-chart project chart locale theme>`, that a
  project opts into with an entry (`src/element.ts` calling `defineChartElements()`) and a second Vite build
  (`elementConfig()` from `@samizdata/mozaic/vite`) after the site's.
- Build one **classic script** per project (`element.js`, IIFE), not ES modules: module scripts and dynamic
  imports are fetched with CORS, and embed hosts often don't send the headers. The project's charts, Svelte
  and mozaic go in it; charts are client-rendered with `mount()`.
- Compile Svelte with `css: 'injected'`: Svelte adds each component's styles to the root it mounts in, the
  shadow root. `:host { all: initial }` stops inherited styles at the element.
- Rewrite `rem` to `calc(n * var(--mz-rem, 16px))` in component CSS (a Svelte style preprocessor in the build)
  and in theme tokens (at runtime). `--mz-rem` is registered as a `<length>` and set to `1em` on `:host`,
  where `all: initial` has made `1em` the reader's default font size: the same as `rem` in an iframe, whatever
  root size the host page sets.
- Share the tag between projects through a small registry on `window` (`__mozaicElements`): the first script
  defines the element, every script registers its project's `mount()`. The element and the registry only
  talk through that interface and a `mozaic:element-register` event, so bundles built with different mozaic
  versions coexist. Keep it backward compatible.
- The element's children are its fallback (a link to the iframe page in `elementCode()`'s snippet): they
  show until the script draws the chart, and when it can't.

## Consequences

- Projects that don't opt in are unchanged. The web component bundle is about 65 kB gzipped for three charts.
- The element needs JavaScript and a CMS that allows scripts, and runs the project's code in the publisher's
  page. Print and `mozaic export` still use the iframe pages.
- Library code must work inside a shadow root: no `document.getElementById` for the chart's own elements,
  `composedPath()` for outside-click tests. `touchHold` and `ChartTools` were changed for this.
- The docs site builds `build/element.js` from three gallery charts, and `e2e/element.e2e.ts` checks it on a
  page with hostile CSS.
