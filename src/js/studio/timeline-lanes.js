/* timeline-lanes — generic multi-lane timeline (studio kit).
 *
 * The component does NOT own the data. The host sets `lanes`,
 * `duration`, `zoom`, `snap`, `playhead`, `markers`, `loop` and
 * `selected` (by property on the element, or by JSON `data-`
 * attributes), and every user action is a cancelable request event.
 * If the host prevents the event, nothing changes. If it does not,
 * the component applies the change to its mirror of the data and
 * the host may answer with new data (all event details carry
 * absolute values, so applying both is idempotent). The host may
 * also just listen and apply the change itself; the mirror still
 * updates so the component stays usable standalone.
 *
 * Geometry is the stylesheet's problem: the script writes UNITLESS
 * numbers as data custom properties (--t-start, --t-len, --t-t,
 * --t-dur, --t-zoom) and the stylesheet multiplies them by tokens
 * in calc(). No layout is read inside a render loop; the one read
 * (pixels per second, for pointer drag) happens once per gesture.
 *
 * Every built-in text — labels, aria-labels, status and refusal
 * sentences — comes from `strings` (CONVENTIONS §7.11): a property
 * or a `data-strings` JSON attribute, camelCase keys, {placeholder}
 * interpolation, English defaults. A missing key falls back to the
 * English default with a console.warn, never to blank.
 *
 * Pure time functions (clamp, snapTime, moveItem, trimStart,
 * trimEnd, formatTime) need no DOM and are exported on
 * `window.cliMono.studio.timelineLanes.pure` and, outside a browser,
 * on `globalThis.__cmTimelineLanesPure`, so the node contract test
 * can exercise them directly. This file never makes a network
 * request and never throws on bad host data: a malformed item
 * renders in an error state with a console.warn naming the
 * component.
 */
