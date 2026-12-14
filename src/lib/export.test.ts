import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';
import { buildCleanCsv, exportHeaders } from './export';

describe('exportHeaders', () => {
	it('inserts <col>_clean after each HTML column', () => {
		expect(exportHeaders(['id', 'body', 'note'], ['body'])).toEqual([
			'id',
			'body',
			'body_clean',
			'note'
		]);
	});
	it('keeps names unique when the clean name is taken', () => {
		expect(exportHeaders(['body', 'body_clean'], ['body'])).toEqual([
			'body',
			'body_clean_2',
			'body_clean'
		]);
	});
});

describe('buildCleanCsv', () => {
	it('keeps every original cell and adds cleaned values beside HTML columns', () => {
		const headers = ['id', 'body', 'tags'];
		const rows = [
			['1', '<p class="x">a,b</p>', 'x;y'],
			['2', '<b>z</b>', '']
		];
		const csv = buildCleanCsv(headers, rows, ['body'], (i) =>
			i === 0 ? '<p>a,b</p>' : '<strong>z</strong>'
		);
		const back = parseCsv(csv);
		expect(back.headers).toEqual(['id', 'body', 'body_clean', 'tags']);
		expect(back.rows).toEqual([
			['1', '<p class="x">a,b</p>', '<p>a,b</p>', 'x;y'],
			['2', '<b>z</b>', '<strong>z</strong>', '']
		]);
	});
});
