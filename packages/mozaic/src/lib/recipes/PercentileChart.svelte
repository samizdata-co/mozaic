<!--
@component
Recipe: "how do you compare?". One strip per group showing its published
percentiles (a line across the range, a thicker band for the middle half and a
dot for the median), a "you" line at the reader's value, and the reader's
estimated percentile in each group at the right. Readers set the value with a
number box, which groups thousands as they type, or by clicking or dragging on
the strips. Their result (`summary`) is set large in a panel with the controls,
its percentages underlined. Percentiles are interpolated linearly between the
published points (see `percentileRank` in `@samizdata/mozaic/transforms`).
Add your own controls after the number box (a menu to switch groups, say) with
the `controls` snippet. In print the controls are hidden and the chart shows
the starting value.
Use it as is, or run `mozaic eject PercentileChart` to copy this file into
your project and change anything.
-->
<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';
	import { scaleBand, scaleLinear } from 'd3-scale';
	import { max, min } from 'd3-array';
	import { Chart, Header, Title, Subtitle, Footer, Source, Notes, type SourceItem } from '../frame/index.js';
	import type { ChartEmbed } from '../embed/index.js';
	import { Plot, Svg, estimateTextWidth, type PlotContext } from '../core/index.js';
	import { AxisX, GridX, Legend } from '../guides/index.js';
	import { PointerArea } from '../interactive/index.js';
	import { percentileRank, type PercentileRank } from '../transforms/index.js';
	import { createLocale, typedNumber, type LocaleCode } from '../locale/index.js';
	import { base, type Medium, type Theme } from '../styles/index.js';

	type Maybe = number | null | undefined;

	interface Props {
		/** One row per group (an occupation, a region, …). */
		data: T[];
		/** Group name, written above its strip. */
		label: (d: T) => string;
		/** The group's published percentiles: `p` from 0 to 100 (50 is the median). Missing values are skipped. */
		percentiles: (d: T) => { p: number; value: Maybe }[];
		/** The reader's value. Bindable; defaults to the median of the first highlighted group (or the first group). */
		value?: number;
		/** Groups to emphasise: highlight colour, bold name, and the group `summary` describes. */
		highlight?: (d: T) => boolean;
		/** Label of the number box (e.g. "Your salary"). Also its accessible name. */
		inputLabel?: string;
		/** Text before and after the number box (e.g. "£", "a year"). `inputSuffix` defaults to `unit`. */
		inputPrefix?: string;
		inputSuffix?: string;
		/** Unit after the last labelled tick of the x axis, the "you" label and the tooltips (e.g. "lei"). Leave it out when `format` already writes the unit. */
		unit?: string;
		/** Rounding for clicks on the plot; defaults to a round step of about 1% of the range. The number box takes decimals when the step does. */
		step?: number;
		/** Label of the "you" line. Defaults to the formatted value; a function gets the formatted value. */
		youLabel?: string | ((formatted: string) => string);
		/** Heading over the right-hand column of percentiles (e.g. "You earn more than"). */
		readoutLabel?: string;
		/** Text in the right-hand column; defaults to "65%", "<10%" or ">90%". A `\n` starts a new line ("less than\n65%"); lines with digits are set large. */
		readout?: (rank: PercentileRank, d: T) => string;
		/** The reader's result, a sentence under the controls about the first highlighted group (e.g. "You earn more than 65% of housing officers"). Its percentages are underlined. Announced to screen readers as it changes. */
		summary?: (rank: PercentileRank, d: T, value: number) => string;
		/** Legend names for the median dot, the middle half (p25–p75) and the full published range. A legend is shown only for the names given. */
		medianLabel?: string;
		middleLabel?: string;
		rangeLabel?: string;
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
		/** Value format (labels, tooltips); defaults to locale numbers. */
		format?: (n: number) => string;
		/** Axis tick format; defaults to `format`. */
		tickFormat?: (n: number) => string;
		/** Strip colour; defaults to the highlight colour for highlighted groups and the neutral grey for the rest. */
		color?: (d: T) => string;
		/** x domain; defaults to the lowest and highest published values, rounded. */
		domain?: [number, number];
		/** Height of each row (name and strip), px. */
		rowHeight?: number;
		/** Background of the panel with the controls and the summary; defaults to a tint of the grid colour. */
		panelColor?: string;
		/** Extra SVG drawn on top (annotations); receives the plot context. */
		annotations?: Snippet<[PlotContext]>;
		/** Extra controls, drawn after the number box and styled to match it (e.g. a menu that switches the groups shown: `<label><span>Region</span><select>…</select></label>`). Hidden in print, like the number box. */
		controls?: Snippet;
	}

	let {
		data,
		label,
		percentiles,
		value = $bindable(),
		highlight,
		inputLabel,
		inputPrefix,
		inputSuffix,
		unit,
		step,
		youLabel,
		readoutLabel,
		readout,
		summary,
		medianLabel,
		middleLabel,
		rangeLabel,
		style = base,
		locale,
		medium = 'web',
		width,
		title,
		subtitle,
		notes,
		source,
		alt,
		embed,
		format,
		tickFormat,
		color,
		domain,
		rowHeight = 56,
		panelColor,
		annotations,
		controls
	}: Props = $props();

	const has = (v: Maybe): v is number => v !== null && v !== undefined && Number.isFinite(v);
	const theme = $derived(style);
	const numbers = $derived(createLocale(locale ?? theme.defaultLocale));
	const fmt = $derived(format ?? numbers.number);
	const fontSize = $derived(theme.plot.fontSize);
	const uid = $props.id();

	/** Each group with its usable points, sorted by percentile. */
	const groups = $derived(
		data.map((d) => {
			const points = percentiles(d)
				.filter((q): q is { p: number; value: number } => has(q.value))
				.toSorted((a, b) => a.p - b.p);
			const at = (p: number) => points.find((q) => q.p === p)?.value;
			return { d, name: label(d), points, median: at(50), q1: at(25), q3: at(75), on: highlight?.(d) ?? false };
		})
	);
	const values = $derived(groups.flatMap((g) => g.points.map((q) => q.value)));
	const x = $derived(
		scaleLinear()
			.domain(domain ?? [min(values) ?? 0, max(values) ?? 1])
			.nice()
	);
	const lo = $derived(x.domain()[0]);
	const hi = $derived(x.domain()[1]);
	const roundStep = $derived(step ?? 10 ** Math.floor(Math.log10(Math.max(hi - lo, 1e-9) / 100)));

	const primary = $derived(groups.find((g) => g.on) ?? groups[0]);
	const fallback = $derived(primary?.median ?? primary?.points[Math.floor(primary.points.length / 2)]?.value ?? lo);
	const current = $derived(has(value) ? value : fallback);
	const clamp = (v: number) => Math.min(hi, Math.max(lo, v));
	function set(v: number) {
		if (Number.isFinite(v)) value = v;
	}

	/** The number box's text, with thousands separators. */
	const decimals = $derived(Number.isInteger(roundStep) ? 0 : 2);
	const boxText = $derived(numbers.format(`,.${decimals}~f`)(current));
	function typed(event: Event & { currentTarget: HTMLInputElement }) {
		const box = event.currentTarget;
		const next = typedNumber(box.value, box.selectionStart ?? box.value.length, numbers, decimals);
		box.value = next.text;
		box.setSelectionRange(next.caret, next.caret);
		// An emptied box keeps the last value until the reader types another.
		if (next.value !== undefined) set(next.value);
	}

	const ranks = $derived(groups.map((g) => percentileRank(current, g.points)));
	const percent = $derived(numbers.format('.0f'));
	const readoutText = (rank: PercentileRank | undefined, d: T) => {
		if (!rank) return '–';
		if (readout) return readout(rank, d);
		const n = percent(rank.percentile);
		return rank.below ? `<${n}%` : rank.above ? `>${n}%` : `${n}%`;
	};
	const readouts = $derived(groups.map((g, i) => readoutText(ranks[i], g.d)));
	const summaryText = $derived.by(() => {
		if (!summary || !primary) return '';
		const rank = ranks[groups.indexOf(primary)];
		return rank ? summary(rank, primary.d, current) : '';
	});
	/** The summary split so that the odd items are its percentages ("50%", "50 %"). */
	const summaryParts = $derived(summaryText.split(/(\d+(?:[.,]\d+)?\s?%)/));
	/** A value with its unit, for the "you" label and tooltips. */
	const withUnit = $derived((n: number) => (unit ? `${fmt(n)} ${unit}` : fmt(n)));
	const suffix = $derived(inputSuffix ?? unit);
	const you = $derived(typeof youLabel === 'function' ? youLabel(withUnit(current)) : (youLabel ?? withUnit(current)));

	const stripColor = $derived(
		(g: (typeof groups)[number]) =>
			color?.(g.d) ?? (g.on ? theme.palettes.semantic.highlight : theme.palettes.semantic.neutral)
	);
	/** The legend explains the shapes, which are the same for every group, so it takes no group's colour. */
	const legendColor = $derived(theme.palettes.semantic.neutral);
	/** Opacity of the middle-half band, also in the legend. */
	const bandOpacity = 0.4;
	/** A colour thinned with the background, as plain rgb(): vector editors can't read CSS `color-mix()` in exported SVGs. */
	const tint = $derived((color: string, amount: number) =>
		scaleLinear<string>().range([theme.tokens['--mz-color-bg'], color])(amount)
	);

	/** The right-hand column fits the readouts; its heading wraps to the column, above the plot. */
	const headingSize = $derived(fontSize);
	/** Percentages are set large (as in the CSS below); words ("Above median") are not, so the column stays narrow. */
	const isNumber = (text: string) => /\d/.test(text);
	const column = $derived(
		Math.max(
			...readouts
				.flatMap((t) => t.split('\n'))
				.map((t) => estimateTextWidth(t, isNumber(t) ? fontSize * 1.5 : fontSize)),
			...(readoutLabel ?? '').split(/\s+/).map((w) => estimateTextWidth(w, headingSize)),
			readoutLabel ? Math.min(estimateTextWidth(readoutLabel, headingSize), 72) : 0,
			0
		)
	);
	const right = $derived(column + 14);
	const headingLines = $derived.by(() => {
		const lines: string[] = [];
		for (const word of (readoutLabel ?? '').split(/\s+/).filter(Boolean)) {
			const last = lines.at(-1);
			if (last !== undefined && estimateTextWidth(`${last} ${word}`, headingSize) <= column)
				lines[lines.length - 1] = `${last} ${word}`;
			else lines.push(word);
		}
		return lines;
	});
	const lineHeight = $derived(Math.round(headingSize * 1.2));
	const top = $derived(20 + Math.max(0, headingLines.length - 1) * lineHeight);
	const y = $derived(scaleBand<string>().domain(groups.map((g) => g.name)));
	/** Baselines inside a row: the name, then the strip under it. */
	const nameY = $derived(fontSize + 4);
	const stripY = $derived(Math.max(nameY + 18, rowHeight * 0.66));
	/** Each readout's lines, stacked around the strip's height. */
	const readoutLines = $derived(
		readouts.map((readout) => {
			const lines = readout.split('\n').map((text) => {
				const number = isNumber(text);
				return { text, number, height: fontSize * (number ? 1.5 : 1) * 1.1 };
			});
			let y = stripY - lines.reduce((sum, line) => sum + line.height, 0) / 2;
			return lines.map((line) => {
				y += line.height;
				return { ...line, y: y - line.height / 2 };
			});
		})
	);

	function fromPointer(plot: PlotContext, px: number, event: PointerEvent) {
		if (event.type !== 'pointerdown' && event.buttons === 0) return;
		const raw = plot.x.invert?.(px);
		if (typeof raw === 'number') set(clamp(Math.round(raw / roundStep) * roundStep));
	}
