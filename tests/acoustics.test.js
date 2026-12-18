const { test, describe } = require('node:test');
const assert = require('node:assert');
const { Music } = require('../src/assets/music.js');
const {
	Tube, Hole, Embouchure, WhistleEmbouchure, FluteEmbouchure,
	WhistleDesign, AcousticResult, WhistleModel,
} = require('../src/assets/acoustics.js');

// D whistle as the page sets it up for key index 8: OD 16, wall 1, ET.
const ET_OFFSETS = [11, 10, 9, 7, 5, 4, 2, 0];
const D_HOLES = [5.5, 5.5, 6.4, 6.0, 5.0, 8.0, 7.0];
const D_MIDI = 60;

const etScale = (midi = D_MIDI, calib = 440) =>
	ET_OFFSETS.map((o) => Music.midiToFreq(midi + o, calib));

function design(opts = {}) {
	const scale = opts.scale ?? etScale(D_MIDI, opts.calib ?? 440);
	return new WhistleDesign({
		tube: new Tube(opts.OD ?? 16, opts.wall ?? 1),
		holes: (opts.holes ?? D_HOLES).map((d, i) => new Hole(d, scale[i])),
		embouchure: Embouchure.forDesign(opts.type ?? Embouchure.WHISTLE, 4.5, 8.0, opts.embWall ?? 2),
		endFrequency: scale[7],
		calibration: opts.calib ?? 440,
		temperature: opts.temp ?? 25,
		endEffectFactor: opts.eef ?? 0.5,
	});
}

const model = (opts) => new WhistleModel(design(opts));
const calculate = (opts) => WhistleModel.calculate(design(opts));
const close = (actual, expected, eps, msg) =>
	assert.ok(Math.abs(actual - expected) < eps, `${msg ?? ''} expected ${expected}, got ${actual}`);

describe('Hole', () => {
	test('stores diameter and frequency, and is immutable', () => {
		const h = new Hole(5.5, 440);
		assert.strictEqual(h.diameter, 5.5);
		assert.strictEqual(h.frequency, 440);
		assert.ok(Object.isFrozen(h));
	});

	test('isOpen is true only for a positive diameter', () => {
		assert.strictEqual(new Hole(5.5, 440).isOpen, true);
		assert.strictEqual(new Hole(0, 440).isOpen, false);
	});

	test('rejects non-numeric input (parse form text first)', () => {
		assert.throws(() => new Hole('5.5', 440), TypeError);
		assert.throws(() => new Hole(5.5, '440'), TypeError);
	});
});

describe('Embouchure', () => {
	test('forDesign picks the type from the page design index', () => {
		assert.ok(Embouchure.forDesign(Embouchure.WHISTLE, 4.5, 8, 2) instanceof WhistleEmbouchure);
		assert.ok(Embouchure.forDesign(Embouchure.FLUTE, 4.5, 8, 2) instanceof FluteEmbouchure);
	});

	test('stores length, width and wall, and is immutable', () => {
		const e = new WhistleEmbouchure(4.5, 8, 2);
		assert.deepStrictEqual([e.length, e.width, e.wall], [4.5, 8, 2]);
		assert.ok(Object.isFrozen(e));
	});

	test('boreRatio and meanDiameter', () => {
		const e = new WhistleEmbouchure(4.5, 8, 2);
		assert.strictEqual(e.boreRatio(14), 196 / 36);
		assert.strictEqual(e.meanDiameter(), 6.25);
	});

	test('whistle correction: boreRatio * (wall + 0.3 * meanDiameter)', () => {
		const e = new WhistleEmbouchure(4.5, 8, 2);
		assert.strictEqual(e.correction(14), (196 / 36) * (2 + 0.3 * 6.25));
		close(e.correction(14), 21.0972, 1e-4);
	});

	test('flute correction: boreRatio * 11.5 * wall * meanDiameter / (bore + 2 * wall)', () => {
		close(new FluteEmbouchure(4.5, 8, 2).correction(14), 43.4799, 1e-4);
	});

	test('the base class has no correction formula', () => {
		assert.throws(() => new Embouchure(4.5, 8, 2).correction(14));
	});
});

