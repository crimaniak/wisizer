// units.js - unit systems for displaying and entering lengths, and
// temperature conversion. The model works in mm; the page shows lengths in
// the unit system the user selects. No DOM dependencies.

class UnitSystem {
	constructor({ name, mmPerUnit, stepsPerUnit, holeStepsPerUnit, tubeStepsPerUnit, suffix, label }) {
		this.name = name;
		this.mmPerUnit = mmPerUnit;
		this.stepsPerUnit = stepsPerUnit;          // display precision: 10 → 0.1
		this.holeStepsPerUnit = holeStepsPerUnit;  // default hole sizes snap to drill sizes
		this.tubeStepsPerUnit = tubeStepsPerUnit;  // catalog tube sizes keep their precision
		this.suffix = suffix;                      // appended to result fields
		this.label = label;                        // unit name shown next to a value
		Object.freeze(this);
	}

	// a value entered in this unit (number or form text), in mm
	toMm(value) { return this.mmPerUnit * value; }

	// a length in mm, in this unit (unrounded)
	fromMm(mm) { return mm / this.mmPerUnit; }

	// a length in mm, in this unit, rounded to steps per unit (default: display precision)
	round(mm, steps = this.stepsPerUnit) { return Math.round(steps / this.mmPerUnit * mm) / steps; }
	// rounded down instead of to the nearest step
	floor(mm, steps = this.stepsPerUnit) { return Math.floor(steps / this.mmPerUnit * mm) / steps; }

	// a value already in this unit, rounded to display precision
	roundValue(value) { return Math.round(this.stepsPerUnit * value) / this.stepsPerUnit; }

	// a length in mm as result text: rounded, with the unit suffix
	format(mm) { return this.round(mm) + this.suffix; }

	static METRIC = new UnitSystem({ name: 'metric', mmPerUnit: 1, stepsPerUnit: 10, holeStepsPerUnit: 2, tubeStepsPerUnit: 100, suffix: '', label: 'mm' });
	static IMPERIAL = new UnitSystem({ name: 'imperial', mmPerUnit: 25.4, stepsPerUnit: 1000, holeStepsPerUnit: 1000, tubeStepsPerUnit: 10000, suffix: '"', label: '"' });

	// In the order of the page's unit select.
	static ALL = Object.freeze([UnitSystem.METRIC, UnitSystem.IMPERIAL]);
}

const Temperature = Object.freeze({
	celsiusToFahrenheit: (c) => Number(c) * 9 / 5 + 32,
	fahrenheitToCelsius: (f) => (Number(f) - 32) * 5 / 9,
});

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { UnitSystem, Temperature };
}
