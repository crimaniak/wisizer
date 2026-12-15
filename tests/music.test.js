const { test, describe } = require('node:test');
const assert = require('node:assert');
const { Music, Intonation, RatioIntonation, TemperedIntonation } = require('../src/assets/music.js');
const { createPage } = require('./helpers/ui-harness.js');

const close = (actual, expected, eps, msg) =>
	assert.ok(Math.abs(actual - expected) < eps, `${msg ?? ''} expected ${expected}, got ${actual}`);

describe('Music constants', () => {
	test('music theory constants', () => {
		assert.strictEqual(Music.SEMITONES_PER_OCTAVE, 12);
		assert.strictEqual(Music.CENTS_PER_SEMITONE, 100);
		assert.strictEqual(Music.MIDI_A4, 57);
		assert.strictEqual(Music.LOG2_INV, 1.442741049);
		assert.strictEqual(Music.SEMITONE_RATIO, 1.0293);
	});

	test('twelve note names starting at A, immutable', () => {
		assert.strictEqual(Music.NOTE_NAMES.length, 12);
		assert.strictEqual(Music.NOTE_NAMES[0], 'A');
		assert.ok(Object.isFrozen(Music.NOTE_NAMES));
	});
});

describe('midiToFreq', () => {
	test('A4 (57) maps to the calibration frequency', () => {
		assert.strictEqual(Music.midiToFreq(57, 440), 440);
		assert.strictEqual(Music.midiToFreq(57, 442), 442);
	});

	test('octaves double and halve exactly', () => {
		assert.strictEqual(Music.midiToFreq(69, 440), 880);
		assert.strictEqual(Music.midiToFreq(45, 440), 220);
		assert.strictEqual(Music.midiToFreq(81, 440), 1760);
	});

	test('semitones', () => {
		close(Music.midiToFreq(60, 440), 523.2511, 1e-4);   // C
		close(Music.midiToFreq(62, 440), 587.3295, 1e-4);   // D
	});
});

describe('centsOffset and formatSigned', () => {
	test('identical frequency and whole semitones give 0', () => {
		assert.strictEqual(Music.centsOffset(440, 440), 0);
		assert.strictEqual(Music.centsOffset(440 * 2 ** (1 / 12), 440), 0);
	});

	test('rounds to whole cents', () => {
		assert.strictEqual(Music.centsOffset(440.5, 440), 2);
		assert.strictEqual(Music.centsOffset(439.5, 440), -2);
		assert.strictEqual(Music.centsOffset(440 * 2 ** (10 / 1200), 440), 10);
		assert.strictEqual(Music.centsOffset(440 * 2 ** (-10 / 1200), 440), -10);
	});

	test('at +/- 50 cents the sign is inverted (legacy quirk)', () => {
		// 50 cents is the mid-point of the semitone; Math.round(0.5) rounds up
		// in JS, producing a negative offset for +50c and positive for -50c.
		assert.strictEqual(Music.centsOffset(440 * 2 ** (50 / 1200), 440), -50);
		assert.strictEqual(Music.centsOffset(440 * 2 ** (-50 / 1200), 440), 50);
	});

	test('formatSigned adds + to positive numbers only', () => {
		assert.strictEqual(Music.formatSigned(5), '+5');
		assert.strictEqual(Music.formatSigned(-5), '-5');
		assert.strictEqual(Music.formatSigned(0), '0');
		assert.strictEqual(Music.formatSigned(-0), '0');
		assert.strictEqual(Music.formatSigned(NaN), 'NaN');
	});
});

describe('normalizeOctave', () => {
	const low = 100;
	test('shifts up by one to three octaves', () => {
		assert.strictEqual(Music.normalizeOctave(20, low), 160);
		assert.strictEqual(Music.normalizeOctave(40, low), 160);
		assert.strictEqual(Music.normalizeOctave(80, low), 160);
	});

	test('shifts down by one octave only', () => {
		assert.strictEqual(Music.normalizeOctave(300, low), 150);
		assert.strictEqual(Music.normalizeOctave(500, low), 250);   // still above the window
	});

	test('leaves the octave above low unchanged', () => {
		assert.strictEqual(Music.normalizeOctave(150, low), 150);
	});
});

