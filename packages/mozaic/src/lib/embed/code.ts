function attr(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

/** The HTML snippet to paste into a CMS to embed a chart. */
export function embedCode(options: { src: string; title: string; height?: number; scriptSrc?: string }): string {
	const { src, title, height = 480, scriptSrc } = options;
	const iframe = `<iframe src="${attr(src)}" title="${attr(title)}" data-mozaic-embed scrolling="no" loading="lazy" height="${height}" style="width:100%;border:0;"></iframe>`;
	return scriptSrc ? `${iframe}\n<script src="${attr(scriptSrc)}" async></script>` : iframe;
}

/** Where a chart's embed page is, for the embed code shown under the chart (`<Chart embed>`). */
export interface ChartEmbed {
	/** The chart's embed page. A path is resolved against the page the chart is on. */
	src: string;
	/** The host-page script that resizes the iframe (`embed.js`), resolved the same way. */
	scriptSrc?: string;
	/** The iframe's title; defaults to the chart's title. */
	title?: string;
	/** The iframe's height before the script resizes it; defaults to the chart's height where it is shown. */
	height?: number;
}

/**
 * The HTML snippet for the web component embed (`<mozaic-chart>`), the optional alternative to the
 * iframe for sites that allow scripts. Its children (an image of the chart and a link to the embed
 * page, when `image` and `href` are given) show until the script runs, and where it does not: no
 * JavaScript, RSS readers, newsletters, apps.
 */
export function elementCode(options: {
	/** The project's name, as registered by `defineChartElements()`. */
	project: string;
	/** The chart's slug. */
	chart: string;
	locale?: string;
	/** A theme name, for projects that register several. */
	theme?: string;
	/** The project's element script (`element.js`). */
	scriptSrc: string;
	/** The chart's title, the text of the fallback link. */
	title: string;
	/** The chart's embed page, linked from the fallback for readers without JavaScript. */
	href?: string;
	/** An image of the chart (`web.png` from `mozaic export`), shown in the fallback instead of the title. */
	image?: string;
	/** The image's alt text: the chart's `alt`. Defaults to `title`. */
	alt?: string;
}): string {
	const { project, chart, locale, theme, scriptSrc, title, href, image, alt = title } = options;
	const attrs = [`project="${attr(project)}"`, `chart="${attr(chart)}"`];
	if (locale) attrs.push(`locale="${attr(locale)}"`);
	if (theme) attrs.push(`theme="${attr(theme)}"`);
	const content = image
		? `<img src="${attr(image)}" alt="${attr(alt)}" loading="lazy" style="display:block;width:100%;height:auto;">`
		: text(title);
	const fallback = href ? `<a href="${attr(href)}">${content}</a>` : image ? content : '';
	return `<mozaic-chart ${attrs.join(' ')}>${fallback}</mozaic-chart>\n<script src="${attr(scriptSrc)}" defer></script>`;
}

function text(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}
