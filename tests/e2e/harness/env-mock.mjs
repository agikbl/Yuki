/**
 * Headless environment and browser mock harness for YUKI E2E tests.
 * Provides self-contained simulation of localStorage, DOM elements,
 * Tauri IPC hooks, and Win32 coordinate calculations.
 */

export class MockStorage {
	constructor(initialData = {}) {
		this._store = new Map(Object.entries(initialData));
	}

	getItem(key) {
		return this._store.has(key) ? this._store.get(key) : null;
	}

	setItem(key, value) {
		this._store.set(String(key), String(value));
	}

	removeItem(key) {
		this._store.delete(String(key));
	}

	clear() {
		this._store.clear();
	}

	get length() {
		return this._store.size;
	}

	key(index) {
		const keys = Array.from(this._store.keys());
		return keys[index] || null;
	}

	dump() {
		return Object.fromEntries(this._store.entries());
	}
}

export class MockElement {
	constructor(tag, initialRect = { x: 0, y: 0, width: 0, height: 0 }) {
		this.tagName = tag.toUpperCase();
		this.classList = new Set();
		this.style = {};
		this.children = [];
		this.rect = { ...initialRect };
		this.textContent = "";
		this._listeners = new Map();
	}

	addClass(cls) {
		this.classList.add(cls);
		return this;
	}

	removeClass(cls) {
		this.classList.delete(cls);
		return this;
	}

	hasClass(cls) {
		return this.classList.has(cls);
	}

	setRect(x, y, width, height) {
		this.rect = { x, y, width, height };
		return this;
	}

	getBoundingClientRect() {
		return {
			left: this.rect.x,
			top: this.rect.y,
			right: this.rect.x + this.rect.width,
			bottom: this.rect.y + this.rect.height,
			width: this.rect.width,
			height: this.rect.height,
			x: this.rect.x,
			y: this.rect.y
		};
	}

	addEventListener(type, listener) {
		if (!this._listeners.has(type)) {
			this._listeners.set(type, []);
		}
		this._listeners.get(type).push(listener);
	}

	dispatchEvent(event) {
		const listeners = this._listeners.get(event.type) || [];
		for (const l of listeners) {
			l(event);
		}
		return true;
	}
}

export class MockTauriIPC {
	constructor() {
		this.invocations = [];
		this.emittedEvents = [];
		this.listeners = new Map();
	}

	async invoke(cmd, args = {}) {
		this.invocations.push({ cmd, args, timestamp: Date.now() });
		if (cmd === "update_notch_rect") {
			return { status: "ok", rect: args.rect };
		}
		if (cmd === "save_setting") {
			return { status: "saved", key: args.key, value: args.value };
		}
		return null;
	}

	async listen(event, callback) {
		if (!this.listeners.has(event)) {
			this.listeners.set(event, []);
		}
		this.listeners.get(event).push(callback);
		return () => {
			const list = this.listeners.get(event) || [];
			const idx = list.indexOf(callback);
			if (idx !== -1) list.splice(idx, 1);
		};
	}

	async emit(event, payload) {
		this.emittedEvents.push({ event, payload, timestamp: Date.now() });
		const callbacks = this.listeners.get(event) || [];
		for (const cb of callbacks) {
			cb({ event, payload });
		}
	}

	getLastInvocation(cmd) {
		for (let i = this.invocations.length - 1; i >= 0; i--) {
			if (this.invocations[i].cmd === cmd) return this.invocations[i];
		}
		return null;
	}

	clear() {
		this.invocations = [];
		this.emittedEvents = [];
		this.listeners.clear();
	}
}

export function setupTestEnvironment(initialStorage = {}) {
	const storage = new MockStorage(initialStorage);
	const tauri = new MockTauriIPC();
	const eventBus = new Map();

	const customWindow = {
		localStorage: storage,
		dispatchEvent: (ev) => {
			const handlers = eventBus.get(ev.type) || [];
			for (const h of handlers) h(ev);
			return true;
		},
		addEventListener: (type, handler) => {
			if (!eventBus.has(type)) eventBus.set(type, []);
			eventBus.get(type).push(handler);
		},
		removeEventListener: (type, handler) => {
			const handlers = eventBus.get(type) || [];
			const idx = handlers.indexOf(handler);
			if (idx !== -1) handlers.splice(idx, 1);
		}
	};

	return { storage, tauri, customWindow };
}