describe('noteName', () => {
	const calib = 440;
	test('maps the chromatic scale within one octave', () => {
		const expected = {
			440: 'A', 466: 'B♭', 494: 'B', 523: 'C', 554: 'C♯',
			587: 'D', 622: 'E♭', 659: 'E', 698: 'F', 740: 'F♯',
			784: 'G', 831: 'G♯'
		};
		for (const [freq, note] of Object.entries(expected))
			assert.strictEqual(Music.noteName(+freq, calib), note, `freq ${freq}`);
	});

	test('names notes in other octaves', () => {
		assert.strictEqual(Music.noteName(880, calib), 'A');
		assert.strictEqual(Music.noteName(220, calib), 'A');
		assert.strictEqual(Music.noteName(110, calib), 'A');
		assert.strictEqual(Music.noteName(100, calib), 'G');
		assert.strictEqual(Music.noteName(200, calib), 'G');
		assert.strictEqual(Music.noteName(400, calib), 'G');
		assert.strictEqual(Music.noteName(900, calib), 'A');
	});

	test('out-of-range frequencies return undefined', () => {
		assert.strictEqual(Music.noteName(3520, calib), undefined);
		assert.strictEqual(Music.noteName(1760, calib), undefined);
		assert.strictEqual(Music.noteName(5, calib), undefined);
		assert.strictEqual(Music.noteName(0, calib), undefined);
	});

	test('honours the calibration reference', () => {
		assert.strictEqual(Music.noteName(442, 442), 'A');
		assert.strictEqual(Music.noteName(880, 442), 'A');
		assert.strictEqual(Music.noteName(466, 442), 'B♭');
	});
});

describe('intonations', () => {
	const [just, hbTrad, et] = Music.INTONATIONS;
	const D = 62;   // key of D (end note D5)

	test('in the order of the page select', () => {
		const page = createPage();
		assert.deepStrictEqual(Music.INTONATIONS.map((i) => i.name), page.form.intonation.options.map((o) => o.text));
	});

	test('types and immutability', () => {
		assert.ok(just instanceof RatioIntonation);
		assert.ok(hbTrad instanceof RatioIntonation);
		assert.ok(et instanceof TemperedIntonation);
		assert.ok(Music.INTONATIONS.every((i) => i instanceof Intonation && Object.isFrozen(i)));
		assert.ok(Object.isFrozen(Music.INTONATIONS));
	});

	test('every scale has 7 hole notes plus the key note last', () => {
		for (const intonation of Music.INTONATIONS) {
			const scale = intonation.scale(D, 440);
			assert.strictEqual(scale.length, 8, intonation.name);
			assert.strictEqual(scale[7], Music.midiToFreq(D, 440), intonation.name);
		}
	});

	test('scales descend from the top hole to the key note', () => {
		for (const intonation of Music.INTONATIONS) {
			const scale = intonation.scale(D, 440);
			for (let i = 1; i < 8; i++) assert.ok(scale[i] < scale[i - 1], `${intonation.name} note ${i}`);
		}
	});

	test('just: pure ratios above the key note', () => {
		const key = Music.midiToFreq(D, 440);
		const scale = just.scale(D, 440);
		assert.strictEqual(scale[3], key * 3 / 2);   // fifth
		assert.strictEqual(scale[5], key * 5 / 4);   // major third
	});

	test('ET: equal-tempered major scale with flat 7th for the thumb hole', () => {
		const scale = et.scale(D, 440);
		[11, 10, 9, 7, 5, 4, 2, 0].forEach((s, i) => assert.strictEqual(scale[i], Music.midiToFreq(D + s, 440)));
	});

	test('HB-trad lies within a few cents of ET', () => {
		const h = hbTrad.scale(D, 440);
		const e = et.scale(D, 440);
		h.forEach((f, i) => assert.ok(Math.abs(1200 * Math.log2(f / e[i])) < 25, `note ${i}`));
	});

	test('scales follow the calibration', () => {
		close(et.scale(D, 442)[0] / et.scale(D, 440)[0], 442 / 440, 1e-12);
	});

	test('the base class has no scale', () => {
		assert.throws(() => new Intonation('x').scale(D, 440));
	});
});

