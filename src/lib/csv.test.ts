import { describe, expect, it } from 'vitest';
import { parseCsv, unparseCsv } from './csv';

describe('csv', () => {
	it('parses headers, rows, quoted fields with newlines/commas, and detects delimiter', () => {
		const r = parseCsv('id,body\r\n1,"<p>a,b</p>\n<p>c ""q""</p>"\r\n2,x\r\n');
		expect(r.headers).toEqual(['id', 'body']);
		expect(r.rows).toEqual([
			['1', '<p>a,b</p>\n<p>c "q"</p>'],
			['2', 'x']
		]);
		expect(r.delimiter).toBe(',');
		expect(parseCsv('a;b\n1;2').delimiter).toBe(';');
	});

	it('strips a BOM and skips blank lines', () => {
		expect(parseCsv('﻿a,b\n\n1,2\n\n').headers).toEqual(['a', 'b']);
		expect(parseCsv('a,b\n\n1,2\n\n').rows).toEqual([['1', '2']]);
	});

	it('round-trips', () => {
		const rows = [['1', '<p class="x">a,b\nc</p>']];
		const back = parseCsv(unparseCsv(['id', 'body'], rows));
		expect(back.rows).toEqual(rows);
	});
});
