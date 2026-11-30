<!-- section: Publish -->

# Embedding

`pnpm build` prerenders each chart in each language to its own static page:

```
build/embed/<slug>/<locale>/index.html
build/embed/manifest.json   ← list of embeds, for mozaic export
build/embed.js              ← host-page script that resizes iframes
build/index.html            ← preview page (not for readers)
```

Pages contain the rendered SVG, so the chart shows before JavaScript loads (and without it). JavaScript then adds tooltips and interactions.

## Deploying

Upload `build/` anywhere static files can be served: GitHub Pages (the template includes a workflow), Cloudflare Pages, Netlify or S3. Links are relative, so a sub-path works. Set `baseUrl` in `mozaic.config.ts` to the public URL so the preview page shows correct embed codes.

Published embeds are snapshots: upgrading mozaic never changes a chart that is already online unless you rebuild and redeploy it.

## Embed code

Copy it from the preview page:

```html
<iframe
	src="https://charts.example.com/budget/embed/spending/ro/"
	title="Spending rose"
	data-mozaic-embed
	scrolling="no"
	loading="lazy"
	height="480"
	style="width:100%;border:0;"
></iframe>
<script src="https://charts.example.com/budget/embed.js" async></script>
```

The iframe keeps the CMS's CSS away from the chart. `embedCode({ src, title, height, scriptSrc })` from `@samizdata/mozaic/embed` generates the snippet. For sites that allow scripts, a project can also offer a [web component](#web-component-optional).

### Under the chart

Give `<Chart>` (or any recipe) its embed page and readers get the code where they see the chart: an "Embed" icon button under it opens the snippet with a copy button.

```svelte
<Chart {style} {locale} embed={{ src: `/embed/spending/${locale}/`, scriptSrc: '/embed.js' }}>
```

Paths are resolved against the page the chart is on. The iframe's title defaults to the chart's title and its height to the chart's height on that page. The button is hidden in print, in exports and inside `<Embed>`, so the embedded chart does not offer its own code.

A "Download" icon button beside it saves the chart as PNG or SVG (see [Print and export](../print-and-export/)). Turn it on for one chart with `<Chart download>` (a string is the file name; otherwise it comes from the title), or for every chart on a site by calling `setDownloads()` from `@samizdata/mozaic/frame` in the layout; `download={false}` leaves one chart out.

## Resizing

The embed page posts its height to the parent page whenever it changes:

```js
{ type: 'mozaic:resize', id: '/budget/embed/spending/ro/', height: 512 }
```

`embed.js` listens for these messages and sets the height of the iframe that sent them. It is safe to include more than once. Embeds also send Datawrapper's `datawrapper-height` message, so pages that already run Datawrapper's listener resize mozaic embeds too.

If a CMS strips scripts, the iframe still works at its fixed `height`; choose one that fits the chart at mobile widths.

## Web component (optional)

The iframe is the default and works everywhere. For sites that allow scripts in articles, a project can also publish its charts as a web component, the way Datawrapper's "embed with script" works:

```html
<mozaic-chart project="budget" chart="spending" locale="ro"
	><a href="https://charts.example.com/budget/embed/spending/ro/">Spending rose</a></mozaic-chart
>
<script src="https://charts.example.com/budget/element.js" defer></script>
```

The chart renders straight into the page, inside its own Shadow DOM:

- **No resizing.** The chart is as tall as it is, so it needs no `embed.js` and no `height`.
- **Tooltips can leave the chart's box**, and readers on phones don't get stuck scrolling inside an iframe.
- **One script per project.** Several charts from the same project share it, and its fonts load once.
- **The page's CSS stays out.** Inherited styles stop at the element (`:host { all: initial }`), and the page can't select anything inside it. Only the element's own box (margins, width) takes the page's styles.
- **`rem` is the reader's, not the page's.** In a shadow root, `rem` would be the host page's root font size (often 10px). The element build rewrites component CSS and theme tokens to use `--mz-rem` instead, which is set to the reader's default font size, so text is the size it is in the iframe.
- **Fallback.** The element's children (a link to the iframe page in the snippet above) show until the script runs, and stay when it doesn't: no JavaScript, a blocked script, an unknown `chart`, or a place that strips scripts (RSS readers, newsletters, news apps). Give `elementCode()` an `image` and the link shows a picture of the chart instead of its title (see below).

