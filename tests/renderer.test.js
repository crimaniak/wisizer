const { test, describe } = require('node:test');
const assert = require('node:assert');
const { Music } = require('../src/assets/music.js');
const { Tube, Hole, Embouchure, WhistleDesign, WhistleModel } = require('../src/assets/acoustics.js');
global.WhistleDesign = WhistleDesign;   // renderer.js expects the page's globals
const { WhistleRenderer, SvgPainter } = require('../src/assets/renderer.js');

function dWhistle(holes = [5.5, 4.5, 6.4, 6.0, 5.0, 8.0, 7.0]) {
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
	const painter = { paint: (scene) => painted.push(scene), clear: () => painted.push('clear') };
	return { painted, r: new WhistleRenderer(painter, { innerWidth }) };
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
		assert.ok(closed.result.hasPosition(1), 'a closed hole counts as fitting');
		const labels = renderer().r.layout(closed.design, closed.result).shapes.filter((s) => s.type === 'text');
		assert.deepStrictEqual(labels.map((t) => t.text), ['T1', 'T2', 'T3', 'B1', 'B2', 'B3']);
	});

	test('a hole too large for its note is left out with its label', () => {
		const tooLarge = dWhistle([5.5, 6, 6.4, 6.0, 5.0, 8.0, 7.0]);
		assert.strictEqual(tooLarge.result.hasPosition(1), false);
		const shapes = renderer().r.layout(tooLarge.design, tooLarge.result).shapes;
		const ellipses = shapes.filter((s) => s.type === 'ellipse');
		assert.strictEqual(ellipses.length, 6);
		assert.ok(ellipses.every((e) => e.fill === '#990000'), 'no thumb highlight');
		assert.ok(shapes.every((s) => Object.values(s).every((v) => typeof v !== 'number' || Number.isFinite(v))));
		assert.deepStrictEqual(shapes.filter((s) => s.type === 'text').map((t) => t.text), ['T1', 'T2', 'T3', 'B1', 'B2', 'B3']);
	});

	test('holes without a position are left out; ticks reach past the top placed hole', () => {
		const { design, result } = dWhistle();
		const positions = [...result.holePositions];
		positions[0] = positions[1] = positions[2] = NaN;   // as when hole 3 is too large
		const partial = { ...result, holePositions: positions, hasPosition: (i) => Number.isFinite(positions[i]) };
		const shapes = renderer().r.layout(design, partial).shapes;
		assert.strictEqual(shapes.filter((s) => s.type === 'ellipse').length, 4);
		assert.strictEqual(shapes.filter((s) => s.type === 'line').length, Math.ceil(positions[3] / 10) + 2);
		const none = { ...result, holePositions: Array(7).fill(NaN), hasPosition: () => false };
		const bare = renderer().r.layout(design, none).shapes;
		assert.strictEqual(bare.filter((s) => s.type === 'ellipse').length, 0);
		assert.strictEqual(bare.filter((s) => s.type === 'line').length, Math.ceil(result.tubeLength / 10) + 2);
	});

	test('no scene when the geometry is not drawable', () => {
		const noKey = dWhistle();
		const infinite = { ...noKey.result, tubeLength: Infinity };
		assert.strictEqual(renderer().r.layout(noKey.design, infinite), null);
		const { r, painted } = renderer();
		r.draw(noKey.design, infinite);
		assert.deepStrictEqual(painted, ['clear']);
	});

	test('draw hands the scene to the painter', () => {
		const { r, painted } = renderer();
		r.draw(design, result);
		assert.deepStrictEqual(painted, [scene]);
	});
});

