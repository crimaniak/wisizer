// golden.js - JSON-safe encoding of numeric results and tolerant comparison.

const assert = require('node:assert');

// JSON has no NaN/Infinity: store non-finite numbers as strings.
function encode(value) {
	if (Array.isArray(value)) return value.map(encode);
	if (value && typeof value === 'object')
		return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)]));
	if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
	return value;
}

// Refactoring may reorder floating-point operations, so numbers are compared
// with a tight relative tolerance; everything else must match exactly.
const REL_TOLERANCE = 1e-9;

function assertClose(actual, expected, where = 'value') {
	if (Array.isArray(expected)) {
		assert.strictEqual(actual.length, expected.length, `${where}: length`);
		expected.forEach((e, i) => assertClose(actual[i], e, `${where}[${i}]`));
	} else if (expected && typeof expected === 'object') {
		assert.deepStrictEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), `${where}: keys`);
		for (const k of Object.keys(expected)) assertClose(actual[k], expected[k], `${where}.${k}`);
	} else if (typeof expected === 'number') {
		const ok = Math.abs(actual - expected) <= REL_TOLERANCE * Math.max(1, Math.abs(expected));
		assert.ok(ok, `${where}: expected ${expected}, got ${actual}`);
	} else {
		assert.strictEqual(actual, expected, where);
	}
}

module.exports = { encode, assertClose };
