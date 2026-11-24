import { defineConfig } from 'vite';
import { elementConfig } from '@samizdata/mozaic/vite';

// Builds build/element.js, the web component embed (see src/element.ts). Runs after `vite build`.
// `mozaic-dev` resolves the library to its source, as in vite.config.ts.
export default defineConfig(elementConfig({ conditions: ['mozaic-dev'] }));
