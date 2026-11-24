// The docs site's web component embed (`build/element.js`, built by vite.element.config.ts after the site):
// a few gallery charts as `<mozaic-chart project="mozaic-gallery" chart="…" locale="…" theme="…">`.
// The e2e tests load it into a page with hostile CSS (e2e/element.e2e.ts).
import { defineChartElements } from '@samizdata/mozaic/embed';
import { styles } from '#lib/styles.ts';
import { embedLocales, embedStyles } from '#lib/embeds.ts';
import BudgetBars from '#lib/gallery/budget-bars/Chart.svelte';
import RegionalLines from '#lib/gallery/regional-lines/Chart.svelte';
import PayPercentiles from '#lib/gallery/pay-percentiles/Chart.svelte';

defineChartElements({
	project: 'mozaic-gallery',
	theme: embedStyles.map((name) => styles[name]),
	locales: embedLocales,
	charts: [
		{ slug: 'budget-bars', component: BudgetBars },
		{ slug: 'regional-lines', component: RegionalLines },
		{ slug: 'pay-percentiles', component: PayPercentiles }
	]
});
