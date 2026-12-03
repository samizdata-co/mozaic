import type { Locale } from './index.js';

/**
 * Group the thousands of a number while it is being typed: pass a text box's value and caret position
 * after each `input` event, write `text` and `caret` back, and use `value` (undefined while the box is
 * empty). Reads and writes the locale's own separators ("12,600.5" in English, "12.600,5" in Romanian).
 * Anything but digits is dropped, and so are decimals past `decimals` (0: whole numbers only).
 *
 * ```ts
 * typedNumber('£34500', 6, createLocale('en')); // { text: '34,500', caret: 6, value: 34500 }
 * ```
 */
export function typedNumber(
	text: string,
	caret: number,
	locale: Locale,
	decimals = 0
): { text: string; caret: number; value: number | undefined } {
	const separator = locale.format('.1f')(0.5).charAt(1);
	const digits = (s: string) => s.replace(/\D/g, '');
	const significant = (s: string) => [...s].filter((c) => /\d/.test(c) || (decimals > 0 && c === separator)).length;

	const [whole = '', ...rest] = text.split(separator);
	const integer = digits(whole).slice(0, 12);
	const fraction = digits(rest.join('')).slice(0, decimals);
	if (!integer && !fraction) return { text: '', caret: 0, value: undefined };

	const grouped = locale.format(',.0f')(Number(integer));
	const out = decimals > 0 && rest.length ? `${grouped}${separator}${fraction}` : grouped;

	// Keep as many digits after the caret as before. Of the places that do, the first: in front of a thousands
	// separator, so Backspace goes on to the next digit instead of deleting the same separator for ever.
	const after = significant(text.slice(caret));
	let position = 0;
	while (position < out.length && significant(out.slice(position)) > after) position++;
	return { text: out, caret: position, value: Number(`${integer || 0}.${fraction || 0}`) };
}
