import type { UserConfig } from 'vite';

export interface ElementConfigOptions {
	/** The entry that calls `defineChartElements()`. Default `src/element.ts`. */
	entry?: string;
	/** Where to write the script: the SvelteKit build folder. Default `build`. */
	outDir?: string;
	/** Default `element.js`. */
	fileName?: string;
	/** Extra resolve conditions, before the defaults (`module`, `browser`, `production`). */
	conditions?: string[];
}

/** Vite config that builds a project's web component embed (`element.js`). */
export function elementConfig(options?: ElementConfigOptions): UserConfig;

/** `1.5rem` → `calc(1.5 * var(--mz-rem, 16px))`, as the element build does to component CSS. */
export function remToVar(css: string): string;
