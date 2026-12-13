const { test, describe } = require('node:test');
const assert = require('node:assert');
const { Music } = require('../src/assets/music.js');
const { Tube, Hole, Embouchure, WhistleDesign, WhistleModel } = require('../src/assets/acoustics.js');
global.WhistleDesign = WhistleDesign;   // renderer.js expects the page's globals
const { WhistleRenderer } = require('../src/assets/renderer.js');

function dWhistle(holes = [5.5, 5.5, 6.4, 6.0, 5.0, 8.0, 7.0]) {
	const scale = Music.INTONATIONS[2].scale(62, 440);
	const design = new WhistleDesign({
		tube: new Tube(16, 1),
		holes: holes.map((d, i) => new Hole(d, scale[i])),
		embouchure: Embouchure.forDesign(Embouchure.WHISTLE, 4.5, 8, 2),
		endFrequency: scale[7],
	});
	return { design, result: WhistleModel.calculate(design) };
}

const renderer = (innerWidth = 1280) => {
	const painted = [];
	return { painted, r: new WhistleRenderer({ paint: (scene) => painted.push(scene) }, { innerWidth }) };
};

describe('WhistleRenderer.scale', () => {
	test('fixed width on wide screens, a fraction of the window on narrow ones', () => {
		assert.strictEqual(renderer(1280).r.scale(280), 1120 / 280);
		assert.strictEqual(renderer(1200).r.scale(280), 1120 / 280);
		assert.strictEqual(renderer(800).r.scale(280), 0.92 * 800 / 280);
	});
});

describe('WhistleRenderer.layout', () => {
	const { design, result } = dWhistle();
	const scene = renderer().r.layout(design, result);
	const sc = 1120 / result.tubeLength;
	const ofType = (type) => scene.shapes.filter((s) => s.type === type);

	test('the tube spans the diagram width; background is the bounds', () => {
		const [background, bore, frame] = scene.shapes;
		assert.deepStrictEqual({ ...background, type: undefined, fill: undefined },
			{ ...scene.bounds, type: undefined, fill: undefined });
		assert.strictEqual(bore.width, 1120);
		assert.strictEqual(bore.height, sc * 14);
		assert.strictEqual(frame.type, 'frame');
		assert.strictEqual(frame.thickness, sc * 1);
	});

	test('bounds enclose the tube and its wall with a margin', () => {
		const { bounds } = scene;
		const wall = sc * 1;
		assert.ok(bounds.x < -wall && bounds.y < -wall);
		assert.ok(bounds.x + bounds.width > 1120 + wall);
		assert.ok(bounds.y + bounds.height > sc * 14 + wall);
	});

	test('ticks every 10 mm from the bottom end, past the top hole', () => {
		const ticks = ofType('line');
		assert.strictEqual(ticks.length, Math.ceil(result.holePositions[0] / 10) + 2);
		close(ticks[0].x1, sc * (result.tubeLength - 10));
		close(ticks[0].x1 - ticks[1].x1, sc * 10);
	});

	test('one ellipse per hole, then the thumb hole highlighted', () => {
		const ellipses = ofType('ellipse');
		assert.strictEqual(ellipses.length, 8);
		assert.ok(ellipses.slice(0, 7).every((e) => e.fill === '#990000'));
		assert.deepStrictEqual({ ...ellipses[7], fill: '#990000' }, ellipses[1]);
		// a hole's right edge is at its position
		close(ellipses[3].x + ellipses[3].width, sc * result.holePositions[3]);
	});

	test('labels for open holes only', () => {
		assert.deepStrictEqual(ofType('text').map((t) => t.text), ['T1', 'Th', 'T2', 'T3', 'B1', 'B2', 'B3']);
		const closed = dWhistle([5.5, 0, 6.4, 6.0, 5.0, 8.0, 7.0]);
		const labels = renderer().r.layout(closed.design, closed.result).shapes.filter((s) => s.type === 'text');
		assert.deepStrictEqual(labels.map((t) => t.text), ['T1', 'T2', 'T3', 'B1', 'B2', 'B3']);
	});

	test('no scene when the geometry is not drawable', () => {
		const noKey = dWhistle();
		const infinite = { ...noKey.result, tubeLength: Infinity };
		assert.strictEqual(renderer().r.layout(noKey.design, infinite), null);
		const { r, painted } = renderer();
		r.draw(noKey.design, infinite);
		assert.strictEqual(painted.length, 0);
	});

	test('draw hands the scene to the painter', () => {
		const { r, painted } = renderer();
		r.draw(design, result);
		assert.deepStrictEqual(painted, [scene]);
	});
});

function close(actual, expected) {
	assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
}
