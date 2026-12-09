export { default as BarChart } from './BarChart.svelte';
export { default as ColumnChart } from './ColumnChart.svelte';
export { default as LineChart } from './LineChart.svelte';
export { default as ScatterChart } from './ScatterChart.svelte';
export { default as ArrowChart } from './ArrowChart.svelte';
export { default as BarDotChart } from './BarDotChart.svelte';
export { default as BarPanelsChart } from './BarPanelsChart.svelte';
export type { BarPanel } from './BarPanelsChart.svelte';
export { default as StackedBarChart } from './StackedBarChart.svelte';
export { default as MosaicChart } from './MosaicChart.svelte';
export { default as PercentileChart } from './PercentileChart.svelte';
export { default as StripChart } from './StripChart.svelte';
export { default as FootprintMap } from './FootprintMap.svelte';
export type { FootprintPlace } from './FootprintMap.svelte';
export { default as SankeyChart } from './SankeyChart.svelte';
export type { SankeyStage } from './SankeyChart.svelte';

/** Recipe names accepted by `mozaic eject`. */
export const recipes = [
	'BarChart',
	'ColumnChart',
	'LineChart',
	'ScatterChart',
	'ArrowChart',
	'BarDotChart',
	'BarPanelsChart',
	'StackedBarChart',
	'MosaicChart',
	'PercentileChart',
	'StripChart',
	'FootprintMap',
	'SankeyChart'
] as const;
