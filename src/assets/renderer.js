// renderer.js - the instrument diagram (side view to scale: tube, bore,
// embouchure, holes, 10 mm ticks).
//
// WhistleRenderer.layout() turns a design and its result into a scene: plain
// shapes in px. A painter draws a scene; the renderer does not know how.

class WhistleRenderer {
	static PALETTE = Object.freeze({
		background: '#ffffff',
		bore: '#bdb',
		tube: 'green',
		ticks: 'white',
		embouchure: 'maroon',
		hole: '#990000',
		thumbHole: '#FF9494',
		labels: 'maroon',
	});
	static HOLE_LABELS = Object.freeze(['T1', 'Th', 'T2', 'T3', 'B1', 'B2', 'B3']);

	static WIDE_SCREEN = 1200;           // px: from this window width the diagram has a fixed width
	static WIDE_WIDTH = 1120;            // px: diagram width on wide screens
	static NARROW_FRACTION = 0.92;       // of the window width on narrow screens
	static TICK_SPACING = 10;            // mm between scale ticks
	static TICK_HEIGHT = 5;              // px
	static EXTRA_TICKS = 2;              // ticks drawn beyond the top hole
	static MARGIN = 10;                  // px of background around the tube
	static LABEL_OFFSET = 2;             // px from the hole's left edge

	constructor(painter, window) {
		this.painter = painter;
		this.window = window;
	}

	// px per mm for a tube of the given acoustic length
	scale(length) {
		const width = this.window.innerWidth;
		if (width >= WhistleRenderer.WIDE_SCREEN) return WhistleRenderer.WIDE_WIDTH / length;
		return WhistleRenderer.NARROW_FRACTION * width / length;
	}

	// Draws a design and its result; clears the diagram when the geometry is
	// not drawable (e.g. before a key is chosen the length is infinite).
	draw(design, result) {
		const scene = this.layout(design, result);
		if (scene) this.painter.paint(scene); else this.painter.clear();
	}

	// The diagram as shapes in px, or null when it cannot be drawn. The tube's
	// top end is at x = 0, the bore spans y = 0..bore; the background (bounds)
	// extends past it on every side. Shapes are listed back to front:
	//   rect     { x, y, width, height, fill }
	//   frame    { x, y, width, height, thickness, stroke }  border outside the rect
	//   line     { x1, y1, x2, y2, stroke }                  1 px
	//   ellipse  { x, y, width, height, fill }               bounding box
	//   text     { x, y, text, fill }                        top-left corner
	layout(design, result) {
		const length = result.tubeLength;
		const positions = result.holePositions;
		if (!isFinite(length) || length <= 0) return null;

		const C = WhistleRenderer.PALETTE;
		const R = WhistleRenderer;
		const sc = this.scale(length);
		const gx = sc * length;               // tube length
		const gy = sc * design.bore;          // bore height
		const gz = sc * design.tube.wall;     // wall thickness
		// a hole with no position (too large for its note) is not drawn
		const holes = design.holes.map((hole, i) => ({ x: sc * positions[i], d: sc * hole.diameter, fits: result.hasPosition(i) }));
		const drawable = holes.filter((h) => h.fits);
		const holeShape = ({ x, d }, fill) => ({ type: 'ellipse', x: x - d, y: gy / 2 - d / 2, width: d, height: d, fill });

		const bounds = {
			x: -1 * (gz + R.MARGIN), y: -1 * (gz + R.MARGIN),
			width: gx + gz + 3 * R.MARGIN, height: gy + gz + 4 * R.MARGIN,
		};
		const shapes = [
			{ type: 'rect', ...bounds, fill: C.background },
			{ type: 'rect', x: 0, y: 0, width: gx, height: gy, fill: C.bore },
			{ type: 'frame', x: 0, y: 0, width: gx, height: gy, thickness: gz, stroke: C.tube },
		];

		// scale ticks every 10 mm from the bottom end up past the top hole
		// (the top placed hole; the whole tube when no hole is placed)
		const top = positions.find(Number.isFinite) ?? length;
		const ticks = Math.ceil(top / R.TICK_SPACING) + R.EXTRA_TICKS;
		for (let i = 1; i <= ticks; i++) {
			const x = sc * (length - R.TICK_SPACING * i);
			shapes.push({ type: 'line', x1: x, y1: gy - R.TICK_HEIGHT, x2: x, y2: gy, stroke: C.ticks });
		}

		const emb = design.embouchure;
		shapes.push({ type: 'rect', x: 0, y: (gy - sc * emb.width) / 2, width: sc * emb.length, height: sc * emb.width, fill: C.embouchure });
		shapes.push(...drawable.map((hole) => holeShape(hole, C.hole)));
		const thumb = holes[WhistleDesign.THUMB_HOLE];
		if (thumb.fits) shapes.push(holeShape(thumb, C.thumbHole));
		holes.forEach(({ x, d, fits }, i) => {
			if (d > 0 && fits) shapes.push({ type: 'text', x: x - d + R.LABEL_OFFSET, y: gy + gz, text: R.HOLE_LABELS[i], fill: C.labels });
		});
		return { bounds, shapes };
	}
}

