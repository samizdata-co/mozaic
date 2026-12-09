<!--
@component
Recipe: a Sankey (alluvial) diagram. Each datum is one path through two or more
columns (who → what was proposed → what happened) with a count; each column's
nodes are as tall as their totals and the bands between them as wide as the
paths they carry. Bands are coloured by one stage, by default the last, so a
reader can follow where each part of the first column ended up. Node names and
totals sit above each node, column titles above the columns; hovering or
focusing a band or node shows its value and share.
Use it as is, or run `mozaic eject SankeyChart` to copy this file into your
project and change anything.
-->
<script lang="ts" module>
	/** One column of the diagram. */
	export interface SankeyStage<T> {
		/** The node a datum passes through in this column. */
		value: (d: T) => string;
		/** Column title, shown above it. */
		label?: string;
		/** Node order, top to bottom; nodes not listed follow in order of appearance. */
		order?: string[];
	}
</script>

<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { scaleLinear } from 'd3-scale';
	import { Chart, Header, Title, Subtitle, Footer, Source, Notes, type SourceItem } from '../frame/index.js';
	import type { ChartEmbed } from '../embed/index.js';
	import { Plot, Svg, Html, useTextWidth, type PlotContext } from '../core/index.js';
	import { Legend } from '../guides/index.js';
	import { Tooltip } from '../interactive/index.js';
	import { sankeyLayout, sankeyLinkPath, wrapLabel, type SankeyLink, type SankeyNode } from '../transforms/index.js';
	import { createLocale, type LocaleCode } from '../locale/index.js';
	import { base, readableColor, type Breakpoint, type Medium, type Theme } from '../styles/index.js';

	interface Props {
		/** One datum per path through the columns, with its count. */
		data: T[];
		/** The columns, left to right. */
		stages: SankeyStage<T>[];
		value: (d: T) => number;
		/** Which column colours the bands (0-based). Defaults to the last. */
		colorStage?: number;
		/** Colour of a node of the colouring column. Defaults to the categorical palette in that column's order. */
		color?: (key: string) => string;
		/** Display name of a node; receives the node key and its column. */
		nodeLabel?: (key: string, stage: number) => string;
		/** Show each node's share of the total next to its value. */
		shares?: boolean;
		/** Legend; shown only when passed (the colouring column names its nodes already). */
		legend?: { label: string; color: string }[];
		style?: Theme;
		locale?: LocaleCode;
		medium?: Medium;
		width?: number;
		title?: string;
		subtitle?: string;
		notes?: string;
		/** Plain text, or sources with optional links (see `<Source>`). */
		source?: string | SourceItem[];
		alt?: string;
		/** The chart's embed page, for the embed code under the chart (see `<Chart embed>`). */
		embed?: ChartEmbed;
		/** Value format; defaults to the locale's number format. */
		format?: (n: number) => string;
		/** Unit after values in tooltips, e.g. "people". */
		unit?: string;
		/** Plot height in px, or a function of the outer width and breakpoint. Defaults to 3/4 of the width, between 380 and 620 px. */
		height?: number | ((size: { width: number; breakpoint: Breakpoint }) => number);
		/** Extra SVG drawn on top; receives the plot context. */
		annotations?: Snippet<[PlotContext]>;
	}

	let {
		data,
		stages,
		value,
		colorStage,
		color,
		nodeLabel = (k) => k,
		shares = false,
		legend,
		style = base,
		locale,
		medium,
		width,
		title,
		subtitle,
		notes,
		source,
		alt,
		embed,
		format,
		unit,
		height,
		annotations
	}: Props = $props();

	const theme = $derived(style);
	const loc = $derived(createLocale(locale ?? theme.defaultLocale));
	const fmt = $derived(format ?? loc.number);
	const pct = $derived(loc.format('.0%'));
	const measure = useTextWidth();
	const fontSize = $derived(theme.plot.fontSize);
	const lineHeight = $derived(Math.round(fontSize * 1.25));
	const textWidth = (s: string, bold = false) =>
		measure(s, fontSize, theme.tokens['--mz-font-body']) * (bold ? 1.06 : 1);
	const paper = $derived(theme.tokens['--mz-color-bg'] ?? '#fff');
	const ink = $derived(theme.tokens['--mz-color-text'] ?? '#000');

	const cStage = $derived(colorStage ?? stages.length - 1);
	const colorKeys = $derived.by(() => {
		const seen = [...new Set(data.filter((d) => value(d) > 0).map(stages[cStage].value))];
		const first = (stages[cStage].order ?? []).filter((k) => seen.includes(k));
		return [...first, ...seen.filter((k) => !first.includes(k))];
	});
	const colorOf = $derived(
		(k: string) =>
			color?.(k) ?? theme.palettes.categorical[Math.min(colorKeys.indexOf(k), theme.palettes.categorical.length - 1)]
	);

	const nodeWidth = 8;

	const nodeText = (key: string, s: number, total: number, v: number) => ({
		name: nodeLabel(key, s),
		figure: shares ? `${fmt(v)} (${pct(v / (total || 1))})` : fmt(v)
	});

	/** Lines of a node label: the name wrapped to the column, the figure after the last line if it fits. */
	function labelLines(name: string, figure: string, max: number) {
		const lines = wrapLabel(name, max, (t) => textWidth(t));
		const last = lines[lines.length - 1];
		return textWidth(`${last} ${figure}`) <= max
			? { lines, figureOwnLine: false }
			: { lines: [...lines, figure], figureOwnLine: true };
	}

	function draw(plot: PlotContext) {
		const n = stages.length;
		const total = data.reduce((a, d) => a + Math.max(0, value(d)), 0);
		const sumOf = (s: number, key: string) =>
			data.filter((d) => stages[s].value(d) === key).reduce((a, d) => a + value(d), 0);
		// Every label starts at its node and runs right, so the last column's labels need a margin of
		// their own: as wide as the widest of them, but at most a third of the plot (then they wrap).
		const lastKeys = [...new Set(data.filter((d) => value(d) > 0).map(stages[n - 1].value))];
		const natural = Math.max(
			stages[n - 1].label ? textWidth(stages[n - 1].label!, true) : 0,
			...lastKeys.map((k) => {
				const t = nodeText(k, n - 1, total, sumOf(n - 1, k));
				return textWidth(`${t.name} ${t.figure}`);
			})
		);
		const right = n > 1 ? Math.min(natural, plot.width / 3) : 0;
		const lastX = plot.width - right - nodeWidth;
		const xs = stages.map((_, s) => (n > 1 ? (lastX * s) / (n - 1) : 0));
		/** Room for labels: up to the next column, less a little air; the last column has the margin. */
		const room = xs.map((x, s) => (s < n - 1 ? xs[s + 1] - x - 10 : plot.width - x));

		const headers = stages.map((st, s) => (st.label ? wrapLabel(st.label, room[s], (t) => textWidth(t, true)) : []));
		const headerHeight = Math.max(0, ...headers.map((h) => h.length)) * lineHeight;
		const top = headerHeight ? headerHeight + 6 : 0;
		const labelRoom = (s: number, key: string) => {
			const t = nodeText(key, s, total, sumOf(s, key));
			return labelLines(t.name, t.figure, room[s]).lines.length * lineHeight + 4;
		};
		const layout = sankeyLayout(data, {
			stages: stages.map((st) => st.value),
			value,
			group: stages[cStage].value,
			order: stages.map((st) => st.order),
			groupOrder: colorKeys,
			height: plot.height - top,
			space: labelRoom
		});
		const nodes = layout.columns.flat().map((node) => {
			const t = nodeText(node.key, node.stage, layout.total, node.value);
			const only = node.groups.size === 1 ? [...node.groups.keys()][0] : null;
			const fill = only !== null ? colorOf(only) : ink;
			return {
				n: node,
				...t,
				...labelLines(t.name, t.figure, room[node.stage]),
				fill,
				text: only !== null ? readableColor(fill, paper) : ink
			};
		});
		return { layout, top, headers, nodes, xs };
	}

	type Hover = { link: SankeyLink } | { node: SankeyNode } | null;
	let hover = $state<Hover>(null);
	const isLink = (h: Hover): h is { link: SankeyLink } => !!h && 'link' in h;
	const linkName = (l: SankeyLink) => `${nodeLabel(l.source, l.stage)} → ${nodeLabel(l.target, l.stage + 1)}`;
	const withUnit = (v: number) => (unit ? `${fmt(v)} ${unit}` : fmt(v));
	const linkOpacity = (l: SankeyLink) => {
		// Print has no pointer: a hover left over from the screen must not dim it.
		if (!hover || medium === 'print') return 0.55;
		if (isLink(hover)) return hover.link === l ? 0.9 : 0.2;
		const n = hover.node;
		return (l.stage === n.stage && l.source === n.key) || (l.stage + 1 === n.stage && l.target === n.key) ? 0.85 : 0.2;
	};
	const onKey = (e: KeyboardEvent) => {
		if (e.key === 'Escape') hover = null;
	};
