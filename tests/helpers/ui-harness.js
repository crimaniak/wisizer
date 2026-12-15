// ui-harness.js - runs our page scripts (in index.html order) in a Node vm
// context against a small fake DOM built from src/index.html: the
// <form name="fluteForm"> fields plus every element with an id.
//
// It behaves like a browser where the page relies on it:
// - field values are strings; type="number" inputs drop non-numbers
// - change events run addEventListener listeners and inline on* attributes
// - <option> without a value attribute takes its text as value

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', '..', 'src');
const HTML = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');

// Our own scripts, in the order index.html loads them.
const THIRD_PARTY = ['assets/skin.js'];
const SCRIPTS = [...HTML.matchAll(/<script[^>]*\ssrc="\.\/([^"]+)"/g)]
	.map((m) => m[1])
	.filter((src) => !THIRD_PARTY.includes(src));

const NUMBER_RE = /^-?(\d+(\.\d+)?|\.\d+)([eE][-+]?\d+)?$/;
const stripAscii = (s) => s.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '');

function parseAttrs(tag) {
	const attrs = {};
	for (const [, name, value] of tag.matchAll(/([\w-]+)="([^"]*)"/g)) attrs[name] = value;
	return attrs;
}

function decodeText(html) {
	return html.replace(/&nbsp;/g, ' ').replace(/<[^>]*>/g, '');
}

class FakeElement {
	constructor(tagName, attrs = {}) {
		this.tagName = tagName.toUpperCase();
		this.attrs = { ...attrs };
		this.id = attrs.id ?? '';
		this.children = [];
		this.listeners = {};
		this.hidden = 'hidden' in attrs;
		this.title = attrs.title ?? '';
		this._text = '';
		this._html = null;
		this.className = attrs.class ?? '';
		this.style = {};
	}
	setAttribute(name, value) { this.attrs[name] = String(value); }
	getAttribute(name) { return this.attrs[name] ?? null; }
	appendChild(child) { this.children.push(child); child.parentNode = this; return child; }
	replaceChildren(...nodes) {
		this.children = []; this._text = ''; this._html = null;
		nodes.forEach((n) => this.appendChild(typeof n === 'string' ? Object.assign(new FakeElement('#text'), { _text: n }) : n));
	}
	get textContent() {
		if (this._html !== null) return decodeText(this._html);
		return this._text + this.children.map((c) => c.textContent).join('');
	}
	set textContent(v) { this.children = []; this._html = null; this._text = String(v); }
	get innerHTML() { return this._html ?? this.textContent; }
	set innerHTML(v) { this.children = []; this._html = String(v); }
	// like the browser, adding the same listener twice has no effect
	addEventListener(type, fn) {
		const list = (this.listeners[type] ??= []);
		if (!list.includes(fn)) list.push(fn);
	}
	removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] ?? []).filter((f) => f !== fn); }
}

