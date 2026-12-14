import { unparseCsv } from '#lib/csv';

/** Headers with a `<col>_clean` column inserted right after each HTML column; names are kept unique. */
export function exportHeaders(headers: string[], htmlColumns: string[]): string[] {
	const used = new Set(headers);
	const out: string[] = [];
	for (const h of headers) {
		out.push(h);
		if (htmlColumns.includes(h)) {
			let name = `${h}_clean`;
			for (let n = 2; used.has(name); n++) name = `${h}_clean_${n}`;
			used.add(name);
			out.push(name);
		}
	}
	return out;
}

/** Cleaned CSV: every original column untouched, plus a cleaned copy beside each HTML column. */
export function buildCleanCsv(
	headers: string[],
	rows: string[][],
	htmlColumns: string[],
	cleaned: (row: number, column: string) => string,
	delimiter = ','
): string {
	const out = rows.map((r, i) => {
		const line: string[] = [];
		headers.forEach((h, c) => {
			line.push(r[c] ?? '');
			if (htmlColumns.includes(h)) line.push(cleaned(i, h));
		});
		return line;
	});
	return unparseCsv(exportHeaders(headers, htmlColumns), out, delimiter);
}

export function download(filename: string, text: string, type = 'text/csv;charset=utf-8') {
	// BOM so Excel opens UTF-8 correctly.
	const blob = new Blob(['﻿', text], { type });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = filename;
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
