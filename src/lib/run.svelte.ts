import type { Rule } from '#lib/engine/types';
import { getCleaner } from './cleaner';
import { analyze, type Flag } from './flags';

export interface RowFlag extends Flag {
	/** HTML column the flag is about. */
	column: string;
}

export interface RuleStat {
	/** Elements the rule's selector + conditions matched, over all rows. */
	matched: number;
	/** Elements / text nodes the rule actually changed, over all rows. */
	changed: number;
	rowsAffected: number;
	error?: string;
}

/** Time budget per slice before yielding to the UI. */
const SLICE_MS = 12;

/**
 * Runs the enabled rules over every row's HTML columns in small time slices, so 10k rows never
 * freeze the page. Results fill in progressively; `version` bumps after each slice so views update.
 */
export class ProjectRun {
	readonly rows: string[][];
	/** CSV column index of each HTML column, aligned with `htmlColumns`. */
	readonly colIndex: number[];

	rules = $state.raw<Rule[]>([]);
	version = $state(0);
	progress = $state(0);
	/** Rows processed so far; rows at or beyond this have no result yet. */
	done = $state(0);
	running = $state(false);
	stats = $state.raw<Record<string, RuleStat>>({});

	/** cleaned[row][k] = cleaned HTML of the k-th HTML column. */
	cleaned: string[][] = [];
	/** Total changes in each row (all HTML columns). */
	rowChanges = new Uint32Array(0);
	/** Why a row needs a look; undefined when nothing is wrong. */
	rowFlags: (RowFlag[] | undefined)[] = [];
	/** touched[row * rules + rule] = changes that rule made in that row. */
	private touched = new Uint32Array(0);
	private token = 0;

	constructor(
		headers: string[],
		rows: string[][],
		readonly htmlColumns: string[]
	) {
		this.rows = rows;
		this.colIndex = htmlColumns.map((h) => headers.indexOf(h));
	}

	cell(row: number, k: number): string {
		return this.rows[row]?.[this.colIndex[k]] ?? '';
	}

	/** Did rule `ruleId` change anything in this row? */
	touchedBy(row: number, ruleId: string): boolean {
		const j = this.rules.findIndex((r) => r.id === ruleId);
		return j >= 0 && this.touched[row * this.rules.length + j] > 0;
	}

	cancel() {
		this.token++;
		this.running = false;
	}

	async start(rules: Rule[]) {
		const token = ++this.token;
		const cleaner = getCleaner();
		const n = this.rows.length;
		const R = rules.length;
		const K = this.colIndex.length;

		this.rules = rules;
		this.cleaned = Array.from({ length: n }, () => new Array<string>(K).fill(''));
		this.rowChanges = new Uint32Array(n);
		this.rowFlags = new Array<RowFlag[] | undefined>(n);
		// Plain lookup used during the run only, nothing renders from it.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const enabled = new Set(rules.map((r) => r.id));
		this.touched = new Uint32Array(n * R);
		this.progress = 0;
		this.done = 0;
		this.running = true;
		this.version++;

		const matched = new Array<number>(R).fill(0);
		const changed = new Array<number>(R).fill(0);
		const affected = new Array<number>(R).fill(0);
		const errors = new Array<string | undefined>(R).fill(undefined);
		const publish = () => {
			const m: Record<string, RuleStat> = {};
			rules.forEach((r, j) => {
				m[r.id] = {
					matched: matched[j],
					changed: changed[j],
					rowsAffected: affected[j],
					error: errors[j]
				};
			});
			this.stats = m;
		};

		const t0 = performance.now();
		let i = 0;
		while (i < n) {
			const sliceEnd = performance.now() + SLICE_MS;
			do {
				for (let k = 0; k < K; k++) {
					const res = cleaner.run(this.cell(i, k), rules);
					this.cleaned[i][k] = res.html;
					for (const f of analyze(this.cell(i, k), res.html, enabled)) {
						(this.rowFlags[i] ??= []).push({ ...f, column: this.htmlColumns[k] });
					}
					res.steps.forEach((s, j) => {
						matched[j] += s.matched;
						changed[j] += s.changed;
						this.touched[i * R + j] += s.changed;
						this.rowChanges[i] += s.changed;
						if (s.error && !errors[j]) errors[j] = s.error;
					});
				}
				for (let j = 0; j < R; j++) if (this.touched[i * R + j] > 0) affected[j]++;
				i++;
			} while (i < n && performance.now() < sliceEnd);
			this.progress = i / n;
			this.done = i;
			publish();
			this.version++;
			await new Promise((r) => setTimeout(r));
			if (token !== this.token) return;
		}
		this.running = false;
		this.version++;
		if (import.meta.env.DEV) {
			console.info(
				`[csvproj] cleaned ${n} rows x ${K} columns with ${R} rules in ${Math.round(performance.now() - t0)} ms`
			);
		}
	}
}
