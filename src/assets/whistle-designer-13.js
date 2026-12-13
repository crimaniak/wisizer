//whistle-designer-13.js

// Default hole proportions (diameter / bore)
const DEFAULT_HOLE_DIAMETERS = [0, 0.39, 0.36, 0.46, 0.43, 0.36, 0.57, 0.54];
const DEFAULT_EMBOUCHURE_PROPS = { wallFrac: 0.16, lenFrac: 0.31, widFrac: 0.62 };
const TUBE_CHANGE_HOLE_DIAMETERS = [0, 0.39, 0.39, 0.46, 0.43, 0.36, 0.57, 0.50];
const TUBE_CHANGE_EMBOUCHURE_PROPS = { lenFrac: 0.32, widFrac: 0.57 };

// Key/midi
const MIDI_KEY_BASE = 68;             // First key option (F#5)

// Frequency thresholds for instrument naming
const BASS_FREQ_THRESHOLD = 240;
const LOW_FREQ_THRESHOLD = 425;

// Canvas layout
const MAX_CANVAS_WIDTH = 1120;
const RESPONSIVE_SCALE_FACTOR = 0.92;

// Unit conversion
const MM_PER_INCH = 25.4;

const HOLE_LABELS = ['T1', 'Th', 'T2', 'T3', 'B1', 'B2', 'B3'];
const INTONATION_NAMES = ['Just', 'HB-trad', 'ET'];

const KEY_INDEX_RANGES = [
	[0,1,0], [2,3,1], [4,5,2], [6,7,3], [8,9,4],
	[10,11,6], [12,13,8], [14,16,9], [17,19,10],
	[20,21,11], [22,25,12], [26,28,13], [29,32,14]
];

function roundTo(value, precision) {
	const p = Math.pow(10, precision);
	return Math.round(value * p) / p;
}

function roundUnit(value, K, R) { return Math.round(R / K * value) / R; }

function getUnitSystem() {
	if (form.convert.selectedIndex == 0)
		return { K: 1, R: 10, U: '', unitLabel: 'mm' };
	return { K: MM_PER_INCH, R: 1000, U: '"', unitLabel: '"' };
}

function getKeyIndex(key) {
	for (const [lo, hi, idx] of KEY_INDEX_RANGES)
		if (key >= lo && key <= hi) return idx;
	return 0;
}

function getIntonationName(selectedIndex) {
	return INTONATION_NAMES[selectedIndex];
}

// Field name of hole i (0-based) in a per-hole column: holeField('diam', 0) is 'diam1'
function holeField(prefix, i) { return prefix + (i + 1); }

// Reads the form into a WhistleDesign; lengths are converted to mm with K.
// A hole whose frequency is 0 (or empty) is treated as closed.
function readDesign(form, K) {
	const holes = Array.from({ length: holeCount }, (_, i) => {
		const frequency = Number(form[holeField('freq', i)].value);
		const diameter = frequency == 0 ? 0 : K * form[holeField('diam', i)].value;
		return new Hole(diameter, frequency);
	});
	return new WhistleDesign({
		tube: new Tube(K * form.OuterDiam.value, K * form.wall.value),
		holes,
		embouchure: Embouchure.forDesign(form.design.selectedIndex,
			K * form.diamEmb1.value, K * form.diamEmb2.value, K * form.embWall.value),
		endFrequency: Number(form.freqEnd.value),
		calibration: Number(form.calib.value),
		temperature: Number(form.tempC.value),
		endEffectFactor: Number(form.endEfFactor.value),
		tipLength: K * form.tipLength.value,
	});
}

function writeCentsdiff(form, design) {
	design.holes.forEach((hole, i) =>
		form[holeField('centsdiff', i)].value = Calculator.centsDiff(hole.frequency, design.calibration));
	form.centsdiffEnd.value = Calculator.centsDiff(design.endFrequency, design.calibration);
}

