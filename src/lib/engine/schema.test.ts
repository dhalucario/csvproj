import { describe, expect, it } from 'vitest';
import { defaultRules } from './defaultRules';
import { parseRule, SchemaError } from './schema';

const ok = { id: 'a', name: 'n', selector: '//p', action: { type: 'remove' } };

describe('parseRule', () => {
	it('accepts every default rule unchanged', () => {
		for (const r of defaultRules) expect(parseRule(r), r.id).toEqual(r);
	});

	it('drops unknown properties', () => {
		const r = parseRule({ ...ok, evil: 1, action: { type: 'remove', x: 1 } });
		expect(r).toEqual(ok);
	});

	it.each([
		['not an object', 'x'],
		['missing id', { ...ok, id: undefined }],
		['empty name', { ...ok, name: '  ' }],
		['bad selectorType', { ...ok, selectorType: 'sql' }],
		['missing selector', { ...ok, selector: undefined }],
		['unknown action', { ...ok, action: { type: 'explode' } }],
		['rename without target', { ...ok, action: { type: 'rename' } }],
		['bad mode', { ...ok, action: { type: 'stripAttributes', mode: 'some' } }],
		['names not strings', { ...ok, action: { type: 'removeClasses', mode: 'list', names: [1] } }],
		['conditions not a list', { ...ok, conditions: {} }],
		['unknown condition', { ...ok, conditions: [{ type: 'nope' }] }],
		['attr condition without name', { ...ok, conditions: [{ type: 'attr' }] }],
		[
			'non-boolean flag',
			{ ...ok, action: { type: 'replaceText', find: 'a', replace: 'b', regex: 'yes' } }
		]
	])('rejects: %s', (_label, input) => {
		expect(() => parseRule(input)).toThrow(SchemaError);
	});

	it('error messages point at the bad field', () => {
		expect(() => parseRule({ ...ok, conditions: [{ type: 'attr' }] })).toThrow(
			/rule\.conditions\[0\]\.name/
		);
	});
});