// Paints a scene as an SVG image into a container element, replacing the
// previous drawing.
class SvgPainter {
	static NS = 'http://www.w3.org/2000/svg';
	static FONT_FAMILY = 'verdana,geneva,helvetica,sans-serif';
	static FONT_SIZE = 12;               // px
	static PRECISION = 1000;             // coordinates rounded to 0.001 px

	static number(v) { return String(Math.round(v * SvgPainter.PRECISION) / SvgPainter.PRECISION); }

	constructor(document, container) {
		this.document = document;
		this.container = container;
	}

	element(tag, attributes, text) {
		const el = this.document.createElementNS(SvgPainter.NS, tag);
		for (const [name, value] of Object.entries(attributes))
			el.setAttribute(name, typeof value === 'number' ? SvgPainter.number(value) : value);
		if (text !== undefined) el.textContent = text;
		return el;
	}

	// SVG element for one scene shape
	shape(s) {
		switch (s.type) {
			case 'rect':
				return this.element('rect', { x: s.x, y: s.y, width: s.width, height: s.height, fill: s.fill });
			case 'frame': {
				// an SVG stroke is centred on the outline: move it out by half its width
				const t = s.thickness;
				return this.element('rect', {
					x: s.x - t / 2, y: s.y - t / 2, width: s.width + t, height: s.height + t,
					fill: 'none', stroke: s.stroke, 'stroke-width': t,
				});
			}
			case 'line':
				return this.element('line', { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, stroke: s.stroke, 'stroke-width': 1 });
			case 'ellipse':
				return this.element('ellipse', {
					cx: s.x + s.width / 2, cy: s.y + s.height / 2, rx: s.width / 2, ry: s.height / 2, fill: s.fill,
				});
			case 'text':
				return this.element('text', {
					x: s.x, y: s.y, fill: s.fill, 'dominant-baseline': 'hanging',
					'font-family': SvgPainter.FONT_FAMILY, 'font-size': SvgPainter.FONT_SIZE,
				}, s.text);
			default:
				throw new Error(`unknown shape type: ${s.type}`);
		}
	}

	clear() { this.container.replaceChildren(); }

	paint(scene) {
		const { x, y, width, height } = scene.bounds;
		const n = SvgPainter.number;
		const svg = this.element('svg', {
			width, height, viewBox: `${n(x)} ${n(y)} ${n(width)} ${n(height)}`,
			role: 'img', 'aria-label': 'Instrument diagram',
		});
		for (const s of scene.shapes) svg.appendChild(this.shape(s));
		this.container.replaceChildren(svg);
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { WhistleRenderer, SvgPainter };
}
