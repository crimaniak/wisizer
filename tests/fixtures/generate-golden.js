// generate-golden.js - regenerates the golden fixtures from the CURRENT code.
//
//   npm run golden:update
//
// Only run this when a behaviour change is intended, and review the fixture
// diff: during refactoring the golden tests must pass unchanged.

const fs = require('node:fs');
const path = require('node:path');
const calc = require('../helpers/calc-scenarios.js');
const ui = require('../helpers/ui-scenarios.js');
const { createPage } = require('../helpers/ui-harness.js');
const { encode } = require('../helpers/golden.js');

function write(file, data) {
	// one line per array of plain values keeps the fixture small and diffable
	const json = JSON.stringify(data, null, '\t')
		.replace(/\[[^[\]{}]*\]/g, (arr) => arr.replace(/\s*\n\s*/g, ' ').replace(/\[ /, '[').replace(/ \]/, ']'));
	fs.writeFileSync(path.join(__dirname, file), json + '\n');
	console.log(`wrote ${file}: ${Object.keys(data).length} scenarios`);
}

write('calc-golden.json', Object.fromEntries(
	calc.scenarios.map(({ name, input }) => [name, encode(calc.calculate(input))])));

write('ui-golden.json', Object.fromEntries(
	ui.scenarios.map(({ name, run, pageOptions }) => {
		const page = createPage(pageOptions);
		run(page);
		return [name, page.snapshot()];
	})));
