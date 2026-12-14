import Papa from 'papaparse';

export interface ParsedCsv {
	headers: string[];
	rows: string[][];
	/** Delimiter used (detected if not given). */
	delimiter: string;
}

/** Parse CSV text; the first row is the header. Strips a UTF-8 BOM and skips blank lines. */
export function parseCsv(text: string, delimiter?: string): ParsedCsv {
	if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
	const res = Papa.parse<string[]>(text, {
		delimiter: delimiter ?? '',
		skipEmptyLines: 'greedy'
	});
	// Delimiter auto-detection failures are not fatal (single-column files); real syntax errors are.
	const fatal = res.errors.find((e) => e.type === 'Quotes');
	if (fatal) throw new Error(`CSV error (row ${(fatal.row ?? 0) + 1}): ${fatal.message}`);
	const [headers = [], ...rows] = res.data;
	return { headers, rows, delimiter: res.meta.delimiter };
}

export function unparseCsv(headers: string[], rows: string[][], delimiter = ','): string {
	return Papa.unparse({ fields: headers, data: rows }, { delimiter, newline: '\r\n' });
}
