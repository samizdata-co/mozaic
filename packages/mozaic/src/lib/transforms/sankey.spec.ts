import { describe, expect, it } from 'vitest';
import { sankeyLayout, sankeyLinkPath } from './sankey.js';

const paths = [
	{ from: 'A', mid: 'yes', to: 'in', n: 30 },
	{ from: 'A', mid: 'no', to: 'out', n: 10 },
	{ from: 'B', mid: 'no', to: 'out', n: 15 },
	{ from: 'B', mid: 'no', to: 'in', n: 5 },
	{ from: 'B', mid: 'yes', to: 'in', n: 0 }
];
type P = (typeof paths)[number];

describe('sankeyLayout', () => {
	const layout = sankeyLayout(paths, {
		stages: [(d: P) => d.from, (d: P) => d.mid, (d: P) => d.to],
		value: (d) => d.n,
		order: [undefined, ['no', 'yes']],
		height: 120,
		space: 10
	});

	it('scales values to the height left after the room above each node', () => {
		expect(layout.total).toBe(60);
		expect(layout.scale).toBe((120 - 20) / 60);
		expect(layout.columns.map((c) => c.map((n) => n.key))).toEqual([
			['A', 'B'],
			['no', 'yes'],
			['in', 'out']
		]);
	});

	it('spreads every column over the full height, with each node as tall as its value', () => {
		for (const col of layout.columns) {
			expect(col[0].y0).toBe(10);
			expect(col[col.length - 1].y1).toBeCloseTo(120);
			for (const n of col) expect(n.y1 - n.y0).toBeCloseTo(n.value * layout.scale);
		}
	});

	it('splits links by the last stage and stacks them without gaps at both ends', () => {
		const first = layout.links.filter((l) => l.stage === 0);
		expect(first.map((l) => [l.source, l.target, l.group, l.value])).toEqual([
			['A', 'yes', 'in', 30],
			['B', 'no', 'in', 5],
			['A', 'no', 'out', 10],
			['B', 'no', 'out', 15]
		]);
		const no = layout.columns[1][0];
		const into = first.filter((l) => l.target === 'no').toSorted((a, b) => a.ty0 - b.ty0);
		expect(into[0].ty0).toBe(no.y0);
		expect(into[into.length - 1].ty1).toBeCloseTo(no.y1);
		// Out of A: first to "no" (higher in the next column), then to "yes".
		const a = layout.columns[0][0];
		const outOfA = first.filter((l) => l.source === 'A').toSorted((p, q) => p.sy0 - q.sy0);
		expect(outOfA.map((l) => l.target)).toEqual(['no', 'yes']);
		expect(outOfA[0].sy0).toBe(a.y0);
	});

	it('keeps zero-value paths out and draws a closed band', () => {
		expect(layout.links.every((l) => l.value > 0)).toBe(true);
		expect(sankeyLinkPath(layout.links[0], 0, 100)).toMatch(/^M0,.*Z$/);
	});

	it('centres a lone node', () => {
		const one = sankeyLayout([{ a: 'x', b: 'y', n: 1 }], {
			stages: [(d) => d.a, (d) => d.b],
			value: (d) => d.n,
			height: 100,
			space: 0
		});
		expect(one.columns[0][0].y0).toBe(0);
		expect(one.columns[0][0].y1).toBe(100);
	});
});
