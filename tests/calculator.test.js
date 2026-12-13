const { test, describe } = require('node:test');
const assert = require('node:assert');
const { Calculator } = require('../src/assets/calculator.js');

describe('Calculator (pitch utilities)', () => {
	describe('constants', () => {
		test('music theory constants', () => {
			assert.strictEqual(Calculator.SEMITONES_PER_OCTAVE, 12);
			assert.strictEqual(Calculator.CENTS_PER_SEMITONE, 100);
			assert.strictEqual(Calculator.NOTE_NAMES.length, 12);
			assert.strictEqual(Calculator.MIDI_A4, 57);
			assert.strictEqual(Calculator.LOG2_INV, 1.442741049);
			assert.strictEqual(Calculator.SEMITONE_RATIO, 1.0293);
			assert.strictEqual(Calculator.CENT_RATIO, 1.00057778950655);
		});
	});

	describe('static utilities', () => {
		describe('midiCodeToFreq', () => {
			test('A4 (MIDI 57) maps to the calibration frequency', () => {
				assert.strictEqual(Calculator.midiCodeToFreq(57, 440), 440);
				assert.strictEqual(Calculator.midiCodeToFreq(57, 442), 442);
			});

			test('one octave above A4 doubles the frequency', () => {
				assert.ok(Math.abs(Calculator.midiCodeToFreq(69, 440) - 880) < 1e-6);
			});

			test('one octave below A4 halves the frequency', () => {
				assert.ok(Math.abs(Calculator.midiCodeToFreq(45, 440) - 220) < 1e-6);
			});

			test('A3, A5 and A6 landmarks', () => {
				assert.ok(Math.abs(Calculator.midiCodeToFreq(45, 440) - 220) < 1e-6);
				assert.ok(Math.abs(Calculator.midiCodeToFreq(81, 440) - 1760) < 1e-3);
			});
		});

		describe('centsDiff', () => {
			test('identical frequency yields 0', () => {
				assert.strictEqual(Calculator.centsDiff(440, 440), 0);
			});

			test('exactly one semitone above yields 0 (diff is within semitone)', () => {
				assert.strictEqual(Calculator.centsDiff(440 * 2 ** (1 / 12), 440), 0);
			});

			test('rounds to nearest cent with +/- sign prefix', () => {
				assert.strictEqual(Calculator.centsDiff(440.5, 440), '+2');
				assert.strictEqual(Calculator.centsDiff(439.5, 440), '-2');
				assert.strictEqual(Calculator.centsDiff(440 * 2 ** (10 / 1200), 440), '+10');
				assert.strictEqual(Calculator.centsDiff(440 * 2 ** (-10 / 1200), 440), '-10');
			});

			test('at +/- 50 cents the sign is inverted (legacy quirk)', () => {
				// 50 cents is the mid-point of the semitone; Math.round(0.5) rounds up
				// in JS, producing a negative diff for +50c and positive for -50c.
				assert.strictEqual(Calculator.centsDiff(440 * 2 ** (50 / 1200), 440), '-50');
				assert.strictEqual(Calculator.centsDiff(440 * 2 ** (-50 / 1200), 440), '+50');
			});
		});

		describe('freq2Note', () => {
			const calib = 440;
			test('maps the chromatic scale within one octave', () => {
				const expected = {
					440: 'A', 466: 'Bb', 494: 'B', 523: 'C', 554: 'C#',
					587: 'D', 622: 'Eb', 659: 'E', 698: 'F', 740: 'F#',
					784: 'G', 831: 'G#'
				};
				for (const [freq, note] of Object.entries(expected))
					assert.strictEqual(Calculator.freq2Note(+freq, calib), note, `freq ${freq}`);
			});

			test('octave multiplication normalisation', () => {
				assert.strictEqual(Calculator.freq2Note(880, calib), 'A');
				assert.strictEqual(Calculator.freq2Note(220, calib), 'A');
				assert.strictEqual(Calculator.freq2Note(110, calib), 'A');
			});

			test('octave-multiplying branches', () => {
				assert.strictEqual(Calculator.freq2Note(100, calib), 'G'); // x8
				assert.strictEqual(Calculator.freq2Note(200, calib), 'G'); // x4
				assert.strictEqual(Calculator.freq2Note(400, calib), 'G'); // x2
			});

			test('octave-dividing branch', () => {
				assert.strictEqual(Calculator.freq2Note(900, calib), 'A'); // /2
			});

			test('out-of-range frequencies return undefined', () => {
				assert.strictEqual(Calculator.freq2Note(3520, calib), undefined);
				assert.strictEqual(Calculator.freq2Note(1760, calib), undefined);
				assert.strictEqual(Calculator.freq2Note(5, calib), undefined);
			});

			test('honours the calibration reference', () => {
				assert.strictEqual(Calculator.freq2Note(442, 442), 'A');
				// 880 is above the normalized octave band, so it falls through to 440 -> A
				assert.strictEqual(Calculator.freq2Note(880, 442), 'A');
				assert.strictEqual(Calculator.freq2Note(466, 442), 'Bb'); // 442-calibrated Bb
			});
		});

		describe('raiseFreq / lowerFreq', () => {
			test('raiseFreq nudges up ~1 cent then rounds to 0.1 Hz', () => {
				assert.strictEqual(Calculator.raiseFreq(440), 440.3);
				assert.strictEqual(Calculator.raiseFreq(587.33), 587.7);
			});

			test('lowerFreq nudges down ~1 cent', () => {
				assert.strictEqual(Calculator.lowerFreq(440.3), 440);
				assert.strictEqual(Calculator.lowerFreq(587.64), 587.3);
			});

			test('round-trip raise then lower restores the value', () => {
				assert.strictEqual(Calculator.lowerFreq(Calculator.raiseFreq(494)), 494);
				assert.strictEqual(Calculator.lowerFreq(Calculator.raiseFreq(523.25)), 523.3);
			});
		});
	});
});
