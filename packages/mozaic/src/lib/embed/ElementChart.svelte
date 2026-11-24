<!--
@component
What `<mozaic-chart>` mounts in its shadow root: the chart on its own, marked as embedded so it
leaves out the controls meant for the chart's own site (like `<Embed>` on an embed page). Used by
`defineChartElements()`; you should not need it directly.
-->
<script lang="ts">
	import type { Component } from 'svelte';
	import type { LocaleCode } from '../locale/index.js';
	import type { Theme } from '../styles/types.js';
	import { setEmbedded } from '../core/context.js';
	import type { ElementChartProps } from './element.js';

	interface Props {
		/** The chart to render. */
		component: Component<ElementChartProps>;
		style: Theme;
		locale: LocaleCode;
	}

	let { component: ChartComponent, style, locale }: Props = $props();
	setEmbedded();
</script>

<ChartComponent {style} {locale} medium="web" />
