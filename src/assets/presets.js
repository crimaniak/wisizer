// presets.js - default tube sizes per key and default embouchure / hole
// sizes derived from a tube. No DOM dependencies.

// How to derive default embouchure and hole sizes from a tube.
class SizingRule {
	constructor({ holeRatios, embouchureLength, embouchureWidth, embouchureWall, snapHolesToDrillSizes }) {
		this.holeRatios = Object.freeze(holeRatios);  // hole diameter / bore, top hole first
		this.embouchureLength = embouchureLength;     // / bore
		this.embouchureWidth = embouchureWidth;       // / bore
		this.embouchureWall = embouchureWall;         // (tube) => wall height in mm
		this.snapHolesToDrillSizes = snapHolesToDrillSizes;
		Object.freeze(this);
	}

	// sizes for a tube, in the given unit system, rounded for the form
	apply(tube, unit) {
		const bore = tube.bore();
		const holeSteps = this.snapHolesToDrillSizes ? unit.holeStepsPerUnit : unit.stepsPerUnit;
		return {
			embouchureWall: unit.round(this.embouchureWall(tube)),
			embouchureLength: unit.round(bore * this.embouchureLength),
			embouchureWidth: unit.round(bore * this.embouchureWidth),
			holeDiameters: this.holeRatios.map((ratio) => unit.round(bore * ratio, holeSteps)),
		};
	}
}

const Presets = Object.freeze({
	// When the user enters a tube size.
	TUBE_SIZING: new SizingRule({
		holeRatios: [0.39, 0.36, 0.46, 0.43, 0.36, 0.57, 0.54],
		embouchureLength: 0.31,
		embouchureWidth: 0.62,
		embouchureWall: (tube) => tube.bore() * 0.16,
		snapHolesToDrillSizes: true,
	}),

	// When the user picks a key (which also picks the tube).
	KEY_SIZING: new SizingRule({
		holeRatios: [0.39, 0.39, 0.46, 0.43, 0.36, 0.57, 0.50],
		embouchureLength: 0.32,
		embouchureWidth: 0.57,
		embouchureWall: (tube) => 2 * tube.wall,
		snapHolesToDrillSizes: false,
	}),

	// Common tube sizes, smallest first, in each unit system's own units.
	TUBES: Object.freeze({
		metric: Object.freeze({
			outDiameters: [12, 13, 14, 15, 16, 16.6, 18, 19, 20, 22.2, 25.4, 28, 30, 32, 35],
			walls: [1, 1, 1, 1, 1, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1, 1, 1.2, 1.2],
		}),
		imperial: Object.freeze({
			outDiameters: [15/32, 1/2, 9/16, 19/32, 5/8, 21/32, 11/16, 3/4, 13/16, 7/8, 1, 9/8, 5/4, 11/8, 3/2],
			walls: Array(15).fill(3/64),
		}),
	}),

	// Key select index ranges [first, last, tube size index]: higher keys get thinner tubes.
	KEY_TUBES: Object.freeze([
		[0, 1, 0], [2, 3, 1], [4, 5, 2], [6, 7, 3], [8, 9, 4],
		[10, 11, 6], [12, 13, 8], [14, 16, 9], [17, 19, 10],
		[20, 21, 11], [22, 25, 12], [26, 28, 13], [29, 32, 14],
	]),

	// tube size index for a key select index
	tubeSizeIndex(keyIndex) {
		const range = Presets.KEY_TUBES.find(([first, last]) => keyIndex >= first && keyIndex <= last);
		return range ? range[2] : 0;
	},

	// default tube for a key, in the unit system's own units, rounded for the form
	tubeForKey(keyIndex, unit) {
		const sizes = Presets.TUBES[unit.name];
		const i = Presets.tubeSizeIndex(keyIndex);
		return { outDiameter: unit.roundValue(sizes.outDiameters[i]), wall: unit.roundValue(sizes.walls[i]) };
	},
});

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { SizingRule, Presets };
}
