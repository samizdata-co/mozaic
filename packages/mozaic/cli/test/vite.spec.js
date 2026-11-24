import { describe, expect, it } from 'vitest';
import { elementConfig, remToVar } from '../../vite/index.js';

describe('elementConfig', () => {
	it('builds one classic script into the SvelteKit build without emptying it', () => {
		const config = elementConfig();
		expect(config.build?.lib).toMatchObject({ entry: 'src/element.ts', formats: ['iife'] });
		const lib = /** @type {{ fileName: () => string }} */ (config.build?.lib);
		expect(lib.fileName()).toBe('element.js');
		expect(config.build?.outDir).toBe('build');
		expect(config.build?.emptyOutDir).toBe(false);
	});

	it('takes the entry, folder, file name and extra conditions', () => {
		const config = elementConfig({
			entry: 'src/el.ts',
			outDir: '../out',
			fileName: 'charts.js',
			conditions: ['mozaic-dev']
		});
		expect(config.build?.lib).toMatchObject({ entry: 'src/el.ts' });
		expect(config.build?.outDir).toBe('../out');
		expect(config.resolve?.conditions?.[0]).toBe('mozaic-dev');
	});
});

describe('remToVar', () => {
	it('rewrites rem lengths to the element variable and leaves the rest', () => {
		expect(remToVar('margin: 0 0 0.25rem; font-size: .75rem; gap: -1rem; width: 2remx; x: 3em')).toBe(
			'margin: 0 0 calc(0.25 * var(--mz-rem, 16px)); font-size: calc(.75 * var(--mz-rem, 16px)); gap: calc(-1 * var(--mz-rem, 16px)); width: 2remx; x: 3em'
		);
	});
});