describe('WhistleDesign', () => {
	test('holds the inputs and derives the bore', () => {
		const d = design();
		assert.strictEqual(d.bore, 14);
		assert.strictEqual(d.holes.length, 7);
		assert.strictEqual(d.calibration, 440);
		assert.strictEqual(d.tipLength, 0);
	});

	test('is immutable, including its hole list', () => {
		const d = design();
		assert.ok(Object.isFrozen(d));
		assert.ok(Object.isFrozen(d.holes));
	});

	test('copies the hole array it is given', () => {
		const holes = D_HOLES.map((dia) => new Hole(dia, 500));
		const d = new WhistleDesign({ tube: new Tube(16, 1), holes, embouchure: new WhistleEmbouchure(4, 8, 2), endFrequency: 500 });
		holes[0] = new Hole(1, 1);
		assert.strictEqual(d.holes[0].diameter, 5.5);
	});

	test('rejects a missing tube, wrong holes, or text values', () => {
		const ok = { tube: new Tube(16, 1), holes: D_HOLES.map((d) => new Hole(d, 500)), embouchure: new WhistleEmbouchure(4, 8, 2), endFrequency: 500 };
		assert.throws(() => new WhistleDesign({ ...ok, tube: undefined }), TypeError);
		assert.throws(() => new WhistleDesign({ ...ok, embouchure: {} }), TypeError);
		assert.throws(() => new WhistleDesign({ ...ok, holes: ok.holes.slice(1) }), TypeError);
		assert.throws(() => new WhistleDesign({ ...ok, holes: [...ok.holes.slice(1), 5] }), TypeError);
		assert.throws(() => new WhistleDesign({ ...ok, endFrequency: '500' }), TypeError);
		assert.throws(() => new WhistleDesign({ ...ok, temperature: '25' }), TypeError);
	});
});

describe('WhistleModel static helpers', () => {
	test('speedOfSound(tempC)', () => {
		assert.strictEqual(WhistleModel.speedOfSound(25), 20055 * Math.sqrt(25 + 273.15));
		close(WhistleModel.speedOfSound(20), 343374.1644, 0.1);
		// 331.45 m/s at 0 °C
		close(WhistleModel.speedOfSound(0), 331454.0033, 0.1);
	});

	test('halfWavelength(soundSpeed, freq)', () => {
		assert.strictEqual(WhistleModel.halfWavelength(344000, 440), 344000 * 0.5 / 440);
		assert.strictEqual(WhistleModel.halfWavelength(344000, 0), Infinity);
	});

	test('solveQuadratic returns the smaller root', () => {
		assert.strictEqual(WhistleModel.solveQuadratic(1, -5, 6), 2);
		assert.strictEqual(WhistleModel.solveQuadratic(2, -8, 6), 1);
		assert.strictEqual(WhistleModel.solveQuadratic(1, -2, 1), 1);
		assert.strictEqual(WhistleModel.solveQuadratic(1, 0, -4), -2);
		assert.ok(Number.isNaN(WhistleModel.solveQuadratic(1, 2, 5)));
	});

	test('range(from, to) is inclusive', () => {
		assert.deepStrictEqual(WhistleModel.range(0, 3), [0, 1, 2, 3]);
		assert.deepStrictEqual(WhistleModel.range(2, 2), [2]);
		assert.deepStrictEqual(WhistleModel.range(0, -1), []);
	});

	test('optimumBore(endFrequency)', () => {
		assert.strictEqual(WhistleModel.optimumBore(440), 2620 * 440 ** (-5 / 6));
		close(WhistleModel.optimumBore(220), 29.2605, 1e-4);
		close(WhistleModel.optimumBore(880), 9.2165, 1e-4);
		assert.ok(WhistleModel.optimumBore(220) > WhistleModel.optimumBore(440));
	});
});

