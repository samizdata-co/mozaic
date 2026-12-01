<!--
@component
The outer frame of every chart. Applies the house style and locale, measures
its width (for breakpoints) and shares theme, locale, medium and breakpoint
with everything inside via `useChart()`, `useTheme()` and `useLocale()`.

It does not care what renders inside: a mozaic `<Plot>`, hand-written SVG,
a map or a table.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import { setChartContext, useDownloads, useLoadFonts } from '../core/context.js';
	import { createLocale, type LocaleCode } from '../locale/index.js';
	import { base, breakpointFor, tokensToStyle } from '../styles/index.js';
	import type { Medium, Theme } from '../styles/types.js';
	import type { ChartEmbed } from '../embed/code.js';
	import ChartTools from './ChartTools.svelte';

	interface Props {
		/** House style: a Theme, from a brand or `extendTheme()`. Defaults to the neutral `base`. */
		style?: Theme;
		/** Defaults to the style's default locale. */
		locale?: LocaleCode;
		medium?: Medium;
		/** Text description for screen readers. Describe what the chart shows, not how it looks. */
		alt?: string;
		/** Fixed width in px (print: use `mm()`). Otherwise the chart fills its container. */
		width?: number;
		/**
		 * Add the style's web-font stylesheet to the page head. Turn off when the host page already loads the fonts
		 * (`setLoadFonts(false)` above the chart turns it off for every chart inside).
		 */
		loadFonts?: boolean;
		/** The chart's embed page: shows an "Embed" button under the chart, with the code to put it on another site. */
		embed?: ChartEmbed;
		/**
		 * Show a "Download" button under the chart (PNG or SVG). A string is the file name, without extension;
		 * otherwise it comes from the title. Defaults to `setDownloads()` above the chart (off without it).
		 */
		download?: boolean | string;
		class?: string;
		children?: Snippet;
	}

	let {
		style = base,
		locale,
		medium = 'web',
		alt,
		width: fixedWidth,
		loadFonts: loadFontsProp,
		embed,
		download,
		class: className = '',
		children
	}: Props = $props();

	const uid = $props.id();
	const downloads = useDownloads();
	const loadFontsDefault = useLoadFonts();
	const loadFonts = $derived(loadFontsProp ?? loadFontsDefault);
	const tools = $state<{ table: Snippet | null }>({ table: null });
	const theme = $derived(style);
	const loc = $derived(createLocale(locale ?? theme.defaultLocale));

	let measuredWidth = $state(0);
	const measured = $derived(fixedWidth != null || measuredWidth > 0);
	const width = $derived(fixedWidth ?? (measuredWidth || theme.plot.initialWidth));
	const breakpoint = $derived(breakpointFor(width, theme.breakpoints));
	const ids = {
		title: `${uid}-title`,
		desc: `${uid}-desc`,
		hasTitle: false,
		get hasDesc() {
			return !!alt;
		}
	};

	setChartContext({
		get theme() {
			return theme;
		},
		get locale() {
			return loc;
		},
		get medium() {
			return medium;
		},
		get breakpoint() {
			return breakpoint;
		},
		get width() {
			return width;
		},
		get measured() {
			return measured;
		},
		ids,
		tools
	});
</script>

<svelte:head>
	{#if loadFonts && theme.fonts}
		<link rel="stylesheet" href={theme.fonts.stylesheet} />
	{/if}
</svelte:head>

<figure
	class="mz-chart {className}"
	data-mz-style={theme.name}
	data-mz-medium={medium}
	data-mz-breakpoint={breakpoint}
	lang={loc.lang}
	aria-labelledby={ids.title}
	style={tokensToStyle(
		medium === 'print' ? ({ ...theme.tokens, ...theme.print.tokens } as Theme['tokens']) : theme.tokens
	)}
	style:width={fixedWidth != null ? `${fixedWidth}px` : undefined}
>
	{@render children?.()}
	<ChartTools {embed} download={download ?? downloads} table={tools.table} />
	{#if alt}<p id={ids.desc} class="mz-visually-hidden">{alt}</p>{/if}
	<!-- Measure the width on a probe that has no height, not on the figure: the figure's height changes
	     with its width (titles re-wrap, plots resize), and watching it would set off a ResizeObserver loop. -->
	<div class="mz-width-probe" aria-hidden="true" data-mz-export="exclude" bind:clientWidth={measuredWidth}></div>
</figure>

<style>
	.mz-chart {
		position: relative;
		box-sizing: border-box;
		margin: 0;
		display: flex;
		flex-direction: column;
		gap: var(--mz-gap);
		font-family: var(--mz-font-body);
		font-size: var(--mz-size-body);
		color: var(--mz-color-text);
		background: var(--mz-color-bg);
		font-variant-numeric: tabular-nums;
	}
	.mz-width-probe {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		height: 0;
		pointer-events: none;
	}
	.mz-visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