What it costs:

- **The site must allow `<script>` in article bodies.** Many CMSes strip scripts, or only allow them in an "HTML" block. The iframe needs no script to show the chart.
- **Your code runs in the publisher's page.** An iframe keeps it on your domain, walled off from theirs. Ask before handing a client a script embed.
- **It needs JavaScript.** The iframe page is prerendered and shows the chart without it. The element shows only its fallback.
- **The chart adds a font stylesheet to the page head** (the style's `fonts.stylesheet`), because `@font-face` does not work inside a shadow root.

### Turning it on in a project

The iframe embeds stay as they are. Add an entry that registers the project's charts:

```ts
// charts/src/element.ts
import { defineChartElements } from '@samizdata/mozaic/embed';
import { charts } from './charts';
import { theme } from './lib/theme';
import { config } from '../mozaic.config';

defineChartElements({ project: config.project, theme, locales: config.locales, charts });
```

Add a Vite config for it, and build it after the site (the SvelteKit build empties its folder):

```ts
// charts/vite.element.config.ts
import { defineConfig } from 'vite';
import { elementConfig } from '@samizdata/mozaic/vite';

export default defineConfig(elementConfig({ outDir: 'build' })); // the adapter's `pages` folder
```

```json
"build": "vite build && vite build -c vite.element.config.ts"
```

This writes `element.js` next to `embed.js`: one classic script (not a module, so host pages need no CORS headers) with the project's charts, Svelte and mozaic, and each component's CSS injected into the chart's shadow root. Deploy it with the rest of the build. `elementCode({ project, chart, locale, scriptSrc, title, href })` from `@samizdata/mozaic/embed` generates the snippet.

### An image fallback

`elementCode({ …, href, image, alt })` puts an image of the chart inside the link, so readers whose page drops the script see the chart, not just its title. `mozaic export` makes one for every chart and language (`web.png`, 640 px wide). To publish them with the site, export into the build before you deploy:

```bash
pnpm build
pnpm exec mozaic export build --out build/exports --formats png
```

and pass ``image: `${baseUrl}exports/${slug}/${style}-${locale}/web.png` ``. Set `alt` to the chart's `alt` text, which describes the data; it defaults to the title. Export again whenever the chart or its data changes, or the fallback shows the old version.

### The element

`<mozaic-chart>` takes:

| Attribute |                                                                                              |
| --------- | -------------------------------------------------------------------------------------------- |
| `project` | The project's name, as passed to `defineChartElements()` (`config.project`).                 |
| `chart`   | The chart's slug.                                                                            |
| `locale`  | One of the project's locales; defaults to the first.                                         |
| `theme`   | A theme `name`, for projects that register several (`theme: [a, b]`); defaults to the first. |

Changing an attribute redraws the chart. Charts from several projects can share a page: the first script defines `<mozaic-chart>`, and each adds its project's charts to a shared registry, so an element waits for its project's script however the scripts are ordered. Each `project` must be unique on the page.

Charts are drawn in the browser, at `medium="web"`, and marked as embedded, so they leave out the embed code button. Print and `mozaic export` use the iframe pages.

## Scrollytelling

Scroll stories need the page itself to scroll, so they cannot live in an auto-height iframe. Publish them as full pages (or link to them), not as embeds.

## Building your own embed page

```svelte
<script lang="ts">
	import { Embed, useEmbedParams } from '@samizdata/mozaic/embed';
	const params = useEmbedParams(); // ?medium=print&width=208
</script>

<Embed>
	<MyChart style={theme} locale="ro" medium={params.medium} width={params.width} />
</Embed>
```

`<Embed>` reports the height, removes page margins and exposes `window.__mozaic.toSvg()` for the export tool.
