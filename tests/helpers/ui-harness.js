// ui-harness.js - runs the real browser scripts (music.js, acoustics.js,
// whistle-designer-13.js) in a Node vm context against a fake DOM whose form
// is built from the <form name="fluteForm"> markup in src/index.html.
//
// Field values behave like the browser: they are always strings, and
// type="number" inputs drop anything that is not a valid number.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', '..', 'src');
// Our own scripts, in the order index.html loads them; the third-party
// graphics and skin scripts are replaced by stubs.
const THIRD_PARTY = ['assets/wz_jsgraphics.js', 'assets/skin.js'];
const SCRIPTS = [...fs.readFileSync(path.join(SRC, 'index.html'), 'utf8')
	.matchAll(/<script[^>]*\ssrc="\.\/([^"]+)"/g)]
	.map((m) => m[1])
	.filter((src) => !THIRD_PARTY.includes(src));

const NUMBER_RE = /^-?(\d+(\.\d+)?|\.\d+)([eE][-+]?\d+)?$/;

function parseAttrs(tag) {
	const attrs = {};
	for (const [, name, value] of tag.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[name] = value;
	return attrs;
}

function decodeText(html) {
	return html.replace(/&nbsp;/g, ' ').replace(/<[^>]*>/g, '');
}

class FakeInput {
	constructor(attrs) {
		this.name = attrs.name;
		this.type = attrs.type || 'text';
		this.value = attrs.value ?? '';
	}
	get value() { return this._value; }
	set value(v) {
		const s = String(v);
		this._value = this.type === 'number' && s !== '' && !NUMBER_RE.test(s) ? '' : s;
	}
}

class FakeSelect {
	constructor(name, options, selectedIndex) {
		this.name = name;
		this.options = options;
		this.selectedIndex = selectedIndex;
	}
	// <option> without a value attribute: value is its text, ASCII whitespace stripped
	get value() { return this.options[this.selectedIndex].replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, ''); }
}

function buildForm() {
	const html = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
	const formHtml = html.match(/<form name="fluteForm"[\s\S]*?<\/form>/)[0];
	const form = {};
	for (const m of formHtml.matchAll(/<select([^>]*)>([\s\S]*?)<\/select>/g)) {
		const name = parseAttrs(m[1]).name;
		const options = [];
		let selected = 0;
		for (const o of m[2].matchAll(/<option([^>]*)>([\s\S]*?)(?=<option|<\/select>|$)/g)) {
			if (/\bselected\b/.test(o[1])) selected = options.length;
			options.push(decodeText(o[2].replace(/<\/option>[\s\S]*$/, '')));
		}
		form[name] = new FakeSelect(name, options, selected);
	}
	for (const [tag] of formHtml.matchAll(/<input[^>]*>/g)) {
		const attrs = parseAttrs(tag);
		if (attrs.name) form[attrs.name] = new FakeInput(attrs);
	}
	return form;
}

class RecordingGraphics {
	constructor(log, id) {
		this.log = log;
		log.push(['new', id]);
		return new Proxy(this, {
			get: (target, prop) => {
				if (prop in target) return target[prop];
				return (...args) => { log.push([prop, ...args]); };
			},
		});
	}
}

// Creates a fresh page. Options: { innerWidth }.
function createPage({ innerWidth = 1280 } = {}) {
	const form = buildForm();
	const elements = { keyheader: { innerHTML: '' }, canvasheader: { innerHTML: '' } };
	const listeners = {};
	const page = { form, elements, drawLog: [] };

	const window = {
		innerWidth,
		addEventListener(type, fn) { (listeners[type] ??= new Set()).add(fn); },
	};
	const document = {
		forms: { fluteForm: form },
		getElementById: (id) => elements[id],
	};
	const context = vm.createContext({
		window,
		document,
		console,
		jsGraphics: function (id) { page.drawLog = []; return new RecordingGraphics(page.drawLog, id); },
	});
	for (const file of SCRIPTS) {
		const code = fs.readFileSync(path.join(SRC, file), 'utf8');
		vm.runInContext(code, context, { filename: path.join(SRC, file) });
	}

	page.context = context;
	page.call = (fnName, ...args) => context[fnName](...args);
	page.fire = (type) => { for (const fn of listeners[type] ?? []) fn(); };
	page.load = () => page.fire('DOMContentLoaded');
	page.select = (name, index) => { form[name].selectedIndex = index; };
	page.set = (name, value) => { form[name].value = value; };
	page.listenerCount = (type) => (listeners[type] ? listeners[type].size : 0);

	// Plain snapshot of everything a user can see.
	page.snapshot = () => ({
		fields: Object.fromEntries(Object.entries(form).map(([k, f]) =>
			[k, f instanceof FakeSelect ? f.selectedIndex : f.value])),
		keyheader: elements.keyheader.innerHTML,
		canvasheader: elements.canvasheader.innerHTML,
		draw: page.drawLog.map((call) => call.map((v) =>
			typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1e6) / 1e6 : (typeof v === 'number' ? String(v) : v))),
	});
	return page;
}

module.exports = { createPage, buildForm, SCRIPTS };
