// renderer.js - draws the instrument diagram (side view to scale: tube, bore,
// embouchure, holes, 10 mm ticks) with the jsGraphics library.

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

	constructor(containerId, window) {
		this.containerId = containerId;
		this.window = window;
	}

	// px per mm for a tube of the given acoustic length
	scale(length) {
		const width = this.window.innerWidth;
		if (width >= WhistleRenderer.WIDE_SCREEN) return WhistleRenderer.WIDE_WIDTH / length;
		return WhistleRenderer.NARROW_FRACTION * width / length;
	}

	// Draws a design and its result; does nothing when the geometry is not
	// drawable yet (e.g. before a key is chosen the length is infinite).
	draw(design, result) {
		const length = result.tubeLength;
		const positions = result.holePositions;
		if (!isFinite(length) || length <= 0 || !isFinite(positions[0])) return;

		const C = WhistleRenderer.PALETTE;
		const R = WhistleRenderer;
		const jg = new jsGraphics(this.containerId);
		const sc = this.scale(length);
		const gx = sc * length;               // tube length
		const gy = sc * design.bore;          // bore height
		const gz = sc * design.tube.wall;     // wall thickness
		const holes = design.holes.map((hole, i) => ({ x: sc * positions[i], d: sc * hole.diameter }));
		const fillHole = ({ x, d }) => jg.fillEllipse(x - d, gy / 2 - d / 2, d, d);

		jg.setColor(C.background);
		jg.fillRect(-1 * (gz + R.MARGIN), -1 * (gz + R.MARGIN), gx + gz + 3 * R.MARGIN, gy + gz + 4 * R.MARGIN);
		jg.setColor(C.bore);
		jg.fillRect(0, 0, gx, gy);
		jg.setColor(C.tube);
		jg.setStroke(gz);
		jg.drawRect(-1 * gz, -1 * gz, gx + gz, gy + gz);
		jg.setStroke(1);

		// scale ticks every 10 mm from the bottom end up past the top hole
		const ticks = Math.ceil(positions[0] / R.TICK_SPACING) + R.EXTRA_TICKS;
		jg.setColor(C.ticks);
		for (let i = 1; i <= ticks; i++) {
			const x = sc * (length - R.TICK_SPACING * i);
			jg.drawLine(x, gy - R.TICK_HEIGHT, x, gy);
		}

		const emb = design.embouchure;
		jg.setColor(C.embouchure);
		jg.fillRect(0, (gy - sc * emb.width) / 2, sc * emb.length, sc * emb.width);

		jg.setColor(C.hole);
		holes.forEach(fillHole);
		jg.setColor(C.thumbHole);
		fillHole(holes[WhistleDesign.THUMB_HOLE]);

		jg.setColor(C.labels);
		holes.forEach(({ x, d }, i) => {
			if (d > 0) jg.drawString(R.HOLE_LABELS[i], x - d + R.LABEL_OFFSET, gy + gz);
		});
		jg.paint();
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { WhistleRenderer };
}
