import { describe, expect, it } from 'vitest';
import { defineChartElements, elementCode, embedCode, hostScript } from './index.js';

describe('embedCode', () => {
	it('builds an iframe snippet and escapes attributes', () => {
		const code = embedCode({
			src: 'https://charts.example/a/?x=1&y=2',
			title: 'Say "hi"',
			height: 300,
			scriptSrc: 'https://charts.example/embed.js'
		});
		expect(code).toContain('src="https://charts.example/a/?x=1&amp;y=2"');
		expect(code).toContain('title="Say &quot;hi&quot;"');
		expect(code).toContain('height="300"');
		expect(code).toContain('<script src="https://charts.example/embed.js" async></script>');
	});

	it('omits the script when no script URL is given', () => {
		expect(embedCode({ src: '/a/', title: 'A' })).not.toContain('<script');
	});
});

describe('elementCode', () => {
	it('builds a <mozaic-chart> snippet with a fallback link and escapes attributes', () => {
		const code = elementCode({
			project: 'budget',
			chart: 'spending',
			locale: 'ro',
			scriptSrc: 'https://charts.example/budget/element.js?v=1&x=2',
			title: 'Spending <rose>',
			href: 'https://charts.example/budget/embed/spending/ro/'
		});
		expect(code).toBe(
			'<mozaic-chart project="budget" chart="spending" locale="ro"><a href="https://charts.example/budget/embed/spending/ro/">Spending &lt;rose></a></mozaic-chart>\n' +
				'<script src="https://charts.example/budget/element.js?v=1&amp;x=2" defer></script>'
		);
	});

	it('leaves out what is not given', () => {
		const code = elementCode({ project: 'p', chart: 'c', scriptSrc: '/element.js', title: 'C' });
		expect(code).toContain('<mozaic-chart project="p" chart="c"></mozaic-chart>');
		expect(code).not.toContain('locale=');
		expect(code).not.toContain('<a ');
	});

	it('shows an image of the chart in the fallback, linked to the embed page', () => {
		const code = elementCode({
			project: 'p',
			chart: 'c',
			scriptSrc: '/e.js',
			title: 'C',
			href: '/embed/c/ro/',
			image: '/exports/c/web.png',
			alt: 'Bar chart: "a" > b'
		});
		expect(code).toContain(
			'<a href="/embed/c/ro/"><img src="/exports/c/web.png" alt="Bar chart: &quot;a&quot; > b" loading="lazy" style="display:block;width:100%;height:auto;"></a>'
		);
		expect(elementCode({ project: 'p', chart: 'c', scriptSrc: '/e.js', title: 'C', image: '/i.png' })).toContain(
			'<mozaic-chart project="p" chart="c"><img src="/i.png" alt="C" '
		);
	});

	it('adds a theme attribute for projects with several themes', () => {
		expect(elementCode({ project: 'p', chart: 'c', theme: 'zdg', scriptSrc: '/e.js', title: 'C' })).toContain(
			'theme="zdg"'
		);
	});
});

describe('defineChartElements', () => {
	it('does nothing on the server', () => {
		expect(() => defineChartElements({ project: 'p', charts: [], theme: [] })).not.toThrow();
	});
});

describe('hostScript', () => {
	it('is valid JavaScript that resizes the matching iframe', () => {
		const listeners: ((e: unknown) => void)[] = [];
		const frame = { contentWindow: {}, style: { height: '' } };
		const other = { contentWindow: {}, style: { height: '' } };
		const window = { addEventListener: (_: string, fn: (e: unknown) => void) => listeners.push(fn) } as Record<
			string,
			unknown
		>;
		const document = { getElementsByTagName: () => [other, frame] };
		new Function('window', 'document', hostScript)(window, document);
		new Function('window', 'document', hostScript)(window, document); // second include is a no-op
		expect(listeners).toHaveLength(1);
		listeners[0]({ data: { type: 'mozaic:resize', id: 'x', height: 321.2 }, source: frame.contentWindow });
		expect(frame.style.height).toBe('322px');
		expect(other.style.height).toBe('');
		listeners[0]({ data: { type: 'other', height: 5 }, source: frame.contentWindow });
		expect(frame.style.height).toBe('322px');
	});
});
