// form-adapter.js - the only code that knows the page form's field names:
// reads the form into model objects and writes results back as text.

class FormAdapter {
	// Finger spacing fields: distance between two holes (0-based, top first).
	// A spacing to a hole that is closed shows 0.
	static SPACINGS = Object.freeze([
		{ field: 'spacing1', from: 0, to: 2 },
		{ field: 'spacing2', from: 0, to: 1, ifOpen: 1 },
		{ field: 'spacing3', from: 2, to: 3 },
		{ field: 'spacing4', from: 0, to: 3 },
		{ field: 'spacing5', from: 4, to: 5 },
		{ field: 'spacing6', from: 5, to: 6 },
		{ field: 'spacing7', from: 4, to: 6 },
	]);

	// Fields grouped by what a change to them means.
	static KEY_FIELDS = Object.freeze(['convert', 'calib', 'key', 'intonation']);
	static TUBE_FIELDS = Object.freeze(['OuterDiam', 'wall']);
	static DESIGN_FIELDS = Object.freeze([
		'design', 'diamEmb1', 'diamEmb2', 'embWall', 'tipLength', 'freqEnd', 'endEfFactor',
		...FormAdapter.holeFields('freq'), ...FormAdapter.holeFields('diam'),
	]);

	// every field the user enters a value in (tempF and the tube picker follow from others)
	static get INPUT_FIELDS() {
		return [...FormAdapter.KEY_FIELDS, 'notation', ...FormAdapter.TUBE_FIELDS, ...FormAdapter.DESIGN_FIELDS, 'tempC', 'slideCents'];
	}

	// Field name of hole i (0-based) in a per-hole column: holeField('diam', 0) is 'diam1'
	static holeField(prefix, i) { return prefix + (i + 1); }

	static holeFields(prefix) {
		return Array.from({ length: WhistleDesign.HOLE_COUNT }, (_, i) => FormAdapter.holeField(prefix, i));
	}

	static roundTo(value, decimals) {
		const p = Math.pow(10, decimals);
		return Math.round(value * p) / p;
	}

	static CUSTOM_TUBE = '';              // tube picker value for a non-standard tube
	static TOO_LARGE = 'too large';       // shown instead of the distance of a hole that does not fit
	static TOO_LARGE_HINT = 'This hole is too large to sound its note above the next hole: make it smaller.';
	static NO_VALUE = '—';                // shown for a spacing or cutoff that cannot be calculated

	// id of the info icon before hole i's diameter
	static capNoteId(i) { return 'capNote' + (i + 1); }

	// text of the info icon for a hole that sizing reduced from sized to capped
	static capNoteText(sized, capped, unit) {
		const size = (v) => (unit.suffix ? v + unit.suffix : `${v} ${unit.label}`);
		return `Reduced from ${size(sized)} to ${size(capped)}: at ${size(sized)} this hole is too large ` +
			'to sound its note above the next hole.';
	}

	constructor(document) {
		this.document = document;
		this.form = document.forms.fluteForm;
	}

	field(name) { return this.form[name]; }

	// Puts every field back to its value in the page (its default), whatever
	// the browser may have restored.
	reset() { this.form.reset(); }

	// every value the user enters, by field name: an option index for a
	// select, the text for an input (°F and the tube picker follow from others)
	readInputs() {
		return Object.fromEntries(FormAdapter.INPUT_FIELDS.map((name) => {
			const f = this.form[name];
			return [name, 'selectedIndex' in f ? f.selectedIndex : f.value];
		}));
	}

	// Writes values read by readInputs. Unknown names and values that do not
	// fit their field (an option index out of range, a non-text) are skipped.
	writeInputs(values) {
		for (const name of FormAdapter.INPUT_FIELDS) {
			const f = this.form[name];
			const v = values[name];
			if ('selectedIndex' in f) {
				if (Number.isInteger(v) && v >= 0 && v < f.options.length) f.selectedIndex = v;
			} else if (typeof v === 'string') {
				f.value = v;
			}
		}
	}

