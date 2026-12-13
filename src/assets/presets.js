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

	// steps per unit that hole diameters are rounded to
	holeSteps(unit) { return this.snapHolesToDrillSizes ? unit.holeStepsPerUnit : unit.stepsPerUnit; }

	// sizes for a tube, in the given unit system, rounded for the form
	apply(tube, unit) {
		const bore = tube.bore();
		const holeSteps = this.holeSteps(unit);
		return {
			embouchureWall: unit.round(this.embouchureWall(tube)),
			embouchureLength: unit.round(bore * this.embouchureLength),
			embouchureWidth: unit.round(bore * this.embouchureWidth),
			holeDiameters: this.holeRatios.map((ratio) => unit.round(bore * ratio, holeSteps)),
		};
	}
}

// Standard tubes the user can pick from (see tube_sizes.json and
// common_tubing.json); sizes are in mm. Any other tube can still be entered.
class TubeCatalog {
	constructor({ tubes, materials }) {
		for (const t of tubes)
			if (typeof t.name !== 'string' || typeof t.material !== 'string' ||
				typeof t.outerDiameter !== 'number' || typeof t.wall !== 'number' ||
				!(t.wall > 0) || !(t.outerDiameter > 2 * t.wall))
				throw new TypeError(`invalid tube: ${JSON.stringify(t)}`);
		if (new Set(tubes.map((t) => t.name)).size !== tubes.length)
			throw new TypeError('tube names must be unique');
		this.tubes = Object.freeze(tubes.map((t) => Object.freeze({ ...t })));
		this.materials = Object.freeze(Object.fromEntries(materials.map((m) =>
			[m.material, Object.freeze({ advantages: [...m.advantages], disadvantages: [...m.disadvantages] })])));
		Object.freeze(this);
	}

	// tubes grouped by material, in catalog order
	groups() {
		const byMaterial = new Map();
		for (const t of this.tubes) {
			if (!byMaterial.has(t.material)) byMaterial.set(t.material, []);
			byMaterial.get(t.material).push(t);
		}
		return [...byMaterial].map(([material, tubes]) => ({ material, tubes }));
	}

	find(name) { return this.tubes.find((t) => t.name === name); }

	// a tube's size in a unit system, as written to the form
	sizeIn(tube, unit) {
		const steps = unit.tubeStepsPerUnit;
		return { outDiameter: unit.round(tube.outerDiameter, steps), wall: unit.round(tube.wall, steps) };
	}

	// the catalog tube with exactly this size as shown in the form, if any
	match(outDiameter, wall, unit) {
		return this.tubes.find((t) => {
			const size = this.sizeIn(t, unit);
			return size.outDiameter === outDiameter && size.wall === wall;
		});
	}

	// one-line pros and cons of a material, or '' when unknown
	materialNote(material) {
		const info = this.materials[material];
		if (!info) return '';
		return `${material} — pros: ${info.advantages.join(', ')}; cons: ${info.disadvantages.join(', ')}`;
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
	module.exports = { SizingRule, TubeCatalog, Presets };
}
