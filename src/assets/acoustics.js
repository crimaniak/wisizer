// acoustics.js - acoustic model of a whistle or flute: computes finger hole
// positions from the desired notes. No DOM dependencies.
//
// Conventions
// - Lengths are in mm, frequencies in Hz, temperature in °C; all inputs are
//   numbers (parse form text before building a design).
// - Holes are indexed 0..6 from the top (embouchure) end.
// - Positions are measured from the acoustic top of the air column; the
//   distance of a point from the bottom end is tubeLength - position.
// - The textbook symbols of the original Flutomat formulas are given in
//   [brackets] in the comments.

function requireNumbers(values) {
	for (const [name, value] of Object.entries(values))
		if (typeof value !== 'number') throw new TypeError(`${name} must be a number, got ${typeof value}`);
}

class Tube {
	constructor(outDiameter, wall) {
		this._outDiameter = outDiameter;
		this._wall = wall;
	}
	get outDiameter() { return this._outDiameter; }
	get wall() { return this._wall; }
	bore() { return this._outDiameter - 2 * this._wall; }
}

// A finger hole: diameter 0 means no hole (closed).
class Hole {
	constructor(diameter, frequency) {
		requireNumbers({ diameter, frequency });
		this.diameter = diameter;          // [Df]
		this.frequency = frequency;        // [Ff] note sounded when this hole is the highest open one
		Object.freeze(this);
	}
	get isOpen() { return this.diameter > 0; }
}

// The window (whistle) or embouchure hole (flute).
class Embouchure {
	static WHISTLE = 0;                    // design types, in the order of the page's select
	static FLUTE = 1;

	constructor(length, width, wall) {
		requireNumbers({ length, width, wall });
		this.length = length;              // along the tube [Demb1]
		this.width = width;                // across the tube [Demb2]
		this.wall = wall;                  // height of the wall at the edge [Le]
		Object.freeze(this);
	}

	static forDesign(designType, length, width, wall) {
		const Type = designType == Embouchure.WHISTLE ? WhistleEmbouchure : FluteEmbouchure;
		return new Type(length, width, wall);
	}

	// bore area relative to the embouchure opening [Bd]
	boreRatio(bore) { return (bore * bore) / (this.length * this.width); }

	// mean diameter of the opening [De]
	meanDiameter() { return this.length / 2 + this.width / 2; }

	// embouchure correction [Cemb, Xemb]: how far the acoustic top lies above the opening
	correction(bore) { throw new Error('correction() is defined by the embouchure type'); }
}

class WhistleEmbouchure extends Embouchure {
	static COEFF = 0.3;                    // empirical

	correction(bore) {
		return this.boreRatio(bore) * (this.wall + WhistleEmbouchure.COEFF * this.meanDiameter());
	}
}

class FluteEmbouchure extends Embouchure {
	static COEFF = 11.5;                   // empirical

	correction(bore) {
		return this.boreRatio(bore) * FluteEmbouchure.COEFF * this.wall * this.meanDiameter() / (bore + 2 * this.wall);
	}
}

// Everything the user specifies about an instrument.
class WhistleDesign {
	static HOLE_COUNT = 7;
	static THUMB_HOLE = 1;                 // index of the thumb hole

	constructor({ tube, holes, embouchure, endFrequency, calibration = 440, temperature = 25, endEffectFactor = 0.5, tipLength = 0 }) {
		if (!(tube instanceof Tube)) throw new TypeError('tube must be a Tube');
		if (!(embouchure instanceof Embouchure)) throw new TypeError('embouchure must be an Embouchure');
		if (!Array.isArray(holes) || holes.length !== WhistleDesign.HOLE_COUNT || !holes.every((h) => h instanceof Hole))
			throw new TypeError(`holes must be an array of ${WhistleDesign.HOLE_COUNT} Hole objects`);
		requireNumbers({ endFrequency, calibration, temperature, endEffectFactor, tipLength });
		this.tube = tube;
		this.holes = Object.freeze([...holes]);
		this.embouchure = embouchure;
		this.endFrequency = endFrequency;        // all holes closed [Fend]
		this.calibration = calibration;          // frequency of A [Calib]
		this.temperature = temperature;
		this.endEffectFactor = endEffectFactor;  // end correction per bore diameter [EndEfFactor]
		this.tipLength = tipLength;              // extra length above the window
		Object.freeze(this);
	}

	get bore() { return this.tube.bore(); }

	// the same design with one hole resized
	withHoleDiameter(index, diameter) {
		const holes = this.holes.map((h, i) => (i === index ? new Hole(diameter, h.frequency) : h));
		return new WhistleDesign({ ...this, holes });
	}
}

