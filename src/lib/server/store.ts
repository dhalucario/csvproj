import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseCsv } from '#lib/csv';
import { defaultRules } from '#lib/engine/defaultRules';
import { parseRule, SchemaError } from '#lib/engine/schema';
import type { Rule } from '#lib/engine/types';
import type { CreateProjectInput, Project, UpdateProjectInput } from '#lib/projects';

export class StoreError extends Error {
	constructor(
		public status: number,
		message: string
	) {
		super(message);
	}
}

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const notFound = (what: string) => new StoreError(404, `${what} not found`);
const bad = (msg: string) => new StoreError(400, msg);

const isMissing = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';

/** Write via temp file + rename so a crash never leaves a half-written file. */
async function writeAtomic(file: string, data: string) {
	const tmp = `${file}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
	await writeFile(tmp, data, 'utf8');
	await rename(tmp, file);
}

async function readJson<T>(file: string): Promise<T | undefined> {
	try {
		return JSON.parse(await readFile(file, 'utf8')) as T;
	} catch (e) {
		if (isMissing(e)) return undefined;
		throw e;
	}
}

function slug(name: string): string {
	const s = name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 40)
		.replace(/-+$/, '');
	return s || 'project';
}

function schema<T>(fn: () => T): T {
	try {
		return fn();
	} catch (e) {
		if (e instanceof SchemaError) throw bad(e.message);
		throw e;
	}
}

function stringList(v: unknown, what: string): string[] {
	if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) {
		throw bad(`${what} must be a list of strings`);
	}
	return v as string[];
}

/**
 * File-backed store. Layout: `<dir>/rules.json`, `<dir>/defaults-seen.json`,
 * `<dir>/projects/<id>/{project.json,source.csv}`.
 *
 * `defaults-seen.json` lists the default rule ids this library has already been offered. It is
 * what lets `migrateDefaults` add a newly shipped default once, without bringing back one the
 * team deleted on purpose.
 */
export function createStore(dir: string, defaults: Rule[] = defaultRules) {
	const rulesFile = path.join(dir, 'rules.json');
	const seenFile = path.join(dir, 'defaults-seen.json');
	const projectsDir = path.join(dir, 'projects');
	const projectDir = (id: string) => {
		if (!ID.test(id)) throw notFound('Project'); // also blocks path traversal
		return path.join(projectsDir, id);
	};

	// Serialize read-modify-write cycles so concurrent requests can't lose updates.
	let lock: Promise<unknown> = Promise.resolve();
	function exclusive<T>(fn: () => Promise<T>): Promise<T> {
		const run = lock.then(fn, fn);
		lock = run.catch(() => undefined);
		return run;
	}

	// ---------- rules ----------

	async function loadRules(): Promise<Rule[]> {
		const rules = await readJson<Rule[]>(rulesFile);
		if (rules) return rules;
		await mkdir(dir, { recursive: true });
		await writeAtomic(rulesFile, JSON.stringify(defaults, null, '\t'));
		await markSeen(defaults.map((d) => d.id));
		return structuredClone(defaults);
	}
	async function markSeen(ids: string[]) {
		const prev = (await readJson<string[]>(seenFile)) ?? [];
		const all = [...new Set([...prev, ...ids])];
		if (all.length !== prev.length) await writeAtomic(seenFile, JSON.stringify(all, null, '\t'));
	}
	const saveRules = (rules: Rule[]) => writeAtomic(rulesFile, JSON.stringify(rules, null, '\t'));

	const rules = {
		/** Ordered list; seeds the default rules on first use. */
		list: () => exclusive(loadRules),

		get: (id: string) =>
			exclusive(async () => {
				const r = (await loadRules()).find((r) => r.id === id);
				if (!r) throw notFound('Rule');
				return r;
			}),

		/** Appends a rule. `id` is generated if omitted. */
		create: (input: unknown) =>
			exclusive(async () => {
				const withId = { id: randomUUID(), ...(input as object) };
				const rule = schema(() => parseRule(withId));
				const all = await loadRules();
				if (all.some((r) => r.id === rule.id)) throw new StoreError(409, 'Rule id already exists');
				all.push(rule);
				await saveRules(all);
				return rule;
			}),

		/** Replaces a rule in place (keeps its position). The id in the URL wins. */
		update: (id: string, input: unknown) =>
			exclusive(async () => {
				const rule = schema(() => parseRule({ ...(input as object), id }));
				const all = await loadRules();
				const i = all.findIndex((r) => r.id === id);
				if (i < 0) throw notFound('Rule');
				all[i] = rule;
				await saveRules(all);
				return rule;
			}),

		remove: (id: string) =>
			exclusive(async () => {
				const all = await loadRules();
				const next = all.filter((r) => r.id !== id);
				if (next.length === all.length) throw notFound('Rule');
				await saveRules(next);
			}),

		/** Sets the global execution order. `ids` must be a permutation of the existing rule ids. */
		reorder: (ids: unknown) =>
			exclusive(async () => {
				const list = stringList(ids, 'ids');
				const all = await loadRules();
				const byId = new Map(all.map((r) => [r.id, r]));
				if (
					list.length !== all.length ||
					new Set(list).size !== list.length ||
					list.some((id) => !byId.has(id))
				) {
					throw bad('ids must list every existing rule exactly once');
				}
				const next = list.map((id) => byId.get(id)!);
				await saveRules(next);
				return next;
			}),

		/** Replace the whole library with the default rules. */
		resetToDefaults: () =>
			exclusive(async () => {
				const next = structuredClone(defaults);
				await mkdir(dir, { recursive: true });
				await saveRules(next);
				await markSeen(next.map((r) => r.id));
				return next;
			}),

		/**
		 * Adds default rules this library has never been offered (see `defaults-seen.json`), placed
		 * next to their neighbours in the default order. A default the team deleted stays deleted.
		 * A library with no record yet counts the defaults it already holds as seen. Returns the
		 * names of the rules added.
		 */
		migrateDefaults: () =>
			exclusive(async () => {
				if (!(await readJson<Rule[]>(rulesFile))) {
					await loadRules(); // fresh install: seeds everything
					return [];
				}
				const lib = await loadRules();
				const stored = await readJson<string[]>(seenFile);
				const have = new Set(lib.map((r) => r.id));
				const seen = new Set(stored ?? [...have]);
				const added: string[] = [];
				defaults.forEach((d, i) => {
					if (seen.has(d.id) || have.has(d.id)) return;
					const ids = lib.map((r) => r.id);
					const before = defaults
						.slice(0, i)
						.reverse()
						.find((x) => have.has(x.id));
					const after = defaults.slice(i + 1).find((x) => have.has(x.id));
					const at = before
						? ids.indexOf(before.id) + 1
						: after
							? ids.indexOf(after.id)
							: lib.length;
					lib.splice(at, 0, structuredClone(d));
					have.add(d.id);
					added.push(d.name);
				});
				if (added.length) await saveRules(lib);
				await markSeen(defaults.map((d) => d.id));
				return added;
			})
	};

	// ---------- projects ----------

	async function loadProject(id: string): Promise<Project> {
		const p = await readJson<Project>(path.join(projectDir(id), 'project.json'));
		if (!p) throw notFound('Project');
		return p;
	}
	const saveProject = (p: Project) =>
		writeAtomic(path.join(projectDir(p.id), 'project.json'), JSON.stringify(p, null, '\t'));

	function checkColumns(htmlColumns: string[], headers: string[]) {
		if (htmlColumns.length === 0) throw bad('Pick at least one HTML column');
		const missing = htmlColumns.filter((c) => !headers.includes(c));
		if (missing.length) throw bad(`Unknown column(s): ${missing.join(', ')}`);
		if (new Set(htmlColumns).size !== htmlColumns.length) throw bad('Duplicate HTML columns');
	}

	const projects = {
		/** All projects, most recently updated first. Unreadable project folders are skipped. */
		list: async (): Promise<Project[]> => {
			let ids: string[];
			try {
				ids = await readdir(projectsDir);
			} catch (e) {
				if (isMissing(e)) return [];
				throw e;
			}
			const found = await Promise.all(
				ids.filter((id) => ID.test(id)).map((id) => loadProject(id).catch(() => null))
			);
			return found
				.filter((p): p is Project => p !== null)
				.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
		},

		get: loadProject,

		create: async (input: CreateProjectInput): Promise<Project> => {
			const name = typeof input?.name === 'string' ? input.name.trim() : '';
			if (!name) throw bad('name is required');
			if (typeof input.csv !== 'string' || !input.csv.trim()) throw bad('csv is required');
			const htmlColumns = stringList(input.htmlColumns, 'htmlColumns');
			if (
				input.delimiter !== undefined &&
				(typeof input.delimiter !== 'string' || input.delimiter.length !== 1)
			) {
				throw bad('delimiter must be a single character');
			}

			let parsed;
			try {
				parsed = parseCsv(input.csv, input.delimiter);
			} catch (e) {
				throw bad(e instanceof Error ? e.message : 'Invalid CSV');
			}
			const { headers, rows, delimiter } = parsed;
			if (headers.length === 0 || headers.every((h) => !h.trim()))
				throw bad('CSV has no header row');
			if (headers.some((h) => !h.trim())) throw bad('CSV has an empty column name');
			if (new Set(headers).size !== headers.length) throw bad('CSV column names must be unique');
			checkColumns(htmlColumns, headers);

			const now = new Date().toISOString();
			const id = `${slug(name)}-${randomUUID().slice(0, 6)}`;
			const project: Project = {
				id,
				name,
				createdAt: now,
				updatedAt: now,
				csv: { delimiter, headers, rowCount: rows.length },
				htmlColumns,
				disabledRuleIds: []
			};
			await mkdir(projectDir(id), { recursive: true });
			await writeAtomic(path.join(projectDir(id), 'source.csv'), input.csv);
			await saveProject(project);
			return project;
		},

		update: (id: string, patch: UpdateProjectInput) =>
			exclusive(async () => {
				const p = await loadProject(id);
				if (patch.name !== undefined) {
					if (typeof patch.name !== 'string' || !patch.name.trim())
						throw bad('name must not be empty');
					p.name = patch.name.trim();
				}
				if (patch.htmlColumns !== undefined) {
					const cols = stringList(patch.htmlColumns, 'htmlColumns');
					checkColumns(cols, p.csv.headers);
					p.htmlColumns = cols;
				}
				if (patch.disabledRuleIds !== undefined) {
					p.disabledRuleIds = [...new Set(stringList(patch.disabledRuleIds, 'disabledRuleIds'))];
				}
				p.updatedAt = new Date().toISOString();
				await saveProject(p);
				return p;
			}),

		remove: async (id: string) => {
			await loadProject(id); // 404 if missing
			await rm(projectDir(id), { recursive: true, force: true });
		},

		/** The original CSV text, exactly as imported. */
		readSource: async (id: string): Promise<string> => {
			try {
				return await readFile(path.join(projectDir(id), 'source.csv'), 'utf8');
			} catch (e) {
				if (isMissing(e)) throw notFound('Project');
				throw e;
			}
		}
	};

	return { rules, projects };
}

export type Store = ReturnType<typeof createStore>;
