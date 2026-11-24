import { mount, unmount, type Component } from 'svelte';
import type { LocaleCode } from '../locale/index.js';
import type { Medium, Theme } from '../styles/types.js';
import ElementChart from './ElementChart.svelte';

/**
 * The web component embed: an optional alternative to the iframe for sites that allow scripts.
 *
 * A project builds one classic script (`element.js`) that calls `defineChartElements()`. Host pages
 * then place charts with `<mozaic-chart project chart locale>`, and each one renders into its own
 * Shadow DOM, so the page's CSS stays out and the chart's CSS stays in.
 *
 * Several projects can share a page: whichever script loads first defines `<mozaic-chart>`, and
 * every script adds its charts to a shared registry on `window`. The registry and the element talk
 * only through the small `ElementProject` interface below, so bundles built with different mozaic
 * versions work together. Keep it backward compatible.
 */

/** The custom element's tag name. */
export const ELEMENT_TAG = 'mozaic-chart';

const REGISTER_EVENT = 'mozaic:element-register';

/**
 * `rem` in a shadow root is the host page's root font size (often 10px or 62.5%), not the reader's default
 * as in an iframe. The element build rewrites `rem` in component CSS to `calc(n * var(--mz-rem, 16px))`
 * (see `elementConfig()`), and `withRemVar()` does the same to theme tokens. `--mz-rem` is registered as a
 * length, so `1em` on `:host` (whose font size `all: initial` resets to the reader's default) becomes px there
 * and is inherited as px, without compounding. If registering fails, the 16px fallback applies.
 */
const REM_VAR = '--mz-rem';
let remRegistered: boolean | undefined;

function registerRem(): boolean {
	if (remRegistered !== undefined) return remRegistered;
	try {
		CSS.registerProperty({ name: REM_VAR, syntax: '<length>', inherits: true, initialValue: '16px' });
		remRegistered = true;
	} catch (error) {
		// Already registered by another project's script on the page.
		remRegistered = error instanceof DOMException && error.name === 'InvalidModificationError';
	}
	return remRegistered;
}

/** Replace `rem` lengths with the element's `--mz-rem`. */
function remToVar(value: string): string {
	return value.replace(/(-?\d*\.?\d+)rem\b/g, `calc($1 * var(${REM_VAR}, 16px))`);
}

function withRemVar(theme: Theme): Theme {
	const convert = <T extends Record<string, string | undefined>>(tokens: T) =>
		Object.fromEntries(Object.entries(tokens).map(([k, v]) => [k, typeof v === 'string' ? remToVar(v) : v])) as T;
	return { ...theme, tokens: convert(theme.tokens), print: { ...theme.print, tokens: convert(theme.print.tokens) } };
}

/** Inherited styles from the host page stop at the element; `:host` is the only box the page can style. */
function hostCss(): string {
	const rem = registerRem() ? `${REM_VAR}:1em;` : '';
	return `:host{all:initial;display:block;text-align:start;${rem}}:host([hidden]){display:none}`;
}

/** What a project's script registers, keyed by project name. Shared across mozaic versions. */
interface ElementProject {
	/** Render a chart into the shadow root; returns a function that removes it, or null for an unknown chart. */
	mount(
		root: ShadowRoot,
		attributes: { chart: string; locale: string | null; theme: string | null }
	): (() => void) | null;
}

interface Registry {
	projects: Record<string, ElementProject>;
}

/** Props every chart rendered by the element accepts (the same as on an embed page). */
export interface ElementChartProps {
	style: Theme;
	locale: LocaleCode;
	medium?: Medium;
	width?: number;
}

/** One chart a project's element can show. */
export interface ElementChartEntry {
	/** Matches the element's `chart` attribute; use the same slug as the embed page. */
	slug: string;
	component: Component<ElementChartProps>;
}

