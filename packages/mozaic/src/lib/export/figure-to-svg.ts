/**
 * Convert a rendered chart (`<figure class="mz-chart">`, HTML header and
 * footer included) into one standalone SVG. Runs in the browser: it reads
 * layout and computed styles from the live DOM.
 *
 * - SVG layers are copied with computed styles inlined (no CSS needed).
 * - HTML text becomes SVG `<text>`, one element per rendered line, so it
 *   stays editable in Illustrator or Inkscape. A line's words flow as text
 *   from where the browser aligned it, not one positioned run per word, so a
 *   fallback font (where the web font is missing) keeps its own spacing.
 * - Elements with a background colour (legend swatches) become rectangles.
 * - Interactive-only parts (tooltips, buttons, data tables) are left out, and the image ends above the
 *   controls under the chart.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

const SVG_STYLE_PROPS = [
	'fill',
	'fill-opacity',
	'stroke',
	'stroke-width',
	'stroke-opacity',
	'stroke-dasharray',
	'stroke-linejoin',
	'stroke-linecap',
	'paint-order',
	'opacity',
	'font-family',
	'font-size',
	'font-weight',
	'font-style',
	'letter-spacing',
	'text-anchor',
	'dominant-baseline',
	'shape-rendering',
	'visibility'
];

const EXCLUDE = [
	'.mz-html',
	'.mz-visually-hidden',
	'.mz-button-group',
	'.mz-data-table',
	'.mz-data-download',
	'.mz-chart-tools',
	'.mz-table-search',
	'.mz-table-more',
	'.mz-tooltip',
	'[data-mz-export="exclude"]',
	'script',
	'style',
	'button',
	'input',
	'select',
	'textarea'
].join(',');

function escapeXml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function transparent(color: string): boolean {
	return !color || color === 'transparent' || /rgba\([^)]*,\s*0\)$/.test(color);
}

/** Whether an element is left out of exports: interactive-only parts and the controls under the chart. */
export function isExcluded(el: Element): boolean {
	return el.closest(EXCLUDE) !== null;
}

function hidden(el: Element): boolean {
	if (isExcluded(el)) return true;
	const cs = getComputedStyle(el);
	return cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0;
}

