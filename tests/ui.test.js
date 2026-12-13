// Behaviour tests for the page script, run against the fake-DOM harness.

const { test, describe } = require('node:test');
const assert = require('node:assert');
const { createPage } = require('./helpers/ui-harness.js');

const INCHES = 1;
const KEY_D = 6;
const MM_PER_INCH = 25.4;

function inchPageInKeyD() {
	const page = createPage();
	page.load();
	page.select('convert', INCHES);
	page.select('key', KEY_D);
	page.call('KeyChange');
	return page;
}

describe('inch mode', () => {
	test('key change sets the embouchure wall to twice the tube wall, in inches', () => {
		const { form } = inchPageInKeyD();
		assert.strictEqual(Number(form.embWall.value), Math.round(2000 * Number(form.wall.value)) / 1000);
		assert.ok(parseFloat(form.resultLength.value) > 0, `length ${form.resultLength.value}`);
	});

	test('tube change (HoleInit) sizes holes from the bore in inches', () => {
		const page = inchPageInKeyD();
		page.set('OuterDiam', '0.625');
		page.call('HoleInit');
		const { form } = page;
		const boreInches = 0.625 - 2 * Number(form.wall.value);
		// DEFAULT_HOLE_DIAMETERS[1] = 0.39 of the bore, rounded to 0.001"
		assert.strictEqual(Number(form.diam1.value), Math.round(1000 * boreInches * 0.39) / 1000);
		for (let i = 1; i <= 7; i++)
			assert.ok(Number(form['diam' + i].value) > 0 && Number(form['diam' + i].value) < boreInches, `diam${i}`);
	});

	test('designs the same instrument as metric mode for the same tube', () => {
		const inch = inchPageInKeyD();
		const mm = createPage();
		mm.load();
		mm.select('key', KEY_D);
		mm.call('KeyChange');
		// use the inch tube in metric mode, then let HoleInit size everything
		mm.set('OuterDiam', String(Number(inch.form.OuterDiam.value) * MM_PER_INCH));
		mm.set('wall', String(Number(inch.form.wall.value) * MM_PER_INCH));
		mm.call('HoleInit');
		inch.call('HoleInit');
		const lengthMm = parseFloat(mm.form.resultLength.value);
		const lengthInches = parseFloat(inch.form.resultLength.value);
		// metric rounds holes to 0.5 mm, imperial to 0.001": allow 1 mm
		assert.ok(Math.abs(lengthInches * MM_PER_INCH - lengthMm) < 1, `${lengthInches}" vs ${lengthMm} mm`);
	});
});

describe('diagram', () => {
	function drawnPage(setup = () => {}) {
		const page = createPage();
		page.load();
		page.select('key', KEY_D);
		page.call('KeyChange');
		setup(page);
		return page;
	}
	const numbersOf = (log) => log.flat().filter((v) => typeof v === 'number');
	const holeEllipses = (log) => {
		// hole ellipses are filled in "#990000"; the thumb hole is redrawn in "#FF9494"
		const start = log.findIndex((c) => c[0] === 'setColor' && c[1] === '#990000');
		const end = log.findIndex((c, i) => i > start && c[0] === 'setColor');
		return log.slice(start + 1, end).filter((c) => c[0] === 'fillEllipse');
	};

	test('draws exactly one ellipse per hole, all with finite coordinates', () => {
		const { drawLog } = drawnPage();
		assert.strictEqual(holeEllipses(drawLog).length, 7);
		assert.ok(numbersOf(drawLog).every(Number.isFinite), 'non-finite drawing coordinate');
	});

	test('a closed hole is drawn with zero size and no label', () => {
		const { drawLog } = drawnPage((p) => { p.set('diam3', '0'); p.call('Calculate'); });
		assert.ok(numbersOf(drawLog).every(Number.isFinite), 'non-finite drawing coordinate');
		const labels = drawLog.filter((c) => c[0] === 'drawString').map((c) => c[1]);
		assert.deepStrictEqual(labels, ['T1', 'Th', 'T3', 'B1', 'B2', 'B3']);
	});
});

describe('page lifecycle', () => {
	test('loads exactly our scripts, in index.html order', () => {
		const { SCRIPTS } = require('./helpers/ui-harness.js');
		assert.deepStrictEqual(SCRIPTS, ['assets/music.js', 'assets/units.js', 'assets/acoustics.js', 'assets/presets.js', 'assets/whistle-designer-13.js']);
	});

	test('resize and slide before the first calculation do nothing', () => {
		const page = createPage();
		page.fire('resize');
		page.call('Slide');
		assert.strictEqual(page.drawLog.length, 0);
		assert.strictEqual(page.form.slideLength.value, '');
	});
});
