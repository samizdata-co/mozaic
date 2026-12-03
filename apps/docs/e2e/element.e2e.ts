import { fileURLToPath } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import { watchErrors } from './helpers';

// The web component embed (build/element.js from src/element.ts) on a page whose CSS tries to restyle it.
const hostile = `<style>
	html { font-size: 10px; }
	body { font: 30px/3 'Comic Sans MS', cursive; color: rgb(255, 0, 0); text-align: center; }
	figure, .mz-chart { display: none !important; margin: 200px; }
	svg * { fill: lime !important; }
	a { color: rgb(255, 0, 0); }
</style>`;

const elementJs = fileURLToPath(new URL('../build/element.js', import.meta.url));

/**
 * Open a host page with the hostile CSS, `body` and the element script, on the site's origin (as a CMS page
 * is on its own). A real navigation, not `setContent()`: elements written by `document.write` before the
 * script defines `<mozaic-chart>` are never upgraded, which no real page does.
 */
async function open(
	page: Page,
	baseURL: string | undefined,
	body: string,
	script = `<script src="${baseURL}/element.js" defer></script>`
) {
	// `vite preview` serves SvelteKit's output, not build/, where the element build writes element.js.
	await page.route('**/element.js', (route) => route.fulfill({ path: elementJs, contentType: 'text/javascript' }));
	const html = `<!doctype html><html><head><meta charset="utf-8">${hostile}</head><body>${body}${script}</body></html>`;
	await page.route('**/element-host/', (route) => route.fulfill({ body: html, contentType: 'text/html' }));
	await page.goto('/element-host/');
}

test('<mozaic-chart> renders charts in a shadow root, untouched by the page CSS', async ({ page, baseURL }) => {
	const errors = watchErrors(page);
	await open(
		page,
		baseURL,
		`<mozaic-chart id="bars" project="mozaic-gallery" chart="budget-bars" locale="ro" theme="zdg"><a href="/embed/budget-bars/zdg/ro/">Fallback</a></mozaic-chart>
		<mozaic-chart id="lines" project="mozaic-gallery" chart="regional-lines" locale="en"></mozaic-chart>`
	);

	const bars = page.locator('#bars .mz-chart');
	await expect(bars).toBeVisible();
	await expect(bars).toHaveAttribute('data-mz-style', 'zdg');
	await expect(bars).toHaveAttribute('lang', /^ro/);
	// The default theme (the first registered) and the requested locale.
	await expect(page.locator('#lines .mz-chart')).toHaveAttribute('data-mz-style', 'samizdata');
	await expect(page.locator('#lines .mz-chart')).toHaveAttribute('lang', /^en/);
	// The light-DOM fallback is not shown once the chart renders.
	await expect(page.locator('#bars > a')).toBeHidden();

	const style = await bars.evaluate((figure) => {
		const title = figure.querySelector('.mz-title')!;
		const mark = figure.querySelector('svg rect, svg path')!;
		const css = getComputedStyle(title);
		return {
			inShadow: figure.getRootNode() instanceof ShadowRoot,
			color: css.color,
			font: css.fontFamily,
			align: css.textAlign,
			fill: getComputedStyle(mark).fill
		};
	});
	expect(style.inShadow).toBe(true);
	expect(style.color).not.toBe('rgb(255, 0, 0)');
	expect(style.font).not.toContain('Comic Sans');
	expect(style.align).not.toBe('center');
	expect(style.fill).not.toBe('rgb(0, 255, 0)');
	// Text is the size it is on the embed page, though the host's root font size (rem) is 10px.
	const size = (p: Page) =>
		p
			.locator('.mz-title')
			.first()
			.evaluate((el) => getComputedStyle(el).fontSize);
	const elementSize = await page
		.locator('#lines')
		.locator('.mz-title')
		.evaluate((el) => getComputedStyle(el).fontSize);
	const embedPage = await page.context().newPage();
	await embedPage.goto('/embed/regional-lines/samizdata/en/');
	expect(elementSize).toBe(await size(embedPage));
	await embedPage.close();
	// Charts are as wide as their container and have their natural height: no resizing script needed.
	const box = (await page.locator('#bars').boundingBox())!;
	expect(box.height).toBeGreaterThan(200);
	errors.check();
});

test('<mozaic-chart> is interactive', async ({ page, baseURL }) => {
	const errors = watchErrors(page);
	await open(
		page,
		baseURL,
		'<mozaic-chart project="mozaic-gallery" chart="pay-percentiles" locale="en"></mozaic-chart>'
	);
	const summary = page.locator('.mz-percentile-summary');
	await expect(summary).toBeVisible();
	const before = await summary.textContent();
	const input = page.locator('.mz-percentile-field input');
	await input.fill('17300');
	await expect(input).toHaveValue('17,300');
	await expect(summary).not.toHaveText(before ?? '');
	errors.check();
});

test('<mozaic-chart> handles late elements, repeated scripts and unknown charts', async ({ page, baseURL }) => {
	const src = `${baseURL}/element.js`;
	await open(
		page,
		baseURL,
		`<mozaic-chart id="other" project="another-project" chart="x"><a href="#">Other fallback</a></mozaic-chart>
		<mozaic-chart id="unknown" project="mozaic-gallery" chart="no-such-chart"><a href="#">Unknown fallback</a></mozaic-chart>`,
		// Included twice, without defer: the second copy must not redraw or break anything.
		`<script src="${src}"></script><script src="${src}"></script>`
	);
	// Added after the script ran: upgraded and rendered.
	await page.evaluate(() => {
		const el = document.createElement('mozaic-chart');
		el.id = 'late';
		el.setAttribute('project', 'mozaic-gallery');
		el.setAttribute('chart', 'budget-bars');
		document.body.append(el);
	});
	await expect(page.locator('#late .mz-chart')).toBeVisible();
	await expect(page.locator('.mz-chart')).toHaveCount(1);
	// A project whose script is not on the page, and a chart the project does not have, keep their fallback.
	await expect(page.getByText('Other fallback')).toBeVisible();
	await expect(page.getByText('Unknown fallback')).toBeVisible();
	// Changing an attribute re-renders; removing the element cleans up.
	await page.locator('#late').evaluate((el) => el.setAttribute('chart', 'regional-lines'));
	await expect(page.locator('#late .mz-chart')).toHaveAttribute('data-mz-style', 'samizdata');
	await expect(page.locator('#late .mz-line').first()).toBeAttached();
	await page.locator('#late').evaluate((el) => el.remove());
	await expect(page.locator('.mz-chart')).toHaveCount(0);
});
