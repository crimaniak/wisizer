const { test, describe } = require('node:test');
const assert = require('node:assert');
const { FormSession } = require('../src/assets/session.js');
const { FakeStorage } = require('./helpers/ui-harness.js');

describe('FormSession', () => {
	const caps = new Map([[1, { sized: 3.9, capped: 3.8 }]]);

	test('saves values and caps, and loads them back', () => {
		const session = new FormSession(new FakeStorage());
		session.save({ key: 6, calib: '440' }, caps);
		assert.deepStrictEqual(session.load(), { values: { key: 6, calib: '440' }, caps });
	});

	test('nothing saved, or saved by another version, loads as null', () => {
		const storage = new FakeStorage();
		assert.strictEqual(new FormSession(storage).load(), null);
		storage.setItem(FormSession.KEY, JSON.stringify({ version: FormSession.VERSION + 1, values: {}, caps: [] }));
		assert.strictEqual(new FormSession(storage).load(), null);
	});

	test('unreadable data loads as null; missing caps load as none', () => {
		const storage = new FakeStorage();
		for (const text of ['{', '[]', '7', JSON.stringify({ version: FormSession.VERSION, values: null })]) {
			storage.setItem(FormSession.KEY, text);
			assert.strictEqual(new FormSession(storage).load(), null, text);
		}
		storage.setItem(FormSession.KEY, JSON.stringify({ version: FormSession.VERSION, values: { key: 1 } }));
		assert.deepStrictEqual(new FormSession(storage).load().caps, new Map());
	});

	test('no storage: saving does nothing, loading gives null', () => {
		const session = new FormSession(null);
		session.save({ key: 1 }, caps);
		assert.strictEqual(session.load(), null);
	});

	test('a storage that refuses (full, or not allowed) does not break the page', () => {
		const refusing = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('quota'); } };
		const session = new FormSession(refusing);
		assert.doesNotThrow(() => session.save({ key: 1 }, caps));
		assert.strictEqual(session.load(), null);
	});

	test('storageOf: the window\'s sessionStorage, or null when missing or not allowed', () => {
		const storage = new FakeStorage();
		assert.strictEqual(FormSession.storageOf({ sessionStorage: storage }), storage);
		assert.strictEqual(FormSession.storageOf({}), null);
		const forbidden = { get sessionStorage() { throw new Error('SecurityError'); } };
		assert.strictEqual(FormSession.storageOf(forbidden), null);
	});
});
