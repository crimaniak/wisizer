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
const { encode, assertClose } = require('../helpers/golden.js');

// Keep an existing entry when the new result still matches it within the
// test tolerance, so floating-point noise from refactoring does not replace
// the original reference values.
function keepUnchanged(file, data) {
	const target = path.join(__dirname, file);
	if (!fs.existsSync(target)) return data;
	const old = JSON.parse(fs.readFileSync(target, 'utf8'));
	return Object.fromEntries(Object.entries(data).map(([name, value]) => {
		try {
			if (name in old) { assertClose(value, old[name], name); return [name, old[name]]; }
		} catch { /* changed: take the new value */ }
		return [name, value];
	}));
}

function write(file, data) {
	data = keepUnchanged(file, data);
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