describe('SvgPainter', () => {
	// minimal DOM: elements record namespace, attributes, text and children
	const fakeDocument = {
		createElementNS: (ns, tag) => ({
			ns, tag, attrs: {}, children: [], textContent: '',
			setAttribute(k, v) { this.attrs[k] = v; },
			appendChild(c) { this.children.push(c); },
		}),
	};
	const container = () => ({ children: ['old drawing'], replaceChildren(...c) { this.children = c; } });
	const paintOne = (shape, bounds = { x: -5, y: -5, width: 110, height: 60 }) => {
		const box = container();
		new SvgPainter(fakeDocument, box).paint({ bounds, shapes: [shape] });
		return box.children[0];
	};

	test('replaces the container content with one SVG sized to the bounds', () => {
		const svg = paintOne({ type: 'rect', x: 0, y: 0, width: 10, height: 5, fill: 'red' });
		assert.strictEqual(svg.tag, 'svg');
		assert.strictEqual(svg.ns, 'http://www.w3.org/2000/svg');
		assert.strictEqual(svg.attrs.viewBox, '-5 -5 110 60');
		assert.strictEqual(svg.attrs.width, '110');
		assert.strictEqual(svg.attrs.height, '60');
		assert.strictEqual(svg.attrs.role, 'img');
	});

	test('rect', () => {
		const [rect] = paintOne({ type: 'rect', x: 1, y: 2, width: 3, height: 4, fill: 'red' }).children;
		assert.deepStrictEqual([rect.tag, rect.attrs], ['rect', { x: '1', y: '2', width: '3', height: '4', fill: 'red' }]);
	});

	test('frame: the stroke lies outside the rect', () => {
		const [frame] = paintOne({ type: 'frame', x: 0, y: 0, width: 100, height: 20, thickness: 4, stroke: 'green' }).children;
		assert.deepStrictEqual(frame.attrs, {
			x: '-2', y: '-2', width: '104', height: '24', fill: 'none', stroke: 'green', 'stroke-width': '4',
		});
	});

	test('line', () => {
		const [line] = paintOne({ type: 'line', x1: 1, y1: 2, x2: 1, y2: 7, stroke: 'white' }).children;
		assert.deepStrictEqual(line.attrs, { x1: '1', y1: '2', x2: '1', y2: '7', stroke: 'white', 'stroke-width': '1' });
	});

	test('ellipse from its bounding box', () => {
		const [e] = paintOne({ type: 'ellipse', x: 10, y: 20, width: 6, height: 4, fill: '#990000' }).children;
		assert.deepStrictEqual(e.attrs, { cx: '13', cy: '22', rx: '3', ry: '2', fill: '#990000' });
	});

	test('text hangs from its top-left corner in 12px Verdana', () => {
		const [t] = paintOne({ type: 'text', x: 5, y: 6, text: 'Th', fill: 'maroon' }).children;
		assert.strictEqual(t.textContent, 'Th');
		assert.strictEqual(t.attrs['dominant-baseline'], 'hanging');
		assert.strictEqual(t.attrs['font-size'], '12');
		assert.match(t.attrs['font-family'], /^verdana/);
	});

	test('coordinates are rounded to 0.001 px', () => {
		const [rect] = paintOne({ type: 'rect', x: 1 / 3, y: 2.00049, width: 1, height: 1, fill: 'red' }).children;
		assert.strictEqual(rect.attrs.x, '0.333');
		assert.strictEqual(rect.attrs.y, '2');
	});

	test('clear empties the container', () => {
		const box = container();
		new SvgPainter(fakeDocument, box).clear();
		assert.deepStrictEqual(box.children, []);
	});

	test('rejects an unknown shape', () => {
		assert.throws(() => paintOne({ type: 'star' }), /unknown shape/);
	});

	test('paints a whole whistle scene', () => {
		const { design, result } = dWhistle();
		const scene = renderer().r.layout(design, result);
		const box = container();
		new SvgPainter(fakeDocument, box).paint(scene);
		assert.strictEqual(box.children.length, 1);
		assert.strictEqual(box.children[0].children.length, scene.shapes.length);
	});
});

function close(actual, expected) {
	assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
}
