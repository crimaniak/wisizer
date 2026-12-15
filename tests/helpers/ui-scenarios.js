// ui-scenarios.js - user interaction scenarios replayed by the UI golden test.
// Each scenario drives a fresh page the way a user does (load, then change
// events on fields); the snapshot taken afterwards is compared with
// tests/fixtures/ui-golden.json.

const UNITS = { mm: 0, inches: 1 };
const INTONATIONS = { just: 0, hbTrad: 1, et: 2 };
const KEY_D = 6;
const ALL_KEYS = Array.from({ length: 32 }, (_, i) => i + 1);
const SAMPLE_KEYS = [1, 6, 12, 17, 22, 32];

function chooseKey(page, { key, units = UNITS.mm, intonation = INTONATIONS.hbTrad }) {
	page.load();
	page.change('convert', units);
	page.change('intonation', intonation);
	page.change('key', key);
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
	p.change('calib', '442');
});

add('D: flute design', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('design', 1);
});

add('D: thumb hole closed', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('diam2', '0');
});

add('D: lowest hole closed', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('diam7', '0');
});

add('D: hole 1 frequency zero closes the hole', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('freq1', '0');
});

add('D: edited frequencies', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('freq3', '990');
	p.change('freqEnd', '590');
});

add('D: temperature 20 C', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('tempC', '20');
});

add('D: temperature from 50 F', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('tempF', '50');
});

add('D: end effect and tip length', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('endEfFactor', '0.6');
	p.change('tipLength', '12');
});

add('D: slide 25 cents', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('slideCents', '25');
});

add('D: embouchure edited', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('diamEmb1', '5');
	p.change('diamEmb2', '9');
	p.change('embWall', '3');
});

add('D mm: tube OD changed (HoleInit)', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('OuterDiam', '16');
});

add('D inches: tube OD changed (HoleInit)', (p) => {
	chooseKey(p, { key: KEY_D, units: UNITS.inches });
	p.change('OuterDiam', '0.625');
});

add('D: narrow window', (p) => chooseKey(p, { key: KEY_D }), { innerWidth: 800 });

add('D: resize redraw', (p) => {
	chooseKey(p, { key: KEY_D });
	p.resize();
});

// tube picker: option index = position among all options ("custom size" is 0)
const tubeOption = (page, name) => page.form.tubePreset.options.findIndex((o) => o.value === name);

add('D: catalog tube 16 mm pressure pipe', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('tubePreset', tubeOption(p, '16 mm pressure pipe'));
});

add('D inches: catalog tube 3/4 in PVC Schedule 40', (p) => {
	chooseKey(p, { key: KEY_D, units: UNITS.inches });
	p.change('tubePreset', tubeOption(p, '3/4 in PVC Schedule 40'));
});

add('D: catalog tube, then non-standard wall', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('tubePreset', tubeOption(p, '20 mm electrical conduit'));
	p.change('wall', '1.8');
});

add('D: typed size of a catalog tube selects it', (p) => {
	chooseKey(p, { key: KEY_D });
	p.change('OuterDiam', '25');
	p.change('wall', '2.3');
});

add('key 1, Just: 1 in tube, sized lower hole capped to fit', (p) => {
	chooseKey(p, { key: 1, intonation: INTONATIONS.just });
	p.change('tubePreset', tubeOption(p, '1 in PVC Schedule 40'));
});

add('key 1, Just: 1 in tube, typed hole too large', (p) => {
	chooseKey(p, { key: 1, intonation: INTONATIONS.just });
	p.change('tubePreset', tubeOption(p, '1 in PVC Schedule 40'));
	p.change('diam4', '11.5');
});

const NOTATIONS = { english: 0, german: 1, spn: 2, solfege: 3 };
for (const [notation, index] of Object.entries(NOTATIONS).slice(1)) {
	add(`notation ${notation}: D`, (p) => {
		chooseKey(p, { key: KEY_D });
		p.change('notation', index);
	});
	add(`notation ${notation}: Low D in ET`, (p) => {
		chooseKey(p, { key: 18, intonation: INTONATIONS.et });
		p.change('notation', index);
	});
}

module.exports = { scenarios };
