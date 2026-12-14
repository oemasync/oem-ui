/* ============================================================
   cm-model-picker — pick the generative model for an operation.

   The host owns the data. Every action here is a cancelable
   request event; the host answers by setting new data, and the
   component never downloads anything and never touches the
   network. An unprevented request moves the component's own
   display state (the selected row, a fetch in flight) so the
   picker reacts at once; a prevented one changes nothing, which
   is how a host refuses an action the component cannot know is
   wrong.

   Bad host data never throws: an unknown status renders as
   "unknown" with a console.warn naming this component, and a
   malformed models value renders the error state.
   ============================================================ */
(function () {
	'use strict';

	if (typeof customElements === 'undefined' || typeof HTMLElement === 'undefined') return;

	var NAME = 'cm-model-picker';
	var WARN = '[cm-model-picker] ';
	var STATUSES = ['ready', 'missing', 'downloading', 'error'];
	var FITS = ['yes', 'tight', 'no'];
	var STATUS_WORD = {
		ready: 'ready',
		missing: 'not installed',
		downloading: 'downloading',
		error: 'error',
		unknown: 'unknown'
	};
	var STATUS_GLYPH = {
		ready: '●',
		missing: '○',
		downloading: '↓',
		error: '✕',
		unknown: '?'
	};
	var STATUS_TONE = {
		ready: 'cm-tone--ok',
		missing: 'cm-tone--warn',
		downloading: 'cm-tone--info',
		error: 'cm-tone--err',
		unknown: ''
	};
	var STATUS_TONE_WORD = {
		ready: 'ok',
		missing: 'warn',
		downloading: 'info',
		error: 'err',
		unknown: ''
	};
	var FIT_WORD = {
		yes: 'fits',
		tight: 'tight',
		no: 'does not fit',
		unknown: 'fit unknown'
	};
	var FIT_GLYPH = { yes: '●', tight: '▲', no: '✕', unknown: '?' };
	var FIT_TONE = {
		yes: 'cm-tone--ok',
		tight: 'cm-tone--warn',
		no: 'cm-tone--err',
		unknown: ''
	};
	var FIT_TONE_WORD = { yes: 'ok', tight: 'warn', no: 'err', unknown: '' };
	var BADGE_TONES = { ok: 'cm-chip--ok', warn: 'cm-chip--warn', err: 'cm-chip--err', info: 'cm-chip--info' };

	var instanceSeq = 0;

	function warn(message) {
		if (typeof console !== 'undefined' && console.warn) console.warn(WARN + message);
	}

	function isNum(v) {
		return typeof v === 'number' && Number.isFinite(v);
	}

	function clamp01(v) {
		if (!isNum(v)) return undefined;
		return Math.min(1, Math.max(0, v));
	}

	function formatBytes(bytes) {
		if (!isNum(bytes) || bytes < 0) return '';
		var gb = bytes / 1073741824;
		if (gb >= 1) return trimNum(gb) + ' GB';
		var mb = bytes / 1048576;
		if (mb >= 1) return trimNum(mb) + ' MB';
		return String(Math.round(bytes)) + ' B';
	}

	function formatMemory(mb) {
		if (!isNum(mb) || mb < 0) return '';
		if (mb >= 1024) return trimNum(mb / 1024) + ' GB';
		return String(Math.round(mb)) + ' MB';
	}

	function trimNum(n) {
		var s = (Math.round(n * 10) / 10).toString();
		return s;
	}

	function el(tag, className, text) {
		var node = document.createElement(tag);
		if (className) node.className = className;
		if (text !== undefined && text !== null) node.textContent = String(text);
		return node;
	}

	function normaliseModel(raw, index) {
		if (!raw || typeof raw !== 'object') {
			warn('models[' + index + '] is not an object; skipped');
			return null;
		}
		var id = raw.id === undefined || raw.id === null ? '' : String(raw.id);
		if (!id) {
			warn('models[' + index + '] has no id; skipped');
			return null;
		}
		var model = {
			id: id,
			name: raw.name ? String(raw.name) : id,
			family: raw.family ? String(raw.family) : '',
			operations: Array.isArray(raw.operations) ? raw.operations.map(String) : [],
			status: 'unknown',
			progress: clamp01(raw.progress),
			size_bytes: isNum(raw.size_bytes) ? raw.size_bytes : undefined,
			vram_mb: isNum(raw.vram_mb) ? raw.vram_mb : undefined,
			ram_mb: isNum(raw.ram_mb) ? raw.ram_mb : undefined,
			speed_note: raw.speed_note ? String(raw.speed_note) : '',
			quality_note: raw.quality_note ? String(raw.quality_note) : '',
			fit: 'unknown',
			reason: raw.reason ? String(raw.reason) : '',
			badge: null
		};
		if (STATUSES.indexOf(raw.status) === -1) {
			warn('model "' + id + '" has unknown status "' + String(raw.status) + '"; rendered as unknown');
		} else {
			model.status = raw.status;
		}
		if (FITS.indexOf(raw.fit) !== -1) {
			model.fit = raw.fit;
		} else if (raw.fit !== undefined) {
			warn('model "' + id + '" has unknown fit "' + String(raw.fit) + '"; rendered as fit unknown');
		}
		if (raw.badge && typeof raw.badge === 'object' && raw.badge.label) {
			model.badge = { label: String(raw.badge.label), tone: String(raw.badge.tone || '') };
		}
		return model;
	}

	function normaliseAvailable(raw) {
		if (!raw || typeof raw !== 'object') return null;
		return {
			vram_mb: isNum(raw.vram_mb) ? raw.vram_mb : undefined,
			ram_mb: isNum(raw.ram_mb) ? raw.ram_mb : undefined
		};
	}

	class ModelPickerElement extends HTMLElement {
		static get observedAttributes() {
			return ['compact', 'data-models', 'data-available', 'current', 'operation', 'data-testid'];
		}

		constructor() {
			super();
			this._models = [];
			this._current = null;
			this._operation = null;
			this._available = null;
			this._query = '';
			this._error = false;
			this._activeId = null;
			this._seq = instanceSeq++;
			this._built = false;
			this._panelOpen = false;
		}

		/* ---------- host data ---------- */

		setData(data) {
			if (!data || typeof data !== 'object') {
				warn('setData called without an object; ignored');
				return this;
			}
			if ('models' in data) this.models = data.models;
			if ('current' in data) this.current = data.current;
			if ('operation' in data) this.operation = data.operation;
			if ('available' in data) this.available = data.available;
			return this;
		}

		getData() {
			return {
				models: this._models.map(function (m) {
					return Object.assign({}, m, {
						badge: m.badge ? Object.assign({}, m.badge) : null
					});
				}),
				current: this._current,
				operation: this._operation,
				available: this._available ? Object.assign({}, this._available) : null,
				query: this._query,
				state: this.getAttribute('data-state') || 'idle'
			};
		}

		refresh() {
			this._renderAll();
			return this;
		}

		select(id) {
			var model = this._find(String(id));
			if (!model) return false;
			return this._mainAction(model);
		}

		_find(id) {
			for (var i = 0; i < this._models.length; i++) {
				if (this._models[i].id === id) return this._models[i];
			}
			return null;
		}

		/* ---------- lifecycle ---------- */

		connectedCallback() {
			if (this.dataset.cmModelPickerBound) return;
			this.dataset.cmModelPickerBound = '1';
			this._build();
			this._readAttributes();
			this._syncCompact();
			this._renderAll();
		}

		attributeChangedCallback(name, oldValue, newValue) {
			if (oldValue === newValue || !this._built) return;
			if (name === 'compact') this._syncCompact();
			else if (name === 'data-testid') this._syncTestIds();
			else if (name === 'data-models') this._setModelsJson(newValue);
			else if (name === 'data-available') this._setAvailableJson(newValue);
			else if (name === 'current') {
				this._current = newValue ? String(newValue) : null;
				this._renderAll();
			} else if (name === 'operation') {
				this._operation = newValue ? String(newValue) : null;
				this._renderAll();
			}
		}

		_readAttributes() {
			var modelsJson = this.getAttribute('data-models');
			if (modelsJson) this._setModelsJson(modelsJson);
			var availJson = this.getAttribute('data-available');
			if (availJson) this._setAvailableJson(availJson);
			var current = this.getAttribute('current');
			if (current) this._current = current;
			var operation = this.getAttribute('operation');
			if (operation) this._operation = operation;
		}

		_setModelsJson(json) {
			if (!json) return;
			var parsed;
			try {
				parsed = JSON.parse(json);
			} catch (e) {
				this._error = true;
				this._models = [];
				warn('data-models is not valid JSON; rendered the error state');
				this._renderAll();
				return;
			}
			this.models = parsed;
		}

		_setAvailableJson(json) {
			if (!json) return;
			try {
				this._available = normaliseAvailable(JSON.parse(json));
			} catch (e) {
				warn('data-available is not valid JSON; ignored');
			}
		}

		_setModels(value) {
			if (value === null || value === undefined) {
				this._error = false;
				this._models = [];
				return;
			}
			if (!Array.isArray(value)) {
				this._error = true;
				this._models = [];
				warn('models must be an array; rendered the error state');
				return;
			}
			this._error = false;
			var out = [];
			for (var i = 0; i < value.length; i++) {
				var m = normaliseModel(value[i], i);
				if (m) out.push(m);
			}
			this._models = out;
			if (this._current && !this._find(this._current)) this._current = null;
		}

		/* ---------- skeleton ---------- */

		_rootTestId() {
			return this.getAttribute('data-testid') || 'model-picker';
		}

		_build() {
			this._built = true;
			this.classList.add('cm-model-picker');

			var panelId = 'cm-model-picker-panel-' + this._seq;

			this._toggle = el('button', 'cm-model-picker__toggle');
			this._toggle.type = 'button';
			this._toggle.setAttribute('aria-haspopup', 'listbox');
			this._toggle.setAttribute('aria-expanded', 'false');
			this._toggle.setAttribute('aria-controls', panelId);
			this._toggle.setAttribute('data-testid', this._rootTestId() + '.toggle');
			var triggerSummary = el('span', 'cm-model-picker__trigger-summary');
			this._triggerName = el('span', 'cm-model-picker__summary-name', 'No model selected');
			this._triggerStatus = el('span', 'cm-model-picker__status');
			this._triggerFit = el('span', 'cm-model-picker__fit');
			triggerSummary.appendChild(this._triggerName);
			triggerSummary.appendChild(this._triggerStatus);
			triggerSummary.appendChild(this._triggerFit);
			this._toggle.appendChild(triggerSummary);
			this._toggle.appendChild(el('span', 'cm-model-picker__toggle-mark', '▾'));
			this._toggle.addEventListener('click', () => this._flipPanel());

			this._panel = el('div', 'cm-model-picker__panel');
			this._panel.id = panelId;
			this._panel.setAttribute('data-testid', this._rootTestId() + '.panel');

			var head = el('div', 'cm-model-picker__head');
			var searchWrap = el('div', 'cm-model-picker__search cm-field');
			this._search = el('input', 'cm-model-picker__search-input');
			this._search.type = 'search';
			this._search.setAttribute('aria-label', 'Search models');
			this._search.setAttribute('placeholder', 'Search models');
			this._search.setAttribute('data-testid', this._rootTestId() + '.search');
			searchWrap.appendChild(this._search);
			head.appendChild(searchWrap);
			this._search.addEventListener('input', () => {
				this._query = this._search.value;
				this._renderList();
			});

			this._summary = el('div', 'cm-model-picker__summary');
			this._summary.setAttribute('data-testid', this._rootTestId() + '.summary');
			this._summaryName = el('span', 'cm-model-picker__summary-name', 'No model selected');
			this._summaryStatus = el('span', 'cm-model-picker__status');
			this._summaryFit = el('span', 'cm-model-picker__fit');
			this._summary.appendChild(this._summaryName);
			this._summary.appendChild(this._summaryStatus);
			this._summary.appendChild(this._summaryFit);

			this._list = el('div', 'cm-model-picker__list');
			this._list.setAttribute('role', 'listbox');
			this._list.setAttribute('aria-label', 'Models');
			this._list.setAttribute('aria-multiselectable', 'false');
			this._list.setAttribute('data-testid', this._rootTestId() + '.list');

			this._stateBox = el('div', 'cm-model-picker__state');
			this._stateBox.setAttribute('data-testid', this._rootTestId() + '.state');
			this._stateBox.hidden = true;
			this._stateTitle = el('p', 'cm-model-picker__state-title');
			this._stateBody = el('p', 'cm-model-picker__state-body');
			this._stateBox.appendChild(this._stateTitle);
			this._stateBox.appendChild(this._stateBody);

			this._panel.appendChild(head);
			this._panel.appendChild(this._summary);
			this._panel.appendChild(this._list);
			this._panel.appendChild(this._stateBox);
			if (typeof this._panel.addEventListener === 'function') {
				this._panel.addEventListener('toggle', (e) => {
					this._panelOpen = !!(e && e.newState === 'open');
					this._toggle.setAttribute('aria-expanded', this._panelOpen ? 'true' : 'false');
				});
			}

			this.appendChild(this._toggle);
			this.appendChild(this._panel);

			this.addEventListener('click', (e) => this._onClick(e));
			this.addEventListener('keydown', (e) => this._onKeydown(e));
		}

		_syncTestIds() {
			if (!this._built) return;
			var root = this._rootTestId();
			this._toggle.setAttribute('data-testid', root + '.toggle');
			this._panel.setAttribute('data-testid', root + '.panel');
			this._search.setAttribute('data-testid', root + '.search');
			this._summary.setAttribute('data-testid', root + '.summary');
			this._list.setAttribute('data-testid', root + '.list');
			this._stateBox.setAttribute('data-testid', root + '.state');
		}

		_syncCompact() {
			if (!this._built) return;
			var compact = this.hasAttribute('compact');
			this.classList.toggle('cm-model-picker--compact', compact);
			this._toggle.hidden = !compact;
			this._summary.hidden = compact;
			if (compact) {
				this._panel.setAttribute('popover', 'auto');
			} else {
				this._closePanel();
				this._panel.removeAttribute('popover');
			}
		}

		_flipPanel() {
			if (this._panelOpen) this._closePanel(true);
			else this._openPanel();
		}

		_openPanel() {
			if (typeof this._panel.showPopover === 'function') {
				try {
					this._panel.showPopover();
				} catch (e) {
					this._panel.hidden = false;
				}
			} else {
				this._panel.hidden = false;
			}
			this._panelOpen = true;
			this._toggle.setAttribute('aria-expanded', 'true');
			if (typeof this._search.focus === 'function') this._search.focus();
		}

		_closePanel(focusBack) {
			if (typeof this._panel.hidePopover === 'function') {
				try {
					this._panel.hidePopover();
				} catch (e) {
					/* already closed */
				}
			} else {
				this._panel.hidden = true;
			}
			this._panelOpen = false;
			this._toggle.setAttribute('aria-expanded', 'false');
			if (focusBack && typeof this._toggle.focus === 'function') this._toggle.focus();
		}

		/* ---------- rendering ---------- */

		_renderAll() {
			if (!this._built) return;
			this._renderSummary();
			this._renderList();
		}

		_wordSpan(kind, toneClass, toneWord, word, glyphText) {
			var span = el('span', 'cm-model-picker__' + kind + (toneClass ? ' ' + toneClass : ''));
			span.setAttribute('data-tone', toneWord || '');
			var glyph = el('span', 'cm-model-picker__glyph', glyphText || '');
			glyph.setAttribute('aria-hidden', 'true');
			span.appendChild(glyph);
			span.appendChild(el('span', 'cm-model-picker__word', word));
			return span;
		}


		_renderSummary() {
			var current = this._current ? this._find(this._current) : null;
			var name = current ? current.name : 'No model selected';
			this._summaryName.textContent = name;
			this._summaryName.className = current ? 'cm-model-picker__summary-name' : 'cm-model-picker__summary-name cm-model-picker__summary-none';
			this._summaryStatus.replaceChildren(
				this._wordSpan('status', current ? STATUS_TONE[current.status] : '', current ? STATUS_TONE_WORD[current.status] : '', current ? STATUS_WORD[current.status] : 'none', current ? STATUS_GLYPH[current.status] : '')
			);
			this._summaryFit.replaceChildren(
				this._wordSpan('fit', current ? FIT_TONE[current.fit] : '', current ? FIT_TONE_WORD[current.fit] : '', current ? FIT_WORD[current.fit] : 'fit unknown', current ? FIT_GLYPH[current.fit] : '')
			);
			this._triggerName.textContent = name;
			this._triggerName.className = current ? 'cm-model-picker__summary-name' : 'cm-model-picker__summary-name cm-model-picker__summary-none';
			this._triggerStatus.replaceChildren(
				this._wordSpan('status', current ? STATUS_TONE[current.status] : '', current ? STATUS_TONE_WORD[current.status] : '', current ? STATUS_WORD[current.status] : 'none', current ? STATUS_GLYPH[current.status] : '')
			);
			this._triggerFit.replaceChildren(
				this._wordSpan('fit', current ? FIT_TONE[current.fit] : '', current ? FIT_TONE_WORD[current.fit] : '', current ? FIT_WORD[current.fit] : 'fit unknown', current ? FIT_GLYPH[current.fit] : '')
			);
		}

		_visibleModels() {
			var q = this._query.trim().toLowerCase();
			var op = this._operation;
			return this._models.filter(function (m) {
				if (op && m.operations.indexOf(op) === -1) return false;
				if (!q) return true;
				var hay = (m.name + ' ' + m.family + ' ' + m.id).toLowerCase();
				return hay.indexOf(q) !== -1;
			});
		}

		_fitReason(model) {
			if (model.reason) return model.reason;
			if (!this._available) return '';
			var parts = [];
			if (model.vram_mb !== undefined && this._available.vram_mb !== undefined) {
				parts.push(formatMemory(model.vram_mb) + ' VRAM needed, ' + formatMemory(this._available.vram_mb) + ' available');
			}
			if (model.ram_mb !== undefined && this._available.ram_mb !== undefined) {
				parts.push(formatMemory(model.ram_mb) + ' RAM needed, ' + formatMemory(this._available.ram_mb) + ' available');
			}
			return parts.join('; ');
		}

		_metaParts(model) {
			var parts = [];
			var size = formatBytes(model.size_bytes);
			if (size) parts.push(size + ' on disk');
			if (model.vram_mb !== undefined) parts.push(formatMemory(model.vram_mb) + ' VRAM');
			if (model.ram_mb !== undefined) parts.push(formatMemory(model.ram_mb) + ' RAM');
			if (model.speed_note) parts.push(model.speed_note);
			if (model.quality_note) parts.push(model.quality_note);
			return parts;
		}

		_renderList() {
			if (!this._built) return;
			var focusedId = null;
			var active = document.activeElement;
			if (active && this._list.contains(active) && active.getAttribute && active.getAttribute('data-id')) {
				focusedId = active.getAttribute('data-id');
			}
			while (this._list.firstChild) this._list.removeChild(this._list.firstChild);

			if (this._error) {
				this.setAttribute('data-state', 'error');
				this._list.hidden = true;
				this._stateTitle.textContent = 'Models unavailable';
				this._stateBody.textContent = 'The host supplied model data that could not be read.';
				this._stateBox.hidden = false;
				return;
			}

			var visible = this._visibleModels();
			if (!visible.length) {
				this.setAttribute('data-state', 'empty');
				this._list.hidden = true;
				if (this._query.trim()) {
					this._stateTitle.textContent = 'No matches';
					this._stateBody.textContent = 'No model matches "' + this._query.trim() + '".';
				} else {
					this._stateTitle.textContent = 'No models';
					this._stateBody.textContent = this._operation
						? 'No model serves the "' + this._operation + '" operation.'
						: 'The host has not supplied any models.';
				}
				this._stateBox.hidden = false;
				this._stateBox.classList.add('cm-model-picker__empty');
				return;
			}

			this.setAttribute('data-state', 'idle');
			this._list.hidden = false;
			this._stateBox.hidden = true;
			this._stateBox.classList.remove('cm-model-picker__empty');

			var groups = [];
			var byFamily = {};
			visible.forEach(function (m) {
				var key = m.family || '';
				if (!byFamily[key]) {
					byFamily[key] = [];
					groups.push({ family: key, models: byFamily[key] });
				}
				byFamily[key].push(m);
			});

			var self = this;
			var rows = [];
			groups.forEach(function (group) {
				var groupEl = el('div', 'cm-model-picker__group-wrap');
				groupEl.setAttribute('role', 'group');
				if (group.family) groupEl.setAttribute('aria-label', group.family);
				if (group.family) {
					groupEl.appendChild(el('div', 'cm-model-picker__group', group.family));
				}
				group.models.forEach(function (model) {
					var row = self._renderRow(model);
					groupEl.appendChild(row);
					rows.push(row);
				});
				self._list.appendChild(groupEl);
			});

			var activeRow = null;
			if (focusedId) {
				for (var i = 0; i < rows.length; i++) {
					if (rows[i].getAttribute('data-id') === focusedId) activeRow = rows[i];
				}
			}
			if (!activeRow) {
				for (var j = 0; j < rows.length; j++) {
					if (rows[j].getAttribute('aria-selected') === 'true') activeRow = rows[j];
				}
			}
			if (!activeRow) activeRow = rows[0];
			rows.forEach(function (row) {
				row.setAttribute('tabindex', row === activeRow ? '0' : '-1');
			});
			this._activeId = activeRow ? activeRow.getAttribute('data-id') : null;
		}

		_renderRow(model) {
			var root = this._rootTestId();
			var row = el('div', 'cm-model-picker__row');
			row.setAttribute('role', 'option');
			row.setAttribute('data-id', model.id);
			row.setAttribute('data-status', model.status);
			row.setAttribute('data-fit', model.fit !== 'unknown' ? model.fit : 'unknown');
			row.setAttribute('data-testid', root + '.row');
			var isCurrent = this._current === model.id;
			row.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
			if (model.status === 'downloading') row.setAttribute('aria-busy', 'true');
			row.setAttribute('aria-label', model.name + ', ' + STATUS_WORD[model.status] + ', ' + FIT_WORD[model.fit]);

			var main = el('span', 'cm-model-picker__main');

			var nameRow = el('span', 'cm-model-picker__name-row');
			nameRow.appendChild(el('span', 'cm-model-picker__name', model.name));
			if (model.badge) {
				var badgeClass = BADGE_TONES[model.badge.tone] || '';
				var badge = el('span', 'cm-chip cm-model-picker__badge' + (badgeClass ? ' ' + badgeClass : ''), model.badge.label);
				badge.setAttribute('data-tone', model.badge.tone || '');
				badge.setAttribute('data-testid', root + '.row.badge');
				nameRow.appendChild(badge);
			}
			main.appendChild(nameRow);

			var meta = el('span', 'cm-model-picker__meta');
			var statusSpan = this._wordSpan('status', STATUS_TONE[model.status], STATUS_TONE_WORD[model.status], STATUS_WORD[model.status], STATUS_GLYPH[model.status]);
			statusSpan.setAttribute('data-testid', root + '.row.status');
			meta.appendChild(statusSpan);

			var fitSpan = this._wordSpan('fit', FIT_TONE[model.fit], FIT_TONE_WORD[model.fit], FIT_WORD[model.fit], FIT_GLYPH[model.fit]);
			fitSpan.setAttribute('data-testid', root + '.row.fit');
			meta.appendChild(fitSpan);

			this._metaParts(model).forEach(function (text) {
				meta.appendChild(el('span', 'cm-model-picker__meta-item', text));
			});
			main.appendChild(meta);

			var reason = this._fitReason(model);
			if (model.fit === 'no') {
				main.appendChild(el('span', 'cm-model-picker__reason', reason || 'Does not fit on this machine. It can still be selected.'));
			} else if (model.fit === 'tight' && reason) {
				main.appendChild(el('span', 'cm-model-picker__fit-reason', reason));
			} else if (model.reason && model.fit === 'yes') {
				main.appendChild(el('span', 'cm-model-picker__fit-reason', model.reason));
			}

			if (model.status === 'downloading') {
				var pct = model.progress === undefined ? null : Math.round(model.progress * 100);
				var progress = el('div', 'cm-model-picker__progress');
				progress.setAttribute('role', 'progressbar');
				progress.setAttribute('aria-label', 'Downloading ' + model.name);
				progress.setAttribute('aria-valuemin', '0');
				progress.setAttribute('aria-valuemax', '100');
				progress.setAttribute('data-testid', root + '.row.progress');
				if (pct === null) {
					progress.setAttribute('data-value', 'indeterminate');
					progress.setAttribute('aria-valuetext', 'unknown');
				} else {
					progress.setAttribute('data-value', String(pct));
					progress.setAttribute('aria-valuenow', String(pct));
					progress.setAttribute('aria-valuetext', pct + '%');
				}
				var fill = el('span', 'cm-model-picker__progress-fill');
				fill.style.width = (pct === null ? 100 : pct) + '%';
				progress.appendChild(fill);
				main.appendChild(progress);
				if (pct !== null) {
					main.appendChild(el('span', 'cm-model-picker__progress-text', pct + '% downloaded'));
				}
			}

			if (model.status === 'error') {
				main.appendChild(el('span', 'cm-model-picker__error', model.reason || 'Download failed.'));
			}

			var actions = el('span', 'cm-model-picker__actions');
			var mainBtn = null;
			if (model.status === 'ready') {
				mainBtn = el('button', 'cm-model-picker__action cm-model-picker__action--primary', isCurrent ? 'Selected' : 'Select');
				mainBtn.type = 'button';
				mainBtn.setAttribute('data-action', 'main');
				mainBtn.setAttribute('data-testid', root + '.row.select');
				mainBtn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
				mainBtn.setAttribute('aria-label', 'Select ' + model.name);
				if (isCurrent) mainBtn.disabled = true;
			} else if (model.status === 'missing') {
				mainBtn = el('button', 'cm-model-picker__action cm-model-picker__action--primary', 'Download');
				mainBtn.type = 'button';
				mainBtn.setAttribute('data-action', 'main');
				mainBtn.setAttribute('data-testid', root + '.row.download');
				mainBtn.setAttribute('aria-label', 'Download ' + model.name);
			} else if (model.status === 'error') {
				mainBtn = el('button', 'cm-model-picker__action cm-model-picker__action--primary', 'Retry');
				mainBtn.type = 'button';
				mainBtn.setAttribute('data-action', 'main');
				mainBtn.setAttribute('data-testid', root + '.row.retry');
				mainBtn.setAttribute('aria-label', 'Retry download of ' + model.name);
			} else if (model.status === 'downloading') {
				mainBtn = el('button', 'cm-model-picker__action', 'Downloading');
				mainBtn.type = 'button';
				mainBtn.setAttribute('data-action', 'main');
				mainBtn.setAttribute('data-testid', root + '.row.downloading');
				mainBtn.setAttribute('aria-label', 'Downloading ' + model.name);
				mainBtn.disabled = true;
			}
			if (mainBtn) actions.appendChild(mainBtn);

			var detailsBtn = el('button', 'cm-model-picker__action', 'Details');
			detailsBtn.type = 'button';
			detailsBtn.setAttribute('data-action', 'details');
			detailsBtn.setAttribute('data-testid', root + '.row.details');
			detailsBtn.setAttribute('aria-label', 'Details for ' + model.name);
			actions.appendChild(detailsBtn);

			row.appendChild(main);
			row.appendChild(actions);
			return row;
		}

		_rows() {
			if (!this._built) return [];
			return Array.prototype.slice.call(this._list.querySelectorAll('.cm-model-picker__row'));
		}

		_focusRow(row) {
			if (!row) return;
			this._rows().forEach(function (r) {
				r.setAttribute('tabindex', r === row ? '0' : '-1');
			});
			this._activeId = row.getAttribute('data-id');
			if (typeof row.focus === 'function') row.focus();
		}

		/* ---------- actions ---------- */

		_fire(name, id) {
			var ev = new CustomEvent(name, {
				bubbles: true,
				composed: true,
				cancelable: true,
				detail: { id: id }
			});
			return this.dispatchEvent(ev);
		}

		_mainAction(model) {
			if (!model) return false;
			if (model.status === 'ready') {
				if (!this._fire('cm:model-picker-select', model.id)) return false;
				this._current = model.id;
				this._renderAll();
				if (this.hasAttribute('compact')) this._closePanel();
				return true;
			}
			if (model.status === 'missing') {
				if (!this._fire('cm:model-picker-fetch', model.id)) return false;
				model.status = 'downloading';
				if (model.progress === undefined) model.progress = 0;
				this._renderAll();
				if (this.hasAttribute('compact')) this._closePanel();
				return true;
			}
			if (model.status === 'error') {
				if (!this._fire('cm:model-picker-retry', model.id)) return false;
				model.status = 'downloading';
				model.progress = 0;
				this._renderAll();
				if (this.hasAttribute('compact')) this._closePanel();
				return true;
			}
			return false;
		}

		_details(model) {
			if (!model) return false;
			return this._fire('cm:model-picker-details', model.id);
		}

		_rowModel(node) {
			var row = node && node.closest ? node.closest('.cm-model-picker__row') : null;
			if (!row) return null;
			var id = row.getAttribute('data-id');
			return id ? this._find(id) : null;
		}

		_onClick(e) {
			var target = e.target;
			if (!target || !target.closest) return;
			var actionBtn = target.closest('[data-action]');
			if (actionBtn && this.contains(actionBtn)) {
				var model = this._rowModel(actionBtn);
				if (!model) return;
				if (actionBtn.getAttribute('data-action') === 'details') this._details(model);
				else this._mainAction(model);
				return;
			}
			var row = target.closest('.cm-model-picker__row');
			if (row && this.contains(row)) {
				var m = this._rowModel(row);
				if (m) {
					this._mainAction(m);
					this._focusRow(row);
				}
			}
		}

		_onKeydown(e) {
			var target = e.target;
			if (!target) return;
			var inSearch = target === this._search;
			var rows = this._rows();
			if (!rows.length) return;

			if (inSearch) {
				if (e.key === 'ArrowDown') {
					e.preventDefault();
					this._focusRow(rows[0]);
				}
				return;
			}

			var row = target.closest ? target.closest('.cm-model-picker__row') : null;
			if (!row) return;
			var idx = rows.indexOf(row);
			var key = e.key;

			if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Home' || key === 'End') {
				e.preventDefault();
				var next = idx;
				if (key === 'ArrowDown') next = Math.min(rows.length - 1, idx + 1);
				else if (key === 'ArrowUp') next = Math.max(0, idx - 1);
				else if (key === 'Home') next = 0;
				else if (key === 'End') next = rows.length - 1;
				this._focusRow(rows[next]);
				return;
			}

			var onRowItself = document.activeElement === row;
			if (!onRowItself) return;
			var model = this._rowModel(row);
			if (!model) return;

			if (key === 'Enter' || key === ' ') {
				e.preventDefault();
				this._mainAction(model);
			} else if (key === 'd' || key === 'D') {
				e.preventDefault();
				this._details(model);
			} else if (key === 'r' || key === 'R') {
				if (model.status === 'error') {
					e.preventDefault();
					this._mainAction(model);
				}
			}
		}
	}

	/* Property accessors. Hosts set state by property or by JSON
	   data- attribute; both land in the same normalisation path. */
	Object.defineProperty(ModelPickerElement.prototype, 'models', {
		get: function () { return this.getData().models; },
		set: function (value) {
			this._setModels(value);
			this._renderAll();
		},
		configurable: true,
		enumerable: true
	});
	Object.defineProperty(ModelPickerElement.prototype, 'current', {
		get: function () { return this._current; },
		set: function (value) {
			this._current = value === null || value === undefined || value === '' ? null : String(value);
			this._renderAll();
		},
		configurable: true,
		enumerable: true
	});
	Object.defineProperty(ModelPickerElement.prototype, 'operation', {
		get: function () { return this._operation; },
		set: function (value) {
			this._operation = value === null || value === undefined || value === '' ? null : String(value);
			this._renderAll();
		},
		configurable: true,
		enumerable: true
	});
	Object.defineProperty(ModelPickerElement.prototype, 'available', {
		get: function () { return this._available; },
		set: function (value) {
			this._available = normaliseAvailable(value);
			this._renderAll();
		},
		configurable: true,
		enumerable: true
	});
	Object.defineProperty(ModelPickerElement.prototype, 'compact', {
		get: function () { return this.hasAttribute('compact'); },
		set: function (value) {
			if (value) this.setAttribute('compact', '');
			else this.removeAttribute('compact');
			this._syncCompact();
		},
		configurable: true,
		enumerable: true
	});
	Object.defineProperty(ModelPickerElement.prototype, 'query', {
		get: function () { return this._query; },
		set: function (value) {
			this._query = value ? String(value) : '';
			if (this._search) this._search.value = this._query;
			this._renderList();
		},
		configurable: true,
		enumerable: true
	});
	Object.defineProperty(ModelPickerElement.prototype, 'testid', {
		get: function () { return this._rootTestId(); },
		set: function (value) {
			if (value) this.setAttribute('data-testid', String(value));
			else this.removeAttribute('data-testid');
			this._syncTestIds();
			this._renderAll();
		},
		configurable: true,
		enumerable: true
	});

	if (!customElements.get(NAME)) customElements.define(NAME, ModelPickerElement);

	function resolveElement(target) {
		if (!target) return null;
		if (typeof target === 'string') return document.querySelector(target);
		return target;
	}

	function attachApi() {
		var root = typeof window !== 'undefined' ? window : globalThis;
		if (!root) return null;
		var cm = root.cliMono && typeof root.cliMono === 'object' ? root.cliMono : {};
		cm.studio = cm.studio && typeof cm.studio === 'object' ? cm.studio : {};
		cm.studio.modelPicker = {
			init: function (scope) {
				var scopeEl = resolveElement(scope) || document;
				var nodes = scopeEl.querySelectorAll ? scopeEl.querySelectorAll(NAME) : [];
				var count = 0;
				Array.prototype.forEach.call(nodes, function (node) {
					if (node && typeof node.refresh === 'function') {
						node.refresh();
						count++;
					}
				});
				return count;
			},
			create: function (props) {
				var node = document.createElement(NAME);
				var p = props && typeof props === 'object' ? props : {};
				if (p.testid) node.setAttribute('data-testid', String(p.testid));
				if (p.compact) node.setAttribute('compact', '');
				if (p.operation) node.setAttribute('operation', String(p.operation));
				if (p.current) node.setAttribute('current', String(p.current));
				if ('models' in p) node.models = p.models;
				if ('available' in p) node.available = p.available;
				if (p.parent) {
					var parent = resolveElement(p.parent);
					if (parent && parent.appendChild) parent.appendChild(node);
				}
				return node;
			},
			setData: function (target, data) {
				var node = resolveElement(target);
				if (!node || typeof node.setData !== 'function') return null;
				return node.setData(data);
			},
			getData: function (target) {
				var node = resolveElement(target);
				if (!node || typeof node.getData !== 'function') return null;
				return node.getData();
			},
			formatBytes: formatBytes,
			formatMemory: formatMemory,
			elementName: NAME
		};
		root.cliMono = cm;
		return cm.studio.modelPicker;
	}

	attachApi();
	if (typeof document !== 'undefined' && document.addEventListener) {
		document.addEventListener('DOMContentLoaded', attachApi);
		document.addEventListener('astro:page-load', attachApi);
	}
})();