(function (global) {
	'use strict';
	var NAME = 'timeline-lanes';
	var TAG = 'cm-' + NAME;
	var BOUND = 'data-cm-' + NAME + '-bound';
	var MIN_ZOOM = 0.25, MAX_ZOOM = 8, ZOOM_STEP = 1.25;

	/* ---------- pure time functions (no DOM) ---------- */
	function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }
	function num(v, fallback) { return isNum(v) ? v : fallback; }
	function round6(v) { return parseFloat(Number(v).toFixed(6)); }
	function clamp(v, lo, hi) {
		v = num(v, lo);
		if (lo > hi) return lo;
		return Math.min(hi, Math.max(lo, v));
	}
	/* Snap to the nearest multiple of `snap` (0 = off), quantities of
	   six decimal places so equal times compare equal, then clamp to
	   [0, duration] when a finite duration is given. Snapping always
	   happens before clamping so a snapped value can never land past
	   the end and then be pulled back off-grid. */
	function snapTime(t, snap, duration) {
		var v = num(t, 0);
		if (isNum(snap) && snap > 0) v = Math.round(v / snap) * snap;
		v = round6(v);
		if (isNum(duration) && duration >= 0) v = clamp(v, 0, duration);
		return round6(v);
	}
	function validItem(item) {
		return !!item && isNum(item.start) && isNum(item.end) && item.end > item.start;
	}
	function laneOf(lanes, laneId) {
		if (!Array.isArray(lanes)) return null;
		for (var i = 0; i < lanes.length; i++) if (lanes[i] && lanes[i].id === laneId) return lanes[i];
		return null;
	}
	function findItem(lanes, itemId) {
		if (!Array.isArray(lanes)) return null;
		for (var li = 0; li < lanes.length; li++) {
			var lane = lanes[li];
			var items = lane && Array.isArray(lane.items) ? lane.items : [];
			for (var ii = 0; ii < items.length; ii++) {
				if (items[ii] && items[ii].id === itemId) return { lane: lane, laneIndex: li, item: items[ii], itemIndex: ii };
			}
		}
		return null;
	}
	function stepOf(snap) { return isNum(snap) && snap > 0 ? snap : 1; }
	/* Move by delta seconds. Length is preserved; the item stops at
	   0 and at duration. Returns the new {start,end}, or null when
	   the item is malformed (the caller refuses and says so). */
	function moveItem(item, delta, snap, duration) {
		if (!validItem(item)) return null;
		var len = round6(item.end - item.start);
		var hi = isNum(duration) ? duration : item.end;
		var start = clamp(snapTime(item.start + num(delta, 0), snap, null), 0, Math.max(0, hi - len));
		return { start: round6(start), end: round6(start + len) };
	}
	/* Trim one edge by a signed delta. The trimmed edge moves, the
	   other edge does not, and the resulting length is always > 0. */
	function trimStart(item, delta, snap, duration) {
		if (!validItem(item)) return null;
		var minLen = isNum(snap) && snap > 0 ? snap : 0.001;
		var start = clamp(snapTime(item.start + num(delta, 0), snap, duration), 0, Math.max(0, item.end - minLen));
		return { start: round6(start), end: item.end };
	}
	function trimEnd(item, delta, snap, duration) {
		if (!validItem(item)) return null;
		var minLen = isNum(snap) && snap > 0 ? snap : 0.001;
		var snapped = snapTime(item.end + num(delta, 0), snap, duration);
		var hi = isNum(duration) ? duration : snapped;
		var end = clamp(snapped, item.start + minLen, hi);
		return { start: item.start, end: round6(end) };
	}
	/* Times in words for aria-valuetext and item names. The unit
	   words come from the strings table (secondWord / secondsWord /
	   minuteWord / minutesWord) so a host can localise the spoken
	   form without forking markup; the pure export takes them as an
	   optional second argument and defaults to English. */
	function formatTime(t, words) {
		var w = words || {};
		var one = w.secondWord || 'second', many = w.secondsWord || 'seconds';
		var mOne = w.minuteWord || 'minute', mMany = w.minutesWord || 'minutes';
		var v = round6(Math.abs(num(t, 0)));
		if (v < 60) return (v % 1 === 0 ? String(v) : String(v)) + (v === 1 ? ' ' + one : ' ' + many);
		var m = Math.floor(v / 60), s = round6(v - m * 60);
		return m + (m === 1 ? ' ' + mOne : ' ' + mMany) + ' ' + s + (s === 1 ? ' ' + one : ' ' + many);
	}
	function pickTickStep(dur, zoom) {
		var steps = [0.5, 1, 2, 5, 10, 15, 30, 60];
		var target = Math.max(1, dur / Math.max(1, Math.round(12 * (zoom || 1))));
		for (var i = 0; i < steps.length; i++) if (steps[i] >= target) return steps[i];
		return 60;
	}
	function toneClassFor(item) {
		if (!item || !item._valid) return 'cm-tone--err';
		var s = item.state;
		if (s === 'failed' || s === 'error') return 'cm-tone--err';
		if (s === 'working' || s === 'warn' || s === 'warning') return 'cm-tone--warn';
		if (s === 'done' || s === 'ok' || s === 'ready') return 'cm-tone--ok';
		if (item.tone === 'ok' || item.tone === 'warn' || item.tone === 'err' || item.tone === 'info') return 'cm-tone--' + item.tone;
		return '';
	}
	function chipsText(chip, mk) { chip.textContent = mk.label ? ('\u25bc ' + mk.label) : '\u25bc'; }

	var pure = {
		clamp: clamp, snapTime: snapTime, moveItem: moveItem, trimStart: trimStart,
		trimEnd: trimEnd, formatTime: formatTime, validItem: validItem,
		findItem: findItem, laneOf: laneOf, stepOf: stepOf, isNum: isNum
	};
	global.__cmTimelineLanesPure = pure;

	function warn(msg) {
		try { if (global.console && global.console.warn) global.console.warn('[cm-' + NAME + '] ' + msg); } catch (e) {}
	}

	/* ---------- strings (§7.11) ---------- */
	var STRINGS_DEFAULTS = {
		label: 'Timeline',
		gridLabel: 'Timeline lanes',
		laneWord: 'lanes',
		playhead: 'Playhead',
		groupPlayhead: 'Playhead',
		groupLoop: 'Loop',
		groupZoom: 'Zoom',
		seekStartLabel: 'Start',
		seekStartAria: 'Playhead to start (Home)',
		seekEndLabel: 'End',
		seekEndAria: 'Playhead to end (End)',
		markerAddLabel: 'Marker',
		markerAddAria: 'Add marker at playhead (M)',
		loopStartLabel: 'Loop in',
		loopStartAria: 'Set loop start at playhead ([)',
		loopEndLabel: 'Loop out',
		loopEndAria: 'Set loop end at playhead (])',
		loopClearLabel: 'Clear loop',
		loopClearAria: 'Clear loop (0)',
		zoomOutLabel: 'Zoom out',
		zoomOutAria: 'Zoom out (-)',
		zoomInLabel: 'Zoom in',
		zoomInAria: 'Zoom in (+)',
		moveEarlierLabel: 'Earlier',
		moveEarlierAria: 'Move selected item earlier (Alt+ArrowLeft)',
		moveLaterLabel: 'Later',
		moveLaterAria: 'Move selected item later (Alt+ArrowRight)',
		moveUpLabel: 'Lane up',
		moveUpAria: 'Move selected item to the lane above (Alt+ArrowUp)',
		moveDownLabel: 'Lane down',
		moveDownAria: 'Move selected item to the lane below (Alt+ArrowDown)',
		trimStartEarlierLabel: 'Start −',
		trimStartEarlierAria: 'Trim selected item start earlier (Alt+Shift+ArrowLeft)',
		trimStartLaterLabel: 'Start +',
		trimStartLaterAria: 'Trim selected item start later (Alt+Shift+ArrowRight)',
		trimEndEarlierLabel: 'End −',
		trimEndEarlierAria: 'Trim selected item end earlier (Alt+Shift+ArrowUp)',
		trimEndLaterLabel: 'End +',
		trimEndLaterAria: 'Trim selected item end later (Alt+Shift+ArrowDown)',
		muteLabel: 'Mute',
		muteAria: 'Mute lane {label}',
		unmuteLabel: 'Unmute',
		unmuteAria: 'Unmute lane {label}',
		lockLabel: 'Lock',
		lockAria: 'Lock lane {label}',
		unlockLabel: 'Unlock',
		unlockAria: 'Unlock lane {label}',
		emptyLane: 'empty',
		emptyState: 'No items yet. The host supplies lanes and items; nothing is drawn until it does.',
		errorState: 'Some items are invalid and shown in an error state.',
		invalidTimes: 'invalid times',
		itemName: '{label}, {times}',
		itemNameState: '{label}, {times}, {state}',
		itemNameLocked: '{label}, {times}, lane locked',
		itemNameStateLocked: '{label}, {times}, {state}, lane locked',
		timesRange: '{from} to {to}',
		playheadOf: '{now} of {total}',
		stripName: '{label} — {times}',
		stripState: '{label} — {times} ({state})',
		lockedMoveRefusal: 'Lane "{label}" is locked, so the item was not moved.',
		lockedTrimRefusal: 'Lane "{label}" is locked, so the item was not trimmed.',
		noLaneRefusal: 'There is no lane there.',
		noLaneAboveRefusal: 'There is no lane above "{label}".',
		noLaneBelowRefusal: 'There is no lane below "{label}".',
		emptyLaneRefusal: 'Lane "{label}" is empty.',
		invalidMoveRefusal: '"{label}" has invalid times and cannot be moved.',
		invalidTrimRefusal: '"{label}" has invalid times and cannot be trimmed.',
		invalidSeekRefusal: 'The requested time is outside the timeline ({duration}), so the playhead did not move.',
		loopFirstRefusal: 'Set a loop start first (the [ key or the Loop in button), then set the loop end.',
		loopRangeRefusal: 'The loop end must be after its start ({from} to {to} is not a loop). Move the playhead and try again.',
		invalidItemWarn: 'lane "{lane}" item "{id}" has invalid times (start={start}, end={end}); rendered in an error state',
		invalidLoopWarn: 'ignoring invalid loop; expected {start, end} with end after start, or null',
		invalidJsonWarn: 'ignoring invalid JSON in {attr}: {error}',
		missingKeyWarn: 'missing string "{key}"; English default used',
		secondWord: 'second',
		secondsWord: 'seconds',
		minuteWord: 'minute',
		minutesWord: 'minutes'
	};

	function defaultModel() {
		return { lanes: [], duration: 0, zoom: 1, snap: 0, playhead: 0, markers: [], loop: null, selected: [] };
	}

	/* ---------- sanitise host data (never throw) ---------- */
	function fillStr(text, params) {
		if (!params) return text;
		Object.keys(params).forEach(function (k) { text = text.split('{' + k + '}').join(String(params[k])); });
		return text;
	}
	function defaultWarn(key, params) { warn(fillStr(STRINGS_DEFAULTS[key] || key, params)); }
	function sanitizeItem(raw, laneId, onWarn) {
		var item = raw && typeof raw === 'object' ? raw : {};
		var id = item.id != null ? String(item.id) : '';
		var start = isNum(item.start) ? round6(item.start) : NaN;
		var end = isNum(item.end) ? round6(item.end) : NaN;
		var bad = !id || !isNum(start) || !isNum(end) || !(end > start);
		if (bad && onWarn) onWarn('invalidItemWarn', { lane: laneId, id: id || '?', start: item.start, end: item.end });
		return {
			id: id, start: start, end: end,
			label: item.label != null ? String(item.label) : id,
			tone: item.tone != null ? String(item.tone) : null,
			state: item.state != null ? String(item.state) : null,
			_valid: !bad
		};
	}
	function sanitize(raw, onWarn) {
		var emitWarn = typeof onWarn === 'function' ? onWarn : defaultWarn;
		var m = defaultModel();
		var bad = function (what) { warn(what); };
		if (!raw || typeof raw !== 'object') { m._bad = true; return m; }
		m.duration = isNum(raw.duration) && raw.duration >= 0 ? round6(raw.duration) : 0;
		m.zoom = clamp(num(raw.zoom, 1), MIN_ZOOM, MAX_ZOOM);
		m.snap = isNum(raw.snap) && raw.snap >= 0 ? round6(raw.snap) : 0;
		m.playhead = clamp(num(raw.playhead, 0), 0, m.duration || num(raw.playhead, 0));
		m.loop = null;
		if (raw.loop && typeof raw.loop === 'object' && isNum(raw.loop.start) && isNum(raw.loop.end) && raw.loop.end >= raw.loop.start) {
			m.loop = { start: round6(raw.loop.start), end: round6(raw.loop.end) };
		} else if (raw.loop != null) {
			emitWarn('invalidLoopWarn', {});
		}
		m.markers = (Array.isArray(raw.markers) ? raw.markers : []).filter(function (mk) { return mk && isNum(mk.t); }).map(function (mk) {
			return { id: mk.id != null ? String(mk.id) : '', t: round6(mk.t), label: mk.label != null ? String(mk.label) : '' };
		});
		m.selected = (Array.isArray(raw.selected) ? raw.selected : []).map(String);
		m.lanes = (Array.isArray(raw.lanes) ? raw.lanes : []).map(function (lane) {
			var l = lane && typeof lane === 'object' ? lane : {};
			var id = l.id != null ? String(l.id) : '';
			var seenBad = {};
			var items = (Array.isArray(l.items) ? l.items : []).map(function (it) {
				return sanitizeItem(it, id, function (key, params) {
					var tag = key + '|' + JSON.stringify(params);
					if (!seenBad[tag]) { seenBad[tag] = 1; emitWarn(key, params); }
				});
			});
			return {
				id: id,
				label: l.label != null ? String(l.label) : id,
				kind: ['video', 'audio', 'frames', 'events', 'captions'].indexOf(l.kind) !== -1 ? l.kind : 'events',
				locked: !!l.locked, muted: !!l.muted,
				items: items
			};
		});
		return m;
	}

	/* The element class. A plain function called with `.call(this)`
	   (the old pre-class pattern this file copied) throws in every
	   engine at define() time — constructors are not callable — so
	   the element never upgraded and the page rendered an empty host.
	   A real class is the only way customElements.define() accepts. */
	var Ctor = null;
	if (typeof HTMLElement !== 'undefined') {
		Ctor = class extends HTMLElement {
			constructor() { super(); }

		connectedCallback() {
			/* Data attributes are read BEFORE the first render: this
			   element's own attributes (set by the Astro wrapper) are
			   the initial model. Property sets made before insertion
			   are in _explicit and still win; anything else in _raw
			   comes from an earlier connect or a splice-safe default. */
			if (!this._raw) this._raw = defaultModel();
			if (!this._explicit) this._explicit = {};
			var jsonMap = { lanes: 'data-lanes', markers: 'data-markers', loop: 'data-loop', selected: 'data-selected' };
			Object.keys(jsonMap).forEach(function (prop) {
				var raw = this.getAttribute(jsonMap[prop]);
				if (raw && !(this._explicit && prop in this._explicit)) {
					try { this._raw[prop] = JSON.parse(raw); }
					catch (e) { warn(this._str('invalidJsonWarn', { attr: jsonMap[prop], error: e.message })); }
				}
			}, this);
			[['data-duration', 'duration'], ['data-zoom', 'zoom'], ['data-snap', 'snap'], ['data-playhead', 'playhead']].forEach(function (pair) {
				var v = parseFloat(this.getAttribute(pair[0]));
				if (isNum(v) && !(this._explicit && pair[1] in this._explicit)) this._raw[pair[1]] = v;
			}, this);
			this._build();
			this._renderNow();
		}
		disconnectedCallback() {
			/* §8: listeners owned by this element (click, keydown,
			   pointerdown, the slider) die with it. The only window
			   listeners are the drag's pointermove/up/cancel, removed
			   here so they cannot outlive the element;
			   cmWhileConnected would be the pattern for a persistent
			   window listener, and this component has none. */
			if (this._drag) { this._endDrag(); }
		}

		_tid(part) {
			var root = this.getAttribute('data-testid') || NAME;
			return part ? root + '.' + part : root;
		}
		_warnOnce(key, msg) {
			if (!this._warned) this._warned = new Set();
			if (!this._warned.has(key)) { this._warned.add(key); warn(msg); }
		}
		/* §7.11: the strings lookup. Host override first; a missing
		   or empty override falls back to the English default with
		   one console.warn per key per element, never to blank. */
		_str(key, params) {
			var table = this._strings || {};
			var text = table[key];
			if (typeof text !== 'string' || text === '') {
				this._warnOnce('str:' + key, this._strDefault('missingKeyWarn', { key: key }));
				text = STRINGS_DEFAULTS[key];
			}
			if (typeof text !== 'string') { warn('unknown string key "' + key + '"'); return key; }
			if (params) {
				Object.keys(params).forEach(function (k) {
					text = text.split('{' + k + '}').join(String(params[k]));
				});
			}
			return text;
		}
		_strDefault(key, params) {
			var text = STRINGS_DEFAULTS[key] || key;
			if (params) {
				Object.keys(params).forEach(function (k) {
					text = text.split('{' + k + '}').join(String(params[k]));
				});
			}
			return text;
		}
		/* Re-applies every static string (bar, strip, slider, corner)
		   from the table. Called at build and when `strings` is set,
		   so a host can relabel the component without remounting. */
		_applyStrings() {
			if (!this._built) return;
			var self = this;
			var set = function (btn, key) { if (btn) btn.textContent = self._str(key + 'Label'); };
			if (this._grid) this._grid.setAttribute('aria-label', this._str('gridLabel'));
			if (this._slider) {
				this._slider.setAttribute('aria-label', this._str('playhead'));
				if (this._refreshValuetext) this._refreshValuetext();
			}
			if (this._corner) this._corner.textContent = this.getAttribute('data-label') || this._str('laneWord');
			if (this._groupLabels) {
				this._groupLabels.forEach(function (el, key) { el.textContent = self._str(key); });
			}
			if (this._staticBtns) {
				this._staticBtns.forEach(function (b) {
					set(b, b.getAttribute('data-cm-tl-str'));
					var ariaKey = b.getAttribute('data-cm-tl-str') + 'Aria';
					b.setAttribute('aria-label', self._str(ariaKey));
				});
			}
		}
		_msg(text) { if (this._live) this._live.textContent = text; };
		_fmt(t) {
			var self = this;
			return formatTime(t, {
				secondWord: this._str('secondWord'), secondsWord: this._str('secondsWord'),
				minuteWord: this._str('minuteWord'), minutesWord: this._str('minutesWord')
			});
		}
		_schedule() {
			if (!this._built) return;
			if (this._queued) return;
			this._queued = true;
			var self = this;
			var run = function () { self._queued = false; self._renderNow(); };
			if (typeof global.queueMicrotask === 'function') global.queueMicrotask(run);
			else if (typeof global.requestAnimationFrame === 'function') global.requestAnimationFrame(run);
			else run();
		}

		_build() {
			if (this._built) return;
			this._built = true;
			if (!this._raw) this._raw = defaultModel();
			if (!this._explicit) this._explicit = {};
			if (!this._strings) {
				this._strings = {};
				var rawStrings = this.getAttribute('data-strings');
				if (rawStrings) {
					try {
						var parsed = JSON.parse(rawStrings);
						if (parsed && typeof parsed === 'object') this._strings = parsed;
					} catch (e) { warn(this._str('invalidJsonWarn', { attr: 'data-strings', error: e.message })); }
				}
			}
			this._laneRows = new Map();
			this._itemEls = new Map();
			this._warned = new Set();
			this._focusId = null;
			this._anchorId = null;
			var doc = this.ownerDocument || global.document;
			var self = this;
			var mk = function (tag, cls, testid, label) {
				var n = doc.createElement(tag);
				if (cls) n.className = cls;
				if (testid) n.setAttribute('data-testid', testid);
				if (label) n.setAttribute('aria-label', label);
				return n;
			}
			this.classList.add('cm-' + NAME);
			if (!this.getAttribute('data-testid')) this.setAttribute('data-testid', NAME);

			var bar = mk('div', 'cm-' + NAME + '__bar', this._tid('bar'));
			this._groupLabels = new Map();
			var group = function (labelKey) {
				var g = mk('span', 'cm-' + NAME + '__group');
				var l = mk('span', 'cm-' + NAME + '__group-label');
				l.textContent = self._str(labelKey);
				self._groupLabels.set(labelKey, l);
				g.appendChild(l); return g;
			}
			this._staticBtns = [];
			var barBtn = function (wrap, part, strKey, action) {
				var b = mk('button', 'cm-' + NAME + '__btn', self._tid(part), self._str(strKey + 'Aria'));
				b.type = 'button'; b.textContent = self._str(strKey + 'Label');
				b.setAttribute('data-cm-tl-action', action);
				b.setAttribute('data-cm-tl-str', strKey);
				self._staticBtns.push(b);
				wrap.appendChild(b); return b;
			}
			var gSeek = group('groupPlayhead');
			barBtn(gSeek, 'seek-start', 'seekStart', 'seek-start');
			barBtn(gSeek, 'seek-end', 'seekEnd', 'seek-end');
			barBtn(gSeek, 'marker-add', 'markerAdd', 'marker-add');
			var gLoop = group('groupLoop');
			barBtn(gLoop, 'loop-start', 'loopStart', 'loop-start');
			barBtn(gLoop, 'loop-end', 'loopEnd', 'loop-end');
			barBtn(gLoop, 'loop-clear', 'loopClear', 'loop-clear');
			var gZoom = group('groupZoom');
			barBtn(gZoom, 'zoom-out', 'zoomOut', 'zoom-out');
			barBtn(gZoom, 'zoom-in', 'zoomIn', 'zoom-in');
			bar.appendChild(gSeek); bar.appendChild(gLoop); bar.appendChild(gZoom);
			this._bar = bar;

			var viewport = mk('div', 'cm-' + NAME + '__viewport', this._tid('viewport'));
			var rulerRow = mk('div', 'cm-' + NAME + '__ruler-row');
			var corner = mk('div', 'cm-' + NAME + '__ruler-corner', this._tid('ruler-corner'));
			corner.textContent = this.getAttribute('data-label') || this._str('laneWord');
			this._corner = corner;
			this._ruler = mk('div', 'cm-' + NAME + '__ruler', this._tid('ruler'));
			this._slider = mk('input', 'cm-' + NAME + '__playhead', this._tid('playhead'), this._str('playhead'));
			this._slider.type = 'range';
			this._slider.min = '0'; this._slider.max = '0'; this._slider.step = '0.01';
			this._slider.value = '0';
			this._slider.setAttribute('aria-label', this._str('playhead'));
			this._slider.setAttribute('aria-valuetext', '0 ' + this._str('secondsWord'));
			this._ruler.appendChild(this._slider);
			rulerRow.appendChild(corner);
			rulerRow.appendChild(this._ruler);
			viewport.appendChild(rulerRow);

			this._grid = mk('div', 'cm-' + NAME + '__grid', this._tid('grid'), this._str('gridLabel'));
			this._grid.setAttribute('role', 'grid');
			this._grid.setAttribute('aria-label', this._str('gridLabel'));
			viewport.appendChild(this._grid);
			this._viewport = viewport;

			var strip = mk('div', 'cm-' + NAME + '__strip', this._tid('strip'));
			strip.hidden = true;
			this._stripLabel = mk('span', 'cm-' + NAME + '__strip-label', this._tid('strip-label'));
			strip.appendChild(this._stripLabel);
			var stripBtn = function (part, strKey, action) {
				var b = mk('button', 'cm-' + NAME + '__btn', self._tid(part), self._str(strKey + 'Aria'));
				b.type = 'button'; b.textContent = self._str(strKey + 'Label');
				b.setAttribute('data-cm-tl-action', action);
				b.setAttribute('data-cm-tl-str', strKey);
				self._staticBtns.push(b);
				strip.appendChild(b);
			}
			stripBtn('move-earlier', 'moveEarlier', 'move-earlier');
			stripBtn('move-later', 'moveLater', 'move-later');
			stripBtn('move-up', 'moveUp', 'move-up');
			stripBtn('move-down', 'moveDown', 'move-down');
			stripBtn('trim-start-earlier', 'trimStartEarlier', 'trim-start-earlier');
			stripBtn('trim-start-later', 'trimStartLater', 'trim-start-later');
			stripBtn('trim-end-earlier', 'trimEndEarlier', 'trim-end-earlier');
			stripBtn('trim-end-later', 'trimEndLater', 'trim-end-later');
			this._strip = strip;

			this._status = mk('p', 'cm-' + NAME + '__msg', this._tid('status'));
			this._status.hidden = true;
			this._live = mk('div', 'cm-' + NAME + '__live cm-' + NAME + '__sr-only', this._tid('live'));
			this._live.setAttribute('aria-live', 'polite');
			this._live.setAttribute('role', 'status');

			this.appendChild(bar);
			this.appendChild(viewport);
			this.appendChild(strip);
			this.appendChild(this._status);
			this.appendChild(this._live);

			this.addEventListener('click', this._onClickBound || (this._onClickBound = this._handleClick.bind(this)));
			this.addEventListener('keydown', this._onKeyBound || (this._onKeyBound = this._handleKey.bind(this)));
			this.addEventListener('pointerdown', this._onPointerBound || (this._onPointerBound = this._handlePointerDown.bind(this)));
			this._slider.addEventListener('input', this._onInputBound || (this._onInputBound = function () { this._sliderCommitted(); }.bind(this)));
			this._slider.addEventListener('change', this._onChangeBound || (this._onChangeBound = function () { this._sliderCommitted(); }.bind(this)));
		}

		/* ---------- render (keyed diff; no layout reads) ---------- */
		_renderNow() {
			if (!this._built) return;
			var self = this;
			var m = sanitize(this._raw, function (key, params) {
				self._warnOnce('san:' + key + ':' + JSON.stringify(params), self._str(key, params));
			});
			this._model = m;
			var doc = this.ownerDocument || global.document;
			var dur = m.duration;
			var error = false;
			m.lanes.forEach(function (lane) { lane.items.forEach(function (it) { if (!it._valid) error = true; }); });
			var empty = m.lanes.length === 0 || m.lanes.every(function (l) { return l.items.length === 0; });
			var state = error ? 'error' : (empty ? 'empty' : 'idle');
			this.setAttribute('data-state', state);
			this.setAttribute('data-zoom', String(round6(m.zoom)));
			this.setAttribute('data-playhead', String(round6(m.playhead)));
			this.style.setProperty('--t-dur', String(dur));
			this.style.setProperty('--t-zoom', String(m.zoom));

			this._renderRuler(m);
			this._renderGrid(m, state);
			this._renderStrip(m);

			this._status.hidden = state === 'idle';
			this._status.className = 'cm-' + NAME + '__msg' + (state === 'error' ? ' cm-' + NAME + '__msg--error' : '');
			this._status.textContent = state === 'error'
				? this._str('errorState')
				: (state === 'empty' ? this._str('emptyState') : '');
			/* Only the error state writes the live region here. A refusal
			   message must survive the render its own action triggered,
			   so a refusal sets the region and a later successful
			   action clears or replaces it (see _msg callers). */

			/* Slider: value + aria each render (cheap, no layout read). */
			this._refreshValuetext = function () {
				var self = this;
				if (!self._slider) return;
				self._slider.max = String(dur);
				self._slider.min = '0';
				var step = isNum(m.snap) && m.snap > 0 ? String(m.snap) : '0.01';
				self._slider.step = step;
				if (doc.activeElement !== self._slider) self._slider.value = String(m.playhead);
				self._slider.setAttribute('aria-valuenow', String(round6(m.playhead)));
				self._slider.setAttribute('aria-valuemin', '0');
				self._slider.setAttribute('aria-valuemax', String(dur));
				self._slider.setAttribute('aria-valuetext', self._str('playheadOf', { now: self._fmt(m.playhead), total: self._fmt(dur) }));
			}
			this._refreshValuetext();
		}
		_renderRuler(m) {
			var doc = this.ownerDocument || global.document;
			var dur = m.duration;
			/* Reuse tick nodes by their time key when the count is stable;
			   ticks are cheap and rebuilt only when the duration or the
			   step changes, which is the common case for an update. */
			var step = pickTickStep(dur, m.zoom);
			var key = dur + '|' + step + '|' + m.zoom;
			if (this._tickKey !== key) {
				this._tickKey = key;
				var old = this._ruler.querySelectorAll('.cm-' + NAME + '__tick');
				old.forEach(function (n) { n.remove(); });
				for (var t = 0; t <= dur + 1e-9; t += step) {
					var major = step >= 10 || Math.abs(t % (step * 5)) < 1e-9;
					var tick = doc.createElement('div');
					tick.className = 'cm-' + NAME + '__tick' + (major ? ' cm-' + NAME + '__tick--major' : '');
					tick.style.setProperty('--t-t', String(round6(t)));
					tick.setAttribute('aria-hidden', 'true');
					tick.textContent = String(round6(t)) + 's';
					this._ruler.appendChild(tick);
				}
			}
			/* Loop band + marker chips: overlay divs positioned by the
			   same unitless props as items. Rebuilt each render; the
			   counts are small (a host's markers, one loop). */
			var stale = this._ruler.querySelectorAll('.cm-' + NAME + '__loop,.cm-' + NAME + '__marker');
			stale.forEach(function (n) { n.remove(); });
			/* A pending loop (start set, end == start) draws no band
			   yet: painting the clamp minimum would show a phantom
			   sliver for a region that does not exist. */
			if (m.loop && m.loop.end > m.loop.start) {
				var loop = doc.createElement('div');
				loop.className = 'cm-' + NAME + '__loop';
				loop.setAttribute('data-testid', this._tid('loop'));
				loop.setAttribute('aria-hidden', 'true');
				loop.style.setProperty('--t-start', String(m.loop.start));
				loop.style.setProperty('--t-end', String(m.loop.end));
				this._ruler.appendChild(loop);
			}
			m.markers.forEach(function (mk) {
				var chip = doc.createElement('div');
				chip.className = 'cm-' + NAME + '__marker';
				chip.setAttribute('aria-hidden', 'true');
				chip.style.setProperty('--t-t', String(mk.t));
				chipsText(chip, mk);
				this._ruler.appendChild(chip);
			}, this);
		}
		_renderGrid(m, state) {
			var doc = this.ownerDocument || global.document;
			var activeEl = doc.activeElement;
			var hadFocusId = activeEl && activeEl.getAttribute && activeEl.classList && activeEl.classList.contains('cm-' + NAME + '__item') ? activeEl.getAttribute('data-id') : null;
			var selected = new Set(m.selected);
			var seenLanes = new Set();
			var focusAssigned = false;
			var allIds = new Set();
			m.lanes.forEach(function (l) { l.items.forEach(function (it) { allIds.add(it.id); }); });
			m.lanes.forEach(function (lane, laneIndex) {
				seenLanes.add(lane.id);
				var row = this._laneRows.get(lane.id);
				if (!row) {
					row = doc.createElement('div');
					row.className = 'cm-' + NAME + '__row';
					row.setAttribute('role', 'row');
					row.setAttribute('aria-rowindex', String(laneIndex + 1));
					row.setAttribute('aria-label', lane.label);
					row.setAttribute('data-id', lane.id);
					row.setAttribute('data-testid', this._tid('lane'));
					var head = doc.createElement('div');
					head.className = 'cm-' + NAME + '__lanehead';
					head.setAttribute('role', 'rowheader');
					var label = doc.createElement('span');
					label.className = 'cm-' + NAME + '__lane-label';
					label.textContent = lane.label;
					var kind = doc.createElement('span');
					kind.className = 'cm-' + NAME + '__lane-kind';
					kind.textContent = lane.kind;
					var actions = doc.createElement('div');
					actions.className = 'cm-' + NAME + '__lane-actions';
					var mute = doc.createElement('button');
					mute.type = 'button';
					mute.className = 'cm-' + NAME + '__lane-btn';
					mute.setAttribute('data-testid', this._tid('lane-mute'));
					mute.setAttribute('data-cm-tl-action', 'lane-mute');
					mute.setAttribute('data-lane', lane.id);
					mute.setAttribute('data-id', lane.id);
					mute.textContent = 'Mute';
					var lock = doc.createElement('button');
					lock.type = 'button';
					lock.className = 'cm-' + NAME + '__lane-btn';
					lock.setAttribute('data-testid', this._tid('lane-lock'));
					lock.setAttribute('data-cm-tl-action', 'lane-lock');
					lock.setAttribute('data-lane', lane.id);
					lock.setAttribute('data-id', lane.id);
					lock.textContent = 'Lock';
					actions.appendChild(mute); actions.appendChild(lock);
					head.appendChild(label); head.appendChild(kind); head.appendChild(actions);
					var track = doc.createElement('div');
					track.className = 'cm-' + NAME + '__track';
					track.setAttribute('role', 'presentation');
					row.appendChild(head); row.appendChild(track);
					row._head = head; row._label = label; row._kind = kind; row._mute = mute; row._lock = lock; row._track = track;
					this._laneRows.set(lane.id, row);
					this._grid.appendChild(row);
				}
				row.setAttribute('data-kind', lane.kind);
				row.setAttribute('data-muted', lane.muted ? 'true' : 'false');
				if (lane.locked) row.setAttribute('aria-disabled', 'true'); else row.removeAttribute('aria-disabled');
				row._label.textContent = lane.label;
				row._kind.textContent = lane.kind;
				row._lock.setAttribute('aria-pressed', lane.locked ? 'true' : 'false');
				row._lock.setAttribute('aria-label', lane.locked ? this._str('unlockAria', { label: lane.label }) : this._str('lockAria', { label: lane.label }));
				row._lock.textContent = lane.locked ? this._str('unlockLabel') : this._str('lockLabel');
				row._mute.setAttribute('aria-pressed', lane.muted ? 'true' : 'false');
				row._mute.setAttribute('aria-label', lane.muted ? this._str('unmuteAria', { label: lane.label }) : this._str('muteAria', { label: lane.label }));
				row._mute.textContent = lane.muted ? this._str('unmuteLabel') : this._str('muteLabel');
				row._mute.disabled = false; row._lock.disabled = false;

				/* Items: keyed by id within the lane. */
				var track = row._track;
				var seen = new Set();
				/* Reverse model order: when items overlap, the
				   earlier item paints on top so the click
				   target is deterministic (the selected item
				   is raised further in CSS). */
				lane.items.slice().reverse().forEach(function (item) {
					seen.add(item.id);
					var el = this._itemEls.get(item.id);
					if (!el) {
						el = doc.createElement('div');
						el.className = 'cm-' + NAME + '__item';
						el.setAttribute('role', 'gridcell');
						el.setAttribute('data-testid', this._tid('item'));
						el.setAttribute('data-id', item.id);
						el.tabIndex = -1;
						el._text = doc.createElement('span');
						el._text.className = 'cm-' + NAME + '__item-text';
						el._stateEl = doc.createElement('span');
						el._stateEl.className = 'cm-' + NAME + '__item-state';
						el.appendChild(el._text); el.appendChild(el._stateEl);
						el._laneId = lane.id;
						track.appendChild(el);
						this._itemEls.set(item.id, el);
					}
					if (el._laneId !== lane.id) { track.appendChild(el); el._laneId = lane.id; }
					var isSel = selected.has(item.id);
					el.setAttribute('aria-selected', isSel ? 'true' : 'false');
					el.setAttribute('data-start', String(item._valid ? item.start : 0));
					el.setAttribute('data-end', String(item._valid ? item.end : 0));
					if (item.state) el.setAttribute('data-state', item.state); else el.removeAttribute('data-state');
					var toneCls = toneClassFor(item);
					el.className = 'cm-' + NAME + '__item' + (toneCls ? ' ' + toneCls : '') + (item._valid ? '' : ' cm-' + NAME + '__item--invalid');
					el.style.setProperty('--t-start', String(item._valid ? item.start : 0));
					el.style.setProperty('--t-end', String(item._valid ? item.end : 0));
					el.style.setProperty('--t-len', String(item._valid ? round6(item.end - item.start) : 0));
					var times = item._valid ? this._str('timesRange', { from: this._fmt(item.start), to: this._fmt(item.end) }) : this._str('invalidTimes');
					el.setAttribute('aria-label',
						item.state
							? (lane.locked ? this._str('itemNameStateLocked', { label: item.label, times: times, state: item.state }) : this._str('itemNameState', { label: item.label, times: times, state: item.state }))
							: (lane.locked ? this._str('itemNameLocked', { label: item.label, times: times }) : this._str('itemName', { label: item.label, times: times }))
					);
					el.title = item.label;
					el._text.textContent = item.label;
					el._stateEl.textContent = item.state || '';
					el._stateEl.setAttribute('aria-hidden', 'true');
					/* Roving tabindex: the focused item, else the first
					   selected, else the first item, is tabbable. */
					var tabbable = false;
					if (this._focusId === item.id) tabbable = true;
					else if (!this._focusId && isSel && !focusAssigned) tabbable = true;
					el.tabIndex = tabbable ? 0 : -1;
					if (tabbable) focusAssigned = true;
				}, this);
				/* Remove items that left this lane or vanished. */
				Array.prototype.slice.call(track.children).forEach(function (child) {
					var id = child.getAttribute('data-id');
					if (id && !seen.has(id)) { child.remove(); if (!allIds.has(id)) this._itemEls.delete(id); }
				}, this);
				/* Empty lane note. */
				if (lane.items.length === 0) {
					if (!row._empty) {
						row._empty = doc.createElement('span');
						row._empty.className = 'cm-' + NAME + '__empty-lane';
						row._empty.textContent = this._str('emptyLane');
						track.appendChild(row._empty);
					}
				} else if (row._empty) { row._empty.remove(); row._empty = null; }
			}, this);
			/* Remove vanished lane rows. */
			this._laneRows.forEach(function (row, id) {
				if (!seenLanes.has(id)) { row.remove(); this._laneRows.delete(id); }
			}, this);
			this._grid.querySelectorAll('.cm-' + NAME + '__row').forEach(function (r) {
				var id = r.getAttribute('data-id');
				if (id && !seenLanes.has(id)) r.remove();
			});
			this._itemEls.forEach(function (el, id) {
				if (!el.isConnected) this._itemEls.delete(id);
			}, this);
			/* An item that changed lanes kept its node, but moving a
			   focused node can drop focus; put it back where the
			   keyboard left it. */
			if (hadFocusId && this._focusId === hadFocusId) {
				var fel = this._itemEls.get(hadFocusId);
				if (fel && fel.isConnected && doc.activeElement !== fel) fel.focus({ preventScroll: true });
			}
		}
		_renderStrip(m) {
			var sel = m.selected || [];
			var primary = sel.length ? findItem(m.lanes, sel[sel.length - 1]) : null;
			this._strip.hidden = !primary;
			if (!primary) return;
			var it = primary.item;
			var times = validItem(it) ? this._str('timesRange', { from: this._fmt(it.start), to: this._fmt(it.end) }) : this._str('invalidTimes');
			this._stripLabel.textContent = it.state
				? this._str('stripState', { label: it.label, times: times, state: it.state })
				: this._str('stripName', { label: it.label, times: times });
			var locked = primary.lane.locked;
			var btns = this._strip.querySelectorAll('[data-cm-tl-action]');
			btns.forEach(function (b) { b.disabled = locked || !it._valid; });
		}

		/* ---------- events out ---------- */
		_emit(eventName, detail) {
			var ev = new global.CustomEvent('cm:' + NAME + '-' + eventName, {
				bubbles: true, composed: true, cancelable: true, detail: detail
			});
			this.dispatchEvent(ev);
			if (!ev.defaultPrevented) this._msg('');
			return !ev.defaultPrevented;
		}
		_apply(mutate) {
			if (!this._raw) this._raw = defaultModel();
			mutate(this._raw);
			this._schedule();
		}
		_refuse(reason) { this._msg(reason); };
		_select(id, extend) {
			var m = this._model || sanitize(this._raw);
			var found = findItem(m.lanes, id);
			if (!found) return;
			var ids;
			if (extend) {
				var cur = (m.selected || []).slice();
				var ix = cur.indexOf(id);
				if (ix === -1) cur.push(id); else cur.splice(ix, 1);
				ids = cur;
			} else ids = [id];
			this._focusId = id;
			if (extend) this._anchorId = this._anchorId || id; else this._anchorId = id;
			var prev = (m.selected || []).slice();
			var ok = this._emit('select', { ids: ids.slice() });
			if (ok) this._apply(function (raw) { raw.selected = ids; });
			else { this._focusId = prev.length ? prev[prev.length - 1] : null; }
			return ok;
		}
		_requestMove(id, delta, toLaneId) {
			var m = this._model;
			var found = findItem(m.lanes, id);
			if (!found) return;
			var targetLane = toLaneId ? laneOf(m.lanes, toLaneId) : found.lane;
			if (!targetLane) { this._refuse(this._str('noLaneRefusal')); return; }
			if (targetLane.locked) { this._refuse(this._str('lockedMoveRefusal', { label: targetLane.label })); return; }
			var mv = moveItem(found.item, delta || 0, m.snap, m.duration);
			if (!mv) { this._refuse(this._str('invalidMoveRefusal', { label: found.item.label })); return; }
			var self = this;
			var ok = this._emit('item-move', { id: id, lane: targetLane.id, start: mv.start, end: mv.end });
			if (ok) this._apply(function (raw) {
				var f = findItem(raw.lanes, id);
				var t = laneOf(raw.lanes, targetLane.id);
				if (!f || !t) return;
				var item = f.item;
				item.start = mv.start; item.end = mv.end;
				if (t !== f.lane) {
					f.lane.items.splice(f.itemIndex, 1);
					t.items.push(item);
				}
				self._focusId = id;
			});
		}
		_requestTrim(id, edge, delta) {
			var m = this._model;
			var found = findItem(m.lanes, id);
			if (!found) return;
			if (found.lane.locked) { this._refuse(this._str('lockedTrimRefusal', { label: found.lane.label })); return; }
			var tr = edge === 'start' ? trimStart(found.item, delta, m.snap, m.duration) : trimEnd(found.item, delta, m.snap, m.duration);
			if (!tr) { this._refuse(this._str('invalidTrimRefusal', { label: found.item.label })); return; }
			var ok = this._emit('item-trim', { id: id, start: tr.start, end: tr.end });
			if (ok) this._apply(function (raw) {
				var f = findItem(raw.lanes, id);
				if (f) { f.item.start = tr.start; f.item.end = tr.end; }
			});
		}
		_requestSeek(t) {
			var m = this._model;
			/* Validate the raw request BEFORE snapping: snapTime() clamps, so an out-of-range slider value would silently seek to the boundary instead of being refused. */
			if (!isFinite(t) || t < 0 || t > m.duration) { this._refuse(this._str('invalidSeekRefusal')); return; }
			var v = snapTime(t, m.snap, m.duration);
			var ok = this._emit('seek', { t: v });
			if (ok) this._apply(function (raw) { raw.playhead = v; });
			return ok;
		}
		_requestZoom(zoom) {
			var v = round6(clamp(num(zoom, 1), MIN_ZOOM, MAX_ZOOM));
			var ok = this._emit('zoom', { zoom: v });
			if (ok) this._apply(function (raw) { raw.zoom = v; });
		}
		_requestLoop(start, end) {
			var ok = this._emit('loop', { start: start, end: end });
			if (ok) this._apply(function (raw) { raw.loop = (start == null || end == null) ? null : { start: start, end: end }; });
		}
		_requestMarker(t) {
			var v = snapTime(t, this._model.snap, this._model.duration);
			var ok = this._emit('marker-add', { t: v });
			if (ok) this._apply(function (raw) {
				if (!Array.isArray(raw.markers)) raw.markers = [];
				var at = raw.markers.some(function (mk) { return round6(mk.t) === v; });
				if (!at) raw.markers.push({ id: 'marker-' + v, t: v, label: this._fmt(v) });
			}.bind(this));
		}
		_requestLaneToggle(laneId, prop) {
			var m = this._model;
			var lane = laneOf(m.lanes, laneId);
			if (!lane) return;
			var value = !lane[prop];
			var ok = this._emit('lane-toggle', { id: laneId, prop: prop, value: value });
			if (ok) this._apply(function (raw) {
				var l = laneOf(raw.lanes, laneId);
				if (l) l[prop] = value;
			});
		}
		_sliderCommitted() {
			var v = parseFloat(this._slider.value);
			if (!isNum(v)) return;
			/* input and change both fire for one release; commit once. */
			if (v === this._sliderLast) return;
			this._sliderLast = v;
			var ok = this._requestSeek(v);
			if (!ok && this._model) {
				this._sliderLast = null;
				this._slider.value = String(this._model.playhead);
				if (this._refreshValuetext) this._refreshValuetext();
			}
		}
		_primarySelected() {
			/* The element the user actually has focus on is the primary
			   subject for key and toolbar actions. Falling back to the
			   last selected id mis-targets every action after a click
			   because selection was still the demo's initial set —
			   clicking p1 moved p2. */
			var ae = this.ownerDocument && this.ownerDocument.activeElement;
			if (ae && ae.classList && ae.classList.contains('cm-' + NAME + '__item')) {
				var focused = ae.getAttribute('data-id');
				var m0 = this._model;
				for (var k = 0; k < m0.items.length; k++) if (m0.items[k].id === focused && m0.items[k].selected) return focused;
			}
			var m = this._model;
			var sel = m.selected || [];
			return sel.length ? sel[sel.length - 1] : null;
		}

		/* ---------- pointer ---------- */
		_handleClick(ev) {
			if (this._suppressNextClick) { this._suppressNextClick = false; return; }
			var t = ev.target;
			if (!t || !t.closest) return;
			var btnEl = t.closest('[data-cm-tl-action]');
			if (btnEl && this.contains(btnEl)) { this._action(btnEl.getAttribute('data-cm-tl-action'), btnEl.getAttribute('data-lane')); return; }
			if (t.closest('.cm-' + NAME + '__ruler') && !t.closest('input')) {
				this._seekFromPointer(ev.clientX);
				return;
			}
			var itemEl = t.closest('.cm-' + NAME + '__item');
			if (itemEl) {
				var id = itemEl.getAttribute('data-id');
				var prevSel = this._model.selected || [];
				this._prevFocusId = prevSel.length ? prevSel[prevSel.length - 1] : null;
				var wasOk = this._select(id, ev.shiftKey);
				/* Focus follows the click only when the host did not
				   prevent the selection: a prevented click leaves
				   everything as it was, including focus. */
				if (wasOk && itemEl.isConnected) itemEl.focus();
				else if (!wasOk && this._prevFocusId) {
					var prevEl = this._itemEls.get(this._prevFocusId);
					if (prevEl && prevEl.isConnected) prevEl.focus({ preventScroll: true });
				}
			}
		}
		_seekFromPointer(clientX) {
			var pr = this._pxPerSec();
			if (!(pr > 0)) return;
			var rect = this._ruler.getBoundingClientRect();
			this._requestSeek(snapTime((clientX - rect.left) / pr, this._model.snap, this._model.duration));
		}
		_pxPerSec() {
			/* One layout read per gesture, never inside a render loop:
			   the ruler is exactly duration * --lane-px wide, minus
			   the slider's inset, so width / duration is the scale. */
			try {
				var w = this._ruler.getBoundingClientRect().width;
				var d = this._model.duration;
				return d > 0 && w > 0 ? w / d : 0;
			} catch (e) { return 0; }
		}
		_handlePointerDown(ev) {
			var t = ev.target;
			if (!t || !t.closest || ev.button !== 0) return;
			var rulerEl = t.closest('.cm-' + NAME + '__ruler');
			if (rulerEl) return; /* ruler seek commits on click, once */
			var itemEl = t.closest('.cm-' + NAME + '__item');
			if (!itemEl) return;
			var id = itemEl.getAttribute('data-id');
			var found = findItem(this._model.lanes, id);
			if (!found || found.lane.locked || !found.item._valid) return;
			var pr = this._pxPerSec();
			if (!(pr > 0)) return;
			var startX = ev.clientX;
			var laneEl = itemEl.closest('.cm-' + NAME + '__row');
			var laneId = laneEl ? laneEl.getAttribute('data-id') : found.lane.id;
			var self = this;
			var moved = false;
			var onMove = function (e2) {
				var dx = e2.clientX - startX;
				if (Math.abs(dx) < 2 && !moved) return;
				moved = true;
				var delta = snapTime(dx / pr, self._model.snap, null);
				var mv = moveItem(found.item, delta, self._model.snap, self._model.duration);
				if (!mv) return;
				itemEl.style.setProperty('--t-start', String(mv.start));
			}
			var onUp = function (e2) {
				remove();
				if (!moved) return;
				self._suppressNextClick = true;
				var delta = snapTime((e2.clientX - startX) / pr, self._model.snap, null);
				if (delta) self._requestMove(id, delta, laneId);
				else self._renderNow();
			}
			var remove = function () {
				global.removeEventListener('pointermove', onMove);
				global.removeEventListener('pointerup', onUp);
				global.removeEventListener('pointercancel', onUp);
				self._drag = null;
			}
			this._drag = { remove: remove };
			global.addEventListener('pointermove', onMove);
			global.addEventListener('pointerup', onUp);
			global.addEventListener('pointercancel', onUp);
		}
		_endDrag() { if (this._drag) this._drag.remove(); };

		/* ---------- actions & keyboard ---------- */
		_action(action, laneId) {
			var m = this._model;
			var id = this._primarySelected();
			var step = stepOf(m.snap);
			switch (action) {
				case 'seek-start': this._requestSeek(0); break;
				case 'seek-end': this._requestSeek(m.duration); break;
				case 'marker-add': this._requestMarker(m.playhead); break;
				case 'loop-start': this._setLoopEdge('start'); break;
				case 'loop-end': this._setLoopEdge('end'); break;
				case 'loop-clear': this._requestLoop(null, null); break;
				case 'zoom-in': this._requestZoom(m.zoom * ZOOM_STEP); break;
				case 'zoom-out': this._requestZoom(m.zoom / ZOOM_STEP); break;
				case 'lane-mute': if (laneId) this._requestLaneToggle(laneId, 'muted'); break;
				case 'lane-lock': if (laneId) this._requestLaneToggle(laneId, 'locked'); break;
				case 'move-earlier': if (id) this._requestMove(id, -step); break;
				case 'move-later': if (id) this._requestMove(id, step); break;
				case 'move-up': if (id) this._moveLane(id, -1); break;
				case 'move-down': if (id) this._moveLane(id, 1); break;
				case 'trim-start-earlier': if (id) this._requestTrim(id, 'start', -step); break;
				case 'trim-start-later': if (id) this._requestTrim(id, 'start', step); break;
				case 'trim-end-earlier': if (id) this._requestTrim(id, 'end', -step); break;
				case 'trim-end-later': if (id) this._requestTrim(id, 'end', step); break;
			}
		}
		_setLoopEdge(edge) {
			var m = this._model;
			var cur = m.loop && typeof m.loop === 'object' ? { start: m.loop.start, end: m.loop.end } : null;
			var t = snapTime(m.playhead, m.snap, m.duration);
			if (edge === 'start') {
				/* Setting the start alone is a pending loop (end ==
				   start): the end edge completes it. A region only
				   exists once both edges differ. */
				if (!cur) { cur = { start: t, end: t }; }
				else { cur.start = t; if (!(cur.end > cur.start)) cur.end = t; }
			} else {
				if (!cur) { this._refuse(this._str('loopFirstRefusal')); return; }
				cur.end = t;
				if (!(cur.end > cur.start)) {
					this._refuse(this._str('loopRangeRefusal', { from: this._fmt(cur.start), to: this._fmt(cur.end || 0) }));
					return;
				}
			}
			this._requestLoop(round6(cur.start), round6(cur.end));
		}
		_moveLane(id, dir) {
			var m = this._model;
			var found = findItem(m.lanes, id);
			if (!found) return;
			var target = m.lanes[found.laneIndex + dir];
			if (!target) { this._refuse(dir < 0 ? this._str('noLaneAboveRefusal', { label: found.lane.label }) : this._str('noLaneBelowRefusal', { label: found.lane.label })); return; }
			this._requestMove(id, 0, target.id);
		}
		_focusItem(id) {
			var el = this._itemEls.get(id);
			if (el) { this._focusId = id; el.tabIndex = 0; el.focus(); }
		}
		_navTo(id, extend) {
			var ok = this._select(id, extend);
			if (!ok) return;
			var el = this._itemEls.get(id);
			if (el && el.isConnected) { this._focusId = id; el.focus(); }
		}
		_handleKey(ev) {
			var t = ev.target;
			var m = this._model;
			if (!m) return;
			var itemEl = t && t.closest ? t.closest('.cm-' + NAME + '__item') : null;
			var step = stepOf(m.snap);
			var key = ev.key;
			/* Global transport keys work from anywhere inside. They are
			   suppressed while the playhead slider holds focus, where
			   the platform slider owns its arrows (and Home/End). */
			var onSlider = t === this._slider;
			if (onSlider) return;
			if (key === '+' || key === '=') { ev.preventDefault(); this._requestZoom(m.zoom * ZOOM_STEP); return; }
			if (key === '-' || key === '_') { ev.preventDefault(); this._requestZoom(m.zoom / ZOOM_STEP); return; }
			if (key === 'Home' && !itemEl) { ev.preventDefault(); this._requestSeek(0); return; }
			if (key === 'End' && !itemEl) { ev.preventDefault(); this._requestSeek(m.duration); return; }
			if (key === ',') { ev.preventDefault(); this._requestSeek(m.playhead - step); return; }
			if (key === '.') { ev.preventDefault(); this._requestSeek(m.playhead + step); return; }
			if ((key === 'm' || key === 'M') && !ev.altKey && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); this._requestMarker(m.playhead); return; }
			if (key === '[') { this._setLoopEdge('start'); return; }
			if (key === ']') { this._setLoopEdge('end'); return; }
			if (key === '0') { this._requestLoop(null, null); return; }

			if (!itemEl) {
				/* Focus sits on a toolbar button (after clicking one).
				   The item keys still belong to the component: fall
				   back to the primary selected item instead of
				   dropping every arrow press on the floor. */
				var primaryId = this._primarySelected();
				if (!primaryId) return;
				itemEl = this.querySelector('.cm-' + NAME + '__item[data-id="' + primaryId + '"]');
				if (!itemEl) return;
			}
			var id = itemEl.getAttribute('data-id');
			var found = findItem(m.lanes, id);
			if (!found) return;
			var lane = found.lane;
			var items = lane.items;
			var idx = found.itemIndex;
			if (ev.altKey && ev.shiftKey && (key === 'ArrowLeft' || key === 'ArrowRight')) {
				ev.preventDefault();
				this._requestTrim(id, 'start', key === 'ArrowLeft' ? -step : step);
				return;
			}
			if (ev.altKey && ev.shiftKey && (key === 'ArrowUp' || key === 'ArrowDown')) {
				ev.preventDefault();
				this._requestTrim(id, 'end', key === 'ArrowUp' ? -step : step);
				return;
			}
			if (ev.altKey && key === 'ArrowLeft') { ev.preventDefault(); this._requestMove(id, -step); return; }
			if (ev.altKey && key === 'ArrowRight') { ev.preventDefault(); this._requestMove(id, step); return; }
			if (ev.altKey && key === 'ArrowUp') { ev.preventDefault(); this._moveLane(id, -1); return; }
			if (ev.altKey && key === 'ArrowDown') { ev.preventDefault(); this._moveLane(id, 1); return; }
			if (key === 'ArrowRight' || key === 'ArrowLeft') {
				ev.preventDefault();
				var nextIdx = clamp(idx + (key === 'ArrowRight' ? 1 : -1), 0, Math.max(0, items.length - 1));
				this._navTo(items[nextIdx].id, ev.shiftKey);
				return;
			}
			if (key === 'ArrowDown' || key === 'ArrowUp') {
				ev.preventDefault();
				var dir = key === 'ArrowDown' ? 1 : -1;
				var targetLane = m.lanes[clamp(found.laneIndex + dir, 0, m.lanes.length - 1)];
				if (!targetLane || targetLane.id === lane.id) return;
				/* Same column if possible, else the nearest item. */
				var tItems = targetLane.items;
				if (tItems.length === 0) { this._refuse(this._str('emptyLaneRefusal', { label: targetLane.label })); return; }
				var tIdx = clamp(idx, 0, tItems.length - 1);
				this._navTo(tItems[tIdx].id, ev.shiftKey);
				return;
			}
			if (key === 'Home') { ev.preventDefault(); this._navTo(items[0].id, ev.shiftKey); return; }
			if (key === 'End') { ev.preventDefault(); this._navTo(items[items.length - 1].id, ev.shiftKey); return; }
			if (key === 'Enter' || key === ' ') {
				ev.preventDefault();
				this._select(id, ev.shiftKey);
			}
		}

		/* ---------- public imperative API ---------- */
		setData(partial) {
			if (!partial || typeof partial !== 'object') return this._model;
			if (!this._raw) this._raw = defaultModel();
			Object.keys(partial).forEach(function (k) { this._raw[k] = partial[k]; }, this);
			this._schedule();
			return this._model;
		}
		getData() { return this._model; }
		selectItem(id, extend) { this._select(id, !!extend); }
		seekTo(t) { this._requestSeek(t); }
		setZoom(z) { this._requestZoom(z); }
		moveSelected(delta) {
			var id = this._primarySelected();
			if (id) this._requestMove(id, delta);
		}

		}
	}

	if (Ctor) ['lanes', 'duration', 'zoom', 'snap', 'playhead', 'markers', 'loop', 'selected', 'strings'].forEach(function (prop) {
			Object.defineProperty(Ctor.prototype, prop, {
				configurable: true, enumerable: true,
				get: function () {
					if (prop === 'strings') return this._strings;
					return this._model ? this._model[prop] : undefined;
				},
				set: function (v) {
					if (prop === 'strings') {
						this._strings = v && typeof v === 'object' ? v : {};
						if (this._built) { this._applyStrings(); this._schedule(); }
						return;
					}
					if (!this._raw) this._raw = defaultModel();
					if (!this._explicit) this._explicit = {};
					this._explicit[prop] = v;
					this._raw[prop] = v;
					this._schedule();
				}
			});
		});

	/* ---------- api + registration ---------- */
	function register() {
		var g = global;
		g.cliMono = g.cliMono || {};
		g.cliMono.studio = g.cliMono.studio || {};
		var api = {
			NAME: NAME,
			TAG: TAG,
			BOUND: BOUND,
			pure: pure,
			strings: STRINGS_DEFAULTS,
			define: function () {
				if (!g.HTMLElement || !g.customElements || !Ctor) return null;
				var existing = g.customElements.get(TAG);
				if (existing) return existing;
				try { g.customElements.define(TAG, Ctor); }
				catch (e) { return g.customElements.get(TAG) || null; }
				return Ctor;
			},
			init: function (root) {
				this.define();
				var scope = root && root.querySelectorAll ? root : g.document;
				if (!scope || !scope.querySelectorAll) return 0;
				var n = 0;
				scope.querySelectorAll(TAG).forEach(function (el) {
					if (el.getAttribute(BOUND) !== '1') {
						el.setAttribute(BOUND, '1');
						if (el._renderNow) el._renderNow();
						n++;
					}
				});
				return n;
			},
			create: function (props) {
				this.define();
				var el = g.document.createElement(TAG);
				if (props) Object.keys(props).forEach(function (k) { el[k] = props[k]; });
				return el;
			}
		};
		g.cliMono.studio.timelineLanes = api;
		return api;
	}
	register();
})(typeof window !== 'undefined' ? window : globalThis);
