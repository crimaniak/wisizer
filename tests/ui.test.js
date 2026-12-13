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
	page.change('convert', INCHES);
	page.change('key', KEY_D);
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
		page.change('OuterDiam', '0.625');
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
		mm.change('key', KEY_D);
		// use the inch tube in metric mode; a tube change sizes everything from the bore
		mm.change('OuterDiam', String(Number(inch.form.OuterDiam.value) * MM_PER_INCH));
		mm.change('wall', String(Number(inch.form.wall.value) * MM_PER_INCH));
		inch.change('wall', inch.form.wall.value);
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
		page.change('key', KEY_D);
		setup(page);
		return page;
	}
	// numeric SVG attributes (coordinates, sizes) of the diagram
	const numbersOf = (svg) => svg.flatMap(([, attrs]) =>
		Object.entries(attrs).filter(([k]) => !/fill|stroke$|font|baseline|role|aria/.test(k)).flatMap(([, v]) => v.split(' ')));
	const holeEllipses = (svg) => svg.filter(([tag, attrs]) => tag === 'ellipse' && attrs.fill === '#990000');

	test('draws exactly one ellipse per hole, all with finite coordinates', () => {
		const svg = drawnPage().diagram();
		assert.strictEqual(holeEllipses(svg).length, 7);
		assert.ok(numbersOf(svg).every((v) => Number.isFinite(Number(v))), 'non-finite drawing coordinate');
	});

	test('a closed hole is drawn with zero size and no label', () => {
		const svg = drawnPage((p) => p.change('diam3', '0')).diagram();
		assert.ok(numbersOf(svg).every((v) => Number.isFinite(Number(v))), 'non-finite drawing coordinate');
		const labels = svg.filter(([tag]) => tag === 'text').map(([, , text]) => text);
		assert.deepStrictEqual(labels, ['T1', 'Th', 'T3', 'B1', 'B2', 'B3']);
	});

	test('redrawing replaces the diagram instead of adding to it', () => {
		const page = drawnPage((p) => { p.change('diam3', '6'); p.change('tempC', '20'); p.resize(); });
		assert.strictEqual(page.elements.diagram.children.length, 1);
		assert.strictEqual(page.elements.diagram.children[0].tagName, 'SVG');
	});

	test('the SVG is sized to the scene and scales with its viewBox', () => {
		const [[tag, attrs]] = drawnPage().diagram();
		assert.strictEqual(tag, 'svg');
		const [, , w, h] = attrs.viewBox.split(' ');
		assert.strictEqual(attrs.width, w);
		assert.strictEqual(attrs.height, h);
	});
});

describe('a hole too large for its note', () => {
	function dPage(thumb) {
		const page = createPage();
		page.load();
		page.change('key', KEY_D);
		page.change('diam2', thumb);
		return page;
	}

	test('shows "too large" with a hint instead of NaN', () => {
		const f = dPage('6').form;
		assert.strictEqual(f.result2.value, 'too large');
		assert.match(f.result2.title, /too large .* make it smaller/);
		for (const name of ['spacing2', 'cutoff1', 'cutoff2']) assert.strictEqual(f[name].value, '—', name);
		const values = Object.values(page_fields(f));
		assert.ok(!values.some((v) => /NaN/.test(v)), 'no NaN on the page');
	});

	test('the hint goes away once the hole fits', () => {
		const page = dPage('6');
		page.change('diam2', '4');
		assert.match(page.form.result2.value, /^\d+(\.\d)?$/);
		assert.strictEqual(page.form.result2.title, '');
	});

	function page_fields(f) {
		return Object.fromEntries(['result', 'spacing', 'cutoff'].flatMap((p) =>
			[1, 2, 3, 4, 5, 6, 7].map((i) => [p + i, f[p + i].value])));
	}
});

describe('page lifecycle', () => {
	test('loads exactly our scripts, in index.html order', () => {
		const { SCRIPTS } = require('./helpers/ui-harness.js');
		assert.deepStrictEqual(SCRIPTS, ['assets/music.js', 'assets/units.js', 'assets/acoustics.js', 'assets/presets.js', 'assets/tube-data.js', 'assets/form-adapter.js', 'assets/renderer.js', 'assets/app.js']);
	});

	test('resize and slide before the page has loaded do nothing', () => {
		const page = createPage();
		page.resize();
		page.change('slideCents', '30');
		assert.strictEqual(page.diagram().length, 0);
		assert.strictEqual(page.form.slideLength.value, '');
	});
});

describe('event wiring', () => {
	const fs = require('node:fs');
	const path = require('node:path');

	function loadedPage() {
		const page = createPage();
		page.load();
		page.change('key', KEY_D);
		return page;
	}

	test('index.html has no inline event handlers or inline scripts calling page code', () => {
		const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'index.html'), 'utf8');
		const form = html.match(/<form name="fluteForm"[\s\S]*?<\/form>/)[0];
		assert.deepStrictEqual(form.match(/\son\w+="/g), null);
		assert.ok(!/DrawWhistle|Calculate\(|KeyChange|HoleInit/.test(html));
	});

	test('one resize listener, however often the page recalculates', () => {
		const page = loadedPage();
		page.change('diam3', '6');
		page.change('tempC', '20');
		assert.strictEqual(page.listenerCount(page.window, 'resize'), 1);
	});

	test('the Draw button recalculates from the current fields', () => {
		const page = loadedPage();
		const before = page.form.result1.value;
		page.form.freq1.value = '1100';          // edited without a change event
		page.dispatch(page.elements.drawButton, 'click');
		assert.notStrictEqual(page.form.result1.value, before);
	});

	test('a temperature in °F is converted to °C', () => {
		const page = loadedPage();
		page.change('tempF', '68');
		assert.strictEqual(page.form.tempC.value, '20');
		assert.strictEqual(page.form.tempF.value, '68');
	});

	test('a non-standard calibration is shown as a separate note in the header', () => {
		const page = loadedPage();
		page.change('calib', '442');
		const header = page.elements.keyheader;
		assert.strictEqual(header.children[1].className, 'calibration-note');
		assert.strictEqual(header.children[1].textContent, ' A=442');
		page.change('calib', '440');
		assert.strictEqual(header.textContent, 'D');
	});

	test('header names the instrument range from the end note', () => {
		const page = createPage();
		page.load();
		page.change('key', 18);                  // Low D
		assert.strictEqual(page.elements.keyheader.textContent, 'Low D');
		page.change('key', 30);                  // Bass D
		assert.strictEqual(page.elements.canvasheader.textContent, 'Diagram: Bass D');
	});
});
