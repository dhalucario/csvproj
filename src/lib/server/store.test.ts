import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { defaultRules } from '#lib/engine/defaultRules';
import type { Rule } from '#lib/engine/types';
import { createStore, StoreError, type Store } from './store';

let dir: string;
let store: Store;

beforeEach(async () => {
	dir = await mkdtemp(path.join(tmpdir(), 'csvproj-test-'));
	store = createStore(dir);
});
afterEach(() => rm(dir, { recursive: true, force: true }));

const status = async (p: Promise<unknown>) => {
	try {
		await p;
	} catch (e) {
		if (e instanceof StoreError) return e.status;
		throw e;
	}
	return 200;
};

const rule = (over = {}) => ({
	name: 'r',
	selector: '//b',
	action: { type: 'remove' },
	...over
});

describe('rules', () => {
	it('seeds the default rules on first use and persists them', async () => {
		expect(await store.rules.list()).toEqual(defaultRules);
		expect(JSON.parse(await readFile(path.join(dir, 'rules.json'), 'utf8'))).toEqual(defaultRules);
	});

	it('does not overwrite an existing rules.json', async () => {
		await writeFile(path.join(dir, 'rules.json'), '[]');
		expect(await store.rules.list()).toEqual([]);
	});

	it('create appends (generating an id), get returns it, ids are unique', async () => {
		await writeFile(path.join(dir, 'rules.json'), '[]');
		const a = await store.rules.create(rule());
		expect(a.id).toBeTruthy();
		expect(await store.rules.get(a.id)).toEqual(a);
		const b = await store.rules.create(rule({ id: 'mine' }));
		expect((await store.rules.list()).map((r) => r.id)).toEqual([a.id, 'mine']);
		expect(b.id).toBe('mine');
		expect(await status(store.rules.create(rule({ id: 'mine' })))).toBe(409);
	});

	it('create rejects invalid rules with 400', async () => {
		expect(await status(store.rules.create({ name: 'x' }))).toBe(400);
		expect(await status(store.rules.create(rule({ action: { type: 'nope' } })))).toBe(400);
	});

	it('update replaces in place; URL id wins', async () => {
		await writeFile(path.join(dir, 'rules.json'), '[]');
		const a = await store.rules.create(rule({ id: 'a' }));
		await store.rules.create(rule({ id: 'b' }));
		const u = await store.rules.update(a.id, rule({ id: 'ignored', name: 'renamed' }));
		expect(u).toMatchObject({ id: 'a', name: 'renamed' });
		expect((await store.rules.list()).map((r) => r.id)).toEqual(['a', 'b']);
		expect(await status(store.rules.update('zzz', rule()))).toBe(404);
	});

	it('remove', async () => {
		await writeFile(path.join(dir, 'rules.json'), '[]');
		await store.rules.create(rule({ id: 'a' }));
		await store.rules.remove('a');
		expect(await store.rules.list()).toEqual([]);
		expect(await status(store.rules.remove('a'))).toBe(404);
	});

	it('reorder requires a full permutation', async () => {
		await writeFile(path.join(dir, 'rules.json'), '[]');
		for (const id of ['a', 'b', 'c']) await store.rules.create(rule({ id }));
		const next = await store.rules.reorder(['c', 'a', 'b']);
		expect(next.map((r) => r.id)).toEqual(['c', 'a', 'b']);
		expect((await store.rules.list()).map((r) => r.id)).toEqual(['c', 'a', 'b']);
		expect(await status(store.rules.reorder(['a', 'b']))).toBe(400);
		expect(await status(store.rules.reorder(['a', 'a', 'b']))).toBe(400);
		expect(await status(store.rules.reorder(['a', 'b', 'x']))).toBe(400);
		expect(await status(store.rules.reorder('abc'))).toBe(400);
	});

	it('concurrent creates do not lose updates', async () => {
		await writeFile(path.join(dir, 'rules.json'), '[]');
		await Promise.all(
			Array.from({ length: 20 }, (_, i) => store.rules.create(rule({ id: `r${i}` })))
		);
		expect(await store.rules.list()).toHaveLength(20);
	});

	it('resetToDefaults', async () => {
		await writeFile(path.join(dir, 'rules.json'), '[]');
		expect(await store.rules.resetToDefaults()).toEqual(defaultRules);
		expect(await store.rules.list()).toEqual(defaultRules);
	});
});