export interface ChartElementsOptions {
	/** Matches the element's `project` attribute; use `config.project`. Must be unique among projects on a page. */
	project: string;
	charts: readonly ElementChartEntry[];
	/** House style. Several are picked between by the element's `theme` attribute (the theme's `name`); the first is the default. */
	theme: Theme | readonly Theme[];
	/** Languages the element accepts in its `locale` attribute. The first is the default; defaults to the theme's. */
	locales?: readonly LocaleCode[];
}

function registry(): Registry {
	const w = window as unknown as { __mozaicElements?: Registry };
	return (w.__mozaicElements ??= { projects: {} });
}

/**
 * Register a project's charts and define `<mozaic-chart>` if no other script has yet. Call it once,
 * at the top level of the project's element entry (`src/element.ts`); it does nothing on the server.
 */
export function defineChartElements(options: ChartElementsOptions): void {
	if (typeof window === 'undefined' || typeof customElements === 'undefined') return;
	const themes = (Array.isArray(options.theme) ? (options.theme as readonly Theme[]) : [options.theme as Theme]).map(
		withRemVar
	);
	const locales = options.locales?.length ? options.locales : [themes[0].defaultLocale];
	const charts = new Map(options.charts.map((c) => [c.slug, c.component]));

	const project: ElementProject = {
		mount(root, attributes) {
			const component = charts.get(attributes.chart);
			if (!component) {
				console.warn(`mozaic: project "${options.project}" has no chart "${attributes.chart}"`);
				// Show the element's fallback content (its children) instead.
				root.replaceChildren(document.createElement('slot'));
				return null;
			}
			const style = themes.find((t) => t.name === attributes.theme) ?? themes[0];
			let locale = locales[0];
			if (attributes.locale) {
				if (locales.includes(attributes.locale as LocaleCode)) locale = attributes.locale as LocaleCode;
				else
					console.warn(`mozaic: chart "${attributes.chart}" has no locale "${attributes.locale}"; using "${locale}"`);
			}
			const host = document.createElement('style');
			host.textContent = hostCss();
			root.replaceChildren(host);
			const app = mount(ElementChart, { target: root, props: { component, style, locale } });
			return () => {
				void unmount(app);
				root.replaceChildren();
			};
		}
	};

	const shared = registry();
	// The first script for a project wins: a page that includes it twice keeps the charts it already drew.
	if (!shared.projects[options.project]) {
		shared.projects[options.project] = project;
		window.dispatchEvent(new CustomEvent(REGISTER_EVENT, { detail: options.project }));
	}
	if (!customElements.get(ELEMENT_TAG)) customElements.define(ELEMENT_TAG, createElementClass());
}

function createElementClass(): CustomElementConstructor {
	return class MozaicChartElement extends HTMLElement {
		static observedAttributes = ['project', 'chart', 'locale', 'theme'];
		#stop: (() => void) | undefined;
		#waiting = false;

		connectedCallback() {
			this.#render();
		}

		disconnectedCallback() {
			this.#clear();
			this.#wait(false);
		}

		attributeChangedCallback() {
			if (this.isConnected) this.#render();
		}

		#onRegister = (event: Event) => {
			if ((event as CustomEvent<string>).detail === this.getAttribute('project')) this.#render();
		};

		#wait(on: boolean) {
			if (on === this.#waiting) return;
			this.#waiting = on;
			if (on) window.addEventListener(REGISTER_EVENT, this.#onRegister);
			else window.removeEventListener(REGISTER_EVENT, this.#onRegister);
		}

		#clear() {
			this.#stop?.();
			this.#stop = undefined;
		}

		#render() {
			this.#clear();
			const name = this.getAttribute('project');
			const chart = this.getAttribute('chart');
			if (!name || !chart) return;
			const project = registry().projects[name];
			// Its script has not run yet (or comes from another project's bundle): draw when it registers.
			if (!project) return this.#wait(true);
			this.#wait(false);
			const root = this.shadowRoot ?? this.attachShadow({ mode: 'open' });
			this.#stop =
				project.mount(root, { chart, locale: this.getAttribute('locale'), theme: this.getAttribute('theme') }) ??
				undefined;
		}
	};
}