// Results of the calculation (immutable).
class AcousticResult {
	constructor({ soundSpeed, uncorrectedLength, endCorrection, closedHoleCorrection, tubeLength, holePositions, tooLarge, cutoffs, embouchureCorrection }) {
		this.soundSpeed = soundSpeed;                       // mm/s [Vsound]
		this.uncorrectedLength = uncorrectedLength;         // half wavelength of the end note [Xorg]
		this.endCorrection = endCorrection;                 // [Cend]
		this.closedHoleCorrection = closedHoleCorrection;   // sum over all holes [Cclosed]
		this.tubeLength = tubeLength;                       // acoustic top to bottom end [Xend]
		this.holePositions = Object.freeze(holePositions);  // [Xf]
		this.tooLarge = Object.freeze(tooLarge);            // per hole: has no position of its own
		this.cutoffs = Object.freeze(cutoffs);              // cutoff frequency / note frequency [fc]
		this.embouchureCorrection = embouchureCorrection;   // [Xemb]
		Object.freeze(this);
	}

	distanceFromEnd(hole) { return this.tubeLength - this.holePositions[hole]; }

	// false when the hole has no position: it is too large itself, or a hole
	// below it has no position (each hole is placed against the one below)
	hasPosition(hole) { return Number.isFinite(this.holePositions[hole]); }

	// true when the hole itself is too large to sound its note above the hole
	// below it (its position equation has no real solution)
	isTooLarge(hole) { return this.tooLarge[hole]; }
	get embouchureFromEnd() { return this.tubeLength - this.embouchureCorrection; }
	halfWavelength(freq) { return WhistleModel.halfWavelength(this.soundSpeed, freq); }
}

// The calculation. Use WhistleModel.calculate(design); the instance methods
// are the individual steps.
class WhistleModel {
	// Physics
	// speed of sound in dry air: c = c₀·√(T/273.15 K), c₀ = 331.45 m/s at 0 °C
	static SOUND_SPEED_FACTOR = 20055;       // ≈ 331.45/√273.15 × 1000 (mm/s·√K⁻¹)
	static ABS_ZERO_OFFSET = 273.15;         // °C to kelvin (the original page had 270.15, 3 °C off)

	// Hole acoustics
	static HOLE_END_EFFECT = 0.75;           // Air column extends ¾ past hole edge
	static CLOSED_HOLE_COEFF = 0.25;         // Closed hole correction coefficient

	// Optimum bore (empirical)
	static OPTIMUM_BORE_COEFF = 2620;
	static OPTIMUM_BORE_EXP = -5 / 6;

	static calculate(design) { return new WhistleModel(design).calculate(); }

	// speed of sound (mm/s) at given temperature in °C
	static speedOfSound(tempC) {
		return WhistleModel.SOUND_SPEED_FACTOR * Math.sqrt(tempC + WhistleModel.ABS_ZERO_OFFSET);
	}

	// resonating length of an open pipe
	static halfWavelength(soundSpeed, freq) { return soundSpeed * 0.5 / freq; }

	// solve quadratic ax² + bx + c = 0, return smaller root
	static FIT_SEARCH_STEPS = 50;          // bisection steps: the interval shrinks by 2^-50
	static SMALLEST_HOLE = 0.01;           // mm: the smallest diameter tried

	// The largest diameter (mm) at which hole i still has a position, at most
	// its current one; null when even the smallest hole does not fit (e.g.
	// the notes are not set yet). Larger holes sit lower, so the hole fits
	// below a limit diameter and not above it: bisection finds the limit.
	static largestFittingDiameter(design, i) {
		const fits = (d) => WhistleModel.calculate(design.withHoleDiameter(i, d)).hasPosition(i);
		let hi = design.holes[i].diameter;
		if (fits(hi)) return hi;
		let lo = WhistleModel.SMALLEST_HOLE;
		if (!fits(lo)) return null;
		for (let step = 0; step < WhistleModel.FIT_SEARCH_STEPS; step++) {
			const mid = (lo + hi) / 2;
			if (fits(mid)) lo = mid; else hi = mid;
		}
		return lo;
	}

	static solveQuadratic(a, b, c) { return (-b - Math.sqrt(b * b - 4 * a * c)) / (2 * a); }

	// indexes from..to inclusive (empty when from > to)
	static range(from, to) {
		return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
	}

	// bore that suits a given lowest note (empirical)
	static optimumBore(endFrequency) {
		return WhistleModel.OPTIMUM_BORE_COEFF * Math.pow(endFrequency, WhistleModel.OPTIMUM_BORE_EXP);
	}

	constructor(design) {
		this.design = design;
		this.holes = design.holes;
		this.bore = design.bore;
		this.wall = design.tube.wall;
		this.soundSpeed = WhistleModel.speedOfSound(design.temperature);
	}

	get lastHole() { return this.holes.length - 1; }

	halfWavelength(freq) { return WhistleModel.halfWavelength(this.soundSpeed, freq); }

	// effective wall thickness at an open hole [te]
	effectiveWall(i) {
		return this.wall + WhistleModel.HOLE_END_EFFECT * this.holes[i].diameter;
	}

