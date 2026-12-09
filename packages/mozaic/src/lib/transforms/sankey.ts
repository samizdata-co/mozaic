/**
 * Layout for a Sankey (alluvial) diagram drawn in columns: each datum is one
 * path through the stages (e.g. commission → proposal → outcome) with a value.
 * Nodes are stacked in each column in the given order, spread over the height;
 * links between neighbouring columns are split by `group` (e.g. the final
 * outcome), so a path keeps its colour all the way across.
 *
 * Everything is in pixels, top to bottom; columns' x positions are the chart's.
 */
export interface SankeyOptions<T> {
	/** One accessor per column, left to right: the node a datum passes through. */
	stages: ((d: T) => string)[];
	value: (d: T) => number;
	/** Splits links into coloured bands. Defaults to the last stage. */
	group?: (d: T) => string;
	/** Node order per column, top to bottom; nodes not listed follow in order of first appearance. */
	order?: (string[] | undefined)[];
	/** Band order inside a link, top to bottom. Defaults to first appearance. */
	groupOrder?: string[];
	/** Total height, px. */
	height: number;
	/** Room left free above each node, px (for its label); a number or one per node. Defaults to 12. */
	space?: number | ((stage: number, key: string) => number);
}

export interface SankeyNode {
	stage: number;
	key: string;
	value: number;
	/** Top and bottom of the node, px. */
	y0: number;
	y1: number;
	/** Value per group passing through the node. */
	groups: Map<string, number>;
}

export interface SankeyLink {
	/** Column of the source node; the target is in `stage + 1`. */
	stage: number;
	source: string;
	target: string;
	group: string;
	value: number;
	/** Band at the source node, px. */
	sy0: number;
	sy1: number;
	/** Band at the target node, px. */
	ty0: number;
	ty1: number;
}

export interface SankeyLayout {
	/** Nodes per column, top to bottom. */
	columns: SankeyNode[][];
	links: SankeyLink[];
	total: number;
	/** Pixels per unit of value. */
	scale: number;
	/** Groups in band order. */
	groups: string[];
}

function ordered(seen: string[], order?: string[]): string[] {
	const first = (order ?? []).filter((k) => seen.includes(k));
	return [...first, ...seen.filter((k) => !first.includes(k))];
}

export function sankeyLayout<T>(data: T[], options: SankeyOptions<T>): SankeyLayout {
	const { stages, value, height } = options;
	const group = options.group ?? stages[stages.length - 1];
	const space = (s: number, k: string) =>
		typeof options.space === 'function' ? options.space(s, k) : (options.space ?? 12);
	const rows = data.filter((d) => value(d) > 0);
	const total = rows.reduce((a, d) => a + value(d), 0);
	const groups = ordered([...new Set(rows.map(group))], options.groupOrder);

	const keys = stages.map((stage, s) => ordered([...new Set(rows.map(stage))], options.order?.[s]));
	const columnSpace = keys.map((ks, s) => ks.reduce((a, k) => a + space(s, k), 0));
	const scale = total > 0 ? Math.max(0, height - Math.max(...columnSpace)) / total : 0;

	const columns: SankeyNode[][] = keys.map((ks, s) => {
		const nodes = ks.map((key) => {
			const through = rows.filter((d) => stages[s](d) === key);
			const groupsAt = new Map<string, number>();
			for (const g of groups) {
				const v = through.filter((d) => group(d) === g).reduce((a, d) => a + value(d), 0);
				if (v > 0) groupsAt.set(g, v);
			}
			return { stage: s, key, value: through.reduce((a, d) => a + value(d), 0), y0: 0, y1: 0, groups: groupsAt };
		});
		// Spread the column over the full height: spare room goes evenly between nodes (a lone node is centred).
		const spare = height - columnSpace[s] - total * scale;
		const between = nodes.length > 1 ? spare / (nodes.length - 1) : 0;
		let y = nodes.length > 1 ? 0 : spare / 2;
		for (const n of nodes) {
			y += space(s, n.key);
			n.y0 = y;
			n.y1 = y + n.value * scale;
			y = n.y1 + between;
		}
		return nodes;
	});

	const links: SankeyLink[] = [];
	for (let s = 0; s < stages.length - 1; s++) {
		const rank = (stage: number, k: string) => keys[stage].indexOf(k);
		const sums = new Map<string, SankeyLink>();
		for (const d of rows) {
			const source = stages[s](d);
			const target = stages[s + 1](d);
			const g = group(d);
			const id = `${source}\u0000${target}\u0000${g}`;
			const link = sums.get(id) ?? { stage: s, source, target, group: g, value: 0, sy0: 0, sy1: 0, ty0: 0, ty1: 0 };
			link.value += value(d);
			sums.set(id, link);
		}
		const bands = [...sums.values()];
		const byGroup = (a: SankeyLink, b: SankeyLink) => groups.indexOf(a.group) - groups.indexOf(b.group);
		// Leaving a node: bands sorted by where they go; arriving: by where they come from. Few crossings.
		const out = new Map(columns[s].map((n) => [n.key, n.y0]));
		for (const l of bands.toSorted((a, b) => rank(s + 1, a.target) - rank(s + 1, b.target) || byGroup(a, b))) {
			l.sy0 = out.get(l.source)!;
			l.sy1 = l.sy0 + l.value * scale;
			out.set(l.source, l.sy1);
		}
		const into = new Map(columns[s + 1].map((n) => [n.key, n.y0]));
		for (const l of bands.toSorted((a, b) => rank(s, a.source) - rank(s, b.source) || byGroup(a, b))) {
			l.ty0 = into.get(l.target)!;
			l.ty1 = l.ty0 + l.value * scale;
			into.set(l.target, l.ty1);
		}
		links.push(...bands.toSorted((a, b) => byGroup(a, b) || a.sy0 - b.sy0));
	}

	return { columns, links, total, scale, groups };
}

/** SVG path of a link band from x0 (source column's right edge) to x1 (target column's left edge). */
export function sankeyLinkPath(l: SankeyLink, x0: number, x1: number): string {
	const xm = (x0 + x1) / 2;
	return (
		`M${x0},${l.sy0}C${xm},${l.sy0} ${xm},${l.ty0} ${x1},${l.ty0}` +
		`L${x1},${l.ty1}C${xm},${l.ty1} ${xm},${l.sy1} ${x0},${l.sy1}Z`
	);
}
