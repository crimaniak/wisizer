const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { UnitSystem } = require('../src/assets/units.js');
const { TubeCatalog } = require('../src/assets/presets.js');
const { TUBE_DATA } = require('../src/assets/tube-data.js');
const { render, OUTPUT } = require('../scripts/build-tube-data.js');
const { createPage } = require('./helpers/ui-harness.js');

const { METRIC, IMPERIAL } = UnitSystem;
const catalog = new TubeCatalog(TUBE_DATA);

describe('tube data', () => {
	test('tube-data.js is up to date with the JSON files (run `npm run build:tubes`)', () => {
		assert.strictEqual(fs.readFileSync(OUTPUT, 'utf8'), render());
	});

	test('every tube material has pros and cons', () => {
		for (const t of catalog.tubes) assert.ok(catalog.materials[t.material], t.material);
	});
});

describe('TubeCatalog', () => {
	const tube = (name, outerDiameter, wall, material = 'PVC') => ({ name, material, outerDiameter, wall });

	test('rejects invalid or duplicate tubes', () => {
		assert.throws(() => new TubeCatalog({ tubes: [tube('a', 10, 5)], materials: [] }), TypeError);
		assert.throws(() => new TubeCatalog({ tubes: [tube('a', 10, 0)], materials: [] }), TypeError);
		assert.throws(() => new TubeCatalog({ tubes: [tube('a', '16', 1)], materials: [] }), TypeError);
		assert.throws(() => new TubeCatalog({ tubes: [tube('a', 16, 1), tube('a', 20, 1)], materials: [] }), TypeError);
	});

	test('is immutable', () => {
		assert.ok(Object.isFrozen(catalog) && Object.isFrozen(catalog.tubes) && Object.isFrozen(catalog.tubes[0]));
	});

	test('groups tubes by material in catalog order', () => {
		const groups = catalog.groups();
		assert.deepStrictEqual(groups.map((g) => g.material), ['PVC electrical conduit', 'PVC pressure pipe']);
		assert.strictEqual(groups.reduce((n, g) => n + g.tubes.length, 0), catalog.tubes.length);
	});

	test('find by name', () => {
		assert.strictEqual(catalog.find('16 mm pressure pipe').wall, 2);
		assert.strictEqual(catalog.find('no such tube'), undefined);
	});

	test('sizeIn keeps catalog precision: 0.01 mm, 0.0001"', () => {
		const sch40 = catalog.find('3/4 in PVC Schedule 40');
		assert.deepStrictEqual(catalog.sizeIn(sch40, METRIC), { outDiameter: 26.67, wall: 2.87 });
		assert.deepStrictEqual(catalog.sizeIn(sch40, IMPERIAL), { outDiameter: 1.05, wall: 0.113 });
	});

	test('match finds the tube with exactly the size shown in the form', () => {
		assert.strictEqual(catalog.match(16, 2, METRIC).name, '16 mm pressure pipe');
		assert.strictEqual(catalog.match(16, 1.5, METRIC).name, '16 mm electrical conduit');
		assert.strictEqual(catalog.match(1.05, 0.113, IMPERIAL).name, '3/4 in PVC Schedule 40');
		assert.strictEqual(catalog.match(16, 1.8, METRIC), undefined);
		assert.strictEqual(catalog.match(15, 1, METRIC), undefined);
	});

	test('materialNote lists pros and cons, or nothing for an unknown material', () => {
		assert.strictEqual(catalog.materialNote('PVC pressure pipe'),
			'PVC pressure pipe — pros: Cheap, Easy to machine, Excellent tone; cons: Thick wall');
		assert.strictEqual(catalog.materialNote('unobtainium'), '');
	});
});

describe('tube picker on the page', () => {
	const KEY_D = 6;
	function page({ units = 0 } = {}) {
		const p = createPage();
		p.load();
		p.change('convert', units);
		p.change('key', KEY_D);
		return p;
	}
	const pick = (p, name) => p.change('tubePreset', p.form.tubePreset.options.findIndex((o) => o.value === name));
	const note = (p) => (p.elements.tubeNote.hidden ? '' : p.elements.tubeNote.textContent);

	test('lists "custom size" first, then the catalog grouped by material', () => {
		const select = page().form.tubePreset;
		assert.strictEqual(select.options[0].text, 'custom size');
		assert.deepStrictEqual(select.children.slice(1).map((g) => g.label), ['PVC electrical conduit', 'PVC pressure pipe']);
		assert.strictEqual(select.options.length, 1 + catalog.tubes.length);
	});

	test('a key preset tube that is not in the catalog shows "custom size" and no note', () => {
		const p = page();
		assert.strictEqual(p.form.tubePreset.value, '');
		assert.strictEqual(note(p), '');
	});

	test('picking a tube fills OD and wall, resizes holes and shows the material note', () => {
		const p = page();
		pick(p, '20 mm pressure pipe');
		assert.strictEqual(p.form.OuterDiam.value, '20');
		assert.strictEqual(p.form.wall.value, '2.3');
		assert.strictEqual(p.form.bore.value, '15.4');
		assert.strictEqual(p.form.diam1.value, '6');            // 15.4 * 0.39, snapped to 0.5 mm
		assert.strictEqual(p.form.tubePreset.value, '20 mm pressure pipe');
		assert.match(note(p), /^PVC pressure pipe — pros: /);
	});

	test('in inches the tube size is converted', () => {
		const p = page({ units: 1 });
		pick(p, '1 in PVC Schedule 40');
		assert.strictEqual(p.form.OuterDiam.value, '1.315');
		assert.strictEqual(p.form.wall.value, '0.1331');
		assert.strictEqual(p.form.tubePreset.value, '1 in PVC Schedule 40');
	});

	test('any other size can still be entered: the picker switches to "custom size"', () => {
		const p = page();
		pick(p, '16 mm electrical conduit');
		p.change('OuterDiam', '17.3');
		assert.strictEqual(p.form.OuterDiam.value, '17.3');
		assert.strictEqual(p.form.bore.value, '14.3');
		assert.strictEqual(p.form.tubePreset.value, '');
		assert.strictEqual(note(p), '');
	});

	test('choosing "custom size" keeps the entered size', () => {
		const p = page();
		pick(p, '25 mm electrical conduit');
		p.change('tubePreset', 0);
		assert.strictEqual(p.form.OuterDiam.value, '25');
		assert.strictEqual(p.form.wall.value, '2');
		assert.strictEqual(note(p), '');
	});

	test('typing the size of a catalog tube selects it', () => {
		const p = page();
		p.change('OuterDiam', '16');
		p.change('wall', '1.5');
		assert.strictEqual(p.form.tubePreset.value, '16 mm electrical conduit');
		assert.match(note(p), /^PVC electrical conduit/);
	});

	test('changing the key replaces the tube with the key preset', () => {
		const p = page();
		pick(p, '16 mm pressure pipe');
		p.change('key', 12);
		assert.strictEqual(p.form.tubePreset.value, '');
	});
});