</script>

{#snippet result()}
	{#if summaryText}
		<p class="mz-percentile-summary" aria-live="polite" aria-atomic="true">
			{#each summaryParts as part, i (i)}{#if i % 2}<strong>{part}</strong>{:else}{part}{/if}{/each}
		</p>
	{/if}
{/snippet}

<Chart {style} {locale} {medium} {width} {alt} {embed}>
	<Header>
		{#if title}<Title>{title}</Title>{/if}
		{#if subtitle}<Subtitle>{subtitle}</Subtitle>{/if}
		{#if medium !== 'print'}
			<div class="mz-percentile-panel" style:background={panelColor ?? tint(theme.tokens['--mz-color-grid'], 0.35)}>
				<div class="mz-percentile-controls" data-mz-export="exclude">
					<label for="{uid}-value">
						{#if inputLabel}<span>{inputLabel}</span>{/if}
						<span class="mz-percentile-field">
							{#if inputPrefix}<span aria-hidden="true">{inputPrefix}</span>{/if}
							<input
								id="{uid}-value"
								type="text"
								inputmode={decimals ? 'decimal' : 'numeric'}
								autocomplete="off"
								value={boxText}
								aria-label={inputLabel ? undefined : you}
								oninput={typed}
								onblur={(e) => (e.currentTarget.value = boxText)}
							/>
							{#if suffix}<span aria-hidden="true">{suffix}</span>{/if}
						</span>
					</label>
					{@render controls?.()}
				</div>
				{@render result()}
			</div>
		{:else}
			{@render result()}
		{/if}
		{#if medianLabel || middleLabel || rangeLabel}
			<div class="mz-percentile-legend">
				{#if medianLabel}<Legend shape="circle" items={[{ label: medianLabel, color: legendColor }]} />{/if}
				{#if middleLabel}<Legend items={[{ label: middleLabel, color: tint(legendColor, bandOpacity) }]} />{/if}
				{#if rangeLabel}<Legend shape="line" items={[{ label: rangeLabel, color: legendColor }]} />{/if}
			</div>
		{/if}
	</Header>

	<Plot {x} {y} height={groups.length * rowHeight} padding={{ left: 4, right, top, bottom: 24 }}>
		{#snippet children(plot)}
			{@const px = plot.x(clamp(current)) ?? 0}
			{@const anchor = px > plot.width * 0.8 ? 'end' : px < plot.width * 0.2 ? 'start' : 'middle'}
			<Svg>
				<GridX ticks={4} />
				<AxisX ticks={4} format={tickFormat ?? fmt} {unit} />
				<PointerArea class="mz-percentile-drag" onmove={({ x: p, event }) => fromPointer(plot, p, event)} />
				<!-- Above the plot, in the right-hand column (clear of the "you" label, which stays over the plot area). -->
				{#each headingLines as line, i (i)}
					<text
						class="mz-percentile-heading"
						x={plot.width + right}
						y={-8 - (headingLines.length - 1 - i) * lineHeight}
						text-anchor="end">{line}</text
					>
				{/each}
				<!-- Under the rows, so group names (with a background halo) and dots sit on top of it. -->
				<line class="mz-percentile-you" x1={px} x2={px} y1={-4} y2={plot.height} />
				{#each groups as g, i (g.name)}
					{@const rowTop = plot.y(g.name) ?? 0}
					{@const c = stripColor(g)}
					{@const first = g.points[0]}
					{@const last = g.points[g.points.length - 1]}
					<g class="mz-percentile-row" class:on={g.on} transform="translate(0,{rowTop})">
						<text class="mz-percentile-name" y={nameY}>{g.name}</text>
						{#if first && last}
							<line
								x1={plot.x(first.value)}
								x2={plot.x(last.value)}
								y1={stripY}
								y2={stripY}
								stroke={c}
								stroke-width="2"
								stroke-opacity="0.5"
							/>
						{/if}
						{#if has(g.q1) && has(g.q3)}
							<line
								x1={plot.x(g.q1)}
								x2={plot.x(g.q3)}
								y1={stripY}
								y2={stripY}
								stroke={c}
								stroke-width="14"
								stroke-opacity={bandOpacity}
							>
								<title>{g.name}, {middleLabel ?? 'P25–P75'}: {fmt(g.q1)}–{withUnit(g.q3)}</title>
							</line>
						{/if}
						{#if has(g.median)}
							<circle
								cx={plot.x(g.median)}
								cy={stripY}
								r="6.5"
								fill={c}
								stroke={theme.tokens['--mz-color-bg']}
								stroke-width="1.5"
							>
								<title>{g.name}, {medianLabel ?? 'P50'}: {withUnit(g.median)}</title>
							</circle>
						{/if}
						{#each readoutLines[i] ?? [] as line, j (j)}
							<text
								class="mz-percentile-readout"
								class:number={line.number}
								x={plot.width + right}
								y={line.y}
								dy="0.35em"
								text-anchor="end">{line.text}</text
							>
						{/each}
					</g>
				{/each}
				<text class="mz-percentile-you-label" x={px} y={-8} text-anchor={anchor}>{you}</text>
				{@render annotations?.(plot)}
			</Svg>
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
	.mz-percentile-panel {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		gap: 1rem;
		margin-block: 0.5rem;
		padding: 1rem;
		/* Not --mz-radius, which is a pill in some styles. */
		border-radius: var(--mz-radius-floating);
	}
	.mz-percentile-controls {
		display: grid;
		grid-template-columns: minmax(0, 11rem) minmax(0, 18rem);
		align-items: end;
		gap: 0.75rem 1rem;
	}
	/* `:global` also covers the labels and menus in the `controls` snippet, so every field looks the same. */
	.mz-percentile-controls :global(label) {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		min-width: 0;
		font-family: var(--mz-font-label);
		font-size: var(--mz-size-small);
		font-weight: var(--mz-weight-label);
		line-height: 1.2;
		text-transform: var(--mz-label-transform);
		letter-spacing: var(--mz-label-tracking);
		color: var(--mz-color-text);
	}
	.mz-percentile-field,
	.mz-percentile-controls :global(select) {
		box-sizing: border-box;
		width: 100%;
		height: 2.75rem;
		padding: 0 0.75rem;
		border: 1px solid var(--mz-color-axis);
		border-radius: var(--mz-radius);
		background: var(--mz-color-bg);
		color: var(--mz-color-text);
		font-family: var(--mz-font-body);
		/* At least 16px: below that, iOS zooms the page when the field is focused. */
		font-size: max(16px, var(--mz-size-body));
		font-weight: var(--mz-weight-strong);
		letter-spacing: normal;
		text-transform: none;
	}
	.mz-percentile-field {
		display: flex;
		align-items: center;
		gap: 0.25rem;
	}
	.mz-percentile-field:focus-within,
	.mz-percentile-controls :global(select:focus-visible) {
		outline: 2px solid var(--mz-color-accent);
		outline-offset: 1px;
	}
	.mz-percentile-field input {
		flex: 1;
		min-width: 0;
		width: 100%;
		border: 0;
		padding: 0;
		background: transparent;
		color: inherit;
		font: inherit;
		font-variant-numeric: tabular-nums;
		outline: none;
	}
	@container (max-width: 32rem) {
		.mz-percentile-controls {
			grid-template-columns: minmax(8rem, 2fr) minmax(0, 3fr);
		}
	}
	/* The reader's result: the text they came for. */
	.mz-percentile-summary {
		margin: 0;
		font-family: var(--mz-font-title);
		font-size: var(--mz-size-subtitle);
		font-weight: var(--mz-weight-title);
		line-height: 1.25;
		letter-spacing: var(--mz-tracking-title);
		color: var(--mz-color-text);
		text-wrap: balance;
	}
	.mz-percentile-panel .mz-percentile-summary {
		font-size: clamp(1.25rem, 4.5cqi, 1.75rem);
	}
	.mz-percentile-summary strong {
		font-weight: inherit;
		text-decoration: underline 0.1em var(--mz-color-accent);
		text-underline-offset: 0.15em;
	}
	.mz-percentile-legend {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1rem;
	}
	.mz-percentile-name,
	.mz-percentile-readout,
	.mz-percentile-heading,
	.mz-percentile-you-label {
		font-family: var(--mz-font-body);
		font-size: var(--mz-size-axis);
		fill: var(--mz-color-text);
	}
	.mz-percentile-name {
		font-size: calc(var(--mz-size-axis) * 1.15);
	}
	.on .mz-percentile-name,
	.mz-percentile-readout,
	.mz-percentile-heading,
	.mz-percentile-you-label {
		font-weight: var(--mz-weight-strong);
	}
	/* A background-coloured outline keeps names legible where the "you" line crosses them. */
	.mz-percentile-name {
		paint-order: stroke;
		stroke: var(--mz-color-bg);
		stroke-width: 4px;
		stroke-linejoin: round;
	}
	.mz-percentile-readout {
		font-variant-numeric: tabular-nums;
	}
	.mz-percentile-readout.number {
		font-size: calc(var(--mz-size-axis) * 1.5);
	}
	.mz-percentile-you {
		stroke: var(--mz-color-text);
		stroke-width: 1.5;
		pointer-events: none;
	}
	:global(.mz-percentile-drag) {
		cursor: ew-resize;
	}
</style>
