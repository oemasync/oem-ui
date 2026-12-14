/*
 * preset-picker — the studio-kit preset list.
 *
 * Why a custom element in light DOM: tokens, [data-theme] scoping
 * and the runtime binders all work through the light DOM; shadow
 * DOM hides the element from all three.
 * Why request events only: the host owns the preset data (often
 * persisted), so the component asks and the host answers by
 * setting new data. It never writes a list on its own.
 * Why never throw: host data crosses a network boundary; one
 * malformed record renders an error state, not a dead page.
 */
(function () {
	'use strict';

	var EVENT_NAMES = [
		'cm:preset-picker-apply',
		'cm:preset-picker-save',
		'cm:preset-picker-update',
		'cm:preset-picker-rename',
		'cm:preset-picker-delete',
	];

	function warn(msg) {
		try {
			if (typeof console !== 'undefined' && console.warn) {
				console.warn('[preset-picker] ' + msg);
			}
		} catch (e) {}
	}

	function isPlainObject(v) {
		return v !== null && typeof v === 'object' && !Array.isArray(v);
	}

	function normalizePresets(input) {
		var errors = [];
		var out = [];
		if (input === undefined || input === null) return { presets: out, errors: errors };
		if (!Array.isArray(input)) {
			errors.push('presets must be an array');
			return { presets: out, errors: errors };
		}
		var seen = {};
		for (var i = 0; i < input.length; i++) {
			var p = input[i];
			if (!isPlainObject(p)) {
				errors.push('preset at index ' + i + ' is not an object');
				continue;
			}
			var id = p.id;
			var nm = p.name;
			if (typeof id !== 'string' || !id) {
				errors.push('preset at index ' + i + ' is missing an id');
				continue;
			}
			if (typeof nm !== 'string' || !nm.trim()) {
				errors.push('preset "' + id + '" is missing a name');
				continue;
			}
			if (seen[id]) {
				errors.push('duplicate preset id "' + id + '"');
				continue;
			}
			seen[id] = true;
			out.push({
				id: id,
				name: nm,
				kind: typeof p.kind === 'string' && p.kind ? p.kind : 'general',
				description: typeof p.description === 'string' ? p.description : '',
				builtin: p.builtin === true,
			});
		}
		return { presets: out, errors: errors };
	}

	function normalizeCurrent(input, presets) {
		if (input === null || input === undefined || input === '') return null;
		if (typeof input !== 'string') {
			warn('current must be a string id or null; rendering with no current preset');
			return null;
		}
		for (var i = 0; i < presets.length; i++) {
			if (presets[i].id === input) return input;
		}
		return null;
	}

	function groupPresets(presets, query) {
		var q = (typeof query === 'string' ? query : '').trim().toLowerCase();
		var order = [];
		var byKind = {};
		for (var i = 0; i < presets.length; i++) {
			var p = presets[i];
			if (q && p.name.toLowerCase().indexOf(q) === -1) continue;
			if (!byKind[p.kind]) {
				byKind[p.kind] = [];
				order.push(p.kind);
			}
			byKind[p.kind].push(p);
		}
		return order.map(function (kind) {
			return { kind: kind, items: byKind[kind] };
		});
	}

	function nameConflict(presets, name, excludeId) {
		var n = (typeof name === 'string' ? name : '').trim().toLowerCase();
		if (!n) return 'empty';
		for (var i = 0; i < presets.length; i++) {
			if (excludeId && presets[i].id === excludeId) continue;
			if (presets[i].name.trim().toLowerCase() === n) return 'duplicate';
		}
		return null;
	}

	function kindForNewPreset(presets, currentId) {
		for (var i = 0; i < presets.length; i++) {
			if (presets[i].id === currentId) return presets[i].kind;
		}
		if (presets.length) return presets[0].kind;
		return 'general';
	}

	/* Pure helpers, exported for the node contract test. */
	var pure = {
		normalizePresets: normalizePresets,
		normalizeCurrent: normalizeCurrent,
		groupPresets: groupPresets,
		nameConflict: nameConflict,
		kindForNewPreset: kindForNewPreset,
	};

	function ready() {
		return typeof document !== 'undefined' && document && typeof document.createElement === 'function';
	}

	function el(tag, cls, text) {
		var n = document.createElement(tag);
		if (cls) n.className = cls;
		if (text !== undefined && text !== null) n.textContent = String(text);
		return n;
	}

	function setAttrs(node, attrs) {
		for (var k in attrs) {
			if (Object.prototype.hasOwnProperty.call(attrs, k)) {
				if (attrs[k] === null || attrs[k] === undefined) node.removeAttribute(k);
				else node.setAttribute(k, String(attrs[k]));
			}
		}
	}

	function dispatch(host, type, detail) {
		var ev = null;
		try {
			ev = new CustomEvent(type, {
				detail: isPlainObject(detail) ? detail : {},
				bubbles: true,
				composed: true,
				cancelable: true,
			});
		} catch (e) {
			warn('CustomEvent unavailable for ' + type);
			return false;
		}
		host.dispatchEvent(ev);
		return !ev.defaultPrevented;
	}

	function parseJsonAttr(raw) {
		if (raw === null || raw === undefined || raw === '') return undefined;
		try {
			return JSON.parse(raw);
		} catch (e) {
			warn('invalid JSON in data-presets; rendering the error state');
			return '__invalid__';
		}
	}

	var counter = 0;

	function Picker(host) {
		this.host = host;
		this.root = null;
		this.parts = {};
		this.presets = [];
		this.current = null;
		this.dirty = false;
		this.busy = false;
		this.error = null;
		this.query = '';
		this.focusIndex = 0;
		this.editing = null; // {mode:'save'|'rename', id, value}
		this.pending = 0;
		this.subscribed = false;
		this.mutationObserver = null;
		this.roving = true;
		this.destroyed = false;
	}

	Picker.prototype.testid = function () {
		var t = this.host.getAttribute('data-testid');
		return t && t.trim() ? t.trim() : 'preset-picker';
	};

	Picker.prototype.uid = function (part) {
		counter += 1;
		return this.testid() + '-' + part + '-' + counter;
	};

	Picker.prototype.readHostData = function () {
		var presetsInput;
		var hasProp = false;
		try {
			hasProp = Object.prototype.hasOwnProperty.call(this.host, '__ppPresets');
		} catch (e) {}
		if (hasProp) presetsInput = this.host.__ppPresets;
		else if (this.host.hasAttribute && this.host.hasAttribute('data-presets')) {
			presetsInput = parseJsonAttr(this.host.getAttribute('data-presets'));
		} else presetsInput = this.presets;

		var norm;
		if (presetsInput === '__invalid__') {
			norm = { presets: [], errors: ['data-presets is not valid JSON'] };
		} else {
			norm = normalizePresets(presetsInput);
		}
		this.presets = norm.presets;
		this._errors = norm.errors;

		var currentInput;
		try {
			if (Object.prototype.hasOwnProperty.call(this.host, '__ppCurrent')) currentInput = this.host.__ppCurrent;
		} catch (e) {}
		if (currentInput === undefined) {
			currentInput = this.host.hasAttribute && this.host.hasAttribute('data-current')
				? this.host.getAttribute('data-current')
				: null;
		}
		this.current = normalizeCurrent(currentInput, this.presets);

		var dirtyInput;
		try {
			if (Object.prototype.hasOwnProperty.call(this.host, '__ppDirty')) dirtyInput = this.host.__ppDirty;
		} catch (e) {}
		if (dirtyInput === undefined) {
			dirtyInput = this.host.hasAttribute && this.host.hasAttribute('data-dirty')
				? this.host.getAttribute('data-dirty') === 'true'
				: this.dirty;
		}
		this.dirty = dirtyInput === true;

		try {
			if (Object.prototype.hasOwnProperty.call(this.host, '__ppBusy')) this.busy = this.host.__ppBusy === true;
		} catch (e) {}
		try {
			if (Object.prototype.hasOwnProperty.call(this.host, '__ppError')) {
				this.error = this.host.__ppError ? String(this.host.__ppError) : null;
			}
		} catch (e) {}
	};

	Picker.prototype.visiblePresets = function () {
		var groups = groupPresets(this.presets, this.query);
		var flat = [];
		for (var i = 0; i < groups.length; i++) {
			for (var j = 0; j < groups[i].items.length; j++) flat.push(groups[i].items[j]);
		}
		return { groups: groups, flat: flat };
	};

	Picker.prototype.stateValue = function () {
		if (this.error) return 'error';
		if (this.busy) return 'busy';
		var vis = this.visiblePresets();
		if (!vis.flat.length) return 'empty';
		return 'idle';
	};

	Picker.prototype.findPreset = function (id) {
		for (var i = 0; i < this.presets.length; i++) {
			if (this.presets[i].id === id) return this.presets[i];
		}
		return null;
	};

	/* ---------- rendering ---------- */

	Picker.prototype.build = function () {
		var host = this.host;
		var compact = host.hasAttribute && host.hasAttribute('compact');
		host.classList.add('cm-preset-picker');
		if (compact) host.classList.add('cm-preset-picker--compact');
		host.setAttribute('data-testid', this.testid());

		var root = el('div', 'cm-preset-picker__root');
		root.setAttribute('data-cm-preset-picker-root', '');

		var labelId = this.uid('label');
		var labelText = host.getAttribute('data-label') || 'Presets';
		var label = el('span', 'cm-preset-picker__label', labelText);
		label.id = labelId;
		root.appendChild(label);

		var bar = el('div', 'cm-preset-picker__bar');
		var searchId = this.uid('search');
		var search = el('input', 'cm-preset-picker__search');
		search.type = 'search';
		search.id = searchId;
		search.setAttribute('aria-labelledby', labelId);
		search.setAttribute('placeholder', 'Search presets');
		search.setAttribute('data-testid', this.testid() + '.search');
		var updateBtn = el('button', 'cm-preset-picker__action', 'Update');
		updateBtn.type = 'button';
		updateBtn.setAttribute('data-testid', this.testid() + '.update');
		var saveBtn = el('button', 'cm-preset-picker__action cm-preset-picker__action--primary', 'Save current as preset');
		saveBtn.type = 'button';
		saveBtn.setAttribute('data-testid', this.testid() + '.save');
		bar.appendChild(search);
		bar.appendChild(updateBtn);
		bar.appendChild(saveBtn);
		root.appendChild(bar);

		var body = el('div', 'cm-preset-picker__body');
		root.appendChild(body);

		var hint = el('p', 'cm-preset-picker__hint', 'Enter applies · F2 renames · Delete deletes (built-ins are protected).');
		hint.setAttribute('data-testid', this.testid() + '.hint');
		root.appendChild(hint);

		var error = el('p', 'cm-preset-picker__error');
		error.setAttribute('role', 'alert');
		error.setAttribute('data-testid', this.testid() + '.error');
		error.hidden = true;
		var status = el('p', 'cm-preset-picker__hint');
		status.setAttribute('aria-live', 'polite');
		status.setAttribute('data-testid', this.testid() + '.status');
		root.appendChild(error);
		root.appendChild(status);

		this.parts = {
			root: root,
			label: label,
			labelText: labelText,
			search: search,
			update: updateBtn,
			save: saveBtn,
			body: body,
			hint: hint,
			error: error,
			status: status,
			trigger: null,
			panel: null,
		};

		this.parts.bar = bar;
		this.parts.hintEl = hint;
		if (compact) {
			this.buildCompact(root);
		}

		host.appendChild(root);
		this.bind();
	};

	Picker.prototype.buildCompact = function (root) {
		var bar = this.parts.bar;
		var hint = this.parts.hintEl;
		var label = this.parts.label;
		var trigger = el('button', 'cm-preset-picker__trigger');
		trigger.type = 'button';
		trigger.setAttribute('data-testid', this.testid() + '.trigger');
		trigger.setAttribute('aria-haspopup', 'listbox');
		var text = el('span', 'cm-preset-picker__trigger-text', '');
		var chev = el('span', 'cm-preset-picker__trigger-chev', '▾');
		chev.setAttribute('aria-hidden', 'true');
		trigger.appendChild(text);
		trigger.appendChild(chev);

		var panel = el('div', 'cm-preset-picker__panel');
		panel.setAttribute('popover', 'auto');
		var pid = this.uid('panel');
		panel.id = pid;
		trigger.setAttribute('popovertarget', pid);
		trigger.setAttribute('aria-controls', pid);
		panel.setAttribute('aria-label', 'Preset list');
		panel.setAttribute('data-testid', this.testid() + '.panel');
		panel.appendChild(this.parts.body);
		this.parts.body = panel;
		this.parts.bar = bar;
		this.parts.hintEl = hint;
		// The popover is a sibling of the trigger, not a child of the
		// button (a popover inside a button would nest interactives).
		this.parts.trigger = trigger;
		this.parts.triggerText = text;
		this.parts.panel = panel;
		root.insertBefore(trigger, label.nextSibling);
		root.appendChild(panel);
		if (bar && bar.parentNode === root) panel.appendChild(bar);
		if (hint && hint.parentNode === root) panel.appendChild(hint);
	};

	Picker.prototype.bind = function () {
		var self = this;
		var p = this.parts;
		if (!p.root || p.root.__ppBound) return;
		p.root.__ppBound = true;

		p.search.addEventListener('input', function () {
			var s = p.search;
			var caret = null;
			try { caret = (typeof s.selectionStart === 'number') ? s.selectionStart : null; } catch (e) {}
			self.query = s.value || '';
			self.focusIndex = 0;
			self.render();
			if (s && typeof s.focus === 'function') {
				try { s.focus(); } catch (e) {}
				try {
					if (typeof s.setSelectionRange === 'function') {
						var pos = caret === null ? s.value.length : Math.min(caret, s.value.length);
						s.setSelectionRange(pos, pos);
					}
				} catch (e) {}
			}
		});

		p.save.addEventListener('click', function () {
			self.openSave();
		});
		p.update.addEventListener('click', function () {
			self.requestUpdate();
		});

		p.root.addEventListener('click', function (e) {
			var t = e.target;
			if (!t || typeof t.closest !== 'function') return;
			var row = t.closest('[data-pp-row]');
			if (!row) return;
			var item = row;
			var actBtn = t.closest('[data-pp-action]');
			if (actBtn) {
				var act = actBtn.getAttribute('data-pp-action');
				var id = actBtn.getAttribute('data-pp-id');
				if (act === 'rename') self.openRename(id, item);
				else if (act === 'delete') self.requestDelete(id);
				else if (act === 'apply') self.requestApply(id);
				return;
			}
			var nameEl = t.closest('[data-pp-name]');
			if (nameEl) {
				var pid = nameEl.getAttribute('data-pp-id');
				self.requestApply(pid);
			}
		});

		p.root.addEventListener('keydown', function (e) {
			self.onKeydown(e);
		});

		p.root.addEventListener('focusin', function (e) {
			var row = e.target && e.target.closest ? e.target.closest('[data-pp-row]') : null;
			if (!row) return;
			var vis = self.visiblePresets();
			var id = row.getAttribute('data-pp-id');
			for (var i = 0; i < vis.flat.length; i++) {
				if (vis.flat[i].id === id) { self.focusIndex = i; break; }
			}
		});

		if (p.trigger && p.panel) {
			p.panel.addEventListener('toggle', function (e) {
				var open = !!(e && e.newState === 'open');
				p.trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
				if (!open) self.restoreTriggerFocus();
			});
		}
	};

	Picker.prototype.restoreTriggerFocus = function () {
		var p = this.parts;
		if (!p.trigger || typeof p.trigger.focus !== 'function') return;
		try { p.trigger.focus(); } catch (e) {}
	};

	Picker.prototype.closePanel = function () {
		var panel = this.parts.panel;
		if (!panel || typeof panel.hidePopover !== 'function') return;
		try {
			if (typeof panel.matches === 'function' && panel.matches(':popover-open')) panel.hidePopover();
			else if (panel.hasAttribute && panel.hasAttribute('open')) panel.hidePopover();
		} catch (e) {}
	};

	Picker.prototype.openPanel = function () {
		var panel = this.parts.panel;
		if (!panel || typeof panel.showPopover !== 'function') return;
		try { panel.showPopover(); } catch (e) {}
		this.placePanel();
	};

	Picker.prototype.placePanel = function () {
		var panel = this.parts.panel;
		var trigger = this.parts.trigger;
		if (!panel || !trigger || typeof trigger.getBoundingClientRect !== 'function') return;
		try {
			var r = trigger.getBoundingClientRect();
			var w = panel.offsetWidth || r.width || 0;
			var h = panel.offsetHeight || 0;
			var vw = (typeof window !== 'undefined' && window.innerWidth) || r.width;
			var vh = (typeof window !== 'undefined' && window.innerHeight) || r.height;
			var pad = 8;
			var x = r.left;
			if (x + w > vw - pad) x = Math.max(pad, vw - w - pad);
			if (x < pad) x = pad;
			var y = r.bottom + 4;
			if (y + h > vh - pad && r.top - h - 4 >= pad) y = r.top - h - 4;
			if (y + h > vh - pad) y = Math.max(pad, vh - h - pad);
			if (y < pad) y = pad;
			panel.style.position = 'fixed';
			panel.style.inset = 'auto';
			panel.style.left = Math.round(x) + 'px';
			panel.style.top = Math.round(y) + 'px';
			panel.style.width = Math.round(Math.max(r.width, Math.min(w, vw - pad * 2))) + 'px';
		} catch (e) {}
	};

	Picker.prototype.render = function () {
		if (this.destroyed) return;
		this.readHostData();
		var host = this.host;
		var p = this.parts;
		if (!p.root) return;
		var state = this.stateValue();
		host.setAttribute('data-state', state);
		host.setAttribute('aria-busy', this.busy ? 'true' : 'false');
		if (this._errors && this._errors.length) {
			warn(this._errors.join('; '));
		}

		// Error part (host-set via property or attribute).
		if (this.error) {
			p.error.textContent = this.error;
			p.error.hidden = false;
		} else {
			p.error.textContent = '';
			p.error.hidden = true;
		}

		// Update availability: needs a current, non-builtin? (update is
		// allowed on builtin? brief: builtin cannot be renamed/deleted;
		// update follows the same protection so a shipped default
		// cannot be silently overwritten through this control.)
		var cur = this.current ? this.findPreset(this.current) : null;
		var canUpdate = !!(cur && this.dirty && !this.busy && !cur.builtin);
		this.applyDisabled(p.update, !canUpdate, canUpdate ? '' : this.updateReason(cur));
		p.update.setAttribute('data-testid', this.testid() + '.update');
		p.save.setAttribute('data-testid', this.testid() + '.save');
		this.applyDisabled(p.save, !!this.busy, this.busy ? 'Busy. Wait for the current request to finish.' : '');

		var lt = host.getAttribute('data-label');
		if (lt && p.label) p.label.textContent = lt;
		p.search.value = this.query || '';

		if (p.trigger) {
			var labelText = cur ? cur.name : 'No preset selected';
			if (cur && this.dirty) labelText += ' (modified)';
			p.triggerText.textContent = labelText;
			p.trigger.setAttribute('aria-label', 'Current preset: ' + labelText + '. Activate to choose a preset.');
			p.trigger.setAttribute('aria-expanded', p.panel && typeof p.panel.matches === 'function' && p.panel.matches(':popover-open') ? 'true' : 'false');
		}

		var hadListFocus = this.wasListFocused();
		var wantFocusId = null;
		if (hadListFocus) {
			var visNow = this.visiblePresets();
			if (visNow.flat[this.focusIndex]) wantFocusId = visNow.flat[this.focusIndex].id;
		}
		this.renderBody(state);
		this.renderStatus(state);
		if (hadListFocus && wantFocusId) this.refocusItemById(wantFocusId);
	};

	Picker.prototype.renderStatus = function (state) {
		var p = this.parts;
		if (!p.status) return;
		if (this.error) p.status.textContent = 'Error: ' + this.error;
		else if (state === 'busy') p.status.textContent = 'Working…';
		else if (state === 'empty') p.status.textContent = this.presets.length ? 'No presets match your search.' : 'No presets yet.';
		else p.status.textContent = '';
	};

	Picker.prototype.updateReason = function (cur) {
		if (this.busy) return 'Busy. Wait for the current request to finish.';
		if (!cur) return 'No current preset to update.';
		if (cur.builtin) return 'Built-in presets cannot be updated.';
		if (!this.dirty) return 'No changes to save. Update the current preset after you change settings.';
		return '';
	};

	Picker.prototype.applyDisabled = function (btn, disabled, reason, descId) {
		if (!btn) return;
		if (disabled) {
			btn.setAttribute('disabled', '');
			btn.setAttribute('aria-disabled', 'true');
			if (descId) btn.setAttribute('aria-describedby', descId);
			else if (reason) btn.setAttribute('aria-describedby', this.ensureReason(btn, reason));
			else btn.removeAttribute('aria-describedby');
		} else {
			btn.removeAttribute('disabled');
			btn.removeAttribute('aria-disabled');
			btn.removeAttribute('aria-describedby');
		}
	};

	Picker.prototype.ensureReason = function (btn, reason) {
		var id = btn.id;
		if (!id) {
			id = this.uid('reason');
			btn.id = id;
		}
		var rid = id + '-reason';
		var node = this.parts.root.querySelector('#' + rid.replace(/[^A-Za-z0-9_-]/g, '\\$&'));
		if (!node) {
			node = el('span', 'cm-preset-picker__hint', reason);
			node.id = rid;
			node.setAttribute('hidden', '');
			this.parts.root.appendChild(node);
		} else {
			node.textContent = reason;
		}
		return rid;
	};

	Picker.prototype.wasListFocused = function () {
		var ae = typeof document !== 'undefined' ? document.activeElement : null;
		return !!(ae && ae.closest && ae.closest('[data-pp-row]'));
	};

	Picker.prototype.renderBody = function (state) {
		var host = this.host;
		var p = this.parts;
		var scope = host.classList.contains('cm-preset-picker--compact') ? p.panel : p.root;
		var body = p.body;
		// In compact mode p.body IS the panel; in normal mode it is the
		// body div. Clear and rebuild either way.
		var target = body;
		if (!target) return;
		if (host.classList.contains('cm-preset-picker--compact') && p.panel) {
			var holder = p.panel.querySelector('[data-pp-panel-holder]');
			if (!holder) {
				holder = el('div', '');
				holder.setAttribute('data-pp-panel-holder', '');
				p.panel.appendChild(holder);
			}
			target = holder;
		}
		while (target.firstChild) target.removeChild(target.firstChild);

		if (state === 'error' && !this.presets.length) {
			var errBox = el('div', 'cm-preset-picker__empty', 'Preset data could not be read. ' + (this.error || ''));
			errBox.setAttribute('data-testid', this.testid() + '.empty');
			target.appendChild(errBox);
			return;
		}
		if (state === 'empty') {
			var msg = this.query
				? 'No presets match "' + this.query + '".'
				: 'No presets yet. Save the current settings as a preset to get started.';
			var empty = el('p', 'cm-preset-picker__empty', msg);
			empty.setAttribute('data-testid', this.testid() + '.empty');
			target.appendChild(empty);
			if (this.editing && this.editing.mode === 'save') {
				target.appendChild(this.buildSaveForm());
			}
			return;
		}

		var vis = this.visiblePresets();
		if (this.focusIndex >= vis.flat.length) this.focusIndex = Math.max(0, vis.flat.length - 1);
		if (this.focusIndex < 0) this.focusIndex = 0;
		if (this.focusIndex < 0) this.focusIndex = 0;

		var listId = this.uid('list');
		var groupsWrap = el('div', '');
		groupsWrap.setAttribute('data-pp-groups', '');

		for (var g = 0; g < vis.groups.length; g++) {
			var grp = vis.groups[g];
			var gwrap = el('div', 'cm-preset-picker__group');
			var headingId = this.uid('group');
			var heading = el('h3', 'cm-preset-picker__group-name', grp.kind);
			heading.id = headingId;
			gwrap.appendChild(heading);
			var list = el('ul', 'cm-preset-picker__list');
			list.setAttribute('role', 'listbox');
			list.setAttribute('aria-labelledby', headingId);
			list.id = listId + '-' + g;
			list.setAttribute('data-testid', this.testid() + '.list');
			for (var i = 0; i < grp.items.length; i++) {
				list.appendChild(this.buildItem(grp.items[i]));
			}
			gwrap.appendChild(list);
			groupsWrap.appendChild(gwrap);
		}
		target.appendChild(groupsWrap);

		if (this.editing) {
			// Inline editors render where the action lives: save form
			// under the bar; rename form in place of the name.
			if (this.editing.mode === 'save') {
				target.insertBefore(this.buildSaveForm(), target.firstChild);
			} else if (this.editing.mode === 'rename') {
				var esc = (typeof CSS !== 'undefined' && CSS.escape) ? CSS.escape(this.editing.id) : escapeId(this.editing.id);
				var row = target.querySelector('[data-pp-id="' + esc + '"] .cm-preset-picker__main');
				if (row) row.appendChild(this.buildRenameForm(this.editing.id));
			}
		}
	};

	Picker.prototype.builtinDescId = function (id) {
		var safe = String(id).replace(/[^A-Za-z0-9_-]/g, '-');
		return this.testid() + '-builtin-' + safe;
	};
	Picker.prototype.buildItem = function (preset) {
		var isCurrent = preset.id === this.current;
		var item = el('li', 'cm-preset-picker__item');
		item.setAttribute('role', 'option');
		item.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
		item.setAttribute('data-testid', this.testid() + '.item');
		item.setAttribute('data-id', preset.id);
		item.setAttribute('data-pp-row', '');
		item.setAttribute('data-pp-id', preset.id);
		item.setAttribute('tabindex', '-1');
		if (preset.builtin) item.setAttribute('data-builtin', 'true');
		if (isCurrent && this.dirty) item.setAttribute('data-dirty', 'true');

		var row = el('div', 'cm-preset-picker__row');
		var main = el('div', 'cm-preset-picker__main');

		var nameBtn = el('button', 'cm-preset-picker__namebtn');
		nameBtn.type = 'button';
		nameBtn.setAttribute('data-pp-name', '');
		nameBtn.setAttribute('data-pp-id', preset.id);
		nameBtn.setAttribute('data-testid', this.testid() + '.item.apply');
		nameBtn.setAttribute('aria-label', 'Apply preset ' + preset.name);
		var visIdx = this.visiblePresets().flat.findIndex(function (x) { return x.id === preset.id; });
		var rovingIdx = this.focusIndex;
		if (rovingIdx < 0) rovingIdx = 0;
		nameBtn.setAttribute('tabindex', visIdx === rovingIdx ? '0' : '-1');
		nameBtn.setAttribute('data-pp-focusbtn', '');
		var nameSpan = el('span', 'cm-preset-picker__name', preset.name);
		nameBtn.appendChild(nameSpan);
		main.appendChild(nameBtn);

		if (preset.description) {
			main.appendChild(el('span', 'cm-preset-picker__desc', preset.description));
		}

		var badges = el('span', 'cm-preset-picker__badges');
		if (isCurrent) {
			var cur = el('span', 'cm-preset-picker__badge cm-preset-picker__badge--current', 'current');
			cur.setAttribute('data-testid', this.testid() + '.item.current');
			cur.classList.add('cm-tone--info');
			badges.appendChild(cur);
		}
		if (isCurrent && this.dirty) {
			var mod = el('span', 'cm-preset-picker__badge cm-preset-picker__badge--modified', 'modified');
			mod.setAttribute('data-testid', this.testid() + '.item.modified');
			mod.classList.add('cm-tone--warn');
			badges.appendChild(mod);
		}
		if (preset.builtin) {
			var bi = el('span', 'cm-preset-picker__badge', 'built-in');
			bi.setAttribute('data-testid', this.testid() + '.item.builtin');
			badges.appendChild(bi);
		}
		main.appendChild(badges);
		if (preset.builtin) {
			var bd = el('span', 'cm-preset-picker__hint', 'Built-in presets cannot be renamed or deleted.');
			bd.id = this.builtinDescId(preset.id);
			bd.setAttribute('hidden', '');
			main.appendChild(bd);
		}
		row.appendChild(main);

		var actions = el('div', 'cm-preset-picker__item-actions');
		var applyBtn = el('button', 'cm-preset-picker__item-action', 'Apply');
		applyBtn.type = 'button';
		applyBtn.setAttribute('data-pp-action', 'apply');
		applyBtn.setAttribute('data-pp-id', preset.id);
		applyBtn.setAttribute('data-testid', this.testid() + '.item.apply');
		applyBtn.setAttribute('aria-label', 'Apply preset ' + preset.name);
		actions.appendChild(applyBtn);

		var renameBtn = el('button', 'cm-preset-picker__item-action', 'Rename');
		renameBtn.type = 'button';
		renameBtn.setAttribute('data-pp-action', 'rename');
		renameBtn.setAttribute('data-pp-id', preset.id);
		renameBtn.setAttribute('data-testid', this.testid() + '.item.rename');
		renameBtn.setAttribute('aria-label', 'Rename preset ' + preset.name);
		var renameReason = '';
		if (preset.builtin) renameReason = 'Built-in presets cannot be renamed.';
		else if (this.busy) renameReason = 'Busy. Wait for the current request to finish.';
		this.applyDisabled(renameBtn, !!renameReason, renameReason, preset.builtin ? this.builtinDescId(preset.id) : null);
		actions.appendChild(renameBtn);

		var delBtn = el('button', 'cm-preset-picker__item-action', 'Delete');
		delBtn.type = 'button';
		delBtn.setAttribute('data-pp-action', 'delete');
		delBtn.setAttribute('data-pp-id', preset.id);
		delBtn.setAttribute('data-testid', this.testid() + '.item.delete');
		delBtn.setAttribute('aria-label', 'Delete preset ' + preset.name);
		var delReason = '';
		if (preset.builtin) delReason = 'Built-in presets cannot be deleted.';
		else if (this.busy) delReason = 'Busy. Wait for the current request to finish.';
		var delClass = 'cm-preset-picker__item-action';
		if (!preset.builtin) delClass += ' cm-btn--danger';
		delBtn.className = delClass;
		this.applyDisabled(delBtn, !!delReason, delReason, preset.builtin ? this.builtinDescId(preset.id) : null);
		actions.appendChild(delBtn);

		row.appendChild(actions);
		item.appendChild(row);
		return item;
	};

	Picker.prototype.buildSaveForm = function () {
		var self = this;
		var form = el('div', 'cm-preset-picker__inline');
		form.setAttribute('data-testid', this.testid() + '.save-form');
		var input = el('input', 'cm-preset-picker__inline-input');
		input.type = 'text';
		input.setAttribute('placeholder', 'New preset name');
		input.setAttribute('aria-label', 'New preset name');
		input.setAttribute('data-testid', this.testid() + '.save-input');
		input.value = this.editing && this.editing.value ? this.editing.value : '';
		var ok = el('button', 'cm-preset-picker__action cm-preset-picker__action--primary', 'Save preset');
		ok.type = 'button';
		ok.setAttribute('data-testid', this.testid() + '.save-confirm');
		var cancel = el('button', 'cm-preset-picker__action', 'Cancel');
		cancel.type = 'button';
		cancel.setAttribute('data-testid', this.testid() + '.save-cancel');
		var msg = el('span', 'cm-preset-picker__hint', '');
		msg.setAttribute('role', 'alert');
		msg.setAttribute('data-testid', this.testid() + '.save-error');
		msg.hidden = true;
		form.appendChild(input);
		form.appendChild(ok);
		form.appendChild(cancel);
		form.appendChild(msg);
		ok.addEventListener('click', function () { self.confirmSave(input, msg); });
		cancel.addEventListener('click', function () {
			self.editing = null;
			self.render();
			self.refocusItem(self.focusIndex);
		});
		input.addEventListener('keydown', function (e) {
			if (e.key === 'Enter') {
				e.preventDefault();
				self.confirmSave(input, msg);
			} else if (e.key === 'Escape') {
				e.preventDefault();
				self.editing = null;
				self.render();
				self.refocusItem(self.focusIndex);
			}
		});
		// Focus after insertion.
		try { input.focus(); } catch (e) {}
		try { input.select && input.select(); } catch (e) {}
		return form;
	};

	Picker.prototype.buildRenameForm = function (id) {
		var self = this;
		var preset = this.findPreset(id);
		var form = el('div', 'cm-preset-picker__inline');
		form.setAttribute('data-testid', this.testid() + '.rename-form');
		var input = el('input', 'cm-preset-picker__inline-input');
		input.type = 'text';
		input.setAttribute('aria-label', 'New name for preset ' + (preset ? preset.name : id));
		input.setAttribute('data-testid', this.testid() + '.rename-input');
		input.value = this.editing && this.editing.value ? this.editing.value : preset ? preset.name : '';
		var ok = el('button', 'cm-preset-picker__action cm-preset-picker__action--primary', 'Save name');
		ok.type = 'button';
		ok.setAttribute('data-testid', this.testid() + '.rename-confirm');
		var cancel = el('button', 'cm-preset-picker__action', 'Cancel');
		cancel.type = 'button';
		cancel.setAttribute('data-testid', this.testid() + '.rename-cancel');
		var msg = el('span', 'cm-preset-picker__hint', '');
		msg.setAttribute('role', 'alert');
		msg.setAttribute('data-testid', this.testid() + '.rename-error');
		msg.hidden = true;
		form.appendChild(input);
		form.appendChild(ok);
		form.appendChild(cancel);
		form.appendChild(msg);
		ok.addEventListener('click', function () { self.confirmRename(id, input, msg); });
		cancel.addEventListener('click', function () {
			self.editing = null;
			self.render();
			self.refocusItemById(id);
		});
		input.addEventListener('keydown', function (e) {
			if (e.key === 'Enter') {
				e.preventDefault();
				self.confirmRename(id, input, msg);
			} else if (e.key === 'Escape') {
				e.preventDefault();
				self.editing = null;
				self.render();
				self.refocusItemById(id);
			}
		});
		try { input.focus(); } catch (e) {}
		try { input.select && input.select(); } catch (e) {}
		return form;
	};

	/* ---------- actions ---------- */

	Picker.prototype.setBusy = function (b) {
		this.busy = !!b;
		this.host.setAttribute('data-state', this.stateValue());
		this.host.setAttribute('aria-busy', this.busy ? 'true' : 'false');
		this.render();
		this.renderStatus(this.stateValue());
	};

	Picker.prototype.requestApply = function (id) {
		var preset = this.findPreset(id);
		if (!preset) {
			warn('apply requested for unknown preset "' + id + '"');
			return false;
		}
		if (this.busy) return false;
		if (!dispatch(this.host, 'cm:preset-picker-apply', { id: id })) return false;
		this.beginPending();
		return true;
	};

	Picker.prototype.requestUpdate = function () {
		if (!this.current) return false;
		var cur = this.findPreset(this.current);
		if (!cur || cur.builtin || !this.dirty || this.busy) return false;
		if (!dispatch(this.host, 'cm:preset-picker-update', { id: this.current })) return false;
		this.beginPending();
		return true;
	};

	Picker.prototype.requestDelete = function (id) {
		var preset = this.findPreset(id);
		if (!preset || preset.builtin || this.busy) return false;
		if (!dispatch(this.host, 'cm:preset-picker-delete', { id: id })) return false;
		this.beginPending();
		return true;
	};

	Picker.prototype.openSave = function () {
		if (this.busy) return;
		this.editing = { mode: 'save', id: null, value: '' };
		this.render();
		var inp = this.host.querySelector('[data-testid="' + this.testid() + '.save-input"]');
		if (inp) {
			try { inp.focus(); } catch (e) {}
		}
	};

	Picker.prototype.confirmSave = function (input, msg) {
		var name = (input.value || '').trim();
		var conflict = nameConflict(this.presets, name, null);
		if (conflict === 'empty') {
			this.showInlineError(input, msg, 'Enter a name for the new preset.');
			return false;
		}
		if (conflict === 'duplicate') {
			this.showInlineError(input, msg, 'A preset with that name already exists. Choose a different name.');
			return false;
		}
		var kind = kindForNewPreset(this.presets, this.current);
		if (!dispatch(this.host, 'cm:preset-picker-save', { name: name, kind: kind })) {
			this.showInlineError(input, msg, 'Save was cancelled.');
			return false;
		}
		this.editing = null;
		this.beginPending();
		return true;
	};

	Picker.prototype.openRename = function (id) {
		var preset = this.findPreset(id);
		if (!preset || preset.builtin || this.busy) return;
		this.editing = { mode: 'rename', id: id, value: preset.name };
		this.render();
		var inp = this.host.querySelector('[data-testid="' + this.testid() + '.rename-input"]');
		if (inp) {
			try { inp.focus(); } catch (e) {}
			try { inp.select && inp.select(); } catch (e) {}
		}
	};

	Picker.prototype.confirmRename = function (id, input, msg) {
		var preset = this.findPreset(id);
		if (!preset || preset.builtin) return false;
		var name = (input.value || '').trim();
		var conflict = nameConflict(this.presets, name, id);
		if (conflict === 'empty') {
			this.showInlineError(input, msg, 'Enter a name for this preset.');
			return false;
		}
		if (conflict === 'duplicate') {
			this.showInlineError(input, msg, 'A preset with that name already exists. Choose a different name.');
			return false;
		}
		if (!dispatch(this.host, 'cm:preset-picker-rename', { id: id, name: name })) {
			this.showInlineError(input, msg, 'Rename was cancelled.');
			return false;
		}
		this.editing = null;
		this.beginPending();
		return true;
	};

	Picker.prototype.showInlineError = function (input, msg, text) {
		if (msg) {
			msg.textContent = text;
			msg.hidden = false;
		}
		if (input) input.setAttribute('aria-invalid', 'true');
	};

	Picker.prototype.beginPending = function () {
		this.pending += 1;
		this.setBusy(true);
		var self = this;
		// The host answers by setting data; if it does not answer in
		// this tick the busy state stays until it sets busy=false or
		// new data arrives. Guard with a short settle so a host that
		// answers synchronously does not stick in busy forever in
		// tests that never set it back. The host remains the owner:
		// its next data write clears busy through readHostData only
		// when it explicitly sets __ppBusy. To avoid trapping the UI,
		// clear after the current macrotask if no data change arrived.
		if (typeof setTimeout === 'function') {
			setTimeout(function () {
				if (self.destroyed) return;
				self.pending = Math.max(0, self.pending - 1);
				if (self.pending === 0) {
					// Only clear a busy we set ourselves, not one the
					// host set through its property.
					var hostBusy = false;
					try { hostBusy = self.host.__ppBusy === true; } catch (e) {}
					if (!hostBusy) {
						self.busy = false;
						self.host.setAttribute('data-state', self.stateValue());
						self.host.setAttribute('aria-busy', 'false');
						self.render();
						if (self.host.classList.contains('cm-preset-picker--compact')) self.closePanel();
					}
				}
			}, 0);
		}
	};

	/* ---------- keyboard ---------- */

	Picker.prototype.onKeydown = function (e) {
		var host = this.host;
		var target = e.target;
		var isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
		var isSearch = target && target.classList && target.classList.contains('cm-preset-picker__search');
		var isInlineInput = target && target.classList && target.classList.contains('cm-preset-picker__inline-input');

		if (e.key === 'Escape') {
			if (this.editing && !isInlineInput) {
				e.preventDefault();
				this.editing = null;
				this.render();
				var vis = this.visiblePresets();
				this.refocusItem(this.focusIndex);
				return;
			}
			if (this.host.classList.contains('cm-preset-picker--compact') && this.parts.panel) {
				var open = false;
				try { open = this.parts.panel.matches(':popover-open'); } catch (err) {}
				if (open) {
					this.closePanel();
					this.restoreTriggerFocus();
				}
			}
			return;
		}

		if ((e.key === 'Delete' || e.key === 'Backspace') && !isInput) {
			var rowForDelete = target && target.closest ? target.closest('[data-pp-row]') : null;
			var delId = rowForDelete ? rowForDelete.getAttribute('data-pp-id') : this.focusedId();
			var delPreset = delId ? this.findPreset(delId) : null;
			if (delPreset && !delPreset.builtin) {
				e.preventDefault();
				if (e.key === 'Delete') this.requestDelete(delId);
			}
			return;
		}

		if (e.key === 'F2' && !isInput) {
			var rowF2 = target && target.closest ? target.closest('[data-pp-row]') : null;
			var f2Id = rowF2 ? rowF2.getAttribute('data-pp-id') : this.focusedId();
			var f2Preset = f2Id ? this.findPreset(f2Id) : null;
			if (f2Preset && !f2Preset.builtin) {
				e.preventDefault();
				this.openRename(f2Id);
			}
			return;
		}

		if ((e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') && !isInlineInput && !(isSearch && e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) {
			// Arrows move the roving focus through the list. From the
			// search field, Down/Up enter the list; Home/End stay with
			// the text field (native caret behaviour preserved).
			if (isSearch && (e.key === 'Home' || e.key === 'End')) return;
			e.preventDefault();
			var vis = this.visiblePresets();
			if (!vis.flat.length) return;
			var cur = this.focusedIndex();
			var next = cur;
			if (e.key === 'ArrowDown') next = Math.min(vis.flat.length - 1, cur + 1);
			else if (e.key === 'ArrowUp') next = Math.max(0, cur - 1);
			else if (e.key === 'Home') next = 0;
			else if (e.key === 'End') next = vis.flat.length - 1;
			this.focusIndex = next;
			this.refocusItem(next);
			return;
		}

		if (e.key === 'Enter' && !isInput) {
			var rowEnter = target && target.closest ? target.closest('[data-pp-row]') : null;
			var enterId = rowEnter ? rowEnter.getAttribute('data-pp-id') : this.focusedId();
			if (enterId) {
				var isRowItself = !!(target && target.hasAttribute && target.hasAttribute('data-pp-row'));
				var isNameBtn = !!(target && target.hasAttribute && target.hasAttribute('data-pp-name'));
				if (isRowItself || isNameBtn) {
					e.preventDefault();
					this.requestApply(enterId);
				}
			}
		}
	};

	Picker.prototype.focusedIndex = function () {
		var ae = typeof document !== 'undefined' ? document.activeElement : null;
		if (ae && ae.closest) {
			var row = ae.closest('[data-pp-row]');
			if (row) {
				var id = row.getAttribute('data-pp-id');
				var vis = this.visiblePresets();
				for (var i = 0; i < vis.flat.length; i++) {
					if (vis.flat[i].id === id) return i;
				}
			}
		}
		return this.focusIndex;
	};

	Picker.prototype.focusedId = function () {
		var vis = this.visiblePresets();
		var idx = this.focusedIndex();
		if (idx < 0 || idx >= vis.flat.length) return null;
		return vis.flat[idx].id;
	};

	Picker.prototype.refocusItem = function (idx) {
		this.focusIndex = idx;
		var rows = this.host.querySelectorAll('[data-pp-row]');
		if (!rows || !rows.length) return;
		var row = rows[idx] || rows[0];
		var btn = row ? row.querySelector('[data-pp-focusbtn]') : null;
		var target = btn || row;
		if (target && typeof target.focus === 'function') {
			try { target.focus(); } catch (e) {}
		}
	};

	Picker.prototype.refocusItemById = function (id) {
		var vis = this.visiblePresets();
		for (var i = 0; i < vis.flat.length; i++) {
			if (vis.flat[i].id === id) {
				this.refocusItem(i);
				return;
			}
		}
		this.refocusItem(this.focusIndex);
	};

	/* ---------- lifecycle ---------- */

	Picker.prototype.destroy = function () {
		this.destroyed = true;
		if (this.mutationObserver) {
			try { this.mutationObserver.disconnect(); } catch (e) {}
			this.mutationObserver = null;
		}
	};

	function escapeId(id) {
		return String(id).replace(/"/g, '\\"');
	}

	function defineElement() {
		if (typeof customElements === 'undefined' || !customElements || typeof customElements.define !== 'function') return false;
		try {
			if (customElements.get('cm-preset-picker')) return true;
		} catch (e) {}
		function Ctor() {
			var self = Reflect.construct(HTMLElement, [], new.target);
			self.__pp = new Picker(self);
			return self;
		}
		Ctor.prototype = Object.create(HTMLElement.prototype);
		Ctor.prototype.constructor = Ctor;
		Ctor.prototype.connectedCallback = function () {
			if (!this.__pp) this.__pp = new Picker(this);
			var picker = this.__pp;
			if (picker.destroyed) picker.destroyed = false;
			if (picker.parts.root && picker.parts.root.parentNode === this) {
				picker.render();
				return;
			}
			picker.build();
			picker.render();
			picker.observe();
		};
		Ctor.prototype.disconnectedCallback = function () {
			if (this.__pp) this.__pp.destroy();
		};
		// Properties (host-facing). Setting one re-renders; never throws.
		Object.defineProperty(Ctor.prototype, 'presets', {
			configurable: true,
			enumerable: true,
			get: function () { return this.__pp ? this.__pp.presets : []; },
			set: function (v) {
				this.__ppPresets = v;
				if (this.__pp) { this.__pp.readHostData(); this.__pp.render(); }
			},
		});
		Object.defineProperty(Ctor.prototype, 'current', {
			configurable: true,
			enumerable: true,
			get: function () { return this.__pp ? this.__pp.current : null; },
			set: function (v) {
				this.__ppCurrent = v;
				if (this.__pp) { this.__pp.readHostData(); this.__pp.render(); }
			},
		});
		Object.defineProperty(Ctor.prototype, 'dirty', {
			configurable: true,
			enumerable: true,
			get: function () { return this.__pp ? this.__pp.dirty : false; },
			set: function (v) {
				this.__ppDirty = v === true;
				if (this.__pp) { this.__pp.readHostData(); this.__pp.render(); }
			},
		});
		Object.defineProperty(Ctor.prototype, 'busy', {
			configurable: true,
			enumerable: true,
			get: function () { return this.__pp ? this.__pp.busy : false; },
			set: function (v) {
				this.__ppBusy = v === true;
				if (this.__pp) this.__pp.render();
			},
		});
		Object.defineProperty(Ctor.prototype, 'error', {
			configurable: true,
			enumerable: true,
			get: function () { return this.__pp ? this.__pp.error : null; },
			set: function (v) {
				this.__ppError = v ? String(v) : null;
				if (this.__pp) this.__pp.render();
			},
		});
		Object.defineProperty(Ctor.prototype, 'requestApply', {
			configurable: true,
			get: function () {
				var picker = this.__pp;
				return function (id) { return picker ? picker.requestApply(id) : false; };
			},
		});
		Object.defineProperty(Ctor.prototype, 'requestUpdate', {
			configurable: true,
			get: function () {
				var picker = this.__pp;
				return function () { return picker ? picker.requestUpdate() : false; };
			},
		});
		Object.defineProperty(Ctor.prototype, 'requestDelete', {
			configurable: true,
			get: function () {
				var picker = this.__pp;
				return function (id) { return picker ? picker.requestDelete(id) : false; };
			},
		});
		try {
			customElements.define('cm-preset-picker', Ctor);
		} catch (e) {
			// Already defined by a previous load; keep the page alive.
			return true;
		}
		return true;
	}

	Picker.prototype.observe = function () {
		if (this.mutationObserver || typeof MutationObserver === 'undefined') return;
		var self = this;
		try {
			this.mutationObserver = new MutationObserver(function () {
				if (self.destroyed) return;
				self.render();
			});
			this.mutationObserver.observe(this.host, {
				attributes: true,
				attributeFilter: ['data-presets', 'data-current', 'data-dirty', 'compact', 'data-testid'],
				childList: false,
			});
		} catch (e) {
			this.mutationObserver = null;
		}
	};

	/* ---- window.cliMono.studio.presetPicker API ---- */

	function findPicker(elOrSel) {
		if (!elOrSel) return null;
		if (typeof elOrSel === 'string') {
			try { return document.querySelector(elOrSel); } catch (e) { return null; }
		}
		if (elOrSel && elOrSel.__pp) return elOrSel;
		return null;
	}

	function apiFor(el) {
		var picker = el ? el.__pp : null;
		function notReady() {
			warn('preset-picker API called before the element is ready');
			return null;
		}
		return {
			setData: function (data) {
				if (!picker || !el) return notReady();
				try {
					if (data && Object.prototype.hasOwnProperty.call(data, 'presets')) el.presets = data.presets;
					if (data && Object.prototype.hasOwnProperty.call(data, 'current')) el.current = data.current;
					if (data && Object.prototype.hasOwnProperty.call(data, 'dirty')) el.dirty = data.dirty;
					if (data && Object.prototype.hasOwnProperty.call(data, 'busy')) el.busy = data.busy;
					if (data && Object.prototype.hasOwnProperty.call(data, 'error')) el.error = data.error;
				} catch (e) {
					warn('setData failed: ' + e.message);
				}
				return picker.presets;
			},
			getData: function () {
				if (!picker) return notReady();
				return {
					presets: picker.presets.slice(),
					current: picker.current,
					dirty: picker.dirty,
					busy: picker.busy,
					error: picker.error,
				};
			},
			apply: function (id) { return picker ? picker.requestApply(id) : (warn('apply before ready'), false); },
			update: function () { return picker ? picker.requestUpdate() : (warn('update before ready'), false); },
			remove: function (id) { return picker ? picker.requestDelete(id) : (warn('remove before ready'), false); },
			setError: function (msg) {
				if (!el) return notReady();
				el.error = msg || null;
				return picker ? picker.error : null;
			},
			setBusy: function (b) {
				if (!el) return notReady();
				el.busy = !!b;
				return picker ? picker.busy : false;
			},
			focusItem: function (id) {
				if (!picker) return notReady();
				picker.refocusItemById(id);
				return true;
			},
			on: function (type, fn) {
				if (!el || typeof fn !== 'function') return notReady();
				if (EVENT_NAMES.indexOf(type) === -1) {
					warn('unknown preset-picker event "' + type + '"');
					return null;
				}
				el.addEventListener(type, fn);
				return fn;
			},
			off: function (type, fn) {
				if (!el || typeof fn !== 'function') return notReady();
				el.removeEventListener(type, fn);
				return fn;
			},
		};
	}

	function initPresetPicker(root) {
		var scope = root && typeof root.querySelectorAll === 'function' ? root : (typeof document !== 'undefined' ? document : null);
		if (!scope) return 0;
		var nodes = scope.querySelectorAll('cm-preset-picker');
		var count = 0;
		for (var i = 0; i < nodes.length; i++) {
			var node = nodes[i];
			if (node.__pp && node.__pp.parts.root) continue;
			if (!node.__pp) node.__pp = new Picker(node);
			try {
				if (node.__pp.destroyed) node.__pp.destroyed = false;
				if (!node.__pp.parts.root) {
					node.__pp.build();
					node.__pp.observe();
				}
				node.__pp.render();
			} catch (e) {
				warn('init failed for a preset-picker element: ' + (e && e.message));
			}
			count += 1;
		}
		return count;
	}

	function register() {
		if (!ready()) return;
		defineElement();
		// If the element was upgraded before this script loaded (or the
		// host mounts it without the registry), init builds it.
		initPresetPicker(document);
	}

	var studio = {
		presetPicker: Object.assign(function presetPicker(elOrSel) {
			if (!elOrSel) return null;
			var node = findPicker(elOrSel);
			if (!node) {
				warn('presetPicker() could not find the element');
				return null;
			}
			return apiFor(node);
		}, {
			init: initPresetPicker,
			forElement: function (el) {
				var node = findPicker(el);
				return node ? apiFor(node) : null;
			},
			mount: function (el, data) {
				var node = findPicker(el);
				if (!node) return null;
				var api = apiFor(node);
				if (data) api.setData(data);
				return api;
			},
		}),
	};

	function installGlobal() {
		try {
			if (typeof window !== 'undefined') {
				window.cliMono = window.cliMono || {};
				window.cliMono.studio = window.cliMono.studio || {};
				window.cliMono.studio.presetPicker = studio.presetPicker;
				// Keep an init hook the runtime can call without editing
				// the shared file: the kit loader (integrator-owned)
				// calls studio.presetPicker.init(root).
			}
		} catch (e) {}
	}

	// Expose pure helpers for the node contract test (no DOM needed).
	var exportsObj = { pure: pure, EVENT_NAMES: EVENT_NAMES.slice() };
	try {
		if (typeof module !== 'undefined' && module.exports) module.exports = exportsObj;
	} catch (e) {}

	installGlobal();
	if (ready()) {
		if (document.readyState === 'loading') {
			document.addEventListener('DOMContentLoaded', function () {
				register();
			});
		} else {
			register();
		}
	}
})();
