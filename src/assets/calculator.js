// calculator.js - Pure calculation class for whistle/flute hole positioning
// No DOM dependencies - fully testable

class Tube {
	constructor(outDiameter, wall) {
		this._outDiameter = outDiameter;
		this._wall = wall;
	}
	get outDiameter() { return this._outDiameter; }
	get wall() { return this._wall; }
	bore() { return this._outDiameter - 2 * this._wall; }
}

class Calculator {
	// Physics
	static SOUND_SPEED_FACTOR = 20055;       // ≈ 331.3/√273.15 × 1000 (mm/s·√K⁻¹)
	static ABS_ZERO_OFFSET = 270.15;         // Temperature offset to Kelvin (empirical)

	// Hole acoustics
	static HOLE_END_EFFECT = 0.75;           // Air column extends ¾ past hole edge
	static CLOSED_HOLE_COEFF = 0.25;         // Closed hole correction coefficient

	// Embouchure correction (empirical)
	static WHISTLE_EMBOUCHURE_COEFF = 0.3;
	static FLUTE_EMBOUCHURE_COEFF = 11.5;

	// Instrument layout: holes are numbered 1..7 from the top (embouchure) end
	static HOLE_COUNT = 7;
	static THUMB_HOLE = 2;                   // skipped when positioning the hole above it

	// Music theory
	static SEMITONES_PER_OCTAVE = 12;
	static CENTS_PER_SEMITONE = 100;
	static MIDI_A4 = 57;                     // MIDI code for A4 (440 Hz)
	static LOG2_INV = 1.442741049;           // ≈ 1/ln(2) (legacy approximation of 1.442695…)
	static SEMITONE_RATIO = 1.0293;          // ≈ 2^(1/24) — ratio for 50 cents
	static CENT_RATIO = 1.00057778950655;    // ≈ 2^(1/1200) — ratio for 1 cent
	static NOTE_NAMES = ['A', 'Bb', 'B', 'C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#'];

	// Optimum bore (empirical)
	static OPTIMUM_BORE_COEFF = 2620;
	static OPTIMUM_BORE_EXP = -5 / 6;

	constructor() {
		this._holeCount = Calculator.HOLE_COUNT;
		this._tube = null;
		this._Df = new Array(10);
		this._Demb1 = 0;
		this._Demb2 = 0;
		this._Ff = new Array(10);
		this._Fend = 0;
		this._Calib = 440;
		this._EndEfFactor = 0.5;
		this._TipLength = 0;
		this._embWall = 0;
		this._designType = 0;
		this._temperature = 25;

		this._Vsound = 0;
		this._Xend = 0;
		this._Xf = new Array(10);
		this._Xemb = 0;
		this._Cend = 0;
		this._Cclosed = 0;
		this._Xorg = 0;
	}

	// --- Setters (inputs) ---
	set tube(t) { this._tube = t; }
	setHoleDiameters(arr) { for (let i = 0; i < arr.length; i++) this._Df[i] = arr[i]; }
	setEmbouchureDiameters(d1, d2) { this._Demb1 = d1; this._Demb2 = d2; }
	setHoleFrequencies(arr) { for (let i = 0; i < arr.length; i++) this._Ff[i] = arr[i]; }
	set endFrequency(f) { this._Fend = f; }
	set calibration(c) { this._Calib = c; }
	set endEffectFactor(f) { this._EndEfFactor = f; }
	set tipLength(l) { this._TipLength = l; }
	set embWall(w) { this._embWall = w; }
	set designType(t) { this._designType = t; }
	set temperature(c) { this._temperature = c; }

	// --- Getters (results) ---
	get Vsound() { return this._Vsound; }
	get Xend() { return this._Xend; }
	get Xf() { return this._Xf; }
	get Xemb() { return this._Xemb; }
	get Xorg() { return this._Xorg; }
	get Cend() { return this._Cend; }
	get Cclosed() { return this._Cclosed; }
	get bore() { return this._tube ? this._tube.bore() : 0; }
	get holeCount() { return this._holeCount; }
	get tube() { return this._tube; }
	get Df() { return this._Df; }
	get Ff() { return this._Ff; }
	get Fend() { return this._Fend; }
	get Demb1() { return this._Demb1; }
	get Demb2() { return this._Demb2; }
	get Calib() { return this._Calib; }
	get TipLength() { return this._TipLength; }
	get EndEfFactor() { return this._EndEfFactor; }
	get temperature() { return this._temperature; }
	get embWall() { return this._embWall; }
	get designType() { return this._designType; }

	// effective wall thickness at open finger holes
	te(n) {
		return (1.0 * this._tube.wall) + (Calculator.HOLE_END_EFFECT * this._Df[n]);
	}

