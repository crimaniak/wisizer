// Golden (characterization) tests: the calculation results and everything the
// page shows must stay the same while the code is refactored.
// Fixtures are regenerated with `npm run golden:update` (see the script).

const { test, describe } = require('node:test');
const assert = require('node:assert');
const calc = require('./helpers/calc-scenarios.js');
const ui = require('./helpers/ui-scenarios.js');
const { createPage } = require('./helpers/ui-harness.js');
const { encode, assertClose } = require('./helpers/golden.js');
const calcGolden = require('./fixtures/calc-golden.json');
const uiGolden = require('./fixtures/ui-golden.json');

describe('golden: calculation', () => {
	test('every scenario has a fixture', () => {
		assert.deepStrictEqual(calc.scenarios.map((s) => s.name), Object.keys(calcGolden));
	});

	for (const { name, input } of calc.scenarios)
		test(name, () => assertClose(encode(calc.calculate(input)), calcGolden[name], name));
});

describe('golden: page', () => {
	test('every scenario has a fixture', () => {
		assert.deepStrictEqual(ui.scenarios.map((s) => s.name), Object.keys(uiGolden));
	});

	for (const { name, run, pageOptions } of ui.scenarios)
		test(name, () => {
			const page = createPage(pageOptions);
			run(page);
			const actual = page.snapshot();
			const expected = uiGolden[name];
			// form fields and headers are rounded text: must match exactly
			assert.deepStrictEqual(actual.fields, expected.fields);
			assert.strictEqual(actual.keyheader, expected.keyheader);
			assert.strictEqual(actual.canvasheader, expected.canvasheader);
			assertClose(actual.draw, expected.draw, 'draw');
		});
});