	get unit() { return UnitSystem.ALL[this.form.convert.selectedIndex]; }
	get keyIndex() { return this.form.key.selectedIndex; }
	writeKeyIndex(index) { this.form.key.selectedIndex = index; }
	get intonation() { return Music.INTONATIONS[this.form.intonation.selectedIndex]; }
	get notation() { return Music.NOTATIONS[this.form.notation.selectedIndex]; }

	// texts of the key options after "select", in their order
	writeKeyLabels(labels) {
		labels.forEach((label, i) => { this.form.key.options[i + 1].text = label; });
	}
	get calibration() { return Number(this.form.calib.value); }
	get calibrationText() { return this.form.calib.value; }
	// the slide's tuning range in cents; NaN when the field holds no number
	get slideCents() {
		const text = String(this.form.slideCents.value).trim();
		return text === '' ? NaN : Number(text);
	}
	get tubePreset() { return this.form.tubePreset.value; }

	// tube size as entered, in the unit's own units
	readTubeSize() {
		return { outDiameter: Number(this.form.OuterDiam.value), wall: Number(this.form.wall.value) };
	}

	// fills the tube picker: "custom" first, then the catalog grouped by material
	fillTubePicker(catalog) {
		const custom = this.document.createElement('option');
		custom.value = FormAdapter.CUSTOM_TUBE;
		custom.text = 'custom size';
		const groups = catalog.groups().map(({ material, tubes }) => {
			const group = this.document.createElement('optgroup');
			group.label = material;
			for (const tube of tubes) {
				const option = this.document.createElement('option');
				option.value = tube.name;
				option.text = tube.name;
				group.appendChild(option);
			}
			return group;
		});
		this.form.tubePreset.replaceChildren(custom, ...groups);
	}

	// shows which catalog tube is selected (undefined: custom) and its material note
	showTube(tube, note) {
		this.form.tubePreset.value = tube ? tube.name : FormAdapter.CUSTOM_TUBE;
		const element = this.document.getElementById('tubeNote');
		element.textContent = note;
		element.hidden = !note;
	}

	// tube from the OD and wall fields, in mm
	readTube(unit) {
		return new Tube(unit.toMm(this.form.OuterDiam.value), unit.toMm(this.form.wall.value));
	}

	// The whole design; lengths converted to mm, text parsed to numbers.
	// A hole whose frequency is 0 (or empty) is treated as closed.
	readDesign(unit) {
		const f = this.form;
		const mm = (name) => unit.toMm(f[name].value);
		const holes = Array.from({ length: WhistleDesign.HOLE_COUNT }, (_, i) => {
			const frequency = Number(f[FormAdapter.holeField('freq', i)].value);
			const diameter = frequency == 0 ? 0 : mm(FormAdapter.holeField('diam', i));
			return new Hole(diameter, frequency);
		});
		return new WhistleDesign({
			tube: this.readTube(unit),
			holes,
			embouchure: Embouchure.forDesign(f.design.selectedIndex, mm('diamEmb1'), mm('diamEmb2'), mm('embWall')),
			endFrequency: Number(f.freqEnd.value),
			calibration: Number(f.calib.value),
			temperature: Number(f.tempC.value),
			endEffectFactor: Number(f.endEfFactor.value),
			tipLength: mm('tipLength'),
		});
	}

	// the key name into the hidden field submitted with the form
	writeKeyName() { this.form.key2.value = this.form.key.value; }

	// hole notes then the end note, rounded to 0.1 Hz
	writeScale(frequencies) {
		frequencies.forEach((freq, i) => {
			const name = i < WhistleDesign.HOLE_COUNT ? FormAdapter.holeField('freq', i) : 'freqEnd';
			this.form[name].value = FormAdapter.roundTo(freq, 1);
		});
	}