</script>

<Chart {style} {locale} {medium} {width} {alt} {embed}>
	{#if title || subtitle || legend?.length}
		<Header>
			{#if title}<Title>{title}</Title>{/if}
			{#if subtitle}<Subtitle>{subtitle}</Subtitle>{/if}
			{#if legend?.length}<Legend items={legend} />{/if}
		</Header>
	{/if}

	<Plot
		x={scaleLinear().domain([0, 1])}
		y={scaleLinear().domain([0, 1])}
		height={height ?? (({ width: w }) => Math.max(380, Math.min(620, w * 0.75)))}
		padding={{ left: 0, right: 0, top: 4, bottom: 4 }}
	>
		{#snippet children(plot)}
			{@const d = draw(plot)}
			<Svg>
				<g class="mz-sankey-stages">
					{#each d.headers as lines, s (s)}
						<text x={d.xs[s]} y={0}>
							{#each lines as line, i (i)}
								<tspan x={d.xs[s]} dy={i === 0 ? '0.9em' : lineHeight}>{line}</tspan>
							{/each}
						</text>
					{/each}
				</g>
				<g transform="translate(0,{d.top})">
					<g class="mz-sankey-links">
						{#each d.layout.links as l (`${l.stage}|${l.source}|${l.target}|${l.group}`)}
							<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
							<path
								d={sankeyLinkPath(l, d.xs[l.stage] + nodeWidth, d.xs[l.stage + 1])}
								fill={colorOf(l.group)}
								fill-opacity={linkOpacity(l)}
								role="img"
								tabindex={plot.medium === 'print' ? undefined : 0}
								aria-label="{linkName(l)}, {nodeLabel(l.group, cStage)}: {withUnit(l.value)}"
								onpointerenter={() => (hover = { link: l })}
								onpointerleave={() => (hover = null)}
								onfocus={() => (hover = { link: l })}
								onblur={() => (hover = null)}
								onkeydown={onKey}><title>{linkName(l)}, {nodeLabel(l.group, cStage)}: {withUnit(l.value)}</title></path
							>
						{/each}
					</g>
					<g class="mz-sankey-nodes">
						{#each d.nodes as node (`${node.n.stage}|${node.n.key}`)}
							{@const x = d.xs[node.n.stage]}
							{@const tx = x}
							{@const lines = node.lines.length}
							<!-- Focusable so keyboard users get the same readout as on hover. -->
							<!-- svelte-ignore a11y_no_noninteractive_element_interactions, a11y_no_noninteractive_tabindex -->
							<g
								class="mz-sankey-node"
								role="img"
								tabindex={plot.medium === 'print' ? undefined : 0}
								aria-label="{node.name}: {withUnit(node.n.value)}"
								onpointerenter={() => (hover = { node: node.n })}
								onpointerleave={() => (hover = null)}
								onfocus={() => (hover = { node: node.n })}
								onblur={() => (hover = null)}
								onkeydown={onKey}
							>
								<rect
									{x}
									y={node.n.y0}
									width={nodeWidth}
									height={Math.max(1, node.n.y1 - node.n.y0)}
									fill={node.fill}
								/>
								<text x={tx} y={node.n.y0 - 4 - (lines - 1) * lineHeight} fill={node.text} stroke={paper}>
									{#each node.lines as line, i (i)}
										{@const figure = node.figureOwnLine && i === lines - 1}
										<tspan x={tx} dy={i === 0 ? 0 : lineHeight} class:mz-sankey-figure={figure}>{line}</tspan
										>{#if !node.figureOwnLine && i === lines - 1}<tspan class="mz-sankey-figure"
												>{` ${node.figure}`}</tspan
											>{/if}
									{/each}
								</text>
							</g>
						{/each}
					</g>
				</g>
				{@render annotations?.(plot)}
			</Svg>
			<Html>
				{#if hover}
					{#if isLink(hover)}
						{@const l = hover.link}
						<Tooltip
							x={(d.xs[l.stage] + d.xs[l.stage + 1] + nodeWidth) / 2}
							y={d.top + (l.sy0 + l.sy1 + l.ty0 + l.ty1) / 4}
							title={linkName(l)}
							items={[
								{
									label: nodeLabel(l.group, cStage),
									value: `${withUnit(l.value)} (${pct(l.value / (d.layout.total || 1))})`,
									color: colorOf(l.group)
								}
							]}
						/>
					{:else}
						{@const n = hover.node}
						<Tooltip
							x={d.xs[n.stage] + nodeWidth / 2}
							y={d.top + (n.y0 + n.y1) / 2}
							title="{nodeLabel(n.key, n.stage)}: {withUnit(n.value)} ({pct(n.value / (d.layout.total || 1))})"
							items={n.stage === cStage
								? []
								: [...n.groups].map(([g, v]) => ({
										label: nodeLabel(g, cStage),
										value: withUnit(v),
										color: colorOf(g)
									}))}
						/>
					{/if}
				{/if}
			</Html>
		{/snippet}
	</Plot>

	{#if notes || source}
		<Footer>
			{#if notes}<Notes>{notes}</Notes>{/if}
			{#if source}<Source sources={source} />{/if}
		</Footer>
	{/if}
</Chart>

<style>
	.mz-sankey-stages text,
	.mz-sankey-node text {
		font-family: var(--mz-font-body);
		font-size: var(--mz-size-axis);
	}
	.mz-sankey-stages text {
		fill: var(--mz-color-muted);
		font-weight: var(--mz-weight-strong);
	}
	.mz-sankey-node text {
		paint-order: stroke;
		stroke-width: 3px;
		stroke-linejoin: round;
		pointer-events: none;
	}
	.mz-sankey-figure {
		font-weight: var(--mz-weight-strong);
	}
	.mz-sankey-links path,
	.mz-sankey-node {
		outline: none;
	}
	.mz-sankey-links path:focus-visible {
		stroke: var(--mz-color-text);
		stroke-width: 1.5px;
	}
	.mz-sankey-node:focus-visible rect {
		stroke: var(--mz-color-text);
		stroke-width: 2px;
	}
</style>
