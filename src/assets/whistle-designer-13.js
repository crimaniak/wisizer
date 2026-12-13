//whistle-designer-13.js

// Key/midi
const MIDI_KEY_BASE = 68;             // First key option (F#5)

// Frequency thresholds for instrument naming
const BASS_FREQ_THRESHOLD = 240;
const LOW_FREQ_THRESHOLD = 425;

// Canvas layout
const MAX_CANVAS_WIDTH = 1120;
const RESPONSIVE_SCALE_FACTOR = 0.92;

const HOLE_LABELS = ['T1', 'Th', 'T2', 'T3', 'B1', 'B2', 'B3'];

function roundTo(value, precision) {
	const p = Math.pow(10, precision);
	return Math.round(value * p) / p;
}

// unit system selected on the page
function getUnitSystem() {
	return UnitSystem.ALL[form.convert.selectedIndex];
}

// Field name of hole i (0-based) in a per-hole column: holeField('diam', 0) is 'diam1'
function holeField(prefix, i) { return prefix + (i + 1); }

// Reads the form into a WhistleDesign; lengths are converted to mm.
// A hole whose frequency is 0 (or empty) is treated as closed.
function readDesign(form, unit) {
	const mm = (field) => unit.toMm(form[field].value);
	const holes = Array.from({ length: holeCount }, (_, i) => {
		const frequency = Number(form[holeField('freq', i)].value);
		const diameter = frequency == 0 ? 0 : mm(holeField('diam', i));
		return new Hole(diameter, frequency);
	});
	return new WhistleDesign({
		tube: new Tube(mm('OuterDiam'), mm('wall')),
		holes,
		embouchure: Embouchure.forDesign(form.design.selectedIndex, mm('diamEmb1'), mm('diamEmb2'), mm('embWall')),
		endFrequency: Number(form.freqEnd.value),
		calibration: Number(form.calib.value),
		temperature: Number(form.tempC.value),
		endEffectFactor: Number(form.endEfFactor.value),
		tipLength: mm('tipLength'),
	});
}

function formatCents(f, calib) { return Music.formatSigned(Music.centsOffset(f, calib)); }

function writeCentsdiff(form, design) {
	design.holes.forEach((hole, i) =>
		form[holeField('centsdiff', i)].value = formatCents(hole.frequency, design.calibration));
	form.centsdiffEnd.value = formatCents(design.endFrequency, design.calibration);
}

function writeDiameters(form, design, unit) {
	form.diamEmb1.value = unit.round(design.embouchure.length);
	form.diamEmb2.value = unit.round(design.embouchure.width);
	design.holes.forEach((hole, i) => form[holeField('diam', i)].value = unit.round(hole.diameter));
}

function writeResults(form, design, result, unit) {
	form.tipLength.value = unit.round(design.tipLength);
	form.resultLength.value = (unit.fromMm(design.tipLength) + unit.round(result.embouchureFromEnd)) + unit.suffix;
	form.resultEmb.value = unit.format(result.embouchureFromEnd);
	design.holes.forEach((hole, i) =>
		form[holeField('result', i)].value = hole.isOpen ? unit.format(result.distanceFromEnd(i)) : 0);
}

function writeCutoffs(form, design, result) {
	design.holes.forEach((hole, i) =>
		form[holeField('cutoff', i)].value = hole.isOpen ? roundTo(10 * result.cutoffs[i], 1) : 0);
}

function writeSpacings(form, design, result, unit) {
	const x = result.holePositions;
	form.spacing1.value = unit.format(x[2] - x[0]);
	form.spacing2.value = design.holes[1].isOpen ? unit.format(x[1] - x[0]) : 0;
	form.spacing3.value = unit.format(x[3] - x[2]);
	form.spacing4.value = unit.format(x[3] - x[0]);
	form.spacing5.value = unit.format(x[5] - x[4]);
	form.spacing6.value = unit.format(x[6] - x[5]);
	form.spacing7.value = unit.format(x[6] - x[4]);
}

function writeNotes(form, design) {
	design.holes.forEach((hole, i) =>
		form[holeField('note', i)].value = Music.noteName(hole.frequency, design.calibration));
	form.noteEnd.value = Music.noteName(design.endFrequency, design.calibration);
}

function updateHeaders(form, design) {
	const n = design.endFrequency;
	let low;
	if (n == 0) low = "key ";
	else if (n < BASS_FREQ_THRESHOLD) low = "Bass ";
	else if (n < LOW_FREQ_THRESHOLD) low = "Low ";
	else low = "";
	const c = form.calib.value;
	let cal;
	if (c == 440) cal = "";
	else cal = "<span style='font-size:smaller; padding-left:1em;'><em> A=" + c + "</em></span>";
	const note = Music.noteName(design.endFrequency, design.calibration);
	document.getElementById('keyheader').innerHTML = low + note + cal;
	document.getElementById('canvasheader').innerHTML = "Diagram: " + low + note;
	window.addEventListener('resize', DrawWhistle, false);
}

const holeCount = WhistleDesign.HOLE_COUNT;
let form;
let design;   // last design read from the form
let result;   // its calculation result
window.addEventListener('DOMContentLoaded', HoleInit);