	// squared ratio of hole diameter to bore diameter
	holeDiameterRatio(i) {
		return (this.holes[i].diameter / this.bore) ** 2;
	}

	// correction for closed hole i [Cc]
	closedHoleCorrection(i) {
		return WhistleModel.CLOSED_HOLE_COEFF * this.wall * this.holeDiameterRatio(i);
	}

	// sum of closed hole corrections for holes from..to inclusive
	closedHoleCorrectionSum(from, to) {
		return WhistleModel.range(from, to).reduce((sum, i) => sum + this.closedHoleCorrection(i), 0);
	}

	// [Cend] how far the air column reaches past the open bottom end. The
	// default factor 0.5 × bore is larger than the textbook 0.3066 × bore
	// (0.6133 × radius, Levine & Schwinger) of Kosel's Flutomat on purpose: the
	// formulas leave out the friction at the bore wall, which lowers every note
	// (about 18 cents in a 13 mm bore), and the longer end correction makes up
	// for it. Checked against a transfer-matrix model with wall losses
	// (tools/tmm_check.py): with 0.5 the notes land within about ±10 cents of
	// the bottom note, with 0.3066 they come out 6–29 cents sharp.
	endCorrection() {
		return this.design.endEffectFactor * this.bore;
	}

	// resonating length for hole i's note, less the closed holes above it
	effectiveLength(i) {
		return this.halfWavelength(this.holes[i].frequency) - this.closedHoleCorrectionSum(0, i - 1);
	}

	// the already positioned hole below hole i that its position is solved against
	lowerNeighbour(i) {
		return i + 1 === WhistleDesign.THUMB_HOLE ? i + 2 : i + 1;
	}

	// position of the lowest hole, solved against the open tube end
	lowestHolePosition(tubeLength) {
		const i = this.lastHole;
		if (!this.holes[i].isOpen) return tubeLength;
		const L = this.effectiveLength(i);
		const a = this.holeDiameterRatio(i);
		const b = -(tubeLength + L) * a;
		const c = tubeLength * L * a + this.effectiveWall(i) * (L - tubeLength);
		return WhistleModel.solveQuadratic(a, b, c);
	}

	// position of hole i, solved against the open hole below it (positions
	// holds the holes below); a closed hole takes the position of the hole below
	holePosition(i, positions) {
		if (!this.holes[i].isOpen) return positions[i + 1];
		const L = this.effectiveLength(i);
		const teRatio = this.effectiveWall(i) / this.holeDiameterRatio(i);
		const below = positions[this.lowerNeighbour(i)];
		const b = -below - 3 * L + teRatio;
		const c = below * (L - teRatio) + L * L;
		return WhistleModel.solveQuadratic(2, b, c);
	}

	// cutoff frequency of hole i relative to its note [fc]; 0 for a closed hole.
	// The spacing reaches to the open hole below, the one the position is
	// solved against (past the thumb hole for the top hole; past closed holes,
	// which take the position of the hole below), or to the tube end.
	cutoff(i, positions, tubeLength) {
		const hole = this.holes[i];
		if (!hole.isOpen) return 0;
		const below = this.lowerNeighbour(i);
		const spacing = (below > this.lastHole ? tubeLength : positions[below]) - positions[i];
		const fc = this.soundSpeed / 2 / Math.PI * hole.diameter / this.bore / Math.sqrt(this.effectiveWall(i) * spacing);
		return fc / hole.frequency;
	}

	calculate() {
		const uncorrectedLength = this.halfWavelength(this.design.endFrequency);
		const endCorrection = this.endCorrection();
		const closedHoleCorrection = this.closedHoleCorrectionSum(0, this.lastHole);
		const tubeLength = uncorrectedLength - endCorrection - closedHoleCorrection;

		// holes are positioned bottom-up: each one is solved against the hole
		// below (the lowest one against the tube end); an open hole is too
		// large when that position is known but its own equation has no solution
		const positions = new Array(this.holes.length);
		const tooLarge = new Array(this.holes.length).fill(false);
		const place = (i, below, position) => {
			positions[i] = position;
			tooLarge[i] = this.holes[i].isOpen && Number.isFinite(below) && Number.isNaN(position);
		};
		place(this.lastHole, tubeLength, this.lowestHolePosition(tubeLength));
		for (let i = this.lastHole - 1; i >= 0; i--)
			place(i, positions[this.lowerNeighbour(i)], this.holePosition(i, positions));

		return new AcousticResult({
			soundSpeed: this.soundSpeed,
			uncorrectedLength,
			endCorrection,
			closedHoleCorrection,
			tubeLength,
			holePositions: positions,
			tooLarge,
			cutoffs: this.holes.map((_, i) => this.cutoff(i, positions, tubeLength)),
			embouchureCorrection: this.design.embouchure.correction(this.bore),
		});
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { Tube, Hole, Embouchure, WhistleEmbouchure, FluteEmbouchure, WhistleDesign, AcousticResult, WhistleModel };
}