describe('WhistleModel steps', () => {
	test('effectiveWall: wall + 0.75 * hole diameter', () => {
		assert.strictEqual(model().effectiveWall(1), 1 + 0.75 * 5.5);
		assert.strictEqual(model({ holes: [0, 5.5, 5, 5, 5, 5, 5] }).effectiveWall(0), 1);
	});

	test('holeDiameterRatio: squared hole/bore ratio', () => {
		assert.strictEqual(model().holeDiameterRatio(1), (5.5 / 14) ** 2);
		assert.strictEqual(model({ holes: [0, 5.5, 5, 5, 5, 5, 5] }).holeDiameterRatio(0), 0);
		assert.ok(model({ holes: [16, 5, 5, 5, 5, 5, 5] }).holeDiameterRatio(0) > 1);
	});

	test('closedHoleCorrection: 0.25 * wall * holeDiameterRatio', () => {
		const m = model();
		assert.strictEqual(m.closedHoleCorrection(1), 0.25 * 1 * (5.5 / 14) ** 2);
		close(m.closedHoleCorrection(2), 0.0522, 1e-4);
		assert.strictEqual(model({ holes: [0, 5.5, 5, 5, 5, 5, 5] }).closedHoleCorrection(0), 0);
	});

	test('closedHoleCorrectionSum sums over the inclusive range', () => {
		const m = model();
		assert.strictEqual(m.closedHoleCorrectionSum(1, 3),
			m.closedHoleCorrection(1) + m.closedHoleCorrection(2) + m.closedHoleCorrection(3));
		assert.strictEqual(m.closedHoleCorrectionSum(0, -1), 0);
	});

	test('endCorrection: endEffectFactor * bore', () => {
		assert.strictEqual(model().endCorrection(), 7);
		assert.strictEqual(model({ eef: 0 }).endCorrection(), 0);
	});

	test('effectiveLength subtracts the closed corrections of the holes above', () => {
		const m = model();
		const f = m.holes[3].frequency;
		assert.strictEqual(m.effectiveLength(0), m.halfWavelength(m.holes[0].frequency));
		assert.strictEqual(m.effectiveLength(3), m.halfWavelength(f) - m.closedHoleCorrectionSum(0, 2));
	});

	test('lowerNeighbour skips the thumb hole only for the hole above it', () => {
		const m = model();
		assert.strictEqual(m.lowerNeighbour(0), 2);
		assert.strictEqual(m.lowerNeighbour(1), 2);
		assert.strictEqual(m.lowerNeighbour(5), 6);
	});

	test('lowestHolePosition and holePosition reproduce the result', () => {
		const m = model();
		const r = m.calculate();
		assert.strictEqual(m.lowestHolePosition(r.tubeLength), r.holePositions[6]);
		for (let i = 0; i < 6; i++)
			assert.strictEqual(m.holePosition(i, r.holePositions), r.holePositions[i], `hole ${i}`);
	});

	test('cutoff: closed hole is 0, otherwise uses the spacing to the next open hole', () => {
		const r = calculate();
		const expected = [1.9799, 3.8606, 2.5135, 2.5152, 2.9747, 3.2684, 2.7938];
		r.cutoffs.forEach((fc, i) => close(fc, expected[i], 1e-4, `cutoff ${i}`));
		const closed = model({ holes: [5.5, 5.5, 0, 6.0, 5.0, 8.0, 7.0] });
		assert.strictEqual(closed.cutoff(2, r.holePositions, r.tubeLength), 0);
	});

	// fc for hole i over a given spacing, as cutoff() computes it
	const cutoffOver = (m, i, spacing) => m.soundSpeed / 2 / Math.PI * m.holes[i].diameter / m.bore /
		Math.sqrt(m.effectiveWall(i) * spacing) / m.holes[i].frequency;

	test('cutoff: the top hole spacing reaches past the thumb hole, which is closed for its note', () => {
		const m = model();
		const x = m.calculate().holePositions;
		close(m.cutoff(0, x, 0), cutoffOver(m, 0, x[2] - x[0]), 1e-12);
	});

	test('cutoff: with the next hole closed, the spacing reaches to the open hole after it', () => {
		const m = model({ holes: [5.5, 5.5, 6.4, 6.0, 5.0, 0, 7.0] });
		const r = m.calculate();
		const x = r.holePositions;
		close(r.cutoffs[4], cutoffOver(m, 4, x[6] - x[4]), 1e-12);
		close(r.cutoffs[4], 1.7219, 1e-4);
	});

	test('cutoff: with the lowest hole closed, the spacing above it reaches to the tube end', () => {
		const m = model({ holes: [5.5, 5.5, 6.4, 6.0, 5.0, 8.0, 0] });
		const r = m.calculate();
		assert.ok(Number.isFinite(r.cutoffs[5]));
		close(r.cutoffs[5], cutoffOver(m, 5, r.tubeLength - r.holePositions[5]), 1e-12);
		assert.strictEqual(r.cutoffs[6], 0);
	});
});