// writes default embouchure and hole sizes for the form's tube
function applySizing(rule, unit) {
	const tube = new Tube(unit.toMm(form.OuterDiam.value), unit.toMm(form.wall.value));
	const sizes = rule.apply(tube, unit);
	form.embWall.value = sizes.embouchureWall;
	form.diamEmb1.value = sizes.embouchureLength;
	form.diamEmb2.value = sizes.embouchureWidth;
	sizes.holeDiameters.forEach((d, i) => form[holeField('diam', i)].value = d);
}

// tube OD or wall changed: size embouchure and holes from the new bore
function HoleInit() {
	form = document.forms.fluteForm;
	applySizing(Presets.TUBE_SIZING, getUnitSystem());
	Calculate();
}

// key changed: pick the tube for the key, then size embouchure and holes
function TubeChange(key) {
	const unit = getUnitSystem();
	const tube = Presets.tubeForKey(key, unit);
	form.OuterDiam.value = tube.outDiameter;
	form.wall.value = tube.wall;
	applySizing(Presets.KEY_SIZING, unit);
}

// sets input frequencies according to key and intonation chosen
// sets tube size
// goes on to Calculate()
function KeyChange(key) {
	form = document.forms.fluteForm;
	key = form.key.selectedIndex;
	const calib = Number(form.calib.value);
	const keyMidiCode = MIDI_KEY_BASE - key;
	form.key2.value = form.key.value;
	const intonation = Music.INTONATIONS[form.intonation.selectedIndex];
	// the scale lists the hole notes, then the end note
	intonation.scale(keyMidiCode, calib).forEach((freq, i) =>
		form[i < holeCount ? holeField('freq', i) : 'freqEnd'].value = roundTo(freq, 1));

	TubeChange(key);
	Calculate();
}

function Temp(t) {
	form.tempC.value = t;
	form.tempF.value = Temperature.celsiusToFahrenheit(t);
	Calculate();
}

function Slide() {
	if (!result) return;
	const cents = form.slideCents.value;
	const fEnd = design.endFrequency;
	const f = fEnd * Math.pow(2, cents / 1200);
	const slide = result.halfWavelength(fEnd) - result.halfWavelength(f);
	const unit = getUnitSystem();
	form.slideLength.value = unit.round(slide) + unit.label;
}

function Calculate() {
	form = document.forms.fluteForm;
	const unit = getUnitSystem();

	design = readDesign(form, unit);
	result = WhistleModel.calculate(design);

	DrawWhistle();

	// write results to form
	writeCentsdiff(form, design);
	writeDiameters(form, design, unit);
	writeResults(form, design, result, unit);
	writeCutoffs(form, design, result);
	writeSpacings(form, design, result, unit);
	writeNotes(form, design);
	Slide();
	const bore = design.bore;
	const optimumBore = WhistleModel.optimumBore(design.endFrequency);
	form.bore.value = unit.format(bore);
	form.bore2.value = unit.format(bore);
	form.optimumBore.value = unit.format(optimumBore);
	form.diff2OptBore.value = roundTo((bore / optimumBore - 1) * 100, 1);

	updateHeaders(form, design);
}

function drawHoleLabels(jg, holes, gy, gz) {
	jg.setColor("maroon");
	holes.forEach(({ x, d }, i) => {
		if (d > 0) jg.drawString(HOLE_LABELS[i], x - d + 2, gy + gz);
	});
}

function DrawWhistle() {
	if (!result) return;
	const length = result.tubeLength;
	const positions = result.holePositions;
	if (!isFinite(length) || length <= 0 || !isFinite(positions[0])) return;
	const jg = new jsGraphics("canvas");
	const win = window.innerWidth;
	let sc;
	if (win >= 1200) sc = MAX_CANVAS_WIDTH / length;
	else sc = RESPONSIVE_SCALE_FACTOR * win / length;
	const gx = sc * length;
	const gy = sc * design.bore;
	const gz = sc * design.tube.wall;
	// hole centre-ish x and diameter, in pixels
	const holes = design.holes.map((hole, i) => ({ x: sc * positions[i], d: sc * hole.diameter }));
	const fillHole = ({ x, d }) => jg.fillEllipse(x - d, gy / 2 - d / 2, d, d);
	jg.setColor("#ffffff");
	jg.fillRect(-1 * (gz + 10), -1 * (gz + 10), gx + gz + 30, gy + gz + 40);
	jg.setColor("#bdb");
	jg.fillRect(0, 0, gx, gy);
	jg.setColor("green");
	jg.setStroke(gz);
	jg.drawRect(-1 * gz, -1 * gz, gx + gz, gy + gz);
	jg.setStroke(1);
	const t = Math.ceil(positions[0] / 10) + 2;
	jg.setColor("white");
	for (let i = 1; i <= t; i++)
		jg.drawLine(sc * (length - 10 * i), gy - 5, sc * (length - 10 * i), gy);
	jg.setColor("maroon");
	const emb = design.embouchure;
	jg.fillRect(0, (gy - sc * emb.width) / 2, sc * emb.length, sc * emb.width);
	jg.setColor("#990000");
	holes.forEach(fillHole);
	jg.setColor("#FF9494");
	fillHole(holes[WhistleDesign.THUMB_HOLE]);
	drawHoleLabels(jg, holes, gy, gz);
	jg.paint();
}
