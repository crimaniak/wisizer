// music.js - pitch utilities and intonations: note frequencies, cents,
// note names and the scales the holes are tuned to. No DOM dependencies.
//
// Pitches are numbered like MIDI codes but one octave lower: A4 = 57
// (standard MIDI has A4 = 69).

// A scale: frequencies of the 7 hole notes (top hole first) and the end note.
class Intonation {
	constructor(name) {
		this.name = name;
	}
	// frequencies for a key (the end note's pitch number) at calibration calib
	scale(keyMidi, calib) { throw new Error('scale() is defined by the intonation type'); }
}

// Each note is a frequency ratio above the key note.
class RatioIntonation extends Intonation {
	constructor(name, ratios) {
		super(name);
		this.ratios = Object.freeze(ratios);
		Object.freeze(this);
	}
	scale(keyMidi, calib) {
		const keyFreq = Music.midiToFreq(keyMidi, calib);
		return this.ratios.map((ratio) => keyFreq * ratio);
	}
}

// Each note is a whole number of equal-tempered semitones above the key note.
class TemperedIntonation extends Intonation {
	constructor(name, semitones) {
		super(name);
		this.semitones = Object.freeze(semitones);
		Object.freeze(this);
	}
	scale(keyMidi, calib) {
		return this.semitones.map((s) => Music.midiToFreq(keyMidi + s, calib));
	}
}

class Music {
	static SEMITONES_PER_OCTAVE = 12;
	static CENTS_PER_SEMITONE = 100;
	static MIDI_A4 = 57;                     // pitch number of A4 (the calibration note)
	static LOG2_INV = 1.442741049;           // ≈ 1/ln(2) (legacy approximation of 1.442695…)
	static SEMITONE_RATIO = 1.0293;          // ≈ 2^(1/24) — ratio for 50 cents
	static NOTE_NAMES = Object.freeze(['A', 'Bb', 'B', 'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#']);

	// In the order of the page's intonation select.
	static INTONATIONS = Object.freeze([
		new RatioIntonation('Just', [15 / 8, 16 / 9, 5 / 3, 3 / 2, 4 / 3, 5 / 4, 9 / 8, 1]),
		// Helmholtz-Barthold traditional
		new RatioIntonation('HB-trad', [1.866066, 1.777778, 1.679720, 1.498380, 1.333333, 1.254890, 1.123790, 1]),
		// major scale: 7th, flat 7th (thumb hole), 6th, 5th, 4th, 3rd, 2nd, key
		new TemperedIntonation('ET', [11, 10, 9, 7, 5, 4, 2, 0]),
	]);

	// equal-tempered frequency of a pitch number, A4 tuned to calib
	static midiToFreq(midi, calib) {
		return calib * 2 ** ((midi - Music.MIDI_A4) / Music.SEMITONES_PER_OCTAVE);
	}

	// deviation of f from the nearest equal-tempered note, in whole cents
	// (at exactly ±50 cents the sign comes out inverted: Math.round(0.5) is 1)
	static centsOffset(f, calib) {
		const semitones = Music.SEMITONES_PER_OCTAVE * Music.LOG2_INV * Math.log(f / calib);
		return Math.round(Music.CENTS_PER_SEMITONE * (semitones - Math.round(semitones)));
	}

	// text with an explicit + for positive numbers: '+5', '-5', '0'
	static formatSigned(n) {
		return n > 0 ? '+' + n : String(n);
	}

	// Shifts f by whole octaves towards the octave above low. Only goes one
	// octave down and three up, so frequencies outside that window stay out of it.
	static normalizeOctave(f, low) {
		if (f < low / 4) return f * 8;
		if (f < low / 2) return f * 4;
		if (f < low) return f * 2;
		if (f > 2 * low) return f / 2;
		return f;
	}

	// name of the note nearest to f, or undefined when out of range
	static noteName(f, calib) {
		const low = calib / Music.SEMITONE_RATIO;      // a quarter tone below A
		const high = calib * Music.SEMITONE_RATIO;     // a quarter tone above A
		const shifted = Music.normalizeOctave(f, low);
		return Music.NOTE_NAMES.find((_, semitone) => {
			const step = Math.pow(2, semitone / Music.SEMITONES_PER_OCTAVE);
			return shifted > low * step && shifted < high * step;
		});
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { Music, Intonation, RatioIntonation, TemperedIntonation };
}