describe('WhistleModel.calculate', () => {
	test('returns a frozen AcousticResult', () => {
		const r = calculate();
		assert.ok(r instanceof AcousticResult);
		assert.ok(Object.isFrozen(r));
		assert.ok(Object.isFrozen(r.holePositions));
		assert.ok(Object.isFrozen(r.cutoffs));
	});

	test('lengths and corrections for the D whistle', () => {
		const r = calculate();
		close(r.soundSpeed, 346290.0979, 0.1);
		close(r.uncorrectedLength, 330.9024, 0.01);
		assert.strictEqual(r.endCorrection, 7);
		close(r.closedHoleCorrection, 0.3514, 1e-4);
		close(r.tubeLength, 323.5510, 0.01);
		close(r.embouchureCorrection, 21.0972, 1e-4);
	});

	test('hole positions for the D whistle', () => {
		const expected = [156.6340, 173.4907, 180.5513, 202.9216, 229.0102, 247.9054, 278.4241];
		calculate().holePositions.forEach((x, i) => close(x, expected[i], 0.01, `hole ${i}`));
	});

	test('hole positions increase from the top hole to the lowest', () => {
		const x = calculate().holePositions;
		for (let i = 1; i < 7; i++) assert.ok(x[i] >= x[i - 1], `hole ${i}`);
	});

	test('the flute embouchure changes only the embouchure correction', () => {
		const w = calculate();
		const f = calculate({ type: Embouchure.FLUTE });
		assert.deepStrictEqual(f.holePositions, w.holePositions);
		close(f.embouchureCorrection, 43.4799, 1e-4);
	});

	test('lowest hole closed: it sits at the tube end', () => {
		const r = calculate({ holes: [5.5, 5.5, 6.4, 6.0, 5.0, 8.0, 0] });
		assert.strictEqual(r.holePositions[6], r.tubeLength);
		close(r.tubeLength, 323.6135, 0.01);
	});

	test('closed thumb hole takes the position of the hole below', () => {
		const r = calculate({ holes: [5.5, 0, 6.4, 6.0, 5.0, 8.0, 7.0] });
		assert.strictEqual(r.holePositions[1], r.holePositions[2]);
		close(r.holePositions[1], 180.5898, 0.01);
	});

	test('all holes closed: every hole sits at the tube end', () => {
		const r = calculate({ holes: [0, 0, 0, 0, 0, 0, 0] });
		assert.ok(r.holePositions.every((x) => x === r.tubeLength));
	});

	test('a higher calibration gives proportionally shorter positions', () => {
		const base = calculate();
		const high = calculate({ calib: 442 });
		close(high.tubeLength / base.tubeLength, 440 / 442, 0.001);
		close(high.holePositions[6] / base.holePositions[6], 440 / 442, 0.001);
	});

	test('warmer air gives longer positions', () => {
		assert.ok(calculate({ temp: 30 }).tubeLength > calculate({ temp: 20 }).tubeLength);
	});
});

describe('AcousticResult', () => {
	test('distanceFromEnd and embouchureFromEnd measure from the bottom end', () => {
		const r = calculate();
		assert.strictEqual(r.distanceFromEnd(0), r.tubeLength - r.holePositions[0]);
		assert.strictEqual(r.embouchureFromEnd, r.tubeLength - r.embouchureCorrection);
	});

	test('halfWavelength uses the calculated speed of sound', () => {
		const r = calculate();
		assert.strictEqual(r.halfWavelength(440), r.soundSpeed * 0.5 / 440);
		close(r.halfWavelength(440), 393.5115, 0.01);
	});
});