function inlineSvg(svg: SVGSVGElement, x: number, y: number, width: number, height: number): string {
	const clone = svg.cloneNode(true) as SVGSVGElement;
	const source = [svg, ...svg.querySelectorAll('*')];
	const target = [clone, ...clone.querySelectorAll('*')];
	source.forEach((el, i) => {
		const out = target[i] as Element;
		const cs = getComputedStyle(el);
		const style = SVG_STYLE_PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`)
			.filter((s) => !s.endsWith(':'))
			.join(';');
		out.setAttribute('style', style);
		out.removeAttribute('class');
		out.removeAttribute('role');
		out.removeAttribute('aria-labelledby');
		out.removeAttribute('aria-describedby');
	});
	// Interactive-only SVG parts (matched on the source, which still has its classes).
	source.forEach((el, i) => {
		if (el.matches?.('.mz-pointer-area, .mz-voronoi')) target[i].remove();
	});
	clone.setAttribute('x', String(x));
	clone.setAttribute('y', String(y));
	clone.setAttribute('width', String(width));
	clone.setAttribute('height', String(height));
	clone.removeAttribute('style');
	clone.setAttribute('overflow', 'visible');
	return new XMLSerializer().serializeToString(clone);
}

/** One rendered line of a block of text: runs of words in the same style, in order. */
interface TextLine {
	top: number;
	bottom: number;
	left: number;
	right: number;
	fontSize: number;
	anchor: 'start' | 'middle' | 'end';
	runs: { attrs: string; text: string }[];
	/** The text so far ended in white space, so the next run starts with a space. */
	space: boolean;
}

/** Lines of text by block and rounded top, and the line each block's text last reached. */
interface TextState {
	lines: Map<Element, Map<number, TextLine>>;
	current: Map<Element, TextLine>;
}

/** The box text flows in: the nearest ancestor that isn't an inline element. */
function textBlock(el: Element): Element {
	let block = el;
	while (block.parentElement && ['inline', 'contents'].includes(getComputedStyle(block).display))
		block = block.parentElement;
	return block;
}

/**
 * Adds a text node's words to the lines of its block. Words in one style on one line become one run; a run
 * starts with a space where the text had one before it.
 */
function addTextLines(node: Text, state: TextState): void {
	const parent = node.parentElement;
	if (!parent) return;
	const block = textBlock(parent);
	if (!node.data.trim()) {
		// White space between inline elements: a space before the next run.
		const line = state.current.get(block);
		if (line && node.data) line.space = true;
		return;
	}
	const cs = getComputedStyle(parent);
	const fontSize = parseFloat(cs.fontSize);
	const transform = cs.textTransform;
	const align = getComputedStyle(block).textAlign;
	const rtl = cs.direction === 'rtl';
	const anchor =
		align === 'center'
			? 'middle'
			: align === 'right' || (align === 'end' && !rtl) || (align === 'start' && rtl)
				? 'end'
				: 'start';
	const attrs = [
		`font-family="${escapeXml(cs.fontFamily)}"`,
		`font-size="${fontSize}"`,
		`font-weight="${cs.fontWeight}"`,
		cs.fontStyle !== 'normal' ? `font-style="${cs.fontStyle}"` : '',
		cs.letterSpacing !== 'normal' ? `letter-spacing="${cs.letterSpacing}"` : '',
		`fill="${cs.color}"`
	]
		.filter(Boolean)
		.join(' ');
	const blockLines = state.lines.get(block) ?? new Map<number, TextLine>();
	state.lines.set(block, blockLines);

	const range = document.createRange();
	const re = /\S+/g;
	let match: RegExpExecArray | null;
	let last: TextLine['runs'][number] | null = null;
	while ((match = re.exec(node.data))) {
		range.setStart(node, match.index);
		range.setEnd(node, match.index + match[0].length);
		const rect = range.getClientRects()[0];
		if (!rect || rect.width === 0) continue;
		const key = Math.round(rect.top);
		let line = blockLines.get(key);
		if (!line) {
			line = {
				top: rect.top,
				bottom: rect.bottom,
				left: rect.left,
				right: rect.right,
				fontSize,
				anchor,
				runs: [],
				space: false
			};
			blockLines.set(key, line);
		}
		let text = match[0];
		if (transform === 'uppercase') text = text.toUpperCase();
		else if (transform === 'lowercase') text = text.toLowerCase();
		const run = line.runs[line.runs.length - 1];
		if (run && run === last) run.text += ' ' + text;
		else {
			// A space before the run, unless it starts the line.
			const spaced = line.runs.length > 0 && (line.space || /\s/.test(node.data[match.index - 1] ?? ''));
			last = { attrs, text: (spaced ? ' ' : '') + text };
			line.runs.push(last);
		}
		line.space = /\s/.test(node.data[match.index + match[0].length] ?? '');
		state.current.set(block, line);
		line.left = Math.min(line.left, rect.left);
		line.right = Math.max(line.right, rect.right);
		line.fontSize = Math.max(line.fontSize, fontSize);
	}
}

/**
 * SVG `<text>` for each line: one element per line, its runs as `<tspan>`s that follow each other, anchored where
 * the browser aligned the line. Where the web font is missing (a printer's machine, an SVG renderer), the fallback
 * font then keeps its own word spacing and only the line's free end moves, instead of words piling up.
 */
function textElements(state: TextState, origin: DOMRect): string[] {
	const out: string[] = [];
	for (const blockLines of state.lines.values()) {
		for (const line of blockLines.values()) {
			// Baseline from the line box: centred glyphs, ~0.2em descent.
			const baseline = line.bottom - (line.bottom - line.top - line.fontSize) / 2 - line.fontSize * 0.2 - origin.top;
			const x =
				(line.anchor === 'middle' ? (line.left + line.right) / 2 : line.anchor === 'end' ? line.right : line.left) -
				origin.left;
			const anchor = line.anchor === 'start' ? '' : ` text-anchor="${line.anchor}"`;
			const runs = line.runs.map((r) => `<tspan ${r.attrs}>${escapeXml(r.text)}</tspan>`).join('');
			out.push(`<text x="${x.toFixed(2)}" y="${baseline.toFixed(2)}"${anchor} xml:space="preserve">${runs}</text>`);
		}
	}
	return out;
}

export interface SvgOptions {
	/** Fill the image with the chart's background colour (default true). */
	background?: boolean;
	/** Space around the chart, in px (default 0). */
	padding?: number;
}

export function figureToSvg(figure: HTMLElement, options: SvgOptions = {}): string {
	const pad = options.padding ?? 0;
	const origin = figure.getBoundingClientRect();
	const width = Math.ceil(origin.width);
	// End at the last part that is exported, not at the controls under it (embed, download, data table).
	const bottom = Math.max(
		...[...figure.children].filter((el) => !hidden(el)).map((el) => el.getBoundingClientRect().bottom)
	);
	const height = Math.ceil(Number.isFinite(bottom) ? bottom - origin.top : origin.height);
	const parts: string[] = [];

	const bg = getComputedStyle(figure).backgroundColor;
	const fill =
		options.background !== false && !transparent(bg)
			? `<rect width="${width + 2 * pad}" height="${height + 2 * pad}" fill="${bg}"/>`
			: '';

	// Boxes with a background colour (legend swatches, keys, table bars).
	for (const el of figure.querySelectorAll('*')) {
		if (el.closest('svg') || hidden(el)) continue;
		const cs = getComputedStyle(el);
		if (transparent(cs.backgroundColor)) continue;
		const r = el.getBoundingClientRect();
		if (r.width === 0 || r.height === 0) continue;
		const radius = parseFloat(cs.borderTopLeftRadius) || 0;
		parts.push(
			`<rect x="${(r.left - origin.left).toFixed(2)}" y="${(r.top - origin.top).toFixed(2)}" width="${r.width.toFixed(2)}" height="${r.height.toFixed(2)}" rx="${Math.min(radius, r.width / 2, r.height / 2)}" fill="${cs.backgroundColor}"${cs.opacity !== '1' ? ` fill-opacity="${cs.opacity}"` : ''}/>`
		);
	}

	// SVG layers and SVG guides (outermost <svg> elements only).
	for (const svg of figure.querySelectorAll('svg')) {
		if (svg.parentElement?.closest('svg') || hidden(svg)) continue;
		const r = svg.getBoundingClientRect();
		parts.push(inlineSvg(svg as SVGSVGElement, r.left - origin.left, r.top - origin.top, r.width, r.height));
	}

	// HTML text.
	const text: TextState = { lines: new Map(), current: new Map() };
	const walker = document.createTreeWalker(figure, NodeFilter.SHOW_TEXT);
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		const parent = node.parentElement;
		if (!parent || parent.closest('svg') || hidden(parent)) continue;
		addTextLines(node as Text, text);
	}
	parts.push(...textElements(text, origin));

	const [w, h] = [width + 2 * pad, height + 2 * pad];
	const body = pad ? `<g transform="translate(${pad} ${pad})">${parts.join('')}</g>` : parts.join('');
	return `<svg xmlns="${SVG_NS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${fill}${body}</svg>`;
}