	// tube in the unit's own units
	writeTube({ outDiameter, wall }) {
		this.form.OuterDiam.value = outDiameter;
		this.form.wall.value = wall;
	}

	// default sizes from a SizingRule
	writeSizes({ embouchureWall, embouchureLength, embouchureWidth, holeDiameters }) {
		this.form.embWall.value = embouchureWall;
		this.form.diamEmb1.value = embouchureLength;
		this.form.diamEmb2.value = embouchureWidth;
		holeDiameters.forEach((d, i) => this.writeHoleDiameter(i, d));
	}

	writeHoleDiameter(i, diameter) { this.form[FormAdapter.holeField('diam', i)].value = diameter; }

	// Shows the info icon of every hole in caps (hole index -> { sized, capped },
	// in the unit's values) and hides the others.
	writeCapNotes(caps, unit) {
		for (let i = 0; i < WhistleDesign.HOLE_COUNT; i++) {
			const icon = this.document.getElementById(FormAdapter.capNoteId(i));
			const cap = caps.get(i);
			const text = cap ? FormAdapter.capNoteText(cap.sized, cap.capped, unit) : '';
			icon.hidden = !cap;
			icon.title = text;
			icon.setAttribute('aria-label', text);
		}
	}

	writeTemperature(celsius) {
		this.form.tempC.value = celsius;
		this.form.tempF.value = Temperature.celsiusToFahrenheit(celsius);
	}

	writeSlide(text) { this.form.slideLength.value = text; }

	// everything calculated from a design
	writeResults(design, result, unit) {
		const f = this.form;
		const calib = design.calibration;
		const cents = (freq) => Music.formatSigned(Music.centsOffset(freq, calib));
		const hole = (prefix, i) => f[FormAdapter.holeField(prefix, i)];

		// a value that cannot be calculated (no position for a hole) shows a dash
		const orDash = (value, show) => (Number.isFinite(value) ? show(value) : FormAdapter.NO_VALUE);

		design.holes.forEach((h, i) => {
			const tooLarge = result.isTooLarge(i);
			hole('note', i).value = Music.noteName(h.frequency, calib, this.notation);
			hole('centsdiff', i).value = cents(h.frequency);
			hole('diam', i).value = unit.round(h.diameter);
			hole('result', i).value = !h.isOpen ? 0
				: tooLarge ? FormAdapter.TOO_LARGE
					: orDash(result.distanceFromEnd(i), (v) => unit.format(v));
			hole('result', i).title = tooLarge ? FormAdapter.TOO_LARGE_HINT : '';
			hole('cutoff', i).value = h.isOpen ? orDash(10 * result.cutoffs[i], (v) => FormAdapter.roundTo(v, 1)) : 0;
		});
		f.noteEnd.value = Music.noteName(design.endFrequency, calib, this.notation);
		f.centsdiffEnd.value = cents(design.endFrequency);

		const x = result.holePositions;
		for (const { field, from, to, ifOpen } of FormAdapter.SPACINGS)
			f[field].value = ifOpen === undefined || design.holes[ifOpen].isOpen ? orDash(x[to] - x[from], (v) => unit.format(v)) : 0;

		f.diamEmb1.value = unit.round(design.embouchure.length);
		f.diamEmb2.value = unit.round(design.embouchure.width);
		f.tipLength.value = unit.round(design.tipLength);
		f.resultEmb.value = unit.format(result.embouchureFromEnd);
		f.resultLength.value = (unit.fromMm(design.tipLength) + unit.round(result.embouchureFromEnd)) + unit.suffix;

		const optimumBore = WhistleModel.optimumBore(design.endFrequency);
		f.bore.value = unit.format(design.bore);
		f.bore2.value = unit.format(design.bore);
		f.optimumBore.value = unit.format(optimumBore);
		f.diff2OptBore.value = FormAdapter.roundTo((design.bore / optimumBore - 1) * 100, 1);
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { FormAdapter };
}
