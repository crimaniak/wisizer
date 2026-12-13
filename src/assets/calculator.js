// calculator.js - pitch utilities: note frequencies, cents and note names.
// No DOM dependencies. (The acoustic calculation is in acoustics.js.)

class Calculator {
	// Music theory
	static SEMITONES_PER_OCTAVE = 12;
	static CENTS_PER_SEMITONE = 100;
	static MIDI_A4 = 57;                     // MIDI code for A4 (440 Hz)
	static LOG2_INV = 1.442741049;           // ≈ 1/ln(2) (legacy approximation of 1.442695…)
	static SEMITONE_RATIO = 1.0293;          // ≈ 2^(1/24) — ratio for 50 cents
	static CENT_RATIO = 1.00057778950655;    // ≈ 2^(1/1200) — ratio for 1 cent
	static NOTE_NAMES = ['A', 'Bb', 'B', 'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#'];

	static midiCodeToFreq(midiCode, calib) {
		return calib * Math.pow(Math.pow(2.0, 1.0 / Calculator.SEMITONES_PER_OCTAVE), midiCode - Calculator.MIDI_A4);
	}

	static centsDiff(f, calib) {
		let cv = Calculator.SEMITONES_PER_OCTAVE * Calculator.LOG2_INV * Math.log(f / calib);
		cv = Calculator.CENTS_PER_SEMITONE * (cv - Math.round(cv));
		cv = Math.round(cv);
		if (cv < 0) { cv = -1 * cv; cv = '-' + cv.toString(); }
		if (cv > 0) cv = '+' + cv.toString();
		return cv;
	}

	static freq2Note(f, calib) {
		const a = calib / Calculator.SEMITONE_RATIO;
		const b = calib * Calculator.SEMITONE_RATIO;
		// shift into the octave above a (only one octave down: higher notes give undefined)
		if (f < a / 4) f = f * 8;
		else if (f < a / 2) f = f * 4;
		else if (f < a) f = f * 2;
		else if (f > 2 * a) f = f / 2;
		return Calculator.NOTE_NAMES.find((_, semitone) => {
			const step = Math.pow(2, semitone / Calculator.SEMITONES_PER_OCTAVE);
			return f > a * step && f < b * step;
		});
	}

	static raiseFreq(f) {
		return Math.round(f * Calculator.CENT_RATIO * 10) / 10;
	}

	static lowerFreq(f) {
		return Math.round(f / Calculator.CENT_RATIO * 10) / 10;
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { Calculator };
}
