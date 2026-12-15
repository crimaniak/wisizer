// app.js - page controller: listens to the form, runs the model, writes the
// results and draws the diagram. Started on DOMContentLoaded.

class App {
	static MIDI_KEY_BASE = 68;           // pitch number of the first key option
	static NO_KEY = 0;                   // key option "select": no key chosen yet
	static DEFAULT_KEY = 6;              // key option "D": the soprano D whistle
	static BASS_BELOW = 240;             // Hz: end notes below this are "Bass" instruments
	static LOW_BELOW = 425;              // Hz: end notes below this are "Low" instruments
	static STANDARD_CALIBRATION = 440;
	static CENTS_PER_OCTAVE = Music.SEMITONES_PER_OCTAVE * Music.CENTS_PER_SEMITONE;

	// Starts the page once its DOM is ready.
	static boot(document, window) {
		document.addEventListener('DOMContentLoaded', () => new App(document, window).start());
	}

	static KEY_COUNT = 32;               // key options after "select"

	static UNKNOWN_NOTE = '?';           // when no note is near the end frequency (e.g. 0)

	// Name of an instrument by its end note: "Low D", or "D4" in a notation
	// with octave numbers, which make the range prefix redundant.
	static keyName(endFrequency, calib, notation) {
		const note = Music.noteName(endFrequency, calib, notation) ?? App.UNKNOWN_NOTE;
		return notation.withOctave ? note : App.rangePrefix(endFrequency) + note;
	}

	// key option texts, in the page's order (the option's pitch is MIDI_KEY_BASE - index)
	static keyLabels(notation) {
		return Array.from({ length: App.KEY_COUNT }, (_, i) => App.keyName(
			Music.midiToFreq(App.MIDI_KEY_BASE - (i + 1), App.STANDARD_CALIBRATION), App.STANDARD_CALIBRATION, notation));
	}

	// prefix of the instrument name for an end note frequency
	static rangePrefix(endFrequency) {
		if (endFrequency == 0) return 'key ';
		if (endFrequency < App.BASS_BELOW) return 'Bass ';
		if (endFrequency < App.LOW_BELOW) return 'Low ';
		return '';
	}

	constructor(document, window) {
		this.document = document;
		this.window = window;
		this.form = new FormAdapter(document);
		this.catalog = new TubeCatalog(TUBE_DATA);
		this.renderer = new WhistleRenderer(new SvgPainter(document, document.getElementById('diagram')), window);
		this.design = null;    // last design read from the form
		this.result = null;    // its calculation result
		this.caps = new Map(); // holes reduced by the last sizing: index -> { sized, capped }
	}

	// A browser may restore the form's values when the page is reloaded or
	// revisited: then they are kept and calculated as they are. Otherwise the
	// page starts with soprano D.
	start() {
		this.form.fillTubePicker(this.catalog);
		this.labelKeys();
		this.bindEvents();
		if (this.form.keyIndex === App.NO_KEY) {
			this.form.writeKeyIndex(App.DEFAULT_KEY);
			this.changeKey();
		} else {
			this.calculate();
		}
		this.startValues = this.form.inputValues();
	}

	// Some browsers (Chrome, going back or forward) restore the form only
	// after the page has started, just before "pageshow": recalculate with the
	// restored values. The cap icons belonged to the start's sizing: drop them.
	// A page from the back/forward cache (persisted) is restored whole.
	showPage(event) {
		if (event.persisted || this.form.inputValues() === this.startValues) return;
		this.caps = new Map();
		this.form.writeCapNotes(this.caps, this.form.unit);
		this.labelKeys();
		this.calculate();
	}

	// key options and hidden key name in the selected notation
	labelKeys() {
		this.form.writeKeyLabels(App.keyLabels(this.form.notation));
		this.form.writeKeyName();
	}

	// note names change, the design does not
	changeNotation() {
		this.labelKeys();
		this.calculate();
	}

	bindEvents() {
		const on = (names, handler) => names.forEach((name) =>
			this.form.field(name).addEventListener('change', handler));
		on(FormAdapter.KEY_FIELDS, () => this.changeKey());
		on(['notation'], () => this.changeNotation());
		on(FormAdapter.TUBE_FIELDS, () => this.changeTube());
		on(['tubePreset'], () => this.pickTube());
		on(FormAdapter.DESIGN_FIELDS, () => this.calculate());
		FormAdapter.holeFields('diam').forEach((name, i) => on([name], () => this.typeHoleDiameter(i)));
		on(['tempC'], () => this.setTemperature(this.form.field('tempC').value));
		on(['tempF'], () => this.setTemperature(Temperature.fahrenheitToCelsius(this.form.field('tempF').value)));
		on(['slideCents'], () => this.updateSlide());
		this.document.getElementById('drawButton').addEventListener('click', () => this.calculate());
		this.window.addEventListener('resize', () => this.draw());
		this.window.addEventListener('pageshow', (event) => this.showPage(event));
	}

