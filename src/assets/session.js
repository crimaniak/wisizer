// session.js - remembers the entered values for this browser tab, by field
// name, so a reload or going back keeps them. The browser's own form restore
// is switched off (autocomplete="off"): it matches values to fields by their
// position, which puts them into the wrong fields after the page changes.

class FormSession {
	static KEY = 'wisizer.form';
	static VERSION = 1;                  // raise when saved values change meaning

	// storage: a Web Storage object (window.sessionStorage), or null when
	// the browser offers none; then nothing is remembered
	constructor(storage) {
		this.storage = storage;
	}

	// window.sessionStorage, or null when it is missing or not allowed
	static storageOf(window) {
		try {
			return window.sessionStorage ?? null;
		} catch {
			return null;
		}
	}

	// values: { fieldName: value }; caps: Map hole index -> { sized, capped }
	save(values, caps) {
		if (!this.storage) return;
		const data = { version: FormSession.VERSION, values, caps: [...caps] };
		try {
			this.storage.setItem(FormSession.KEY, JSON.stringify(data));
		} catch {
			// full or not allowed: the page still works, it just forgets
		}
	}

	// { values, caps } as saved, or null when nothing usable is saved
	load() {
		if (!this.storage) return null;
		try {
			const data = JSON.parse(this.storage.getItem(FormSession.KEY));
			if (!data || data.version !== FormSession.VERSION || typeof data.values !== 'object' || !data.values) return null;
			return { values: data.values, caps: new Map(Array.isArray(data.caps) ? data.caps : []) };
		} catch {
			return null;
		}
	}
}

if (typeof module !== 'undefined' && module.exports) {
	module.exports = { FormSession };
}
