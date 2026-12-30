/* ============================================================
   storyboard-grid — an ordered grid of panels, grouped into
   scenes, for a host app that owns the data.

   The element renders what the host sets and asks for every
   change with a cancelable event; it never owns the board and
   never performs a network request of its own (the only loads
   are the host's thumbnail urls, in <img loading="lazy">).

     <cm-storyboard-grid></cm-storyboard-grid>
       .scenes    [{ id, label, panels: [{ id, thumb?, caption,
                    length_s, status, reason?, badges? }] }]
       .selected  [panelId, ...]
       .readonly  boolean        (contact-sheet use)
       .state     'idle' | 'empty' | 'loading' | 'error'

     cm:storyboard-grid-select   { ids }              cancelable
     cm:storyboard-grid-open     { id }               cancelable
     cm:storyboard-grid-reorder  { id, scene, index } cancelable
     cm:storyboard-grid-add      { scene, after }     cancelable
     cm:storyboard-grid-remove   { ids }              cancelable

   A prevented event leaves everything as it was: the element
   only repaints itself from properties the host sets, and a
   refusal (a locked panel, a move past either end) announces
   itself in the polite live region instead of throwing.

   The pure helpers below (formatLength, flattenScenes,
   findPanel, planMove, planAdd, planRemove, nextFocusIndex,
   columnsForWidth) have no DOM in them and are exported for
   tests; `planMove` is the one the brief pins: within a scene,
   across a scene boundary, at both ends, locked refusal.

   Progressive enhancement only: with no script the element is
   an empty, labelled board shell, and the host's server-side
   copy is the page's content. Guarded per element with
   `data-cm-storyboard-grid-bound`; `init()` is idempotent and
   `destroy()` lets go of every listener it bound.
   ============================================================ */


	var STATUSES = ['planned', 'keyframed', 'drafted', 'picked', 'final', 'failed', 'locked'];
	var TONE_BY_STATUS = {
		picked: 'cm-tone--ok',
		keyframed: 'cm-tone--info',
		drafted: 'cm-tone--warn',
		final: 'cm-tone--ok',
		failed: 'cm-tone--err',
	};
	var GLYPH_BY_STATUS = {
		planned: '○',
		keyframed: '▲',
		drafted: '■',
		picked: '●',
		final: '✓',
		failed: '✕',
		locked: '▦',
		unknown: '?',
	};
	var STRINGS_DEFAULTS = {
		empty: 'No panels yet.',
		loading: 'Loading board…',
		error: 'The board could not be loaded.',
		toolbarLabel: 'Storyboard actions',
		addPanel: 'Add panel',
		removeSelected: 'Remove selected',
		openPanel: 'Open',
		moveEarlier: 'Move earlier',
		moveLater: 'Move later',
		panelName: 'Panel {number}: {caption}, {length}, {status}',
		panelLockedSuffix: 'locked',
		untitledPanel: 'Untitled panel',
		sceneLabel: 'Scene {number}',
		panelCountOne: '{count} panel',
		panelCountMany: '{count} panels',
		movedTo: 'Panel {from} moved to position {position} in Scene {scene}.',
		lockedCannotMove: 'Panel {number} is locked and cannot be moved.',
		lockedCannotRemove: 'Locked panels cannot be removed: {ids}.',
		nothingSelected: 'Nothing is selected.',
		panelNotOnBoard: 'Panel {id} is not on the board.',
		alreadyFirst: 'Panel {number} is already first.',
		alreadyLast: 'Panel {number} is already last.',
		noSceneToAdd: 'There is no scene to add a panel to.',
	};

	function isKnownStatus(status) {
		return STATUSES.indexOf(status) !== -1;
	}

	function interp(template, values) {
		var out = String(template);
		Object.keys(values || {}).forEach(function (key) {
			out = out.split('{' + key + '}').join(String(values[key]));
		});
		return out;
	}

	/* §7.11 resolution: host override, else the English default.
	   A key the host named but no default carries is a typo in
	   the host's strings, and it falls back loudly instead of
	   rendering a blank control name. */
	function warnMissingString(key) {
		try { console.warn('[cm-storyboard-grid] strings key "' + key + '" has no default; using the English fallback'); } catch (e) { /* wedged console */ }
	}

	function resolveString(hostOverrides, key, values) {
		var template = hostOverrides && typeof hostOverrides[key] === 'string' ? hostOverrides[key] : STRINGS_DEFAULTS[key];
		if (typeof template !== 'string') {
			warnMissingString(key);
			template = '';
		}
		return interp(template, values);
	}

	function warnBadPanel(panel, what) {
		try {
			console.warn('[cm-storyboard-grid] ' + what + ' (panel ' + String(panel && panel.id) + ')');
		} catch (e) { /* a host with a wedged console still gets a board */ }
	}

	/* A panel with an unknown status renders as "unknown"; it is
	   never dropped and never throws. The warning names the
	   component, so a host can find which board misread its data. */
	function safeStatus(panel) {
		var status = panel && panel.status;
		if (isKnownStatus(status)) return status;
		warnBadPanel(panel, 'unknown status "' + String(status) + '" rendered as "unknown"');
		return 'unknown';
	}

	function formatLength(seconds) {
		var total = Math.max(0, Math.round(Number(seconds) || 0));
		if (total < 60) return String(total) + 's';
		var minutes = Math.floor(total / 60);
		var rest = total % 60;
		if (minutes < 60) return rest ? minutes + 'm ' + rest + 's' : minutes + 'm';
		var hours = Math.floor(minutes / 60);
		var mins = minutes % 60;
		if (!mins && !rest) return hours + 'h';
		if (!rest) return hours + 'h ' + mins + 'm';
		return hours + 'h ' + mins + 'm ' + rest + 's';
	}

	function panelId(panel) {
		return panel ? String(panel.id) : '';
	}

	function flattenScenes(scenes) {
		var flat = [];
		(scenes || []).forEach(function (scene) {
			(scene && scene.panels ? scene.panels : []).forEach(function (panel, index) {
				flat.push({ scene: scene, panel: panel, index: index, id: panelId(panel) });
			});
		});
		return flat;
	}

	function findPanel(scenes, id) {
		var want = String(id);
		var flat = flattenScenes(scenes);
		for (var i = 0; i < flat.length; i++) {
			if (flat[i].id === want) return flat[i];
		}
		return null;
	}

	function sceneIds(scenes) {
		return (scenes || []).map(function (scene) { return String(scene && scene.id); });
	}

	/* The move the board will honour, as data. `dir` is -1
	   (earlier) or +1 (later) in the flattened order, which is
	   what makes a scene boundary a non-event: the panel before
	   the first panel of scene 2 is the last panel of scene 1.
	   Returns { ok, id, scene, index, fromScene, fromIndex,
	   position, reason } — `position` is the 1-based place in
	   the flattened board, for the announcement. A locked panel
	   and a move past either end refuse with a reason; the host
	   is told in the live region, never with an exception. */
	function planMove(scenes, id, dir) {
		var flat = flattenScenes(scenes);
		var at = -1;
		for (var i = 0; i < flat.length; i++) {
			if (flat[i].id === String(id)) { at = i; break; }
		}
		if (at === -1) return { ok: false, reasonKey: 'panelNotOnBoard', reasonValues: { id: String(id) } };
		var entry = flat[at];
		var status = safeStatus(entry.panel);
		if (status === 'locked') {
			return { ok: false, reasonKey: 'lockedCannotMove', reasonValues: { number: String(at + 1) } };
		}
		var step = Number(dir) < 0 ? -1 : 1;
		var target = at + step;
		if (target < 0) return { ok: false, reasonKey: 'alreadyFirst', reasonValues: { number: String(at + 1) } };
		if (target >= flat.length) return { ok: false, reasonKey: 'alreadyLast', reasonValues: { number: String(at + 1) } };
		var dest = flat[target];
		/* One step in flattened order: the panel lands just past
		   its neighbour — after it moving later, before it
		   moving earlier — which is the neighbour's index +1
		   or its index. Within one scene a plain remove-then-
		   insert host applies the same numbers and gets one
		   step; across a boundary the origin scene shrinks but
		   the destination does not, so the numbers still mean
		   one step, and `position` below stays true. */
		var index = step > 0 ? dest.index + 1 : dest.index;
		if (dest.scene === entry.scene && step > 0) {
			/* the host removes first, so the neighbour sits one
			   earlier by insert time; +1 here would jump two */
			index = dest.index;
		}
		return {
			ok: true,
			id: entry.id,
			scene: String(dest.scene && dest.scene.id),
			index: index,
			fromScene: String(entry.scene && entry.scene.id),
			fromIndex: entry.index,
			position: target + 1,
		};
	}

	function planAdd(scenes, afterId) {
		if (afterId === null || afterId === undefined || afterId === '') {
			var first = (scenes || [])[0];
			return { ok: !!first, scene: first ? String(first.id) : null, after: null };
		}
		var found = findPanel(scenes, afterId);
		if (!found) return { ok: false, scene: null, after: String(afterId) };
		return { ok: true, scene: String(found.scene && found.scene.id), after: found.id };
	}

	/* Removal refuses as a whole if any selected panel is locked:
	   half-applying a delete the host then has to reconcile is
	   worse than refusing and saying which panel held it. */
	function planRemove(scenes, ids) {
		var list = (ids || []).map(function (id) { return String(id); });
		if (!list.length) return { ok: false, ids: [], reasonKey: 'nothingSelected', reasonValues: {} };
		var locked = [];
		list.forEach(function (id) {
			var found = findPanel(scenes, id);
			if (found && safeStatus(found.panel) === 'locked') locked.push(found.id);
		});
		if (locked.length) {
			return { ok: false, ids: list.slice(), locked: locked, reasonKey: 'lockedCannotRemove', reasonValues: { ids: locked.join(', ') } };
		}
		return { ok: true, ids: list.slice() };
	}

	/* Roving focus: arrows walk the flattened board, Home/End the
	   ends of it. Columns are measured from the live grid at
	   runtime; this helper only does the arithmetic, and clamps
	   at both ends instead of wrapping. */
	function nextFocusIndex(current, key, columns, total) {
		var cols = Math.max(1, Math.round(Number(columns) || 1));
		var count = Math.max(0, Math.round(Number(total) || 0));
		var at = Math.round(Number(current) || 0);
		if (!count) return -1;
		if (key === 'Home') return 0;
		if (key === 'End') return count - 1;
		var delta = 0;
		if (key === 'ArrowRight') delta = 1;
		else if (key === 'ArrowLeft') delta = -1;
		else if (key === 'ArrowDown') delta = cols;
		else if (key === 'ArrowUp') delta = -cols;
		else return at;
		return Math.min(count - 1, Math.max(0, at + delta));
	}

	/* The CSS lattice's column count for a container width, so
	   the keyboard step matches what is on screen. Mirrors the
	   sheet exactly: floor((width + gap) / (min + gap)), at least
	   one. Two columns at phone widths is the floor's own doing,
	   not a second rule, so there is no breakpoint to keep in
	   step here. */
	function columnsForWidth(width, gap, min) {
		var w = Number(width) || 0;
		var g = Number(gap) || 0;
		var m = Number(min) || 0;
		return Math.max(1, Math.floor((w + g) / (m + g)));
	}

	function parseStrings(raw) {
		if (!raw) return null;
		try {
			var parsed = JSON.parse(raw);
			return parsed && typeof parsed === 'object' ? parsed : null;
		} catch (e) {
			try { console.warn('[cm-storyboard-grid] data-strings is not valid JSON; using the English defaults'); } catch (ignored) { /* wedged console */ }
			return null;
		}
	}

	function el(tag, cls, text) {
		var node = document.createElement(tag);
		if (cls) node.className = cls;
		if (text !== undefined && text !== null) node.textContent = String(text);
		return node;
	}

	function fire(host, name, detail) {
		return host.dispatchEvent(new CustomEvent(name, {
			bubbles: true,
			composed: true,
			cancelable: true,
			detail: detail,
		}));
	}

	function StoryboardGrid() {
		this._bound = false;
		this._scenes = [];
		this._selected = [];
		this._readonly = false;
		this._state = 'idle';
		this._root = null;
		this._live = null;
		this._focusKey = null;
		this._onKeyDown = null;
		this._onClick = null;
		this._strings = null;
		this._testidBase = null;
	}

	StoryboardGrid.prototype = {
		init: function (host) {
			if (!host || host.getAttribute('data-cm-storyboard-grid-bound') === 'true') return this;
			host.setAttribute('data-cm-storyboard-grid-bound', 'true');
			this._bound = true;
			this._strings = parseStrings(host.getAttribute('data-strings'));
			var base = host.getAttribute('data-testid');
			/* §7.1: the host names the root; the component never
			   rewrites it. A component composed inside another
			   is handed the full <parent>.<slot>.<id> root, so
			   its parts still derive from the same base. */
			this._testidBase = base || 'storyboard-grid';
			this._build(host);
			this._paint(host);
			return this;
		},

		/* §7.1: every part id derives from the overridable root. */
		_rootTestid: function (host) {
			var current = host.getAttribute('data-testid');
			return current || this._testidBase || 'storyboard-grid';
		},

		_part: function (host, part) {
			return this._rootTestid(host) + '.' + part;
		},

		/* §7.11: host strings win, English defaults behind them. */
		t: function (key, values) {
			return resolveString(this._strings, key, values);
		},

		setStrings: function (host, values) {
			this._strings = values && typeof values === 'object' ? values : null;
			this._paint(host);
			return this;
		},

		getStrings: function () { return this._strings || {}; },

		destroy: function (host) {
			if (!host) return;
			if (host._cmStoryboardGrid === this) host._cmStoryboardGrid = null;
			if (this._onKeyDown) host.removeEventListener('keydown', this._onKeyDown);
			if (this._onClick) host.removeEventListener('click', this._onClick);
			this._onKeyDown = null;
			this._onClick = null;
			this._root = null;
			this._live = null;
			this._bound = false;
			host.removeAttribute('data-cm-storyboard-grid-bound');
		},

		_build: function (host) {
			var self = this;
			this._onKeyDown = function (event) { self._handleKey(host, event); };
			this._onClick = function (event) { self._handleClick(host, event); };
			host.addEventListener('keydown', this._onKeyDown);
			host.addEventListener('click', this._onClick);
		},

		/* ---- data in, paint out ---- */

		setScenes: function (host, scenes) {
			this._scenes = Array.isArray(scenes) ? scenes : [];
			this._paint(host);
			return this;
		},

		setSelected: function (host, ids) {
			this._selected = (Array.isArray(ids) ? ids : []).map(function (id) { return String(id); });
			this._paint(host);
			return this;
		},

		setReadonly: function (host, value) {
			this._readonly = !!value;
			this._paint(host);
			return this;
		},

		setState: function (host, value) {
			this._state = ['idle', 'empty', 'loading', 'error'].indexOf(value) !== -1 ? value : 'idle';
			this._paint(host);
			return this;
		},

		getScenes: function () { return this._scenes; },
		getSelected: function () { return this._selected.slice(); },
		getReadonly: function () { return this._readonly; },
		getState: function () { return this._state; },

		/* ---- requests out ---- */

		requestSelect: function (host, ids) {
			var list = (Array.isArray(ids) ? ids : []).map(function (id) { return String(id); });
			var allowed = fire(host, 'cm:storyboard-grid-select', { ids: list });
			if (allowed) this._selected = list.slice();
			this._paint(host);
			return allowed;
		},

		requestOpen: function (host, id) {
			return fire(host, 'cm:storyboard-grid-open', { id: String(id) });
		},

		requestMove: function (host, id, dir) {
			var plan = planMove(this._scenes, id, dir);
			if (!plan.ok) {
				/* no repaint follows a refusal, so the freshly
				   painted live region survives; clearing first
				   (in _announce) is what makes the repeat
				   announcement readable, not a rebuild */
				this._announce(host, this.t(plan.reasonKey, plan.reasonValues));
				return false;
			}
			var flat = flattenScenes(this._scenes);
			var fromNumber = 1;
			for (var fi = 0; fi < flat.length; fi++) { if (flat[fi].id === plan.id) { fromNumber = fi + 1; break; } }
			var allowed = fire(host, 'cm:storyboard-grid-reorder', { id: plan.id, scene: plan.scene, index: plan.index });
			if (allowed) {
				var sceneNo = sceneIds(this._scenes).indexOf(plan.scene) + 1;
				this._focusKey = plan.id;
				this._paint(host);
				/* announce AFTER the repaint: _paint rebuilds the
				   live region, so a text set before it landed on
				   a node that no longer exists and the move
				   confirmed itself into the void */
				this._announce(host, this.t('movedTo', { from: String(fromNumber), position: String(plan.position), scene: String(sceneNo) }));
				this._focusPanel(host, plan.id);
			}
			return allowed;
		},

		requestAdd: function (host, afterId) {
			var plan = planAdd(this._scenes, afterId === undefined ? this._anchorId() : afterId);
			if (!plan.ok) {
				this._announce(host, this.t('noSceneToAdd', {}));
				return false;
			}
			return fire(host, 'cm:storyboard-grid-add', { scene: plan.scene, after: plan.after });
		},

		requestRemove: function (host, ids) {
			var list = (ids === undefined ? this._selected : ids).slice();
			var plan = planRemove(this._scenes, list);
			if (!plan.ok) {
				/* no repaint follows a refusal, so the freshly
				   painted live region survives; clearing first
				   (in _announce) is what makes the repeat
				   announcement readable, not a rebuild */
				this._announce(host, this.t(plan.reasonKey, plan.reasonValues));
				return false;
			}
			return fire(host, 'cm:storyboard-grid-remove', { ids: plan.ids });
		},

		_anchorId: function () {
			var flat = flattenScenes(this._scenes);
			for (var i = 0; i < flat.length; i++) {
				if (this._selected.indexOf(flat[i].id) !== -1) return flat[i].id;
			}
			return null;
		},

		_announce: function (host, text) {
			if (!this._live) return;
			/* keep the text on the instance: _paint rebuilds the
			   DOM after almost every action, and the pending
			   announcement must ride through that rebuild or it
			   is lost before a screen reader ever hears it */
			this._pendingLive = text;
			this._live.textContent = '';
			/* re-set on the next tick so an identical refusal still
			   re-announces; a live region that does not change is
			   a live region that stays silent */
			var live = this._live;
			setTimeout(function () { live.textContent = text; }, 30);
		},

		_focusPanel: function (host, id) {
			var node = host.querySelector('[data-id="' + String(id).replace(/"/g, '') + '"]');
			if (node && typeof node.focus === 'function') node.focus();
		},

		/* ---- painting ---- */

		_paint: function (host) {
			if (!this._bound) return;
			host.setAttribute('data-state', this._state);
			if (this._readonly) host.setAttribute('data-readonly', 'true');
			else host.removeAttribute('data-readonly');
			host.classList.add('cm-storyboard-grid');
			host.innerHTML = '';
			this._live = el('p', '', this._pendingLive || '');
			this._live.setAttribute('aria-live', 'polite');
			this._live.setAttribute('role', 'status');
			this._live.setAttribute('data-testid', this._part(host, 'live'));
			this._live.style.position = 'absolute';
			this._live.style.width = '1px';
			this._live.style.height = '1px';
			this._live.style.overflow = 'hidden';
			this._live.style.clip = 'rect(0 0 0 0)';
			this._live.style.whiteSpace = 'nowrap';
			host.appendChild(this._live);

			if (this._state === 'loading') {
				host.appendChild(el('p', 'cm-storyboard-grid__message', this.t('loading', {})));
				return;
			}
			if (this._state === 'error') {
				host.appendChild(el('p', 'cm-storyboard-grid__message', this.t('error', {})));
				return;
			}
			var flat = flattenScenes(this._scenes);
			if (!flat.length) {
				host.setAttribute('data-state', 'empty');
				host.appendChild(el('p', 'cm-storyboard-grid__message', this.t('empty', {})));
				return;
			}
			host.setAttribute('data-state', this._state === 'empty' ? 'idle' : this._state);
			if (!this._readonly) host.appendChild(this._toolbar(host));
			var number = 0;
			this._scenes.forEach(function (scene, sceneIndex) {
				var panels = scene && Array.isArray(scene.panels) ? scene.panels : [];
				var section = el('section', 'cm-storyboard-grid__scene');
				var sceneId = String(scene && scene.id);
				section.setAttribute('data-id', sceneId);
				var head = el('div', 'cm-storyboard-grid__scene-head');
				var title = el('h3', 'cm-storyboard-grid__scene-title', String(scene && scene.label ? scene.label : this.t('sceneLabel', { number: String(sceneIndex + 1) })));
				title.id = 'cm-sbg-title-' + sceneIndex;
				head.appendChild(title);
				var total = 0;
				panels.forEach(function (panel) { total += Math.max(0, Number(panel && panel.length_s) || 0); });
				section.setAttribute('data-testid', this._part(host, 'scene'));
				head.appendChild(el('p', 'cm-storyboard-grid__scene-meta',
					this.t(panels.length === 1 ? 'panelCountOne' : 'panelCountMany', { count: String(panels.length) }) + ' · ' + formatLength(total)));
				section.appendChild(head);
				var grid = el('ul', 'cm-storyboard-grid__grid');
				grid.setAttribute('role', 'grid');
				grid.setAttribute('aria-labelledby', title.id);
				/* one insertion per scene: the grid is built in a fragment, so 480
				 * panels cost 12 child-list writes instead of 480 */
				var frag = document.createDocumentFragment();
				panels.forEach(function (panel, panelIndex) {
					frag.appendChild(this._panel(host, panel, scene, panelIndex, ++number));
				}, this);
				grid.appendChild(frag);
				section.appendChild(grid);
				host.appendChild(section);
			}, this);
		},

		_toolbar: function (host) {
			var bar = el('div', 'cm-storyboard-grid__toolbar');
			bar.setAttribute('role', 'toolbar');
			bar.setAttribute('aria-label', this.t('toolbarLabel', {}));
			bar.setAttribute('data-testid', this._part(host, 'toolbar'));
			var self = this;
			function button(label, action, disabled, tone) {
				var btn = el('button', 'cm-btn cm-btn--sm' + (tone ? ' ' + tone : ''), label);
				btn.type = 'button';
				btn.setAttribute('data-action', action);
				btn.setAttribute('data-testid', self._part(host, action === 'add' ? 'toolbar.add' : 'toolbar.remove'));
				if (disabled) btn.disabled = true;
				btn.addEventListener('click', function () { self._act(host, action); });
				return btn;
			}
			bar.appendChild(button(this.t('addPanel', {}), 'add', false));
			bar.appendChild(button(this.t('removeSelected', {}), 'remove', !this._selected.length, 'cm-btn--danger'));
			return bar;
		},

		_panel: function (host, panel, scene, index, number) {
			var status = safeStatus(panel);
			var id = panelId(panel);
			var isSelected = this._selected.indexOf(id) !== -1;
			var locked = status === 'locked';
			var li = el('li', '');
			li.setAttribute('role', 'presentation');
			var article = el('article', 'cm-storyboard-grid__panel' + (TONE_BY_STATUS[status] ? ' ' + TONE_BY_STATUS[status] : ''));
			article.setAttribute('role', 'gridcell');
			article.setAttribute('tabindex', this._tabFor(id) ? '0' : '-1');
			article.setAttribute('data-id', id);
			article.setAttribute('data-status', status);
			article.setAttribute('aria-selected', isSelected ? 'true' : 'false');
			if (locked) article.setAttribute('aria-disabled', 'true');
			var caption = panel && panel.caption ? String(panel.caption) : '';
			var length = formatLength(panel && panel.length_s);
			article.setAttribute('data-testid', this._part(host, 'panel'));
			var spokenCaption = caption || this.t('untitledPanel', {});
			var spoken = this.t('panelName', { number: String(number), caption: spokenCaption, length: length, status: status });
			if (locked) spoken += ', ' + this.t('panelLockedSuffix', {}) + '.';
			article.setAttribute('aria-label', spoken);

			/* thumbnail, or the placeholder that carries the word */
			var thumb = el('div', 'cm-storyboard-grid__thumb');
			var url = panel && typeof panel.thumb === 'string' && panel.thumb ? panel.thumb : '';
			if (url) {
				var img = document.createElement('img');
				img.src = url;
				img.alt = '';
				img.loading = 'lazy';
				img.decoding = 'async';
				img.setAttribute('data-cm-thumb', 'true');
				img.addEventListener('error', function () {
					var ph = el('div', 'cm-storyboard-grid__placeholder');
					ph.setAttribute('data-status-word', status);
					ph.setAttribute('data-cm-thumb-placeholder', 'true');
					thumb.replaceChildren(ph);
				});
				thumb.appendChild(img);
			} else {
				var ph = el('div', 'cm-storyboard-grid__placeholder');
				ph.setAttribute('data-status-word', status);
				ph.setAttribute('data-cm-thumb-placeholder', 'true');
				thumb.appendChild(ph);
			}
			article.appendChild(thumb);

			article.appendChild(el('p', 'cm-storyboard-grid__caption', caption || this.t('untitledPanel', {})));
			var meta = el('p', 'cm-storyboard-grid__meta');
			meta.appendChild(el('span', 'cm-storyboard-grid__number', '#' + number));
			meta.appendChild(el('span', 'cm-storyboard-grid__length', length));
			var statusNode = el('span', 'cm-storyboard-grid__status');
			statusNode.setAttribute('data-status', status);
			statusNode.textContent = status;
			meta.appendChild(statusNode);
			article.appendChild(meta);

			if (status === 'failed' && panel && panel.reason) {
				article.appendChild(el('p', 'cm-storyboard-grid__reason', String(panel.reason)));
			}
			if (panel && Array.isArray(panel.badges) && panel.badges.length) {
				var list = el('ul', 'cm-storyboard-grid__badges');
				panel.badges.forEach(function (badge) {
					list.appendChild(el('li', 'cm-storyboard-grid__badge', String(badge)));
				});
				article.appendChild(list);
			}

			/* §7.3 + the brief: readonly keeps select and open;
			   only the move controls (and the toolbar) vanish */
			{
				var controls = el('div', 'cm-storyboard-grid__controls');
				var self = this;
				function control(label, action, cls) {
					var btn = el('button', 'cm-btn cm-btn--sm' + (cls ? ' ' + cls : ''), label);
					btn.type = 'button';
					btn.setAttribute('data-action', action);
					btn.setAttribute('data-testid', self._part(host, 'panel.' + action));
					btn.setAttribute('data-panel', id);
					if (locked && action !== 'open') btn.setAttribute('aria-disabled', 'true');
					btn.addEventListener('click', function (event) {
						event.stopPropagation();
						self._act(host, action, id);
					});
					return btn;
				}
				controls.appendChild(control(this.t('openPanel', {}), 'open'));
				if (!this._readonly) {
					controls.appendChild(control(this.t('moveEarlier', {}), 'earlier'));
					controls.appendChild(control(this.t('moveLater', {}), 'later'));
				}
				article.appendChild(controls);
			}
			li.appendChild(article);
			return li;
		},

		_tabFor: function (id) {
			if (this._focusKey) return this._focusKey === id;
			var flat = flattenScenes(this._scenes);
			if (!flat.length) return false;
			for (var i = 0; i < flat.length; i++) {
				if (this._selected.indexOf(flat[i].id) !== -1) return flat[i].id === id;
			}
			return flat[0].id === id;
		},

		_act: function (host, action, id) {
			if (action === 'open') { this.requestOpen(host, id); return; }
			if (action === 'earlier') { this.requestMove(host, id, -1); return; }
			if (action === 'later') { this.requestMove(host, id, 1); return; }
			if (action === 'add') { this.requestAdd(host); return; }
			if (action === 'remove') { this.requestRemove(host); return; }
		},

		/* ---- interaction ---- */

		_handleClick: function (host, event) {
			var button = event.target && event.target.closest ? event.target.closest('button[data-action]') : null;
			if (button) return; /* the button's own listener already acted */
			var cell = event.target && event.target.closest ? event.target.closest('.cm-storyboard-grid__panel') : null;
			if (!cell) return;
			var id = cell.getAttribute('data-id');
			this._focusKey = id;
			this._paint(host);
			this._focusPanel(host, id);
			if (event.ctrlKey || event.metaKey) {
				var next = this._selected.slice();
				var at = next.indexOf(id);
				if (at === -1) next.push(id); else next.splice(at, 1);
				this.requestSelect(host, next);
			} else if (event.shiftKey && this._anchorId()) {
				var flat = flattenScenes(this._scenes);
				var a = -1; var b = -1;
				for (var i = 0; i < flat.length; i++) {
					if (flat[i].id === this._anchorId()) a = i;
					if (flat[i].id === id) b = i;
				}
				if (a !== -1 && b !== -1) {
					var range = flat.slice(Math.min(a, b), Math.max(a, b) + 1).map(function (f) { return f.id; });
					this.requestSelect(host, range);
				}
			} else {
				this.requestSelect(host, [id]);
			}
			this._focusPanel(host, id);
		},

		_handleKey: function (host, event) {
			var cell = event.target && event.target.closest ? event.target.closest('.cm-storyboard-grid__panel') : null;
			if (!cell) return;
			var id = cell.getAttribute('data-id');
			var key = event.key;

			if (key === 'Enter') {
				event.preventDefault();
				this.requestOpen(host, id);
				return;
			}
			if (key === 'Delete' || key === 'Backspace') {
				if (this._readonly) return;
				event.preventDefault();
				var ids = this._selected.length ? this._selected : [id];
				this.requestRemove(host, ids);
				return;
			}
			if (key === '+') {
				if (this._readonly) return;
				event.preventDefault();
				this.requestAdd(host, id);
				return;
			}
			if (event.altKey && (key === 'ArrowLeft' || key === 'ArrowRight')) {
				if (this._readonly) return;
				event.preventDefault();
				this.requestMove(host, id, key === 'ArrowLeft' ? -1 : 1);
				return;
			}
			if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].indexOf(key) === -1) return;

			event.preventDefault();
			var flat = flattenScenes(this._scenes);
			var at = -1;
			for (var i = 0; i < flat.length; i++) if (flat[i].id === id) { at = i; break; }
			if (at === -1) return;
			var cols = this._columns(host);
			var target = nextFocusIndex(at, key, cols, flat.length);
			var targetId = flat[target].id;
			if (event.ctrlKey || event.metaKey) {
				this._focusKey = targetId;
				this._paint(host);
				this._focusPanel(host, targetId);
				return;
			}
			if (event.shiftKey) {
				this._focusKey = targetId;
				var anchor = this._anchorId() || id;
				var a2 = -1; var b2 = -1;
				for (var j = 0; j < flat.length; j++) {
					if (flat[j].id === anchor) a2 = j;
					if (flat[j].id === targetId) b2 = j;
				}
				var range = (a2 !== -1 && b2 !== -1)
					? flat.slice(Math.min(a2, b2), Math.max(a2, b2) + 1).map(function (f) { return f.id; })
					: [targetId];
				this.requestSelect(host, range);
				this._focusPanel(host, targetId);
				return;
			}
			this._focusKey = targetId;
			this.requestSelect(host, [targetId]);
			this._focusPanel(host, targetId);
		},

		_columns: function (host) {
			var grid = host.querySelector('.cm-storyboard-grid__grid');
			if (!grid) return 1;
			var style = null;
			try { style = getComputedStyle(grid); } catch (e) { return 1; }
			var tracks = (style.gridTemplateColumns || '').split(' ').filter(Boolean);
			if (tracks.length > 1) return tracks.length;
			var width = grid.getBoundingClientRect().width || 0;
			var gap = parseFloat(style.columnGap) || 0;
			/* §4: a JS threshold is a token read with getComputedStyle.
			   The sheet derives its floor from --tap, so the probe
			   reads the same token's computed size and multiplies
			   it the same way the sheet does. */
			var min = 0;
			try {
				var tap = parseFloat(getComputedStyle(host).getPropertyValue('--tap'));
				if (tap > 0) min = tap * 3;
			} catch (e) { /* the track count above already answered */ }
			return columnsForWidth(width, gap, min);
		},
	};

	function create() { return new StoryboardGrid(); }

	function ensure(host) {
		if (!host || typeof host.setAttribute !== 'function') return null;
		if (host._cmStoryboardGrid) return host._cmStoryboardGrid;
		var grid = create();
		grid.init(host);
		host._cmStoryboardGrid = grid;
		return grid;
	}

	function register() {
		if (typeof customElements === 'undefined') return;
		if (customElements.get('cm-storyboard-grid')) return;
		customElements.define('cm-storyboard-grid', class extends HTMLElement {
			constructor() {
				super();
				this._grid = null;
			}
			connectedCallback() {
				if (!this._grid) this._grid = ensure(this);
				this._grid._paint(this);
			}
			disconnectedCallback() {
				if (this._grid) this._grid.destroy(this);
				this._grid = null;
			}
			get scenes() { return this._grid ? this._grid.getScenes() : []; }
			set scenes(value) {
				if (!this._grid) this._grid = ensure(this);
				if (this._grid) this._grid.setScenes(this, value);
			}
			get selected() { return this._grid ? this._grid.getSelected() : []; }
			set selected(value) {
				if (!this._grid) this._grid = ensure(this);
				if (this._grid) this._grid.setSelected(this, value);
			}
			get readonly() { return this._grid ? this._grid.getReadonly() : false; }
			set readonly(value) {
				if (!this._grid) this._grid = ensure(this);
				if (this._grid) this._grid.setReadonly(this, !!value);
			}
			get strings() { return this._grid ? this._grid.getStrings() : {}; }
			set strings(value) {
				if (!this._grid) this._grid = ensure(this);
				if (this._grid) this._grid.setStrings(this, value);
			}
			get state() { return this._grid ? this._grid.getState() : 'idle'; }
			set state(value) {
				if (!this._grid) this._grid = ensure(this);
				if (this._grid) this._grid.setState(this, value);
			}
			select(ids) { if (!this._grid) this._grid = ensure(this); if (this._grid) return this._grid.requestSelect(this, ids); return false; }
			open(id) { if (!this._grid) this._grid = ensure(this); if (this._grid) return this._grid.requestOpen(this, id); return false; }
			move(id, dir) { if (!this._grid) this._grid = ensure(this); if (this._grid) return this._grid.requestMove(this, id, dir); return false; }
			add(after) { if (!this._grid) this._grid = ensure(this); if (this._grid) return this._grid.requestAdd(this, after); return false; }
			remove(ids) { if (!this._grid) this._grid = ensure(this); if (this._grid) return this._grid.requestRemove(this, ids); return false; }
		});
	}

	function init(root) {
		var scope = root && typeof root.querySelectorAll === 'function' ? root : (typeof document !== 'undefined' ? document : null);
		if (!scope) return 0;
		var found = scope.querySelectorAll('cm-storyboard-grid');
		var count = 0;
		found.forEach(function (host) {
			var grid = ensure(host);
			if (grid) { grid._paint(host); count++; }
		});
		return count;
	}

	var api = {
		create: create,
		ensure: ensure,
		register: register,
		init: init,
		formatLength: formatLength,
		flattenScenes: flattenScenes,
		findPanel: findPanel,
		planMove: planMove,
		planAdd: planAdd,
		planRemove: planRemove,
		nextFocusIndex: nextFocusIndex,
		columnsForWidth: columnsForWidth,
		STATUSES: STATUSES,
		STRINGS: STRINGS_DEFAULTS,
		version: '1.0.0',
	};

if (typeof window !== 'undefined') {
	window.cliMono = window.cliMono || {};
	window.cliMono.studio = window.cliMono.studio || {};
	window.cliMono.studio.storyboardGrid = api;
	if (typeof document !== 'undefined' && document.addEventListener) {
		document.addEventListener('DOMContentLoaded', function () {
			register();
			api.init(document);
		});
	}
	register();
}

export {
	StoryboardGrid,
	create,
	ensure,
	register,
	init,
	formatLength,
	flattenScenes,
	findPanel,
	planMove,
	planAdd,
	planRemove,
	nextFocusIndex,
	columnsForWidth,
	STATUSES,
	STRINGS_DEFAULTS,
};
export default api;
