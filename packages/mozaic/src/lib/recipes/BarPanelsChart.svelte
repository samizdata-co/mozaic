<!--
@component
Recipe: panels of horizontal bars side by side, one row per item, one panel per
measure, each with its own scale and title: a price next to what a wage buys at
that price, votes next to seats, spending next to spending per person. The rows
line up across the panels and are labelled once, on the left (with a circular
`flag` if given). Value labels sit inside the end of each bar where they fit and
just past it otherwise. Rows keep the data order unless you pass `sort`. On
small screens the panels stack, each with its own row labels; in print, where
the text is smaller, they stay side by side down to `stackBelow` px. Use it as is, or
run `mozaic eject BarPanelsChart` to copy this file into your project and
change anything.
-->
<script lang="ts" module>
	/** One panel: a measure drawn as bars, with its own scale. */
	export interface BarPanel<T> {
		/** Panel heading, e.g. "Price, cents per kWh". */
		title: string;
		value: (d: T) => number;
		/** Value label format; defaults to locale numbers. Use the locale's `money` for prices. */
		format?: (n: number) => string;
		/** Unit after the value in the tooltip, e.g. "c/kWh". */
		unit?: string;
		/** Bar colour for this panel; defaults to the chart's `color`. */
		color?: (d: T) => string;
	}
</script>

<script lang="ts" generics="T">
	import { scaleBand, scaleLinear } from 'd3-scale';
	import { max, min } from 'd3-array';
	import { Chart, Header, Title, Subtitle, Footer, Source, Notes, type SourceItem } from '../frame/index.js';
	import type { ChartEmbed } from '../embed/index.js';
	import { Plot, Svg, Html, estimateTextWidth, useTextWidth, scaled } from '../core/index.js';
	import { Bars, Flag, Rules, Text } from '../marks/index.js';
	import { AxisY } from '../guides/index.js';
	import { Tooltip } from '../interactive/index.js';
	import { createLocale, type LocaleCode } from '../locale/index.js';
	import { base, contrastRatio, type Medium, type Theme } from '../styles/index.js';

	interface Props {
		data: T[];
		label: (d: T) => string;
		/** The measures, left to right (top to bottom on small screens). */
		panels: BarPanel<T>[];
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
		/** Bar colour for every panel without its own; defaults to the first categorical colour. */
		color?: (d: T) => string;
		/** The row's flag from `@samizdata/mozaic/flags`, drawn between its label and the bars. */
		flag?: (d: T) => string | null | undefined;
		/** Row order, as for `Array.prototype.sort`; rows keep the data order without it. */
		sort?: (a: T, b: T) => number;
		/** Put value labels inside the bars where they fit (default true); otherwise always after them. */
		labelsInside?: boolean;
		rowHeight?: number;
		/** Print only: stack the panels when the chart is narrower than this, in px (default 300, about a newspaper column). */
		stackBelow?: number;
	}

	let {
		data,
		label,
		panels,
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
		color,
		flag,
		sort,
		labelsInside = true,
		rowHeight = 28,
		stackBelow = 300
	}: Props = $props();

	const theme = $derived(style);
	const loc = $derived(createLocale(locale ?? theme.defaultLocale));
	const measure = useTextWidth();
	/** Width of a row label in the axis font, measured once mounted. */
	const labelWidth = (s: string) => measure(s, theme.plot.fontSize, theme.tokens['--mz-font-body']);
	const rows = $derived(sort ? data.toSorted(sort) : data);
	const y = $derived(scaleBand<string>().domain(rows.map(label)).paddingInner(0.25).paddingOuter(0.1));
	/** Flag radius and the room the flags take between the labels and the bars. */
	const flagR = $derived(Math.round(theme.plot.fontSize * 0.6));
	const flagGap = 4;
	const flagRoom = $derived(flag && rows.some((d) => flag(d)) ? flagR * 2 + flagGap : 0);
	/** Room for the row labels (and flags) left of the bars. */
	const labelRoom = $derived(Math.max(...rows.map((d) => labelWidth(label(d))), 0) + 12 + flagRoom);

	/** Everything a panel needs to lay out its bars and value labels. */
	const layouts = $derived(
		panels.map((panel) => {
			const fmt = panel.format ?? loc.number;
			const value = panel.value;
			// No value axis is drawn, so the scale runs exactly to the data: rounding it up would only leave space.
			const x = scaleLinear().domain([Math.min(0, min(rows, value) ?? 0), Math.max(0, max(rows, value) ?? 1)]);
			const textWidth = (d: T) => estimateTextWidth(fmt(value(d)), theme.plot.fontSize);
			/** Labels that fit inside their bar, for a plot area `w` px wide. */
			const insideFor = (w: number) => {
				const scale = x.copy().range([0, w]);
				return (d: T) => labelsInside && value(d) > 0 && textWidth(d) + 12 <= scale(value(d)) - scale(0);
			};
			/** Room on the right for the labels that stay outside, for a plot area `w` px wide. */
			const rightFor = (w: number) => {
				const scale = x.copy().range([0, w]);
				const inside = insideFor(w);
				return Math.max(0, ...rows.filter((d) => !inside(d)).map((d) => scale(value(d)) + 4 + textWidth(d) - w)) + 4;
			};
			const barColor = (d: T) => panel.color?.(d) ?? color?.(d) ?? theme.palettes.categorical[0];
			return { panel, fmt, value, x, insideFor, rightFor, barColor };
		})
	);
	type Layout = (typeof layouts)[number];

	/** Print text is small: the panels fit side by side at widths that are small screens on the web. */
	const sideBySide = $derived(medium === 'print' && width != null && width >= stackBelow);
	/** Row labels on the first panel, and on every panel once they stack on small screens. */
	const labelled = (i: number, breakpoint: string) => i === 0 || (breakpoint === 's' && !sideBySide);
	// The room changes the bar lengths, which changes which labels fit: two passes settle it.
	const paddingFor =
		(layout: Layout, i: number) =>
		({ width: outer, breakpoint }: { width: number; breakpoint: string }) => {
			const left = labelled(i, breakpoint) ? labelRoom : 0;
			const w = outer - left;
			const first = layout.rightFor(w);
			return { left, right: Math.max(first, layout.rightFor(w - first)), top: 0, bottom: 0 };
		};
	/** White on dark bars, the text colour on light ones. */
	const inkOn = (layout: Layout) => (d: T) =>
		contrastRatio(layout.barColor(d), '#ffffff') >= 4.5 ? '#ffffff' : 'var(--mz-color-text)';
	const valueText = (layout: Layout) => (d: T) => layout.fmt(layout.value(d));
	const unitOf = (panel: BarPanel<T>) => (panel.unit ? ` ${panel.unit}` : '');

	// Raw, not a proxy: marks compare the hovered row with each datum by identity.
	let hovered = $state.raw<T | null>(null);
	let hoveredPanel = $state(0);
	const enter = (i: number) => (d: T) => {
		hovered = d;
		hoveredPanel = i;
	};
