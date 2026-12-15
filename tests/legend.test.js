// Field labels carry the legend's explanation as a tooltip; the tooltips must
// stay in step with the legend.

const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const HTML = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8');

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&lt;': '<', '&gt;': '>', '&#916;': 'Δ' };
const decode = (text) => text.replace(/&[#\w]+;/g, (e) => ENTITIES[e] ?? e);
const plain = (markup) => decode(markup.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

// legend term -> its explanation as plain text
function legend() {
	const list = HTML.slice(HTML.indexOf('<h4>Legend</h4>'), HTML.indexOf('</dl>'));
	return new Map([...list.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)(?=<\/dd>)/gs)]
		.map(([, term, text]) => [plain(term), plain(text)]));
}

// labels with a tooltip: { term, title, label }
function tips() {
	return [...HTML.matchAll(/<span class="legend-tip" data-legend="([^"]*)" title="([^"]*)">(.*?)<\/span>/g)]
		.map(([, term, title, label]) => ({ term: decode(term), title: decode(title), label: plain(label) }));
}

// legend entries with no label of their own on the form
const UNLABELLED = ['emb'];

describe('label tooltips from the legend', () => {
	test('every tooltip is the text of its legend entry', () => {
		const entries = legend();
		assert.ok(tips().length >= 17);
		for (const { term, title, label } of tips()) {
			assert.ok(entries.has(term), `label "${label}": no legend entry "${term}"`);
			assert.strictEqual(title, entries.get(term), `label "${label}"`);
		}
	});

	test('every legend entry has a labelled field', () => {
		const used = new Set(tips().map((t) => t.term));
		const missing = [...legend().keys()].filter((term) => !used.has(term) && !UNLABELLED.includes(term));
		assert.deepStrictEqual(missing, []);
	});

	test('no element carries a tooltip without the legend-tip class', () => {
		const spans = HTML.match(/<span[^>]*data-legend=/g) ?? [];
		assert.ok(spans.every((s) => s.includes('class="legend-tip"')));
	});
});

describe('hole names', () => {
	global.WhistleDesign = require('../src/assets/acoustics.js').WhistleDesign;
	const { WhistleRenderer } = require('../src/assets/renderer.js');
	const rowLabels = () => {
		const table = HTML.slice(HTML.indexOf('name="diamEmb1"'), HTML.indexOf('name="freqEnd"'));
		return [...table.matchAll(/<tr>\s*<td>([^<]*)<\/td>/g)].map(([, label]) => plain(label)).filter(Boolean);
	};

	test('the table rows are named like the diagram labels', () => {
		assert.deepStrictEqual(rowLabels(), [...WhistleRenderer.HOLE_LABELS, 'End']);
	});

	test('the legend explains every hole name', () => {
		const text = legend().get('hole');
		for (const name of WhistleRenderer.HOLE_LABELS) assert.match(text, new RegExp(`\\b${name}\\b`), name);
	});

	test('finger spacing labels use the same names', () => {
		const spacings = [...HTML.matchAll(/style="font-size:x-small">([^<]*)<\/td>/g)].map(([, label]) => plain(label));
		assert.deepStrictEqual(spacings, ['T1-2', 'T1-Th', 'T2-3', 'T1-3', 'B1-2', 'B2-3', 'B1-3']);
	});
});