function writeDiameters(form, design, K, R) {
	form.diamEmb1.value = roundUnit(design.embouchure.length, K, R);
	form.diamEmb2.value = roundUnit(design.embouchure.width, K, R);
	design.holes.forEach((hole, i) => form[holeField('diam', i)].value = roundUnit(hole.diameter, K, R));
}

function writeResults(form, design, result, K, R, U) {
	form.tipLength.value = roundUnit(design.tipLength, K, R);
	form.resultLength.value = (parseFloat(design.tipLength / K) + roundUnit(result.embouchureFromEnd, K, R)) + U;
	form.resultEmb.value = roundUnit(result.embouchureFromEnd, K, R) + U;
	design.holes.forEach((hole, i) =>
		form[holeField('result', i)].value = hole.isOpen ? roundUnit(result.distanceFromEnd(i), K, R) + U : 0);
}

function writeCutoffs(form, design, result) {
	design.holes.forEach((hole, i) =>
		form[holeField('cutoff', i)].value = hole.isOpen ? roundTo(10 * result.cutoffs[i], 1) : 0);
}

function writeSpacings(form, design, result, K, R, U) {
	const x = result.holePositions;
	form.spacing1.value = roundUnit(x[2] - x[0], K, R) + U;
	form.spacing2.value = design.holes[1].isOpen ? roundUnit(x[1] - x[0], K, R) + U : 0;
	form.spacing3.value = roundUnit(x[3] - x[2], K, R) + U;
	form.spacing4.value = roundUnit(x[3] - x[0], K, R) + U;
	form.spacing5.value = roundUnit(x[5] - x[4], K, R) + U;
	form.spacing6.value = roundUnit(x[6] - x[5], K, R) + U;
	form.spacing7.value = roundUnit(x[6] - x[4], K, R) + U;
}

function writeNotes(form, design) {
	design.holes.forEach((hole, i) =>
		form[holeField('note', i)].value = Calculator.freq2Note(hole.frequency, design.calibration));
	form.noteEnd.value = Calculator.freq2Note(design.endFrequency, design.calibration);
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
	const note = Calculator.freq2Note(design.endFrequency, design.calibration);
	document.getElementById('keyheader').innerHTML = low + note + cal;
	document.getElementById('canvasheader').innerHTML = "Diagram: " + low + note;
	window.addEventListener('resize', DrawWhistle, false);
}

const holeCount = WhistleDesign.HOLE_COUNT;
let form;
let design;   // last design read from the form
let result;   // its calculation result
window.addEventListener('DOMContentLoaded', HoleInit);

//setting initial hole diameters relative to bore size
//called by changes in OD and wall
function HoleInit() {
	form = document.forms.fluteForm;
	const { K, R } = getUnitSystem();
	const bore = new Tube(K * form.OuterDiam.value, K * form.wall.value).bore();
	// metric: embouchure to 0.1 mm, holes to 0.5 mm; imperial: both to 0.001"
	const roundEmbouchure = (mm) => K == 1 ? roundTo(mm, 1) : roundUnit(mm, K, R);
	const roundHole = (mm) => K == 1 ? Math.round(2 * mm) / 2 : roundUnit(mm, K, R);
	form.embWall.value = roundEmbouchure(bore * DEFAULT_EMBOUCHURE_PROPS.wallFrac);
	form.diamEmb1.value = roundEmbouchure(bore * DEFAULT_EMBOUCHURE_PROPS.lenFrac);
	form.diamEmb2.value = roundEmbouchure(bore * DEFAULT_EMBOUCHURE_PROPS.widFrac);
	for (let i = 1; i <= holeCount; i++)
		form['diam' + i].value = roundHole(bore * DEFAULT_HOLE_DIAMETERS[i]);
	Calculate();
}

