const { test, describe } = require('node:test');
const assert = require('node:assert');
const { UnitSystem } = require('../src/assets/units.js');
const { Tube } = require('../src/assets/acoustics.js');
const { SizingRule, Presets } = require('../src/assets/presets.js');
const { createPage } = require('./helpers/ui-harness.js');

const { METRIC, IMPERIAL } = UnitSystem;

describe('tube presets', () => {
	test('both unit systems list the same number of sizes, smallest first', () => {
		for (const { outDiameters, walls } of Object.values(Presets.TUBES)) {
			assert.strictEqual(outDiameters.length, 15);
			assert.strictEqual(walls.length, 15);
			for (let i = 1; i < 15; i++) assert.ok(outDiameters[i] > outDiameters[i - 1]);
		}
	});

	test('imperial sizes are within 10% of the metric ones', () => {
		// the largest (bass) imperial tubes are up to ~9% bigger: 1.5" vs 35 mm
		const { metric, imperial } = Presets.TUBES;
		imperial.outDiameters.forEach((inches, i) =>
			assert.ok(Math.abs(inches * 25.4 / metric.outDiameters[i] - 1) < 0.1, `size ${i}`));
	});

	test('KEY_TUBES covers every key option of the page without gaps', () => {
		const keyCount = createPage().form.key.options.length;
		const covered = Presets.KEY_TUBES.flatMap(([first, last]) =>
			Array.from({ length: last - first + 1 }, (_, i) => first + i));
		assert.deepStrictEqual(covered, Array.from({ length: keyCount }, (_, i) => i));
	});

	test('tubeSizeIndex: lower keys get larger tubes; unknown keys the smallest', () => {
		assert.strictEqual(Presets.tubeSizeIndex(0), 0);
		assert.strictEqual(Presets.tubeSizeIndex(6), 3);
		assert.strictEqual(Presets.tubeSizeIndex(32), 14);
		assert.strictEqual(Presets.tubeSizeIndex(99), 0);
	});

	test('tubeForKey returns the tube in the unit, rounded for the form', () => {
		assert.deepStrictEqual(Presets.tubeForKey(6, METRIC), { outDiameter: 15, wall: 1 });
		assert.deepStrictEqual(Presets.tubeForKey(32, METRIC), { outDiameter: 35, wall: 1.2 });
		assert.deepStrictEqual(Presets.tubeForKey(6, IMPERIAL), { outDiameter: 0.594, wall: 0.047 });
	});
});

describe('SizingRule', () => {
	const tube = new Tube(16, 1);   // bore 14

	test('TUBE_SIZING: embouchure from the bore, holes snapped to 0.5 mm', () => {
		assert.deepStrictEqual(Presets.TUBE_SIZING.apply(tube, METRIC), {
			embouchureWall: 2.2,       // 14 * 0.16 = 2.24
			embouchureLength: 4.3,     // 14 * 0.31 = 4.34
			embouchureWidth: 8.7,      // 14 * 0.62 = 8.68
			holeDiameters: [5.5, 5, 6.5, 6, 5, 8, 7.5],
		});
	});

	test('KEY_SIZING: embouchure wall twice the tube wall, holes to 0.1 mm', () => {
		assert.deepStrictEqual(Presets.KEY_SIZING.apply(tube, METRIC), {
			embouchureWall: 2,
			embouchureLength: 4.5,     // 14 * 0.32 = 4.48
			embouchureWidth: 8,        // 14 * 0.57 = 7.98
			holeDiameters: [5.5, 5.5, 6.4, 6, 5, 8, 7],
		});
	});

	test('imperial sizes are in inches', () => {
		const inchTube = new Tube(IMPERIAL.toMm(0.625), IMPERIAL.toMm(0.047));
		const sizes = Presets.TUBE_SIZING.apply(inchTube, IMPERIAL);
		assert.strictEqual(sizes.holeDiameters[0], 0.207);   // 0.531" bore * 0.39
		assert.strictEqual(sizes.embouchureWall, 0.085);
	});

	test('a value exactly halfway rounds up (0.375" * 0.46 = 0.1725" -> 0.173")', () => {
		const inchTube = new Tube(IMPERIAL.toMm(0.469), IMPERIAL.toMm(0.047));
		assert.strictEqual(Presets.KEY_SIZING.apply(inchTube, IMPERIAL).holeDiameters[2], 0.173);
	});

	test('hole steps: drill sizes for tube sizing, form precision for key sizing', () => {
		assert.strictEqual(Presets.TUBE_SIZING.holeSteps(METRIC), METRIC.holeStepsPerUnit);
		assert.strictEqual(Presets.KEY_SIZING.holeSteps(METRIC), METRIC.stepsPerUnit);
		assert.strictEqual(Presets.KEY_SIZING.holeSteps(IMPERIAL), IMPERIAL.stepsPerUnit);
	});

	test('rules have 7 hole ratios and are immutable', () => {
		for (const rule of [Presets.TUBE_SIZING, Presets.KEY_SIZING]) {
			assert.ok(rule instanceof SizingRule);
			assert.strictEqual(rule.holeRatios.length, 7);
			assert.ok(Object.isFrozen(rule) && Object.isFrozen(rule.holeRatios));
		}
	});
});