	// squared ratio of hole diameter to bore diameter
	holeDiameterRatio(n) {
		const bore = this._tube.bore();
		return (this._Df[n] / bore) ** 2;
	}

	// half wavelength (open pipe resonating length) at given frequency
	halfWavelength(freq) { return this._Vsound * 0.5 / freq; }

	// solve quadratic ax² + bx + c = 0, return smaller root
	static solveQuadratic(a, b, c) { return (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a); }

	// speed of sound (mm/s) at given temperature in °C
	static speedOfSound(tempC) {
		return Calculator.SOUND_SPEED_FACTOR * Math.sqrt(Number(tempC) + Calculator.ABS_ZERO_OFFSET);
	}

	// hole numbers from..to inclusive (empty when from > to)
	static holeRange(from, to) {
		return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
	}

	// closed hole correction for tone hole n
	Cc(n) {
		return Calculator.CLOSED_HOLE_COEFF * this._tube.wall * this.holeDiameterRatio(n);
	}

	// sum of closed hole corrections for holes from..to inclusive
	closedCorrectionSum(from, to) {
		return Calculator.holeRange(from, to).reduce((sum, n) => sum + this.Cc(n), 0);
	}

	// end correction
	CendCalc() {
		return this._EndEfFactor * this._tube.bore();
	}

	// embouchure correction
	Cemb() {
		const bore = this._tube.bore();
		const Le = this._embWall;
		const Bd = (bore * bore) / (this._Demb1 * this._Demb2);
		const De = this._Demb1 / 2 + this._Demb2 / 2;
		if (this._designType == 0)
			return Bd * (1 * Le + Calculator.WHISTLE_EMBOUCHURE_COEFF * De);
		return Bd * Calculator.FLUTE_EMBOUCHURE_COEFF * Le * De / (1 * bore + 2 * Le);
	}

	// cutoff frequency (relative to the hole's note frequency)
	fc(n) {
		if (this._Df[n] == 0) return 0;
		const bore = this._tube.bore();
		let spacing;
		if (n == this._holeCount) spacing = this._Xend - this._Xf[this._holeCount];
		else if (this._Df[n + 1] > 0) spacing = this._Xf[n + 1] - this._Xf[n];
		else spacing = this._Xf[n + 2] - this._Xf[n];
		const a = this._Vsound / 2 / Math.PI * this._Df[n] / bore / Math.sqrt(this.te(n) * spacing);
		return a / this._Ff[n];
	}

	// resonating length for hole n's note, less the closed holes above it
	effectiveLength(n) {
		return this.halfWavelength(this._Ff[n]) - this.closedCorrectionSum(1, n - 1);
	}

	// the already positioned hole below hole n that its position is solved against
	lowerNeighbour(n) {
		return n + 1 === Calculator.THUMB_HOLE ? n + 2 : n + 1;
	}

	// position of the lowest hole, solved against the open tube end
	lowestHolePosition() {
		const n = this._holeCount;
		if (this._Df[n] == 0) return this._Xend;
		const L = this.effectiveLength(n);
		const a = this.holeDiameterRatio(n);
		const b = -(this._Xend + L) * a;
		const c = this._Xend * L * a + this.te(n) * (L - this._Xend);
		return Calculator.solveQuadratic(a, b, c);
	}

	// position of hole n, solved against the open hole below it;
	// a closed hole takes the position of the hole below
	holePosition(n) {
		if (this._Df[n] == 0) return this._Xf[n + 1];
		const L = this.effectiveLength(n);
		const teRatio = this.te(n) / this.holeDiameterRatio(n);
		const below = this._Xf[this.lowerNeighbour(n)];
		const b = -below - 3 * L + teRatio;
		const c = below * (L - teRatio) + L * L;
		return Calculator.solveQuadratic(2, b, c);
	}

	// main calculation: hole locations measured from bottom end
	calculateHoleDistances() {
		this._Vsound = Calculator.speedOfSound(this._temperature);
		this._Xorg = this.halfWavelength(this._Fend);
		this._Cend = this.CendCalc();
		this._Cclosed = this.closedCorrectionSum(1, this._holeCount);
		this._Xend = this._Xorg - this._Cend - this._Cclosed;

		// holes are positioned bottom-up: each one is solved against the hole below
		this._Xf[this._holeCount] = this.lowestHolePosition();
		for (let n = this._holeCount - 1; n >= 1; n--)
			this._Xf[n] = this.holePosition(n);

		this._Xemb = this.Cemb();
	}

	// --- Pure utility (static, no state) ---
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

	static optimumBore(freqEnd) {
		return Calculator.OPTIMUM_BORE_COEFF * Math.pow(freqEnd, Calculator.OPTIMUM_BORE_EXP);
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { Tube, Calculator };
}
