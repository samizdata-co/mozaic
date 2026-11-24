// Build helpers for projects (Node only): `import { elementConfig } from '@samizdata/mozaic/vite'`.
import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';

/**
 * `1.5rem` → `calc(1.5 * var(--mz-rem, 16px))`. Keep in step with `remToVar` in src/lib/embed/element.ts.
 * @param {string} css
 */
export function remToVar(css) {
	return css.replace(/(-?\d*\.?\d+)rem\b/g, 'calc($1 * var(--mz-rem, 16px))');
}

/**
 * Vite config that builds a project's web component embed: one classic script (`element.js`, an
 * IIFE, so host pages need no CORS) with the project's charts, Svelte and mozaic in it. Component
 * CSS is injected into each chart's shadow root instead of emitted as a file. Run it after the
 * SvelteKit build (which empties `outDir`): `vite build && vite build -c vite.element.config.ts`.
 *
 * @param {import('./index.d.ts').ElementConfigOptions} [options]
 * @returns {import('vite').UserConfig}
 */
export function elementConfig(options = {}) {
	const { entry = 'src/element.ts', outDir = 'build', fileName = 'element.js', conditions = [] } = options;
	return {
		plugins: [
			svelte({
				// Inject each component's CSS where it mounts (the shadow root), not into a .css file.
				emitCss: false,
				// In a shadow root `rem` is the host page's root size: use the element's `--mz-rem` instead (see element.ts).
				preprocess: { style: ({ content }) => ({ code: remToVar(content) }) },
				compilerOptions: {
					css: 'injected',
					// Runes for the project, the library's own setting for dependencies (as in the SvelteKit config).
					runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
				}
			})
		],
		resolve: {
			alias: { $lib: resolve('src/lib') },
			conditions: [...conditions, 'module', 'browser', 'production']
		},
		define: { 'process.env.NODE_ENV': '"production"' },
		publicDir: false,
		build: {
			outDir,
			// The SvelteKit build is already there.
			emptyOutDir: false,
			copyPublicDir: false,
			lib: { entry, formats: ['iife'], name: 'mozaicElement', fileName: () => fileName }
		}
	};
}
