import { describe, expect, it } from 'vitest';
import { createLocale, typedNumber, type LocaleCode } from './index.js';

/** Type into a box marked with "|" for the caret; the result is marked the same way. */
const type = (marked: string, code: LocaleCode = 'en', decimals = 0) => {
	const caret = marked.indexOf('|');
	const { text, caret: to, value } = typedNumber(marked.replace('|', ''), caret, createLocale(code), decimals);
	return [`${text.slice(0, to)}|${text.slice(to)}`, value];
};

describe('typedNumber', () => {
	it('groups thousands with the locale separators', () => {
		expect(type('34432|')).toEqual(['34,432|', 34432]);
		expect(type('12600|', 'ro')).toEqual(['12\u00a0600|', 12600]);
		expect(type('12.6000|', 'ro')).toEqual(['126\u00a0000|', 126000]);
	});

	it('keeps the caret between the same digits', () => {
		expect(type('4|,250')).toEqual(['4|,250', 4250]);
		expect(type('48|,250')).toEqual(['48|,250', 48250]);
		expect(type('148|,250')).toEqual(['148|,250', 148250]);
	});

	it('puts a deleted separator back with the caret in front of it', () => {
		expect(type('34|432')).toEqual(['34|,432', 34432]);
	});

	it('drops symbols and, for whole numbers, decimals', () => {
		expect(type('£34,500.50|')).toEqual(['34,500|', 34500]);
		expect(type('12.600,50 lei|', 'ro')).toEqual(['12\u00a0600|', 12600]);
		expect(type('abc|')).toEqual(['|', undefined]);
	});

	it('takes decimals when asked, also while they are unfinished', () => {
		expect(type('18.|', 'en', 2)).toEqual(['18.|', 18]);
		expect(type('18.935|', 'en', 2)).toEqual(['18.93|', 18.93]);
		expect(type('1234,5|', 'ro', 2)).toEqual(['1\u00a0234,5|', 1234.5]);
		expect(type('.5|', 'en', 2)).toEqual(['0.5|', 0.5]);
	});
});