describe('projects', () => {
	const csv = 'id,title,body\r\n1,A,"<p>x,y</p>"\r\n2,B,<b>z</b>\r\n';
	const input = { name: 'My Import!', csv, htmlColumns: ['body'] };

	it('create stores source verbatim and project metadata', async () => {
		const p = await store.projects.create(input);
		expect(p).toMatchObject({
			name: 'My Import!',
			htmlColumns: ['body'],
			disabledRuleIds: [],
			csv: { delimiter: ',', headers: ['id', 'title', 'body'], rowCount: 2 }
		});
		expect(p.id).toMatch(/^my-import-[0-9a-f]{6}$/);
		expect(await store.projects.readSource(p.id)).toBe(csv);
		expect(await store.projects.get(p.id)).toEqual(p);
		expect((await readdir(path.join(dir, 'projects', p.id))).sort()).toEqual([
			'project.json',
			'source.csv'
		]);
	});

	it('create validates input', async () => {
		expect(await status(store.projects.create({ ...input, name: ' ' }))).toBe(400);
		expect(await status(store.projects.create({ ...input, csv: '' }))).toBe(400);
		expect(await status(store.projects.create({ ...input, htmlColumns: [] }))).toBe(400);
		expect(await status(store.projects.create({ ...input, htmlColumns: ['nope'] }))).toBe(400);
		expect(await status(store.projects.create({ ...input, htmlColumns: ['body', 'body'] }))).toBe(
			400
		);
		expect(
			await status(store.projects.create({ ...input, csv: 'a,a\n1,2', htmlColumns: ['a'] }))
		).toBe(400);
		expect(
			await status(store.projects.create({ ...input, csv: 'a,,c\n1,2,3', htmlColumns: ['a'] }))
		).toBe(400);
		expect(await status(store.projects.create({ ...input, delimiter: ';;' }))).toBe(400);
		expect(await store.projects.list()).toEqual([]); // nothing half-written
	});

	it('list sorts by most recently updated', async () => {
		const a = await store.projects.create(input);
		await new Promise((r) => setTimeout(r, 5)); // timestamps have ms resolution
		const b = await store.projects.create({ ...input, name: 'Second' });
		expect((await store.projects.list()).map((p) => p.id)).toEqual([b.id, a.id]);
		await new Promise((r) => setTimeout(r, 5));
		await store.projects.update(a.id, { name: 'Touched' });
		expect((await store.projects.list()).map((p) => p.id)).toEqual([a.id, b.id]);
	});

	it('update: name, columns, disabled rules (deduped); validates', async () => {
		const p = await store.projects.create(input);
		const u = await store.projects.update(p.id, {
			name: ' Renamed ',
			htmlColumns: ['title', 'body'],
			disabledRuleIds: ['x', 'x', 'y']
		});
		expect(u).toMatchObject({
			name: 'Renamed',
			htmlColumns: ['title', 'body'],
			disabledRuleIds: ['x', 'y']
		});
		expect(await store.projects.get(p.id)).toEqual(u);
		expect(await status(store.projects.update(p.id, { htmlColumns: ['zzz'] }))).toBe(400);
		expect(await status(store.projects.update(p.id, { name: '' }))).toBe(400);
		expect(await status(store.projects.update(p.id, { disabledRuleIds: [1] as never }))).toBe(400);
		expect(await store.projects.get(p.id)).toEqual(u); // failed updates change nothing
	});

	it('remove deletes the folder', async () => {
		const p = await store.projects.create(input);
		await store.projects.remove(p.id);
		expect(await store.projects.list()).toEqual([]);
		expect(await status(store.projects.get(p.id))).toBe(404);
		expect(await status(store.projects.remove(p.id))).toBe(404);
	});

	it('rejects path-traversal ids', async () => {
		for (const id of ['..', '../x', 'a/b', '.', '', 'A', 'a\\b']) {
			expect(await status(store.projects.get(id)), id).toBe(404);
			expect(await status(store.projects.readSource(id)), id).toBe(404);
			expect(await status(store.projects.remove(id)), id).toBe(404);
		}
	});

	it('list ignores broken project folders', async () => {
		const p = await store.projects.create(input);
		await writeFile(path.join(dir, 'projects', p.id, 'project.json'), '{not json');
		expect(await store.projects.list()).toEqual([]);
	});
});

describe('migrateDefaults', () => {
	const mk = (id: string): Rule => ({
		id,
		name: id,
		selector: '//b',
		action: { type: 'remove' }
	});
	const v1 = ['a', 'b', 'c'].map(mk);
	const v2 = ['a', 'b', 'new1', 'c', 'new2'].map(mk);
	const ids = async (s: Store) => (await s.rules.list()).map((r) => r.id);

	it('does nothing on a fresh install, which is seeded in full', async () => {
		const s = createStore(dir, v2);
		expect(await s.rules.migrateDefaults()).toEqual([]);
		expect(await ids(s)).toEqual(['a', 'b', 'new1', 'c', 'new2']);
	});

	it('adds new defaults next to their neighbours and keeps custom rules where they are', async () => {
		const old = createStore(dir, v1);
		await old.rules.list();
		await old.rules.create(rule({ id: 'mine' }));
		const s = createStore(dir, v2);
		expect(await s.rules.migrateDefaults()).toEqual(['new1', 'new2']);
		expect(await ids(s)).toEqual(['a', 'b', 'new1', 'c', 'new2', 'mine']);
	});

	it('adds them only once, so a rule deleted afterwards stays deleted', async () => {
		const old = createStore(dir, v1);
		await old.rules.list();
		const s = createStore(dir, v2);
		await s.rules.migrateDefaults();
		await s.rules.remove('new1');
		expect(await s.rules.migrateDefaults()).toEqual([]);
		expect(await ids(s)).toEqual(['a', 'b', 'c', 'new2']);
	});

	it('does not bring back a default that was deleted before the new one shipped', async () => {
		const old = createStore(dir, v1);
		await old.rules.list();
		await old.rules.remove('b');
		const s = createStore(dir, v2);
		expect(await s.rules.migrateDefaults()).toEqual(['new1', 'new2']);
		expect(await ids(s)).toEqual(['a', 'new1', 'c', 'new2']);
	});

	it('treats a library with no record as having seen the defaults it holds', async () => {
		await writeFile(path.join(dir, 'rules.json'), JSON.stringify(v1));
		const s = createStore(dir, v2);
		expect(await s.rules.migrateDefaults()).toEqual(['new1', 'new2']);
		expect(await s.rules.migrateDefaults()).toEqual([]);
	});

	it('reset to defaults records everything as seen', async () => {
		const s = createStore(dir, v2);
		await s.rules.resetToDefaults();
		await s.rules.remove('new2');
		expect(await s.rules.migrateDefaults()).toEqual([]);
	});
});