</script>

<Chart {style} {locale} {medium} {width} {alt} {embed}>
	{#if title || subtitle}
		<Header>
			{#if title}<Title>{title}</Title>{/if}
			{#if subtitle}<Subtitle>{subtitle}</Subtitle>{/if}
		</Header>
	{/if}

	<div class="mz-bar-panels" class:mz-bar-panels-wide={sideBySide} style:--mz-label-room="{labelRoom}px">
		{#each layouts as layout, i (i)}
			<div class="mz-bar-panel">
				<h3 class="mz-bar-panel-title">{layout.panel.title}</h3>
				<Plot x={layout.x} {y} height={rows.length * rowHeight} padding={paddingFor(layout, i)}>
					{#snippet children(plot)}
						{@const inside = layout.insideFor(plot.width)}
						<Svg>
							{#if labelled(i, plot.breakpoint)}
								<AxisY tickPadding={flagRoom ? theme.plot.tickPadding + flagRoom : undefined} />
								{#if flagRoom}
									{#each rows as d, r (r)}
										{@const svg = flag?.(d)}
										{#if svg}
											<Flag {svg} cx={-(flagR + flagGap)} cy={scaled(plot.y, label(d))} r={flagR} />
										{/if}
									{/each}
								{/if}
							{/if}
							<Bars
								data={rows}
								x={layout.value}
								y={label}
								fill={layout.barColor}
								opacity={(d) => (hovered && hovered !== d ? 0.5 : 1)}
								onpointerenter={enter(i)}
								onpointerleave={() => (hovered = null)}
							/>
							<Rules x={[0]} />
							<Text data={rows.filter((d) => !inside(d))} x={layout.value} y={label} text={valueText(layout)} dx={4} />
							<Text
								class="mz-bar-value-inside"
								data={rows.filter(inside)}
								x={layout.value}
								y={label}
								text={valueText(layout)}
								dx={-6}
								anchor="end"
								fill={inkOn(layout)}
							/>
						</Svg>
						<Html>
							{#if hovered && hoveredPanel === i}
								{@const row = hovered}
								<Tooltip
									x={plot.x(layout.value(row)) ?? 0}
									y={scaled(plot.y, label(row))}
									title={label(row)}
									items={layouts.map((l) => ({
										label: l.panel.title,
										value: `${l.fmt(l.value(row))}${unitOf(l.panel)}`,
										color: l.barColor(row)
									}))}
								/>
							{/if}
						</Html>
					{/snippet}
				</Plot>
			</div>
		{/each}
	</div>

	{#if notes || source}
		<Footer>
			{#if notes}<Notes>{notes}</Notes>{/if}
			{#if source}<Source sources={source} />{/if}
		</Footer>
	{/if}
</Chart>

<style>
	/* Side by side, the panels share the width left after the row labels, which only the first one has. */
	.mz-bar-panels {
		display: flex;
		gap: 0 1.5rem;
	}
	.mz-bar-panel {
		flex: 1 1 0;
		min-width: 0;
	}
	.mz-bar-panel:first-child {
		flex-basis: var(--mz-label-room);
	}
	.mz-bar-panel-title {
		margin: 0 0 0.25rem;
		font-size: var(--mz-size-small);
		font-family: var(--mz-font-label);
		font-weight: var(--mz-weight-label);
		text-transform: var(--mz-label-transform);
		letter-spacing: var(--mz-label-tracking);
		color: var(--mz-color-text);
	}
	.mz-bar-panel:first-child .mz-bar-panel-title {
		padding-left: var(--mz-label-room);
	}
	/* Stacked on small screens: every panel has its row labels, and its title takes the full width. */
	:global([data-mz-breakpoint='s']) .mz-bar-panels:not(.mz-bar-panels-wide) {
		flex-direction: column;
		gap: 1rem 0;
	}
	:global([data-mz-breakpoint='s']) .mz-bar-panels:not(.mz-bar-panels-wide) .mz-bar-panel {
		flex-basis: auto;
	}
	:global([data-mz-breakpoint='s']) .mz-bar-panels:not(.mz-bar-panels-wide) .mz-bar-panel-title {
		padding-left: 0;
	}
</style>