class FakeInput extends FakeElement {
	constructor(attrs) {
		super('input', attrs);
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

class FakeOption extends FakeElement {
	constructor(text = '', value) {
		super('option', value === undefined ? {} : { value });
		this.text = text;
	}
	get text() { return this._text; }
	set text(v) { this._text = String(v); }
	get value() { return this.attrs.value ?? stripAscii(this._text); }
	set value(v) { this.attrs.value = String(v); }
}

class FakeOptgroup extends FakeElement {
	constructor() { super('optgroup'); }
	get label() { return this.attrs.label ?? ''; }
	set label(v) { this.attrs.label = String(v); }
}

class FakeSelect extends FakeElement {
	constructor(attrs) {
		super('select', attrs);
		this.name = attrs.name;
		this.selectedIndex = -1;
	}
	get options() {
		return this.children.flatMap((c) => (c instanceof FakeOptgroup ? c.children : [c]));
	}
	appendChild(child) {
		super.appendChild(child);
		if (this.selectedIndex < 0 && this.options.length) this.selectedIndex = 0;
		return child;
	}
	replaceChildren(...nodes) { super.replaceChildren(...nodes); this.selectedIndex = this.options.length ? 0 : -1; }
	get value() { return this.selectedIndex < 0 ? '' : this.options[this.selectedIndex].value; }
	set value(v) { this.selectedIndex = this.options.findIndex((o) => o.value === String(v)); }
}

function createElement(tag) {
	switch (tag.toLowerCase()) {
		case 'option': return new FakeOption();
		case 'optgroup': return new FakeOptgroup();
		case 'select': return new FakeSelect({});
		case 'input': return new FakeInput({});
		default: return new FakeElement(tag);
	}
}

function buildForm() {
	const formHtml = HTML.match(/<form name="fluteForm"[\s\S]*?<\/form>/)[0];
	const form = {};
	for (const m of formHtml.matchAll(/<select([^>]*)>([\s\S]*?)<\/select>/g)) {
		const select = new FakeSelect(parseAttrs(m[1]));
		let selected = 0;
		for (const o of m[2].matchAll(/<option([^>]*)>([\s\S]*?)(?=<option|<\/select>|$)/g)) {
			const attrs = parseAttrs(o[1]);
			if (/\bselected\b/.test(o[1])) selected = select.options.length;
			select.appendChild(new FakeOption(decodeText(o[2].replace(/<\/option>[\s\S]*$/, '')), attrs.value));
		}
		select.selectedIndex = select.options.length ? selected : -1;
		select.defaultIndex = select.selectedIndex;
		form[select.name] = select;
	}
	for (const [tag] of formHtml.matchAll(/<input[^>]*>/g)) {
		const attrs = parseAttrs(tag);
		if (attrs.name) form[attrs.name] = new FakeInput(attrs);
	}
	// like HTMLFormElement.reset(); not enumerable, so not taken for a field
	Object.defineProperty(form, 'reset', {
		value() {
			for (const field of Object.values(form)) {
				if (field instanceof FakeSelect) field.selectedIndex = field.defaultIndex ?? (field.options.length ? 0 : -1);
				else field.value = field.attrs.value ?? '';
			}
		},
	});
	return form;
}

// like window.sessionStorage
class FakeStorage {
	constructor() { this.items = new Map(); }
	getItem(key) { return this.items.has(key) ? this.items.get(key) : null; }
	setItem(key, value) { this.items.set(key, String(value)); }
	removeItem(key) { this.items.delete(key); }
}

// every element with an id that is not a form field
function buildElements() {
	const elements = {};
	for (const m of HTML.matchAll(/<(\w+)([^>]*\sid="([^"]+)"[^>]*)>/g)) {
		const [, tag, attrText, id] = m;
		if (/^(input|select)$/i.test(tag) && /\sname="/.test(attrText)) continue;
		elements[id] = new FakeElement(tag, parseAttrs(attrText));
	}
	return elements;
}

// An element tree as plain data: [tag, attributes, text?] for each element, depth first.
function describeTree(element) {
	return element.children.flatMap((child) => [
		[child.tagName.toLowerCase(), { ...child.attrs }, ...(child._text ? [child._text] : [])],
		...describeTree(child),
	]);
}

// Creates a fresh page. Options: { innerWidth, storage }; pass the storage of
// an earlier page to reload it in the same tab.
function createPage({ innerWidth = 1280, storage = new FakeStorage() } = {}) {
	const form = buildForm();
	const elements = buildElements();
	const page = { form, elements };

	const window = new FakeElement('window');
	window.innerWidth = innerWidth;
	window.sessionStorage = storage;
	const document = new FakeElement('document');
	Object.assign(document, {
		forms: { fluteForm: form },
		getElementById: (id) => elements[id] ?? Object.values(form).find((f) => f.id === id) ?? null,
		createElement,
		createElementNS: (ns, tag) => Object.assign(new FakeElement(tag), { namespaceURI: ns }),
	});
	const context = vm.createContext({
		window,
		document,
		console,
		Option: function (text, value) { return new FakeOption(text, value); },
	});
	for (const file of SCRIPTS) {
		const code = fs.readFileSync(path.join(SRC, file), 'utf8');
		vm.runInContext(code, context, { filename: path.join(SRC, file) });
	}

	const inlineHandlers = new Map();
	function dispatch(target, type, properties = {}) {
		const event = { type, target, currentTarget: target, preventDefault() {}, ...properties };
		const code = target.attrs && target.attrs['on' + type];
		if (code) {
			if (!inlineHandlers.has(code))
				inlineHandlers.set(code, vm.runInContext(`(function (event) {\n${code}\n})`, context));
			inlineHandlers.get(code).call(target, event);
		}
		for (const fn of [...(target.listeners[type] ?? [])]) fn.call(target, event);
	}

	page.context = context;
	page.storage = storage;
	page.window = window;
	page.document = document;
	page.dispatch = dispatch;
	page.load = () => { dispatch(document, 'DOMContentLoaded'); dispatch(window, 'DOMContentLoaded'); };
	page.resize = () => dispatch(window, 'resize');
	// user edits a field: a select takes an option index, an input a value
	page.change = (name, value) => {
		const field = form[name];
		if (field instanceof FakeSelect) field.selectedIndex = value;
		else field.value = value;
		dispatch(field, 'change');
	};
	page.listenerCount = (target, type) => (target.listeners[type] ?? []).length;
	page.diagram = () => describeTree(elements.diagram);

	// Plain snapshot of everything a user can see.
	page.snapshot = () => ({
		fields: Object.fromEntries(Object.entries(form).map(([k, f]) =>
			[k, f instanceof FakeSelect ? f.selectedIndex : f.value])),
		keyheader: elements.keyheader.textContent,
		canvasheader: elements.canvasheader.textContent,
		// info icons shown before hole diameters: { capNote3: tooltip }
		capNotes: Object.fromEntries(Object.entries(elements)
			.filter(([id, el]) => id.startsWith('capNote') && !el.hidden).map(([id, el]) => [id, el.title])),
		// one line per SVG element: [tag, 'name=value ...', text?]
		draw: page.diagram().map(([tag, attrs, ...text]) =>
			[tag, Object.entries(attrs).map(([k, v]) => `${k}=${v}`).join(' '), ...text]),
	});
	return page;
}

module.exports = { createPage, buildForm, FakeStorage, SCRIPTS };