// setting tube diameter and wall thickness according to change in key
function TubeChange(key) {
	const { K, R } = getUnitSystem();
	const index = getKeyIndex(key);
	let OD, WL;
	if (K == 1)
		OD = [12, 13, 14, 15, 16, 16.6, 18, 19, 20, 22.2, 25.4, 28, 30, 32, 35];
	else
		OD = [15/32, 1/2, 9/16, 19/32, 5/8, 21/32, 11/16, 3/4, 13/16, 7/8, 1, 9/8, 5/4, 11/8, 3/2];
	WL = [1, 1, 1, 1, 1, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1, 1, 1.2, 1.2];
	form.OuterDiam.value = Math.round(R * OD[index]) / R;
	if (K == 1)
		form.wall.value = Math.round(R / K * WL[index]) / R;
	else
		form.wall.value = Math.round(R * 3 / 64) / R;

	const tube = new Tube(K * form.OuterDiam.value, K * form.wall.value);
	const bore = tube.bore();
	form.embWall.value = roundUnit(2 * tube.wall, K, R);
	form.diamEmb1.value = Math.round(R / K * bore * TUBE_CHANGE_EMBOUCHURE_PROPS.lenFrac) / R;
	form.diamEmb2.value = Math.round(R / K * bore * TUBE_CHANGE_EMBOUCHURE_PROPS.widFrac) / R;
	for (let i = 1; i <= holeCount; i++)
		form['diam' + i].value = Math.round(R / K * bore * TUBE_CHANGE_HOLE_DIAMETERS[i]) / R;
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
	const intonation = getIntonationName(form.intonation.selectedIndex);
	const ME = [11, 10, 9, 7, 5, 4, 2, 0];
	const MJ = [15/8, 16/9, 5/3, 3/2, 4/3, 5/4, 9/8, 1];
	const MH1 = [1.866066, 1.777778, 1.679720, 1.498380, 1.333333, 1.254890, 1.123790, 1];
	const Fi = new Array(8);
	for (let i = 1; i <= holeCount + 1; i++) {
		if (intonation == "Just")
			Fi[i] = Calculator.midiCodeToFreq(keyMidiCode, calib) * MJ[i - 1];
		else if (intonation == "HB-trad")
			Fi[i] = Calculator.midiCodeToFreq(keyMidiCode, calib) * MH1[i - 1];
		else if (intonation == "ET")
			Fi[i] = Calculator.midiCodeToFreq(keyMidiCode + ME[i - 1], calib);
	}
	for (let i = 1; i <= 8; i++)
		form['freq' + (i < 8 ? i : 'End')].value = roundTo(Fi[i], 1);

	TubeChange(key);
	Calculate();
}

function Temp(t) {
	form.tempC.value = t;
	form.tempF.value = t * 9 / 5 - (-1) * 32;
	Calculate();
}

function Slide() {
	if (!result) return;
	const cents = form.slideCents.value;
	const fEnd = design.endFrequency;
	const f = fEnd * Math.pow(2, cents / 1200);
	const slide = result.halfWavelength(fEnd) - result.halfWavelength(f);
	const { K, R, unitLabel } = getUnitSystem();
	form.slideLength.value = roundUnit(slide, K, R) + unitLabel;
}

function Calculate() {
	form = document.forms.fluteForm;
	const { K, R, U } = getUnitSystem();

	design = readDesign(form, K);
	result = WhistleModel.calculate(design);

	DrawWhistle();

	// write results to form
	writeCentsdiff(form, design);
	writeDiameters(form, design, K, R);
	writeResults(form, design, result, K, R, U);
	writeCutoffs(form, design, result);
	writeSpacings(form, design, result, K, R, U);
	writeNotes(form, design);
	Slide();
	const bore = design.bore;
	const optimumBore = WhistleModel.optimumBore(design.endFrequency);
	form.bore.value = roundUnit(bore, K, R) + U;
	form.bore2.value = roundUnit(bore, K, R) + U;
	form.optimumBore.value = roundUnit(optimumBore, K, R) + U;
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
