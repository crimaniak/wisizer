// calc-scenarios.js - Calculator inputs for the calculation golden test, and
// a function that collects every computed value of one calculation.

const { Calculator } = require('../../src/assets/calculator.js');
const { Tube, Hole, Embouchure, WhistleDesign, WhistleModel } = require('../../src/assets/acoustics.js');

const ET_OFFSETS = [11, 10, 9, 7, 5, 4, 2, 0];
const JUST_RATIOS = [15 / 8, 16 / 9, 5 / 3, 3 / 2, 4 / 3, 5 / 4, 9 / 8, 1];

// [hole1..hole7, end] frequencies for a key given as MIDI code
const etScale = (midi, calib = 440) => ET_OFFSETS.map((o) => Calculator.midiCodeToFreq(midi + o, calib));
const justScale = (midi, calib = 440) => JUST_RATIOS.map((r) => Calculator.midiCodeToFreq(midi, calib) * r);

const D_HOLES = [5.5, 5.5, 6.4, 6.0, 5.0, 8.0, 7.0];
const LOW_D_HOLES = [9, 8, 10, 10, 8, 11, 10];

const base = {
	OD: 16, wall: 1, calib: 440, eef: 0.5, temp: 25, embWall: 2, design: 0,
	emb: [4.5, 8.0], holes: D_HOLES, scale: etScale(60),
};

const scenarios = [
	['D whistle ET', {}],
	['D whistle just', { scale: justScale(60) }],
	['D flute', { design: 1 }],
	['D at 442', { calib: 442, scale: etScale(60, 442) }],
	['D cold (5 C)', { temp: 5 }],
	['D hot (35 C)', { temp: 35 }],
	['D end effect 0.65', { eef: 0.65 }],
	['D thumb closed', { holes: [5.5, 0, 6.4, 6.0, 5.0, 8.0, 7.0] }],
	['D top hole closed', { holes: [0, 5.5, 6.4, 6.0, 5.0, 8.0, 7.0] }],
	['D middle hole closed', { holes: [5.5, 5.5, 6.4, 0, 5.0, 8.0, 7.0] }],
	['D lowest hole closed', { holes: [5.5, 5.5, 6.4, 6.0, 5.0, 8.0, 0] }],
	['D two adjacent closed', { holes: [5.5, 5.5, 6.4, 0, 0, 8.0, 7.0] }],
	['all holes closed', { holes: [0, 0, 0, 0, 0, 0, 0] }],
	['high G whistle', { OD: 12, wall: 1, emb: [3.2, 5.8], holes: [4, 4, 4.6, 4.3, 3.6, 5.7, 5.0], scale: etScale(67) }],
	['low D whistle', { OD: 25.4, wall: 1.2, embWall: 2.4, emb: [7.3, 13.1], holes: LOW_D_HOLES, scale: etScale(48) }],
	['low D flute', { OD: 25.4, wall: 1.2, embWall: 4, design: 1, emb: [9, 11], holes: LOW_D_HOLES, scale: etScale(48) }],
	['thick wall', { OD: 16, wall: 2.5, holes: [5, 5, 6, 6, 5, 7, 7] }],
	['form-like string inputs', { calib: '440', eef: '0.5', temp: '25', scale: etScale(60).map((f) => String(Math.round(f * 10) / 10)) }],
].map(([name, overrides]) => ({ name, input: { ...base, ...overrides } }));

// Builds the design as the page does: form text is parsed to numbers first.
function designOf(input) {
	const scale = input.scale.map(Number);
	return new WhistleDesign({
		tube: new Tube(input.OD, input.wall),
		holes: input.holes.map((d, i) => new Hole(d, scale[i])),
		embouchure: Embouchure.forDesign(input.design, ...input.emb, input.embWall),
		endFrequency: scale[7],
		calibration: Number(input.calib),
		temperature: Number(input.temp),
		endEffectFactor: Number(input.eef),
	});
}

// Output keys keep the original symbol names so the fixture stays comparable.
function calculate(input) {
	const r = WhistleModel.calculate(designOf(input));
	return {
		Vsound: r.soundSpeed,
		Xorg: r.uncorrectedLength,
		Cend: r.endCorrection,
		Cclosed: r.closedHoleCorrection,
		Xend: r.tubeLength,
		Xemb: r.embouchureCorrection,
		Xf: [...r.holePositions],
		fc: [...r.cutoffs],
	};
}

module.exports = { scenarios, calculate, designOf };
