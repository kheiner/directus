import { PERMISSION_ACTIONS } from '@directus/constants';
import { SchemaBuilder } from '@directus/schema-builder';
import type { CollectionAccess, CollectionPermissions } from '@directus/types';
import { expect, test, vi } from 'vitest';
import { getSpecFingerprint } from './get-spec-fingerprint.js';

const none = { access: 'none' } as const;
const full = { access: 'full' } as const;
const partial = { access: 'partial' } as const;

const noAccess = Object.fromEntries(PERMISSION_ACTIONS.map((action) => [action, none])) as CollectionPermissions;

const access = (collection: string, granted: Partial<CollectionPermissions>): CollectionAccess => ({
	[collection]: { ...noAccess, ...granted },
});

test('is the same regardless of field and relation order', () => {
	const ordered = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
			c.field('author').m2o('authors');
			c.field('editor').m2o('authors');
		})
		.build();

	const reversed = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('editor').m2o('authors');
			c.field('author').m2o('authors');
			c.field('id').integer().primary();
		})
		.build();

	expect(getSpecFingerprint(reversed, undefined, {})).toEqual(getSpecFingerprint(ordered, undefined, {}));
});

test('is the same regardless of collection order', () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.collection('authors', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	const articlesFirst = { ...access('articles', { read: full }), ...access('authors', { read: full }) };
	const authorsFirst = { ...access('authors', { read: full }), ...access('articles', { read: full }) };

	expect(getSpecFingerprint(schema, authorsFirst, {})).toEqual(getSpecFingerprint(schema, articlesFirst, {}));
});

test('treats partial and full access the same', () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	expect(getSpecFingerprint(schema, access('articles', { read: partial }), {})).toEqual(
		getSpecFingerprint(schema, access('articles', { read: full }), {}),
	);
});

test('ignores none access and collections outside the schema', () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	const noneAndOutsideSchema = { ...access('articles', {}), ...access('secrets', { create: full }) };

	expect(getSpecFingerprint(schema, noneAndOutsideSchema, {})).toEqual(getSpecFingerprint(schema, {}, {}));
});

test('changes when the user gains an action', () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	expect(getSpecFingerprint(schema, access('articles', { read: full, create: full }), {})).not.toEqual(
		getSpecFingerprint(schema, access('articles', { read: full }), {}),
	);
});

test('treats admin (undefined access) the same as empty access', () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	expect(getSpecFingerprint(schema, undefined, {})).toEqual(getSpecFingerprint(schema, {}, {}));
});

test('changes when only the public role gains an action', () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	expect(getSpecFingerprint(schema, undefined, access('articles', { read: full }))).not.toEqual(
		getSpecFingerprint(schema, undefined, {}),
	);
});

test('distinguishes the same action held by the user from the public role', () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	const read = access('articles', { read: full });

	expect(getSpecFingerprint(schema, read, {})).not.toEqual(getSpecFingerprint(schema, {}, read));
});

test('changes when the Directus version changes', async () => {
	const schema = new SchemaBuilder()
		.collection('articles', (c) => {
			c.field('id').integer().primary();
		})
		.build();

	const current = getSpecFingerprint(schema, undefined, {});

	vi.resetModules();
	vi.doMock('directus/version', () => ({ version: '0.0.0-next' }));

	const { getSpecFingerprint: getForNextVersion } = await import('./get-spec-fingerprint.js');

	vi.doUnmock('directus/version');

	expect(getForNextVersion(schema, undefined, {})).not.toEqual(current);
});
