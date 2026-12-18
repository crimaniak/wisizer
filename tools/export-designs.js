#!/usr/bin/env node
// export-designs.js - writes sample designs, calculated by the page's model
// (src/assets/acoustics.js), as JSON for tools/tmm_check.py and tools/tmm_solve.py.
//
// Usage: node tools/export-designs.js [--end-effect 0.5] [--temp 25] [--intonation 2] > designs.json
//
// Each design is set up as the page does when a key is picked: the key's
// default tube, Presets.KEY_SIZING hole and embouchure sizes, A = 440.
// Lengths are in mm, positions from the acoustic top, holes 0..6 from the top.

const path = require('node:path');
const assets = path.join(__dirname, '..', 'src', 'assets');
const { Tube, Hole, Embouchure, WhistleDesign, WhistleModel } = require(path.join(assets, 'acoustics.js'));
const { Music } = require(path.join(assets, 'music.js'));
const { UnitSystem } = require(path.join(assets, 'units.js'));
const { Presets } = require(path.join(assets, 'presets.js'));

const MIDI_KEY_BASE = 68;   // as App.MIDI_KEY_BASE: key option i sounds MIDI_KEY_BASE - i

function option(name, fallback) {
	const i = process.argv.indexOf(name);
	return i > 0 ? Number(process.argv[i + 1]) : fallback;
}
const endEffectFactor = option('--end-effect', 0.5);
const temperature = option('--temp', 25);
const intonation = Music.INTONATIONS[option('--intonation', 2)];   // 0 Just, 1 HB-trad, 2 ET

// [name, key option index, embouchure type]
const INSTRUMENTS = [
	['Whistle High G', 1, Embouchure.WHISTLE],
	['Whistle High D', 6, Embouchure.WHISTLE],
	['Whistle C', 8, Embouchure.WHISTLE],
	['Whistle Low G', 13, Embouchure.WHISTLE],
	['Whistle Low D', 18, Embouchure.WHISTLE],
	['Flute Low G', 13, Embouchure.FLUTE],
	['Flute Low D', 18, Embouchure.FLUTE],
];

const unit = UnitSystem.METRIC;
const designs = INSTRUMENTS.map(([name, key, type]) => {
	const size = Presets.tubeForKey(key, unit);
	const tube = new Tube(size.outDiameter, size.wall);
	const sizes = Presets.KEY_SIZING.apply(tube, unit);
	const freqs = intonation.scale(MIDI_KEY_BASE - key, 440);   // 7 holes, then the end note
	const design = new WhistleDesign({
		tube,
		holes: freqs.slice(0, 7).map((f, i) => new Hole(sizes.holeDiameters[i], f)),
		embouchure: Embouchure.forDesign(type, sizes.embouchureLength, sizes.embouchureWidth, sizes.embouchureWall),
		endFrequency: freqs[7],
		temperature,
		endEffectFactor,
	});
	const r = WhistleModel.calculate(design);
	return {
		name,
		bore: tube.bore(),
		wall: tube.wall,
		holeD: sizes.holeDiameters,
		freqs,
		c: r.soundSpeed / 1000,            // m/s
		tubeLength: r.tubeLength,
		pos: [...r.holePositions],
		xemb: r.embouchureCorrection,
		cutoffs: [...r.cutoffs],
		optimumBore: WhistleModel.optimumBore(freqs[7]),
	};
});

process.stdout.write(JSON.stringify(designs, null, 1) + '\n');
