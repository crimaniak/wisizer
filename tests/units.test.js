const { test, describe } = require('node:test');
const assert = require('node:assert');
const { UnitSystem, Temperature } = require('../src/assets/units.js');
const { createPage } = require('./helpers/ui-harness.js');

const { METRIC, IMPERIAL } = UnitSystem;

describe('UnitSystem', () => {
	test('in the order of the page unit select, immutable', () => {
		const page = createPage();
		assert.deepStrictEqual(UnitSystem.ALL.map((u) => u.label.trim()),
			page.form.convert.options.map((o) => (o.value === 'mm' ? 'mm' : '"')));
		assert.ok(Object.isFrozen(UnitSystem.ALL));
		assert.ok(Object.isFrozen(METRIC) && Object.isFrozen(IMPERIAL));
	});

	test('toMm accepts numbers and form text', () => {
		assert.strictEqual(METRIC.toMm(15), 15);
		assert.strictEqual(IMPERIAL.toMm(1), 25.4);
		assert.strictEqual(IMPERIAL.toMm('0.5'), 12.7);
		assert.strictEqual(METRIC.toMm(''), 0);
	});

	test('fromMm does not round', () => {
		assert.strictEqual(METRIC.fromMm(12.345), 12.345);
		assert.strictEqual(IMPERIAL.fromMm(25.4), 1);
	});

	test('round: mm to 0.1 mm, inches to 0.001"', () => {
		assert.strictEqual(METRIC.round(12.345), 12.3);
		assert.strictEqual(METRIC.round(12.35), 12.4);
		assert.strictEqual(IMPERIAL.round(25.4), 1);
		assert.strictEqual(IMPERIAL.round(10), 0.394);
	});

	test('round with explicit steps (drill sizes)', () => {
		assert.strictEqual(METRIC.round(5.3, METRIC.holeStepsPerUnit), 5.5);
		assert.strictEqual(METRIC.round(5.2, METRIC.holeStepsPerUnit), 5);
		assert.strictEqual(IMPERIAL.round(10, IMPERIAL.holeStepsPerUnit), 0.394);
	});

	test('floor rounds down to the steps', () => {
		assert.strictEqual(METRIC.floor(5.49, METRIC.holeStepsPerUnit), 5);
		assert.strictEqual(METRIC.floor(5.5, METRIC.holeStepsPerUnit), 5.5);
		assert.strictEqual(METRIC.floor(3.89), 3.8);
		assert.strictEqual(IMPERIAL.floor(25.4 * 0.1459), 0.145);
	});

	test('roundValue rounds a value already in the unit', () => {
		assert.strictEqual(METRIC.roundValue(16.66), 16.7);
		assert.strictEqual(IMPERIAL.roundValue(15 / 32), 0.469);
		assert.strictEqual(IMPERIAL.roundValue(3 / 64), 0.047);
	});

	test('format: rounded, with the result suffix', () => {
		assert.strictEqual(METRIC.format(266.14), '266.1');
		assert.strictEqual(IMPERIAL.format(264.19), '10.401"');
		assert.strictEqual(METRIC.format(NaN), 'NaN');
	});

	test('label is the unit name shown after a value', () => {
		assert.strictEqual(METRIC.label, 'mm');
		assert.strictEqual(IMPERIAL.label, '"');
	});
});

describe('Temperature', () => {
	test('celsiusToFahrenheit accepts numbers and form text', () => {
		assert.strictEqual(Temperature.celsiusToFahrenheit(0), 32);
		assert.strictEqual(Temperature.celsiusToFahrenheit(100), 212);
		assert.strictEqual(Temperature.celsiusToFahrenheit('25'), 77);
		assert.strictEqual(Temperature.celsiusToFahrenheit(-40), -40);
	});

	test('fahrenheitToCelsius accepts numbers and form text', () => {
		assert.strictEqual(Temperature.fahrenheitToCelsius(32), 0);
		assert.strictEqual(Temperature.fahrenheitToCelsius('212'), 100);
		assert.strictEqual(Temperature.fahrenheitToCelsius(-40), -40);
	});
});