	// key, intonation, calibration or units changed: new scale and tube
	changeKey() {
		const unit = this.form.unit;
		const keyIndex = this.form.keyIndex;
		this.form.writeKeyName();
		this.form.writeScale(this.form.intonation.scale(App.MIDI_KEY_BASE - keyIndex, this.form.calibration));
		this.form.writeTube(Presets.tubeForKey(keyIndex, unit));
		this.applySizing(Presets.KEY_SIZING, unit);
		this.calculate();
	}

	// tube OD or wall changed: size embouchure and holes from the new bore
	changeTube() {
		this.applySizing(Presets.TUBE_SIZING, this.form.unit);
		this.calculate();
	}

	// a tube picked from the catalog: use its size; "custom" keeps the entered size
	pickTube() {
		const tube = this.catalog.find(this.form.tubePreset);
		if (!tube) {
			this.form.showTube(undefined, '');
			return;
		}
		this.form.writeTube(this.catalog.sizeIn(tube, this.form.unit));
		this.changeTube();
	}

	// selects the catalog tube that matches the entered size, or "custom"
	syncTubePicker(unit) {
		const { outDiameter, wall } = this.form.readTubeSize();
		const tube = this.catalog.match(outDiameter, wall, unit);
		this.form.showTube(tube, tube ? this.catalog.materialNote(tube.material) : '');
	}

	applySizing(rule, unit) {
		const sizes = rule.apply(this.form.readTube(unit), unit);
		this.form.writeSizes(sizes);
		this.capHoles(rule, unit, sizes.holeDiameters);
		this.form.writeCapNotes(this.caps, unit);
	}

	// A sized hole can be too large to sound its note above the next hole;
	// then use the largest size that fits, rounded down to the rule's steps,
	// and remember both sizes in this.caps (hole index -> { sized, capped }).
	// Holes are capped bottom-up, because each one is placed against the hole
	// below it. Sizes typed by the user are left alone.
	capHoles(rule, unit, sized) {
		this.caps = new Map();
		for (let i = WhistleDesign.HOLE_COUNT - 1; i >= 0; i--) {
			const design = this.form.readDesign(unit);
			const hole = design.holes[i];
			if (!hole.isOpen) continue;
			const largest = WhistleModel.largestFittingDiameter(design, i);
			if (largest === null || largest === hole.diameter) continue;
			const capped = unit.floor(largest, rule.holeSteps(unit));
			if (capped <= 0) continue;
			this.form.writeHoleDiameter(i, capped);
			this.caps.set(i, { sized: sized[i], capped });
		}
	}

	// a diameter typed by the user replaces the capped size: drop its note
	typeHoleDiameter(i) {
		if (!this.caps.delete(i)) return;
		this.form.writeCapNotes(this.caps, this.form.unit);
	}

	setTemperature(celsius) {
		this.form.writeTemperature(celsius);
		this.calculate();
	}

	calculate() {
		const unit = this.form.unit;
		this.design = this.form.readDesign(unit);
		this.result = WhistleModel.calculate(this.design);
		this.draw();
		this.form.writeResults(this.design, this.result, unit);
		this.syncTubePicker(unit);
		this.updateSlide();
		this.updateHeaders();
	}

	draw() {
		if (this.result) this.renderer.draw(this.design, this.result);
	}

	// length change for sliding the head joint by ± the given cents
	updateSlide() {
		if (!this.result) return;
		const fEnd = this.design.endFrequency;
		const f = fEnd * Math.pow(2, this.form.slideCents / App.CENTS_PER_OCTAVE);
		const slide = this.result.halfWavelength(fEnd) - this.result.halfWavelength(f);
		const unit = this.form.unit;
		// no number of cents, or no end note: nothing to show
		this.form.writeSlide(Number.isFinite(slide) ? unit.round(slide) + unit.label : FormAdapter.NO_VALUE);
	}

	updateHeaders() {
		const name = App.keyName(this.design.endFrequency, this.design.calibration, this.form.notation);
		const calibration = this.form.calibrationText;
		const header = this.document.getElementById('keyheader');
		if (calibration == App.STANDARD_CALIBRATION) {
			header.replaceChildren(name);
		} else {
			const note = this.document.createElement('em');
			note.className = 'calibration-note';
			note.textContent = ' A=' + calibration;
			header.replaceChildren(name, note);
		}
		this.document.getElementById('canvasheader').textContent = 'Diagram: ' + name;
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { App };
} else {
	App.boot(document, window);
}
