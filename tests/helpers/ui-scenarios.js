// ui-scenarios.js - user interaction scenarios replayed by the UI golden test.
// Each scenario drives a fresh page and returns nothing; the snapshot taken
// afterwards is compared with tests/fixtures/ui-golden.json.

const UNITS = { mm: 0, inches: 1 };
const INTONATIONS = { just: 0, hbTrad: 1, et: 2 };
const KEY_D = 6;
const ALL_KEYS = Array.from({ length: 32 }, (_, i) => i + 1);
const SAMPLE_KEYS = [1, 6, 12, 17, 22, 32];

function chooseKey(page, { key, units = UNITS.mm, intonation = INTONATIONS.hbTrad }) {
	page.load();
	page.select('convert', units);
	page.select('intonation', intonation);
	page.select('key', key);
	page.call('KeyChange');
}

const scenarios = [];
const add = (name, run, pageOptions) => scenarios.push({ name, run, pageOptions });

add('initial page load', (p) => p.load());

for (const key of ALL_KEYS)
	add(`key ${key}, mm, HB-trad`, (p) => chooseKey(p, { key }));

for (const [unitName, units] of Object.entries(UNITS))
	for (const [intName, intonation] of Object.entries(INTONATIONS)) {
		if (unitName === 'mm' && intName === 'hbTrad') continue;
		for (const key of SAMPLE_KEYS)
			add(`key ${key}, ${unitName}, ${intName}`, (p) => chooseKey(p, { key, units, intonation }));
	}

add('D: calibration 442', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('calib', '442');
	p.call('KeyChange');
});

add('D: flute design', (p) => {
	chooseKey(p, { key: KEY_D });
	p.select('design', 1);
	p.call('Calculate');
});

add('D: thumb hole closed', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('diam2', '0');
	p.call('Calculate');
});

add('D: lowest hole closed', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('diam7', '0');
	p.call('Calculate');
});

add('D: hole 1 frequency zero closes the hole', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('freq1', '0');
	p.call('Calculate');
});

add('D: edited frequencies', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('freq3', '990');
	p.set('freqEnd', '590');
	p.call('Calculate');
});

add('D: temperature 20 C', (p) => {
	chooseKey(p, { key: KEY_D });
	p.call('Temp', '20');
});

add('D: temperature from 50 F', (p) => {
	chooseKey(p, { key: KEY_D });
	p.call('Temp', (50 - 32) * 5 / 9);
});

add('D: end effect and tip length', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('endEfFactor', '0.6');
	p.set('tipLength', '12');
	p.call('Calculate');
});

add('D: slide 25 cents', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('slideCents', '25');
	p.call('Slide');
});

add('D: embouchure edited', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('diamEmb1', '5');
	p.set('diamEmb2', '9');
	p.set('embWall', '3');
	p.call('Calculate');
});

add('D mm: tube OD changed (HoleInit)', (p) => {
	chooseKey(p, { key: KEY_D });
	p.set('OuterDiam', '16');
	p.call('HoleInit');
});

add('D inches: tube OD changed (HoleInit)', (p) => {
	chooseKey(p, { key: KEY_D, units: UNITS.inches });
	p.set('OuterDiam', '0.625');
	p.call('HoleInit');
});

add('D: narrow window', (p) => chooseKey(p, { key: KEY_D }), { innerWidth: 800 });

add('D: resize redraw', (p) => {
	chooseKey(p, { key: KEY_D });
	p.fire('resize');
});

module.exports = { scenarios };