describe('Notation', () => {
	const { Notation } = require('../src/assets/music.js');
	const [english, german, spn, solfege] = Music.NOTATIONS;
	const D5 = 62, A4 = 57, C4 = 48, B3 = 47, BB4 = 58, B4 = 59;

	test('the four notations, in the page select\'s order', () => {
		assert.deepStrictEqual(Music.NOTATIONS.map((n) => n.name), ['English', 'German', 'SPN', 'Solfège']);
		assert.strictEqual(Music.ENGLISH, english);
		assert.ok(Music.NOTATIONS.every((n) => n.names.length === 12 && Object.isFrozen(n)));
	});

	test('pitch names', () => {
		assert.deepStrictEqual([D5, A4, BB4, B4].map((p) => english.pitchName(p)), ['D', 'A', 'B♭', 'B']);
		assert.deepStrictEqual([D5, A4, BB4, B4].map((p) => german.pitchName(p)), ['D', 'A', 'B', 'H']);
		assert.deepStrictEqual([D5, A4, BB4, B4].map((p) => solfege.pitchName(p)), ['Re', 'La', 'Si♭', 'Si']);
	});

	test('SPN adds the octave, which starts at C', () => {
		assert.deepStrictEqual([D5, A4, C4, B3].map((p) => spn.pitchName(p)), ['D5', 'A4', 'C4', 'B3']);
		assert.strictEqual(spn.pitchName(-1), 'B-1');
	});

	test('English names are the legacy note names', () => {
		for (let s = 0; s < 12; s++) assert.strictEqual(english.pitchName(A4 + s), Music.NOTE_NAMES[s]);
	});

	test('sharps and flats are the music symbols U+266F and U+266D', () => {
		assert.strictEqual(Notation.SHARP, '\u266F');
		assert.strictEqual(Notation.FLAT, '\u266D');
		for (const notation of Music.NOTATIONS) {
			assert.ok(notation.names.every((n) => !n.includes('#') && !/[a-z]b$|^[A-G]b$/.test(n)), notation.name);
		}
		assert.deepStrictEqual(english.names.filter((n) => n.length > 1),
			['C\u266F', 'E\u266D', 'F\u266F', 'G\u266F', 'B\u266D']);
		assert.deepStrictEqual(solfege.names.filter((n) => /[\u266D\u266F]/.test(n)),
			['Do\u266F', 'Mi\u266D', 'Fa\u266F', 'Sol\u266F', 'Si\u266D']);
	});

	test('needs 12 names', () => {
		assert.throws(() => new Notation('short', ['C']), /12 note names/);
	});
});

describe('notePitch and noteName in a notation', () => {
	const [english, german, spn, solfege] = Music.NOTATIONS;

	test('the nearest note, with its octave', () => {
		assert.strictEqual(Music.notePitch(440, 440), 57);
		assert.strictEqual(Music.notePitch(587.33, 440), 62);
		assert.strictEqual(Music.notePitch(73.42, 440), 26);      // D2
		assert.strictEqual(Music.notePitch(1108.73, 440), 73);    // C#6
		assert.strictEqual(Music.noteName(73.42, 440, spn), 'D2');
		assert.strictEqual(Music.noteName(1108.73, 440, spn), 'C♯6');
	});

	test('a detuned note keeps its octave across the B/C boundary', () => {
		const c5 = Music.midiToFreq(60, 440);
		assert.strictEqual(Music.noteName(c5 * 0.99, 440, spn), 'C5');   // 17 cents flat
		assert.strictEqual(Music.noteName(c5 / 0.99, 440, spn), 'C5');
	});

	test('calibration moves the notes', () => {
		assert.strictEqual(Music.noteName(466.16, 466.16, spn), 'A4');
	});

	test('the default is English; out of range is undefined in every notation', () => {
		assert.strictEqual(Music.noteName(587.33, 440), 'D');
		for (const n of [english, german, spn, solfege]) assert.strictEqual(Music.noteName(5000, 440, n), undefined);
	});

	test('the same frequency in each notation', () => {
		assert.deepStrictEqual([english, german, spn, solfege].map((n) => Music.noteName(493.88, 440, n)), ['B', 'H', 'B4', 'Si']);
	});
});
