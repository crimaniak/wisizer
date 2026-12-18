// Behaviour tests for the page script, run against the fake-DOM harness.

const { test, describe } = require('node:test');
const assert = require('node:assert');
const { createPage } = require('./helpers/ui-harness.js');
const { Presets } = require('../src/assets/presets.js');
const { Tube } = require('../src/assets/acoustics.js');
const { METRIC } = require('../src/assets/units.js').UnitSystem;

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

	test('a design that cannot be drawn clears the old diagram', () => {
		const page = drawnPage((p) => p.change('freqEnd', '0'));
		assert.strictEqual(page.elements.diagram.children.length, 0);
	});

	test('a lower hole too large still redraws: the unplaced holes are left out', () => {
		const page = createPage();
		page.load();
		page.change('intonation', 0);
		page.change('key', 1);
		page.form.tubePreset.value = '1 in PVC Schedule 40';
		page.dispatch(page.form.tubePreset, 'change');
		const before = page.diagram();
		page.change('diam4', '11.5');
		assert.strictEqual(page.form.result4.value, 'too large');
		const after = page.diagram();
		assert.notDeepStrictEqual(after, before, 'the diagram follows the change');
		const labels = after.filter(([tag]) => tag === 'text').map(([, , text]) => text);
		assert.deepStrictEqual(labels, ['B1', 'B2', 'B3']);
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
		for (const name of ['spacing2', 'cutoff2']) assert.strictEqual(f[name].value, '—', name);
		// the top hole is placed against hole 3 (the thumb hole is closed for its note): it has a cutoff
		assert.match(f.cutoff1.value, /^\d+(\.\d)?$/);
		const values = Object.values(page_fields(f));
		assert.ok(!values.some((v) => /NaN/.test(v)), 'no NaN on the page');
	});

	test('holes above a too large hole show a dash, not "too large"', () => {
		const page = createPage();
		page.load();
		page.change('intonation', 0);
		page.change('key', 1);
		page.form.tubePreset.value = '1 in PVC Schedule 40';
		page.dispatch(page.form.tubePreset, 'change');
		page.change('diam4', '11.5');   // the size the tube rule gives, before capping
		const results = [1, 2, 3, 4, 5, 6, 7].map((i) => page.form['result' + i].value);
		assert.deepStrictEqual(results.slice(0, 4), ['—', '—', '—', 'too large']);
		assert.ok(results.slice(4).every((v) => /^\d/.test(v)), results.join(' '));
		assert.strictEqual(page.form.result1.title, '');
		assert.match(page.form.result4.title, /too large/);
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

describe('sizing caps holes so they fit', () => {
	const HB_TRAD = 1;
	function sized(setup) {
		const page = createPage();
		page.load();
		setup(page);
		return page;
	}

	test('key sizing: the largest 0.1 mm size that fits (key 1, HB-trad)', () => {
		const page = sized((p) => { p.change('intonation', HB_TRAD); p.change('key', 1); });
		assert.strictEqual(Number(page.form.diam2.value), 3.8);   // the rule's 3.9 mm does not fit
		assert.match(page.form.result2.value, /^\d+(\.\d)?$/);
	});

	test('tube sizing: rounded down to a drill size', () => {
		const page = sized((p) => {
			p.change('key', KEY_D);
			p.form.tubePreset.value = '20 mm pressure pipe';
			p.dispatch(p.form.tubePreset, 'change');
		});
		const thumb = Number(page.form.diam2.value);
		assert.strictEqual(thumb * 2, Math.round(thumb * 2), `${thumb} is not a 0.5 mm drill size`);
		assert.match(page.form.result2.value, /^\d+(\.\d)?$/);
	});

	test('inches: the largest 0.001" size that fits (key 2, HB-trad)', () => {
		const page = sized((p) => { p.change('convert', 1); p.change('intonation', HB_TRAD); p.change('key', 2); });
		assert.strictEqual(Number(page.form.diam2.value), 0.156);   // the rule's 0.158" does not fit
		assert.match(page.form.result2.value, /"$/);
	});

	test('a lower hole is capped too, and the holes above it then fit (1 in tube, key 1, Just)', () => {
		const page = sized((p) => {
			p.change('intonation', 0);
			p.change('key', 1);
			p.form.tubePreset.value = '1 in PVC Schedule 40';
			p.dispatch(p.form.tubePreset, 'change');
		});
		const plain = Presets.TUBE_SIZING.apply(new Tube(33.4, 3.38), METRIC).holeDiameters;
		assert.strictEqual(plain[3], 11.5);
		assert.strictEqual(Number(page.form.diam4.value), 10.5);   // rounded down to a drill size
		for (let i = 1; i <= 7; i++) assert.match(page.form['result' + i].value, /^\d+(\.\d)?$/, `result${i}`);
	});

	test('a size typed by the user is not capped', () => {
		const page = sized((p) => { p.change('intonation', HB_TRAD); p.change('key', 1); p.change('diam2', '3.9'); });
		assert.strictEqual(Number(page.form.diam2.value), 3.9);
		assert.strictEqual(page.form.result2.value, 'too large');
	});

	test('a thumb hole that fits keeps the rule\'s size', () => {
		const page = sized((p) => p.change('key', KEY_D));
		const plain = Presets.KEY_SIZING.apply(new Tube(Number(page.form.OuterDiam.value), Number(page.form.wall.value)), METRIC);
		assert.strictEqual(Number(page.form.diam2.value), plain.holeDiameters[1]);
	});
});

describe('info icon on a capped hole', () => {
	const HB_TRAD = 1;
	const icon = (page, n) => page.elements['capNote' + n];
	const shown = (page) => [1, 2, 3, 4, 5, 6, 7].filter((n) => !icon(page, n).hidden);
	function cappedPage() {   // key 1, HB-trad: the thumb hole is reduced from 3.9 to 3.8 mm
		const page = createPage();
		page.load();
		page.change('intonation', HB_TRAD);
		page.change('key', 1);
		return page;
	}

	test('shown before the capped diameter, with the sizes in its tooltip', () => {
		const page = cappedPage();
		assert.deepStrictEqual(shown(page), [2]);
		const text = 'Reduced from 3.9 mm to 3.8 mm: at 3.9 mm this hole is too large to sound its note above the next hole.';
		assert.strictEqual(icon(page, 2).title, text);
		assert.strictEqual(icon(page, 2).getAttribute('aria-label'), text);
		assert.strictEqual(icon(page, 1).title, '');
	});

	test('in inches the sizes are in inches', () => {
		const page = cappedPage();   // in inches key 1 fits; key 2 is reduced from 0.158" to 0.156"
		page.change('convert', INCHES);
		page.change('key', 2);
		assert.deepStrictEqual(shown(page), [2]);
		assert.match(icon(page, 2).title, /^Reduced from 0\.158" to 0\.156": at 0\.158" /);
	});

	test('typing that diameter removes the icon; typing another one does not', () => {
		const page = cappedPage();
		page.change('diam3', '4.5');
		assert.deepStrictEqual(shown(page), [2]);
		page.change('diam2', '3.8');
		assert.deepStrictEqual(shown(page), []);
		assert.strictEqual(icon(page, 2).title, '');
	});

	test('resizing without a cap removes the icon', () => {
		const page = cappedPage();
		page.change('key', KEY_D);
		assert.deepStrictEqual(shown(page), []);
	});

	test('other changes keep it', () => {
		const page = cappedPage();
		page.change('tempC', '20');
		page.change('freq3', '1320');
		assert.deepStrictEqual(shown(page), [2]);
	});
});

describe('page start', () => {
	test('with nothing saved for the tab the page starts as soprano D', () => {
		const page = createPage();
		page.load();
		assert.strictEqual(page.form.key.selectedIndex, KEY_D);
		assert.strictEqual(page.form.key.options[KEY_D].text.trim(), 'D');
		assert.strictEqual(page.elements.keyheader.textContent, 'D');
		const values = Object.values(page.snapshot().fields).map(String);
		assert.ok(!values.some((v) => /NaN|Infinity|undefined/.test(v)), 'every field has a value');
		assert.strictEqual(page.elements.diagram.children.length, 1);
	});

	test('the start is the same as choosing D', () => {
		const started = createPage();
		started.load();
		const chosen = createPage();
		chosen.load();
		chosen.change('key', KEY_D);
		assert.deepStrictEqual(started.snapshot(), chosen.snapshot());
	});

	test('the browser\'s own form restore is off', () => {
		const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/index.html'), 'utf8');
		assert.match(html, /<form name="fluteForm"[^>]*\sautocomplete="off"/);
	});

	test('values a browser restores anyway (by position, so maybe wrong) are reset', () => {
		const page = createPage();
		page.form.key.selectedIndex = 1;          // as a browser restore before the start
		page.form.endEfFactor.value = '21';
		page.form.tempC.value = '69.8';
		page.load();
		const fresh = createPage();
		fresh.load();
		assert.deepStrictEqual(page.snapshot(), fresh.snapshot());
	});
});

describe('values saved for the tab', () => {
	const HB_TRAD = 1, SPN = 2;
	// a page the user worked on: F♯ in inches, HB-trad, SPN, a hole size typed, slide changed
	function workedOn(storage) {
		const page = createPage({ storage });
		page.load();
		page.change('convert', INCHES);
		page.change('intonation', HB_TRAD);
		page.change('notation', SPN);
		page.change('key', 2);
		page.change('diam3', '0.2');
		page.change('tempC', '21');
		page.change('slideCents', '30');
		return page;
	}
	const reload = (page) => { const again = createPage({ storage: page.storage }); again.load(); return again; };

	test('a reload shows the page as it was: values, results, notation, cap icons', () => {
		const before = workedOn();
		assert.ok(Object.keys(before.snapshot().capNotes).length > 0, 'key 2 HB-trad in inches caps the thumb hole');
		const after = reload(before);
		assert.deepStrictEqual(after.snapshot(), before.snapshot());
		assert.strictEqual(after.form.diam3.value, '0.2');
		assert.strictEqual(after.form.tempF.value, before.form.tempF.value);
		assert.strictEqual(after.form.key.options[1].text, 'G5');
	});

	test('the last change is saved, also one that only moves the slide or removes a cap icon', () => {
		const page = workedOn();
		page.change('slideCents', '40');
		page.change('diam2', '0.14');
		const after = reload(page);
		assert.strictEqual(after.form.slideCents.value, '40');
		assert.deepStrictEqual(after.snapshot().capNotes, {});
	});

	test('a new tab starts fresh', () => {
		workedOn();
		const other = createPage();
		other.load();
		assert.strictEqual(other.form.key.selectedIndex, KEY_D);
	});

	test('saved values are matched by name; unknown or unfitting ones are skipped', () => {
		const saved = createPage();             // a real save of G, then edited by hand
		saved.load();
		saved.change('key', 1);
		const data = JSON.parse(saved.storage.getItem('wisizer.form'));
		Object.assign(data.values, { intonation: 99, OuterDiam: '13', removedField: 'x', calib: 442 });
		const page = createPage();
		page.storage.setItem('wisizer.form', JSON.stringify(data));
		page.load();
		assert.strictEqual(page.form.key.selectedIndex, 1);
		assert.strictEqual(page.form.intonation.selectedIndex, HB_TRAD);   // 99 is no option: default kept
		assert.strictEqual(page.form.OuterDiam.value, '13');
		assert.strictEqual(page.form.calib.value, '440');                  // not text: default kept
		assert.strictEqual(page.elements.keyheader.textContent, 'G');
	});

	test('a save from another version or unreadable data is ignored', () => {
		for (const data of [JSON.stringify({ version: 0, values: { key: 1 }, caps: [] }), '{broken', 'null', '"text"']) {
			const page = createPage();
			page.storage.setItem('wisizer.form', data);
			page.load();
			assert.strictEqual(page.form.key.selectedIndex, KEY_D, data);
		}
	});

	test('without session storage the page works and remembers nothing', () => {
		const page = createPage({ storage: null });
		page.load();
		page.change('key', 1);
		assert.strictEqual(page.elements.keyheader.textContent, 'G');
	});
});

describe('notation', () => {
	const GERMAN = 1, SPN = 2, SOLFEGE = 3;
	const LOW_D = 18;
	const keyTexts = (page) => page.form.key.options.slice(1).map((o) => o.text);
	const numbers = (page) => Object.fromEntries(Object.entries(page.snapshot().fields)
		.filter(([k]) => !/^(note|key2|notation)/.test(k)));

	test('English by default; the key list is generated from it', () => {
		const page = createPage();
		page.load();
		assert.strictEqual(page.form.notation.selectedIndex, 0);
		assert.deepStrictEqual(keyTexts(page).slice(0, 7), ['G', 'F♯', 'F', 'E', 'E♭', 'D', 'C♯']);
		assert.deepStrictEqual(keyTexts(page).slice(-3), ['Bass D', 'Bass C♯', 'Bass C']);
	});

	test('switching relabels keys, notes and headers, and keeps the design', () => {
		const page = createPage();
		page.load();
		const before = numbers(page);
		page.change('notation', GERMAN);
		assert.strictEqual(page.form.key.selectedIndex, KEY_D);
		assert.deepStrictEqual(keyTexts(page).slice(0, 7), ['G', 'Fis', 'F', 'E', 'Es', 'D', 'Cis']);
		assert.strictEqual(page.form.key2.value, 'D');
		assert.strictEqual(page.form.note1.value, 'Cis');
		assert.strictEqual(page.form.note3.value, 'H');
		assert.deepStrictEqual(numbers(page), before);
	});

	test('SPN: octave numbers replace Low and Bass', () => {
		const page = createPage();
		page.load();
		page.change('notation', SPN);
		assert.deepStrictEqual(keyTexts(page).slice(0, 3), ['G5', 'F♯5', 'F5']);
		assert.strictEqual(keyTexts(page)[LOW_D - 1], 'D4');
		assert.strictEqual(keyTexts(page).at(-1), 'C3');
		page.change('key', LOW_D);
		assert.strictEqual(page.elements.keyheader.textContent, 'D4');
		assert.strictEqual(page.elements.canvasheader.textContent, 'Diagram: D4');
		assert.strictEqual(page.form.noteEnd.value, 'D4');
	});

	test('an end note with no name shows "?" in every notation', () => {
		const page = createPage();
		page.load();
		for (const notation of [0, GERMAN, SPN, SOLFEGE]) {
			page.change('notation', notation);
			page.change('freqEnd', '0');
			assert.match(page.elements.keyheader.textContent, /^(key )?\?$/);
		}
	});

	test('Solfège, with the calibration note in the header', () => {
		const page = createPage();
		page.load();
		page.change('notation', SOLFEGE);
		page.change('calib', '442');
		assert.strictEqual(page.elements.keyheader.textContent, 'Re A=442');
		assert.strictEqual(page.form.note5.value, 'Sol');
	});
});

describe('slide', () => {
	function dPage() {
		const page = createPage();
		page.load();
		return page;
	}

	test('length for a number of cents', () => {
		const page = dPage();
		assert.strictEqual(page.form.slideLength.value, '8.4mm');
		page.change('slideCents', '25');
		assert.match(page.form.slideLength.value, /^\d+(\.\d)?mm$/);
	});

	test('no number of cents shows a dash, not NaN', () => {
		const page = dPage();
		for (const cents of ['', '  ', '5mm', 'abc']) {
			page.change('slideCents', cents);
			assert.strictEqual(page.form.slideLength.value, '—', JSON.stringify(cents));
		}
	});

	test('no end note shows a dash', () => {
		const page = dPage();
		page.change('freqEnd', '0');
		assert.strictEqual(page.form.slideLength.value, '—');
	});

	test('the cents field takes numbers only', () => {
		const html = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/index.html'), 'utf8');
		assert.match(html, /<input name="slideCents" type="number"[^>]*> cents/);
	});
});

describe('page lifecycle', () => {
	test('loads exactly our scripts, in index.html order', () => {
		const { SCRIPTS } = require('./helpers/ui-harness.js');
		assert.deepStrictEqual(SCRIPTS, ['assets/music.js', 'assets/units.js', 'assets/acoustics.js', 'assets/presets.js', 'assets/tube-data.js', 'assets/form-adapter.js', 'assets/renderer.js', 'assets/session.js', 'assets/app.js']);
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