describe('holes too large for their note', () => {
	const THUMB = WhistleDesign.THUMB_HOLE;
	const withThumb = (d) => design({ holes: D_HOLES.map((h, i) => (i === THUMB ? d : h)) });

	test('withHoleDiameter returns a resized copy', () => {
		const original = design();
		const copy = original.withHoleDiameter(THUMB, 3);
		assert.notStrictEqual(copy, original);
		assert.strictEqual(copy.holes[THUMB].diameter, 3);
		assert.strictEqual(copy.holes[THUMB].frequency, original.holes[THUMB].frequency);
		assert.strictEqual(original.holes[THUMB].diameter, 5.5);
		assert.ok(Object.isFrozen(copy));
		for (const k of ['tube', 'embouchure', 'endFrequency', 'calibration', 'temperature', 'endEffectFactor', 'tipLength'])
			assert.strictEqual(copy[k], original[k], k);
		assert.strictEqual(copy.holes[0], original.holes[0]);
	});

	test('a too large thumb hole has no position; the holes around it do', () => {
		const r = WhistleModel.calculate(withThumb(9));
		assert.deepStrictEqual(r.tooLarge, [false, true, false, false, false, false, false]);
		assert.strictEqual(r.isTooLarge(THUMB), true);
		assert.strictEqual(r.hasPosition(THUMB), false);
		// the hole above is placed against hole 3, skipping the thumb hole
		assert.ok([0, 2, 3, 4, 5, 6].every((i) => r.hasPosition(i) && !r.isTooLarge(i)));
	});

	test('a too large hole leaves the holes above it without a position, but not too large', () => {
		const r = WhistleModel.calculate(design({ OD: 33.4, wall: 3.38, holes: [10.5, 9.5, 12.5, 11.5, 9.5, 15, 14.5],
			scale: [1470, 1393.8, 1306.7, 1176, 1045.3, 980, 882, 784], embWall: 4.3 }));
		// 1" Schedule 40 tube in key 1, Just intonation: the 4th hole is too large
		const tooLarge = r.tooLarge.map((t, i) => (t ? i : -1)).filter((i) => i >= 0);
		assert.strictEqual(tooLarge.length, 1);
		const [failing] = tooLarge;
		for (let i = 0; i < 7; i++) assert.strictEqual(r.hasPosition(i), i > failing, `hole ${i}`);
	});

	test('a closed hole and an undrawable design are never too large', () => {
		const closed = design({ holes: [5.5, 0, 6.4, 6.0, 5.0, 8.0, 7.0] });
		assert.ok(!WhistleModel.calculate(closed).tooLarge.some(Boolean));
		const noNotes = design({ scale: Array(8).fill(0) });
		const r = WhistleModel.calculate(noNotes);
		assert.ok(!r.tooLarge.some(Boolean));
		assert.ok(![0, 1, 2, 3, 4, 5, 6].some((i) => r.hasPosition(i)));
	});

	test('largestFittingDiameter finds the limit between fitting and too large', () => {
		const limit = WhistleModel.largestFittingDiameter(withThumb(9), THUMB);
		assert.ok(limit > 1 && limit < 9, String(limit));
		assert.ok(WhistleModel.calculate(withThumb(limit)).hasPosition(THUMB));
		assert.ok(!WhistleModel.calculate(withThumb(limit + 1e-6)).hasPosition(THUMB));
	});

	test('largestFittingDiameter keeps a hole that fits, and gives up when nothing fits', () => {
		const fitting = withThumb(2);
		assert.ok(WhistleModel.calculate(fitting).hasPosition(THUMB));
		assert.strictEqual(WhistleModel.largestFittingDiameter(fitting, THUMB), 2);
		const noNotes = design({ scale: Array(8).fill(0) });
		assert.strictEqual(WhistleModel.largestFittingDiameter(noNotes, THUMB), null);
	});
});
