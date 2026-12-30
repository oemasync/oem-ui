/* prompt-composer — studio kit runtime.
   Light-DOM <cm-prompt-composer> behaviour: auto-growing field,
   optional negative field, tag listbox, history recall, counter,
   submit/cancel, form association. No network, never throws. */
(function () {
	'use strict';
	var NAME = 'prompt-composer';
	var EVENTS = {
		submit: 'cm:prompt-composer-submit',
		cancel: 'cm:prompt-composer-cancel',
		tag: 'cm:prompt-composer-tag-insert',
		history: 'cm:prompt-composer-history-pick',
	};
	var STATES = ['idle', 'busy', 'error', 'disabled'];

	/* Same pattern as cli-mono.js cmWhileConnected: a window/document
	   listener ends when its owner leaves the page. Local copy because
	   the kit file must work in a consumer that loads no other runtime. */
	var owned = [];
	function release(rec) {
		try { rec.target.removeEventListener(rec.type, rec.bound, rec.opts); } catch (e) {}
		var i = owned.indexOf(rec);
		if (i !== -1) owned.splice(i, 1);
	}
	function whileConnected(owner, target, type, fn, opts) {
		var rec = { owner: owner, target: target, type: type, opts: opts, bound: null };
		rec.bound = function (e) {
			if (owner.isConnected === false) { release(rec); return; }
			fn(e);
		};
		target.addEventListener(type, rec.bound, opts);
		owned.push(rec);
	}
	function warn(msg) {
		try { console.warn('[cm-' + NAME + '] ' + msg); } catch (e) {}
	}
	function esc(s) {
		return String(s == null ? '' : s)
			.replace(/&/g, '&amp;').replace(/</g, '&lt;')
			.replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	}
	/* English defaults for every built-in text (CONVENTIONS §7.11). A host
   override (property or `data-strings` JSON) replaces a key; a missing
   key falls back to the default here and warns, so a control never
   renders with no name. `{placeholder}` values interpolate from the
   call site's params. Host-supplied text (tag labels, history entries,
   the host's own error message) is never routed through here. */
var STRINGS = {
	label: 'Prompt',
	negativeLabel: 'Negative prompt',
	insertTag: 'Insert tag',
	history: 'History',
	tagsAriaLabel: 'Tags',
	historyAriaLabel: 'History',
	submit: 'Submit',
	cancel: 'Cancel',
	negativeToggle: 'Negative prompt',
	noMatches: 'No matches',
	errorTooLong: 'Too long — {count} of {maxlen} characters',
	errorGeneric: 'Please check the prompt.',
	overLimit: 'over limit',
	countLimited: '{count} / {maxlen}',
	countUnlimited: '{count} characters',
	busy: 'Working…',
};
function stringOf(el, S, key, params) {
	var overrides = (S && S.strings) || {};
	var raw = key in overrides ? overrides[key] : undefined;
	if (typeof raw !== 'string') {
		if (raw != null) warn('strings.' + key + ' must be a string; using the English default.');
		var missing = S ? S.stringsWarned : null;
		var providedAny = overrides ? Object.keys(overrides).length > 0 : false;
		if (missing && key in overrides) { /* present but unusable: warned above */ }
		else if (S && providedAny && !(key in overrides)) {
			/* A host that supplies SOME strings but not this key gets
			   one warning per missing key, not one per render. A host
			   that supplies none is the ordinary English-default case. */
			if (!S.stringsWarned) S.stringsWarned = {};
			if (!S.stringsWarned[key]) {
				S.stringsWarned[key] = true;
				warn('strings.' + key + ' is not provided; using the English default.');
			}
		}
		raw = STRINGS[key];
	}
	var out = raw;
	if (params) {
		Object.keys(params).forEach(function (k) {
			out = out.split('{' + k + '}').join(String(params[k]));
		});
	}
	return out;
}
function cleanStrings(v) {
	if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
	var out = {};
	Object.keys(v).forEach(function (k) { if (isStr(v[k])) out[k] = v[k]; });
	return out;
}
function parseJSON(raw, fallback) {
		if (raw == null || raw === '') return fallback;
		if (typeof raw !== 'string') return raw;
		try { return JSON.parse(raw); } catch (e) { return fallback; }
	}
	function isStr(v) { return typeof v === 'string'; }
	function cleanTags(v) {
		if (!Array.isArray(v)) { if (v != null) warn('tags must be an array; ignoring.'); return []; }
		var out = [];
		v.forEach(function (t) {
			if (t && isStr(t.id) && isStr(t.label)) {
				out.push({ id: t.id, label: t.label, kind: isStr(t.kind) ? t.kind : '' });
			}
		});
		return out;
	}
	function cleanHistory(v) {
		if (!Array.isArray(v)) { if (v != null) warn('history must be an array; ignoring.'); return []; }
		return v.filter(isStr);
	}
	function intAttr(el, name, fallback) {
		var raw = el.getAttribute(name);
		if (raw == null) return fallback;
		var n = parseInt(raw, 10);
		return isNaN(n) || n < 0 ? fallback : n;
	}
	/* Deterministic ids: derived from doc order + attribute, no random. */
	var seq = 0;
	function nextId(el) {
		var rootId = el.getAttribute('data-testid') || NAME;
		seq += 1;
		return 'cm-' + NAME + '-' + rootId.replace(/[^a-zA-Z0-9_-]/g, '') + '-' + seq;
	}
	function fire(el, type, detail, cancelable) {
		var ev;
		try {
			ev = new CustomEvent(type, {
				bubbles: true, composed: true, cancelable: !!cancelable,
				detail: detail && typeof detail === 'object' ? detail : {},
			});
		} catch (e) { return false; }
		return el.dispatchEvent(ev);
	}

	function buildParts(el, S) {
		var root = S.rootId;
		var negAttr = el.hasAttribute('negative');
		var st = function (k, p) { return stringOf(el, S, k, p); };
		var html =
			(negAttr ? '<div class="cm-prompt-composer__toolbar" data-part="toolbar" data-testid="' + esc(root) + '.toolbar"><slot name="toolbar"></slot></div>' : '<div class="cm-prompt-composer__toolbar" data-part="toolbar" data-testid="' + esc(root) + '.toolbar" hidden><slot name="toolbar"></slot></div>') +
			'<div class="cm-field">' +
			'<label class="cm-field__label" for="' + S.fieldId + '">' + esc(st('label')) + '</label>' +
			'<div class="cm-prompt-composer__fieldwrap">' +
			'<textarea class="cm-prompt-composer__field" id="' + S.fieldId + '" rows="2" data-testid="' + esc(root) + '.field" aria-describedby="' + S.errId + '"></textarea>' +
			'<ul class="cm-prompt-composer__popup" data-part="tag-popup" data-testid="' + esc(root) + '.tags" role="listbox" aria-label="' + esc(st('tagsAriaLabel')) + '" hidden></ul>' +
			'</div></div>' +
			'<div class="cm-prompt-composer__actions">' +
			'<button type="button" class="cm-btn cm-prompt-composer__tagbtn" data-part="tagbtn" data-testid="' + esc(root) + '.insert-tag" aria-expanded="false" aria-haspopup="listbox">' + esc(st('insertTag')) + '</button>' +
			'<button type="button" class="cm-btn" data-part="historybtn" data-testid="' + esc(root) + '.history-button" aria-expanded="false" aria-haspopup="listbox">' + esc(st('history')) + '</button>' +
			'<button type="button" class="cm-btn cm-btn--primary cm-prompt-composer__submit" data-part="submit" data-testid="' + esc(root) + '.submit">' + esc(st('submit')) + '</button>' +
			'<button type="button" class="cm-btn cm-prompt-composer__cancel" data-part="cancel" data-testid="' + esc(root) + '.cancel" hidden>' + esc(st('cancel')) + '</button>' +
			/* Busy cue (§7.7): a determinate progressbar the host drives
			   with `progress` (0..1), beside the visible busy word.
			   Under reduced motion the motion stops and these two —
			   aria-busy + data-state, the word and the percent — are
			   the cue that remains. */
			'<span class="cm-prompt-composer__busy" data-part="busy" data-testid="' + esc(root) + '.busy" hidden>' +
			'<span class="cm-spinner" aria-hidden="true"></span>' +
			'<span class="cm-prompt-composer__busy-word">' + esc(st('busy')) + '</span>' +
			'<span class="cm-progress" role="progressbar" aria-label="' + esc(st('busy')) + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span class="cm-progress__fill"></span></span>' +
			'</span>' +
			'</div>' +
			'<div class="cm-prompt-composer__negative" data-part="negativewrap" data-testid="' + esc(root) + '.negative-wrap" hidden>' +
			'<div class="cm-field"><label class="cm-field__label" for="' + S.negId + '">' + esc(st('negativeLabel')) + '</label>' +
			'<textarea class="cm-prompt-composer__field cm-prompt-composer__negative-field" id="' + S.negId + '" rows="2" data-testid="' + esc(root) + '.negative" aria-label="' + esc(st('negativeLabel')) + '"></textarea></div></div>' +
			'<div class="cm-prompt-composer__footer">' +
			'<span class="cm-prompt-composer__footer-side"><span class="cm-prompt-composer__error cm-field__error" data-part="error" data-testid="' + esc(root) + '.error" hidden></span>' +
			'<span class="cm-prompt-composer__count" data-part="count" data-testid="' + esc(root) + '.count" aria-live="polite"></span></span>' +
			'<span class="cm-prompt-composer__footer-side" data-part="footerside"><slot name="footer"></slot></span></div>';
		el.insertAdjacentHTML('beforeend', html);
	}

	function collect(el, S) {
		/* Document order: the main field is built before the negative
		   field, so the first .cm-prompt-composer__field is the prompt. */
		var fields = el.querySelectorAll('.cm-prompt-composer__field');
		S.field = fields.length ? fields[0] : null;
		S.negativeField = el.querySelector('.cm-prompt-composer__negative-field');
		S.negWrap = el.querySelector('[data-part="negativewrap"]');
		S.errorEl = el.querySelector('[data-part="error"]');
		S.countEl = el.querySelector('[data-part="count"]');
		S.tagBtn = el.querySelector('[data-part="tagbtn"]');
		S.histBtn = el.querySelector('[data-part="historybtn"]');
		S.submitBtn = el.querySelector('[data-part="submit"]');
		S.cancelBtn = el.querySelector('[data-part="cancel"]');
		S.busyEl = el.querySelector('[data-part="busy"]');
		S.busyWord = el.querySelector('.cm-prompt-composer__busy-word');
		S.progressEl = el.querySelector('[role="progressbar"]');
		S.progressFill = el.querySelector('.cm-progress__fill');
		S.tagPopup = el.querySelector('[data-part="tag-popup"]');
		S.toolbar = el.querySelector('[data-part="toolbar"]');
		S.footerSide = el.querySelector('[data-part="footerside"]');
		/* popup appended inside fieldwrap */
		var wrap = el.querySelector('.cm-prompt-composer__fieldwrap');
		if (!el.querySelector('[data-part="history-popup"]') && wrap) {
			var ul = document.createElement('ul');
			ul.className = 'cm-prompt-composer__popup';
			ul.setAttribute('data-part', 'history-popup');
			ul.setAttribute('data-testid', S.rootId + '.history');
			ul.setAttribute('role', 'listbox');
			ul.setAttribute('aria-label', stringOf(el, S, 'historyAriaLabel'));
			ul.hidden = true;
			wrap.appendChild(ul);
			S.histPopup = ul;
		} else {
			S.histPopup = el.querySelector('[data-part="history-popup"]');
		}
	}
	function optionList(container, items, active, onPick, emptyText) {
		container.textContent = '';
		if (!items.length) {
			var li = document.createElement('li');
			li.className = 'cm-prompt-composer__popup-empty';
			li.textContent = emptyText || 'No matches';
			container.appendChild(li);
			return;
		}
		items.forEach(function (item, i) {
			var li = document.createElement('li');
			li.setAttribute('role', 'option');
			li.setAttribute('aria-selected', i === active ? 'true' : 'false');
			li.setAttribute('data-id', item.id || String(i));
			li.setAttribute('data-active', i === active ? 'true' : 'false');
			/* Every option needs its own stable id: the field points
			   aria-activedescendant at the active one, so a shared or empty
			   id would leave the popup nameless for assistive tech. */
			li.id = container.id + '-opt-' + i;
			/* A span, not a <button>: in light DOM a nested button would be
			   a second tab stop inside a field the keyboard already owns,
			   and a real <button> would need its own click guard for every
			   state. The listbox is driven from the field; the click path
			   is the li handler below. */
			var sp = document.createElement('span');
			sp.className = 'cm-prompt-composer__option';
			sp.setAttribute('data-active', i === active ? 'true' : 'false');
			sp.innerHTML = '<span>' + esc(item.label) + '</span>' +
				(item.kind ? '<span class="cm-prompt-composer__option-kind">' + esc(item.kind) + '</span>' : '');
			li.addEventListener('click', function () { onPick(item, i); });
			li.addEventListener('mousedown', function (e) { e.preventDefault(); });
			li.appendChild(sp);
			container.appendChild(li);
		});
	}

	function openPopup(el, S, kind) {
		S.popupKind = kind;
		var popup = kind === 'tags' ? S.tagPopup : S.histPopup;
		if (S.tagPopup) S.tagPopup.hidden = kind !== 'tags';
		if (S.histPopup) S.histPopup.hidden = kind !== 'history';
		if (S.tagBtn) S.tagBtn.setAttribute('aria-expanded', kind === 'tags' ? 'true' : 'false');
		if (S.histBtn) S.histBtn.setAttribute('aria-expanded', kind === 'history' ? 'true' : 'false');
		if (S.field) {
			S.field.setAttribute('aria-expanded', 'true');
			S.field.setAttribute('aria-controls', popup ? popup.id : '');
		}
		el.setAttribute('data-popup', kind);
	}
	function closePopups(el, S) {
		S.popupKind = null;
		if (S.tagPopup) S.tagPopup.hidden = true;
		if (S.histPopup) S.histPopup.hidden = true;
		if (S.tagBtn) S.tagBtn.setAttribute('aria-expanded', 'false');
		if (S.histBtn) S.histBtn.setAttribute('aria-expanded', 'false');
		if (S.field) {
			S.field.setAttribute('aria-expanded', 'false');
			S.field.setAttribute('aria-controls', S.tagPopup ? S.tagPopup.id : '');
			S.field.removeAttribute('aria-activedescendant');
		}
		if (S.negativeField) S.negativeField.removeAttribute('aria-activedescendant');
		el.removeAttribute('data-popup');
	}
	function markActive(S, kind, idx) {
		var popup = kind === 'tags' ? S.tagPopup : S.histPopup;
		if (!popup) return;
		Array.prototype.forEach.call(popup.querySelectorAll('[role="option"]'), function (li, i) {
			var on = i === idx;
			li.setAttribute('aria-selected', on ? 'true' : 'false');
			li.setAttribute('data-active', on ? 'true' : 'false');
			var sp = li.querySelector('.cm-prompt-composer__option');
			if (sp) sp.setAttribute('data-active', on ? 'true' : 'false');
		});
		var items = popup.querySelectorAll('[role="option"]');
		var f = S.field;
		if (f && items[idx]) f.setAttribute('aria-activedescendant', items[idx].id);
		else if (f) f.removeAttribute('aria-activedescendant');
	}
	function grow(ta) {
		if (!ta) return;
		try {
			ta.style.height = 'auto';
			ta.style.height = ta.scrollHeight + 'px';
		} catch (e) {}
	}
	function syncForm(el, S) {
		try {
			if (S.internals && typeof S.internals.setFormValue === 'function') {
				var name = el.getAttribute('name');
				if (!name) { S.internals.setFormValue(null); return; }
				var fd = new FormData();
				fd.append(name, S.value);
				var negName = el.getAttribute('negative-name');
				if (negName && S.valueNegative) fd.append(negName, S.valueNegative);
				S.internals.setFormValue(fd);
			}
		} catch (e) { warn('form value sync failed: ' + (e && e.message)); }
	}
	function render(el, S) {
		ensureState(el, S);
		var over = S.maxlen != null && S.value.length > S.maxlen;
		var eff = S.explicitError ? 'error'
			: (S.state === 'disabled' ? 'disabled'
			: (S.state === 'busy' ? 'busy'
			: (over ? 'error' : (S.state === 'error' ? 'error' : 'idle'))));
		S.effective = eff;
		el.setAttribute('data-state', eff);
		el.setAttribute('aria-busy', eff === 'busy' ? 'true' : 'false');
		/* §7.4: the value is readable off the root without the field. */
		el.setAttribute('data-value', S.value);
		if (S.field) {
			/* Only write the DOM value when it differs: assigning .value on
			   every render would collapse the caret to the end while the
			   user types mid-string. */
			if (S.field.value !== S.value) S.field.value = S.value;
			var invalid = eff === 'error';
			S.field.setAttribute('aria-invalid', invalid ? 'true' : 'false');
			if (invalid) S.field.setAttribute('aria-describedby', S.errId);
			else S.field.removeAttribute('aria-describedby');
			var ro = eff === 'busy' || eff === 'disabled';
			S.field.readOnly = ro;
			S.field.disabled = eff === 'disabled';
			grow(S.field);
		}
		if (S.negativeField) {
			if (S.negativeField.value !== S.valueNegative) S.negativeField.value = S.valueNegative;
			var nro = eff === 'busy' || eff === 'disabled';
			S.negativeField.readOnly = nro;
			S.negativeField.disabled = eff === 'disabled';
			grow(S.negativeField);
		}
		if (S.errorEl) {
			if (eff === 'error') {
				S.errorEl.textContent = S.errorMessage ||
					(over ? stringOf(el, S, 'errorTooLong', { count: S.value.length, maxlen: S.maxlen })
						: stringOf(el, S, 'errorGeneric'));
				S.errorEl.hidden = false;
			} else { S.errorEl.hidden = true; S.errorEl.textContent = ''; }
		}
		if (S.countEl) {
			S.countEl.textContent = S.maxlen != null
				? stringOf(el, S, 'countLimited', { count: S.value.length, maxlen: S.maxlen }) + (over ? ' — ' + stringOf(el, S, 'overLimit') : '')
				: stringOf(el, S, 'countUnlimited', { count: S.value.length });
			S.countEl.setAttribute('data-over', over ? 'true' : 'false');
		}
		if (S.submitBtn) {
			S.submitBtn.hidden = eff === 'busy';
			S.submitBtn.disabled = eff === 'disabled';
		}
		if (S.cancelBtn) {
			S.cancelBtn.hidden = eff !== 'busy';
			S.cancelBtn.disabled = eff === 'disabled';
		}
		/* §7.7 busy cue: visible word + indeterminate-by-default
		   progressbar. The host may drive `progress` (0..1) for a
		   determinate value; without it the bar is omitted from the
		   aria-valuenow contract (indeterminate) and the word carries
		   the state. Under reduced motion both keep updating — only
		   the spinner's motion stops (base.css). */
		if (S.busyEl) {
			var busyOn = eff === 'busy';
			S.busyEl.hidden = !busyOn;
			if (busyOn) {
				if (S.busyWord) S.busyWord.textContent = stringOf(el, S, 'busy');
				if (S.progressEl) {
					var p = (typeof S.progress === 'number' && isFinite(S.progress)) ? S.progress : null;
					if (p == null) {
						S.progressEl.removeAttribute('aria-valuenow');
						if (S.progressFill && S.progressFill.style) S.progressFill.style.setProperty('--cm-progress', '50%');
					} else {
						var pct = Math.round(Math.max(0, Math.min(1, p)) * 100);
						S.progressEl.setAttribute('aria-valuenow', String(pct));
						if (S.progressFill && S.progressFill.style) S.progressFill.style.setProperty('--cm-progress', pct + '%');
					}
					S.progressEl.setAttribute('aria-label', stringOf(el, S, 'busy'));
				}
			}
		}
		if (S.tagBtn) S.tagBtn.disabled = eff === 'disabled' || eff === 'busy';
		if (S.histBtn) S.histBtn.disabled = eff === 'disabled' || eff === 'busy';
		/* The negative toggle stays operable while busy (it only reveals a
		   read-only field) but never while disabled. */
		if (S.negToggle) S.negToggle.disabled = eff === 'disabled';
		if (S.negWrap) {
			var showNeg = el.hasAttribute('negative') && S.negativeOpen;
			S.negWrap.hidden = !showNeg;
		}
		syncForm(el, S);
	}
	function collectTagsUsed(S) {
		var ids = [];
		S.tags.forEach(function (t) {
			/* A tag is used when its trigger token is present: trigger+id
			   or trigger+label. A bare label match would count ordinary
			   prose ("a storm over the sea") as using the storm tag. */
			if (S.value.indexOf(S.trigger + t.id) !== -1 ||
				S.value.indexOf(S.trigger + t.label) !== -1) ids.push(t.id);
		});
		return ids;
	}
	function nativeFire(el, type) {
		try { el.dispatchEvent(new Event(type, { bubbles: true, composed: true })); } catch (e) {}
	}
	function doSubmit(el, S) {
		if (S.effective === 'disabled' || S.effective === 'busy') return;
		var detail = { value: S.value, negative: S.valueNegative, tags: collectTagsUsed(S) };
		var proceed = fire(el, EVENTS.submit, detail, true);
		/* Host owns submission; component only reacts to a veto. */
		if (proceed === false) return;
	}
	function doCancel(el, S) {
		var proceed = fire(el, EVENTS.cancel, {}, true);
		if (proceed === false) return;
		S.state = 'idle'; el.removeAttribute('data-state-request');
		render(el, S);
	}
	function insertTag(el, S, tag, range) {
		var v = S.value;
		var token = S.trigger + tag.label;
		var out;
		if (range && typeof range.start === 'number') {
			out = v.slice(0, range.start) + token + ' ' + v.slice(range.end);
			S.value = out; S.caret = range.start + token.length + 1;
		} else {
			out = (v ? (/\s$/.test(v) ? v : v + ' ') : '') + token + ' ';
			S.value = out; S.caret = out.length;
		}
		closePopups(el, S);
		render(el, S);
		if (S.field) {
			try { S.field.focus(); S.field.setSelectionRange(S.caret, S.caret); } catch (e) {}
		}
		nativeFire(el, 'change'); fire(el, EVENTS.tag, { id: tag.id }, false);
	}
	function pickHistory(el, S, idx, value) {
		S.value = isStr(value) ? value : '';
		S.histIndex = idx;
		closePopups(el, S);
		render(el, S);
		if (S.field) { try { S.field.focus(); } catch (e) {} }
		nativeFire(el, 'change'); fire(el, EVENTS.history, { index: idx, value: S.value }, false);
	}
	function tagRangeAtCaret(S) {
		var v = S.value;
		var caret = (typeof S.caret === 'number' ? S.caret : v.length);
		var start = -1;
		for (var i = caret - 1; i >= 0; i--) {
			var ch = v.charAt(i);
			if (ch === S.trigger) { start = i; break; }
			if (/\s/.test(ch)) break;
		}
		if (start === -1) return null;
		return { start: start, end: caret, query: v.slice(start + 1, caret) };
	}
	function filterTags(S, query) {
		var q = (query || '').toLowerCase();
		return S.tags.filter(function (t) {
			return !q || t.label.toLowerCase().indexOf(q) !== -1 || t.id.toLowerCase().indexOf(q) !== -1;
		});
	}
	function showTags(el, S, query) {
		S.tagQuery = query || '';
		S.tagMatches = filterTags(S, S.tagQuery);
		S.tagActive = S.tagMatches.length ? 0 : -1;
		optionList(S.tagPopup, S.tagMatches.map(function (t) {
			return { id: t.id, label: S.trigger + t.label, kind: t.kind };
		}), S.tagActive, function (item) {
			var orig = S.tags.filter(function (t) { return t.id === item.id; })[0];
			if (orig) insertTag(el, S, orig, tagRangeAtCaret(S));
		}, stringOf(el, S, 'noMatches'));
		openPopup(el, S, 'tags');
		if (S.tagMatches.length) markActive(S, 'tags', 0);
	}
	function showHistory(el, S) {
		S.histMatches = S.history.slice();
		S.histActive = S.histMatches.length ? 0 : -1;
		var items = S.histMatches.map(function (v, i) { return { id: String(i), label: v, kind: '' }; });
		optionList(S.histPopup, items, S.histActive, function (item, i) {
			pickHistory(el, S, i, S.histMatches[i]);
		}, stringOf(el, S, 'noMatches'));
		openPopup(el, S, 'history');
		if (S.histMatches.length) markActive(S, 'history', 0);
	}
	function onInput(el, S) {
		var f = S.field;
		if (!f) return;
		S.value = f.value;
		try { S.caret = f.selectionStart; } catch (e) { S.caret = f.value.length; }
		if (typeof S.caret !== 'number') S.caret = f.value.length;
		if (S.effective !== 'error' || !S.explicitError) { /* over-limit derives in render */ }
		render(el, S);
		/* grow uses scrollHeight after value set in render */
		var range = tagRangeAtCaret(S);
		if (range && S.tags.length) showTags(el, S, range.query);
		else if (S.popupKind === 'tags') closePopups(el, S);
	}
	function onKeydown(el, S, e) {
		var f = S.field;
		var inField = e.target === f;
		var mod = e.ctrlKey || e.metaKey;
		/* List navigation and Escape win over Alt+Arrow and Ctrl+Enter:
		   while a popup is open the keys belong to the list, so an
		   Alt+ArrowUp typed inside an open tag list steps the LIST
		   (after the modifier is stripped below) rather than jumping
		   history underneath it, and Escape closes instead of
		   submitting. Ctrl+Enter with a popup open submits. */
		if (!inField) return;
		if (S.popupKind) {
			if (e.key === 'Escape') { e.preventDefault(); closePopups(el, S); return; }
			var kind = S.popupKind;
			var matches = kind === 'tags' ? S.tagMatches : S.histMatches;
			var active = kind === 'tags' ? S.tagActive : S.histActive;
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
				e.preventDefault();
				if (!matches.length) return;
				var n = active + (e.key === 'ArrowDown' ? 1 : -1);
				if (n < 0) n = 0; if (n > matches.length - 1) n = matches.length - 1;
				if (kind === 'tags') { S.tagActive = n; } else { S.histActive = n; }
				markActive(S, kind, n); return;
			}
			if (e.key === 'Enter' && active >= 0 && matches[active] != null) {
				e.preventDefault();
				if (kind === 'tags') insertTag(el, S, matches[active], tagRangeAtCaret(S));
				else pickHistory(el, S, active, matches[active]);
				return;
			}
			/* fall through: Ctrl+Enter submits even with a popup open */
		}
		if (mod && (e.key === 'Enter' || e.key === 'NumpadEnter')) {
			e.preventDefault(); doSubmit(el, S); return;
		}
		if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
			e.preventDefault();
			if (!S.history.length) return;
			var step = e.key === 'ArrowUp' ? -1 : 1;
			var idx = S.histIndex;
			if (idx == null || idx < 0) idx = step > 0 ? 0 : S.history.length - 1;
			else {
				idx = idx + step;
				/* Wrap: stepping past either end returns to the other, so
				   Alt+ArrowUp from the oldest entry cycles to the newest
				   instead of sticking. Clamping left the user stranded. */
				if (idx < 0) idx = S.history.length - 1;
				if (idx > S.history.length - 1) idx = 0;
			}
			pickHistory(el, S, idx, S.history[idx]);
			return;
		}
	}
	function ensureState(el, S) {
		if (!S) return null;
		/* Keep the negative toggle's aria-expanded in step with the panel,
		   including the starts-open case where the value shipped with the
		   markup: it must never read false while the field is visible. */
		if (S.negToggle) S.negToggle.setAttribute('aria-expanded', S.negativeOpen ? 'true' : 'false');
		return S;
	}
	function applyProps(el, S, props) {
		if (!props || typeof props !== 'object') return el;
		if ('value' in props) S.value = isStr(props.value) ? props.value : (props.value == null ? '' : String(props.value));
		if ('negative' in props) S.valueNegative = isStr(props.negative) ? props.negative : (props.negative == null ? '' : String(props.negative));
		if ('tags' in props) S.tags = cleanTags(props.tags);
		if ('history' in props) S.history = cleanHistory(props.history);
		if ('state' in props) {
			var st = props.state;
			if (STATES.indexOf(st) !== -1) {
				S.state = st === 'error' ? 'idle' : st;
				if (st === 'error') { S.explicitError = true; S.errorMessage = ''; }
				else S.explicitError = false;
				if (st === 'disabled') el.setAttribute('disabled', '');
				else el.removeAttribute('disabled');
			} else warn('unknown state "' + st + '"; ignoring.');
		}
		if ('error' in props) {
			S.explicitError = !!props.error;
			S.errorMessage = isStr(props.error) ? props.error : '';
		}
		if ('strings' in props) {
			S.strings = cleanStrings(props.strings);
			S.stringsWarned = {};
			/* A new strings table re-labels the built parts in place. */
			if (S.field) {
				var lbl = el.querySelector('label[for="' + S.fieldId + '"]');
				if (lbl) lbl.textContent = stringOf(el, S, 'label');
			}
			var nl = el.querySelector('label[for="' + S.negId + '"]');
			if (nl) nl.textContent = stringOf(el, S, 'negativeLabel');
			if (S.tagBtn) S.tagBtn.textContent = stringOf(el, S, 'insertTag');
			if (S.histBtn) S.histBtn.textContent = stringOf(el, S, 'history');
			if (S.submitBtn) S.submitBtn.textContent = stringOf(el, S, 'submit');
			if (S.cancelBtn) S.cancelBtn.textContent = stringOf(el, S, 'cancel');
			if (S.negToggle) S.negToggle.textContent = stringOf(el, S, 'negativeToggle');
			if (S.tagPopup) S.tagPopup.setAttribute('aria-label', stringOf(el, S, 'tagsAriaLabel'));
			if (S.histPopup) S.histPopup.setAttribute('aria-label', stringOf(el, S, 'historyAriaLabel'));
			if (S.negativeField) S.negativeField.setAttribute('aria-label', stringOf(el, S, 'negativeLabel'));
		}
		if ('progress' in props) {
			var pv = props.progress;
			S.progress = (typeof pv === 'number' && isFinite(pv)) ? pv : null;
		}
		render(el, S);
		return el;
	}
	function defineAccessors(el, S) {
		function def(prop, get, set) {
			try {
				Object.defineProperty(el, prop, {
					configurable: true, enumerable: true, get: get, set: set,
				});
			} catch (e) { warn('could not define property ' + prop + ': ' + (e && e.message)); }
		}
		def('value', function () { return S.value; }, function (v) {
			S.value = isStr(v) ? v : (v == null ? '' : String(v)); render(el, S);
		});
		def('negative', function () { return S.valueNegative; }, function (v) {
			S.valueNegative = isStr(v) ? v : (v == null ? '' : String(v)); render(el, S);
		});
		def('tags', function () { return S.tags.slice(); }, function (v) {
			S.tags = cleanTags(v); render(el, S);
		});
		def('history', function () { return S.history.slice(); }, function (v) {
			S.history = cleanHistory(v); render(el, S);
		});
		def('state', function () { return S.effective; }, function (v) {
			applyProps(el, S, { state: v });
		});
		def('strings', function () {
			var out = {};
			Object.keys(S.strings).forEach(function (k) { out[k] = S.strings[k]; });
			return out;
		}, function (v) { applyProps(el, S, { strings: v }); });
		def('progress', function () { return S.progress; }, function (v) {
			S.progress = (typeof v === 'number' && isFinite(v)) ? v : null;
			render(el, S);
		});
		if (!el.getAttribute('data-testid')) el.setAttribute('data-testid', S.rootId);
	}
	function bindOne(el) {
		if (!el) return el;
		/* Attribute changes that arrive before connectedCallback (parser
		   upgrade fires them in document order) are recorded and applied
		   once the element binds, instead of being dropped. */
		if (el.getAttribute && el.getAttribute('data-cm-prompt-composer-bound') === 'true') return el;
		el.setAttribute('data-cm-prompt-composer-bound', 'true');
		el.classList.add('cm-prompt-composer');
		/* Root testid: attribute wins, then testid attr, then default. */
		var testid = el.getAttribute('testid') || el.getAttribute('data-testid') || NAME;
		var baseId = nextId(el);
		var S = {
			rootId: testid, fieldId: baseId + '-field', negId: baseId + '-negative', errId: baseId + '-error',
			value: '', valueNegative: '', caret: 0,
			tags: [], history: [], maxlen: null,
			state: 'idle', effective: 'idle', explicitError: false, errorMessage: '',
			negativeOpen: false, popupKind: null,
			tagQuery: '', tagMatches: [], tagActive: -1,
			histMatches: [], histActive: -1, histIndex: -1,
			opener: 'tag-btn', internals: null,
			/* §7.11 overrides + host-driven busy progress (null = indeterminate). */
			strings: {}, stringsWarned: {}, progress: null,
		};
		/* data-* JSON / attributes seed initial state, never throw. */
		S.tags = cleanTags(parseJSON(el.getAttribute('data-tags'), []));
		S.history = cleanHistory(parseJSON(el.getAttribute('data-history'), []));
		S.strings = cleanStrings(parseJSON(el.getAttribute('data-strings'), {}));
		var progRaw = el.getAttribute('progress');
		if (progRaw != null && progRaw !== '') {
			var progN = parseFloat(progRaw);
			if (isFinite(progN)) S.progress = progN;
		}
		S.maxlen = intAttr(el, 'maxlen', null);
		if (el.hasAttribute('value')) S.value = el.getAttribute('value') || '';
		if (el.hasAttribute('negative-value')) S.valueNegative = el.getAttribute('negative-value') || '';
		/* Native light-DOM content: a host-written textarea in slotted
		   markup is not supported; component builds its own parts. */
		el.setAttribute('data-testid', testid);
		S.trigger = el.getAttribute('trigger') || '@';
		if (S.trigger.length !== 1) { warn('trigger must be one character; using "@".'); S.trigger = '@'; }
		/* Form association where supported. */
		try {
			if ('attachInternals' in el) S.internals = el.attachInternals();
		} catch (e) { S.internals = null; }
		/* Preserve host light DOM (toolbar/footer slot content) by
		   removing only previous component parts. Reading configuration
		   attributes happens before this, so nothing is lost. */
		Array.prototype.slice.call(el.querySelectorAll('[data-part]')).forEach(function (n) {
			try { if (n.parentNode) n.parentNode.removeChild(n); } catch (e) {}
		});
		buildParts(el, S);
		collect(el, S);
		if (!S.field) { warn('field missing after build; skipping bind.'); return el; }
		if (S.tagPopup) S.tagPopup.id = S.fieldId + '-tags';
		if (S.histPopup) S.histPopup.id = S.fieldId + '-history';
		if (S.errorEl) S.errorEl.id = S.errId;
		if (S.negWrap) S.negWrap.id = baseId + '-negativewrap';
		if (S.negativeField) {
			S.negativeField.setAttribute('aria-label', stringOf(el, S, 'negativeLabel'));
		}
		/* aria wiring for popups */
		if (S.field) {
			S.field.setAttribute('aria-expanded', 'false');
			S.field.setAttribute('aria-haspopup', 'listbox');
			S.field.setAttribute('role', 'combobox');
			S.field.setAttribute('aria-autocomplete', 'list');
			S.field.setAttribute('aria-controls', S.tagPopup ? S.tagPopup.id : '');
		}
		el.__cmPromptComposer = S;
		defineAccessors(el, S);
		/* Relocate host slot content into its named part. Light DOM has
		   no slot assignment, so the wrapper's <slot> elements would sit
		   at the end of the element (after the footer) and render there;
		   moving the assigned nodes — never the <slot> itself — puts the
		   host's toolbar controls before the field and its footer meters
		   in the footer, as the parts promise. */
		if (S.toolbar) {
			Array.prototype.forEach.call(el.querySelectorAll('[slot="toolbar"]'), function (n) {
				try { if (n.parentNode === el) n.parentNode.removeChild(n); S.toolbar.appendChild(n); } catch (e) {}
			});
		}
		if (S.footerSide) {
			Array.prototype.forEach.call(el.querySelectorAll('[slot="footer"]'), function (n) {
				try { if (n.parentNode === el) n.parentNode.removeChild(n); S.footerSide.appendChild(n); } catch (e) {}
			});
		}
		/* Any other host light-DOM content (the wrapper's unnamed slot
		   children, or a host's own nodes) is kept visible at the top. */
		/* Negative toggle lives in toolbar area: insert button if
		   negative attr present and toolbar visible. */
		if (el.hasAttribute('negative') && S.toolbar) {
			var tb = document.createElement('button');
			tb.type = 'button';
			tb.className = 'cm-btn cm-prompt-composer__negative-toggle';
			tb.setAttribute('data-part', 'negative-toggle');
			tb.setAttribute('data-testid', S.rootId + '.negative-toggle');
			tb.setAttribute('aria-expanded', S.negativeOpen ? 'true' : 'false');
			tb.setAttribute('aria-controls', S.negWrap ? S.negWrap.id : '');
			tb.textContent = stringOf(el, S, 'negativeToggle');
			tb.addEventListener('click', function () {
				S.negativeOpen = !S.negativeOpen;
				tb.setAttribute('aria-expanded', S.negativeOpen ? 'true' : 'false');
				render(el, S);
				if (S.negativeOpen && S.negativeField) { try { S.negativeField.focus(); } catch (e) {} }
			});
			S.toolbar.appendChild(tb);
			S.negToggle = tb;
		}
		/* Toolbar visibility is decided only by the parts this kit
		   builds — never by the <slot> element itself, and never by
		   the <negative> attribute. The <slot> element does not count;
		   the negative toggle and host-relocated [slot] children do. */
		if (S.toolbar) {
			var hostToolbarChildren = S.toolbar.querySelectorAll('[slot="toolbar"]').length;
			S.toolbar.hidden = !(S.negToggle || hostToolbarChildren > 0);
		}
		/* Initial state from attribute. */
		var initState = el.getAttribute('data-state');
		if (initState && STATES.indexOf(initState) !== -1) {
			if (initState === 'error') { S.explicitError = true; }
			else { S.state = initState; }
			if (initState === 'disabled') el.setAttribute('disabled', '');
		}
		if (el.hasAttribute('disabled')) { S.state = 'disabled'; }
		/* The negative panel starts open when the host ships a negative
		   value, so the field is never silently hidden with text in it. */
		if (S.valueNegative) S.negativeOpen = true;
		render(el, S);
		/* Listeners */
		S.field.addEventListener('input', function () { onInput(el, S); });
		S.field.addEventListener('change', function () { render(el, S); });
		S.field.addEventListener('keydown', function (e) { onKeydown(el, S, e); });
		if (S.negativeField) {
			S.negativeField.addEventListener('input', function () {
				S.valueNegative = S.negativeField.value; render(el, S);
			});
		}
		if (S.tagBtn) S.tagBtn.addEventListener('click', function () {
			S.opener = 'tag-btn';
			if (S.popupKind === 'tags') closePopups(el, S);
			else {
				try { S.caret = S.field.selectionStart; } catch (e) {}
				if (typeof S.caret !== 'number') S.caret = S.value.length;
				var r = tagRangeAtCaret(S);
				showTags(el, S, r ? r.query : '');
				if (S.field) { try { S.field.focus(); } catch (e) {} }
			}
		});
		if (S.histBtn) S.histBtn.addEventListener('click', function () {
			S.opener = 'history-btn';
			if (S.popupKind === 'history') closePopups(el, S);
			else { showHistory(el, S); if (S.field) { try { S.field.focus(); } catch (e) {} } }
		});
		if (S.submitBtn) S.submitBtn.addEventListener('click', function () { doSubmit(el, S); });
		if (S.cancelBtn) S.cancelBtn.addEventListener('click', function () { doCancel(el, S); });
		whileConnected(el, document, 'click', function (e) {
			if (!S.popupKind) return;
			if (el.contains(e.target)) return;
			closePopups(el, S);
		});
		return el;
	}
	function init(root) {
		var scope = root && root.querySelectorAll ? root : document;
		var list = [];
		try { list = Array.prototype.slice.call(scope.querySelectorAll('cm-prompt-composer')); } catch (e) {}
		if (root && root.nodeType === 1 && root.tagName && root.tagName.toLowerCase() === 'cm-prompt-composer' && list.indexOf(root) === -1) list.push(root);
		list.forEach(function (el) { bindOne(el); });
		return list.length ? list[0] : null;
	}
	var CmPromptComposer = null;
	try {
		CmPromptComposer = class CmPromptComposer extends HTMLElement {
			static get observedAttributes() {
				return ['data-state', 'disabled', 'negative', 'maxlen', 'trigger', 'name', 'progress', 'data-strings'];
			}
			connectedCallback() { bindOne(this); }
			disconnectedCallback() {
				var S = this.__cmPromptComposer;
				if (S) closePopups(this, S);
			}
			attributeChangedCallback(name, oldVal, newVal) {
				if (oldVal === newVal) return;
				var S = this.__cmPromptComposer;
				if (!S || this.getAttribute('data-cm-prompt-composer-bound') !== 'true') return;
				if (name === 'data-state' && newVal && STATES.indexOf(newVal) !== -1 && S.effective !== newVal) {
					applyProps(this, S, { state: newVal });
				} else if (name === 'disabled') {
					if (newVal == null && S.state === 'disabled') { S.state = 'idle'; if (S.effective === 'disabled' && !S.explicitError && !(S.maxlen != null && S.value.length > S.maxlen)) { S.effective = 'idle'; } render(this, S); }
				} else if (name === 'negative') {
					if (newVal == null) { S.negativeOpen = false; }
					render(this, S);
				} else if (name === 'maxlen') {
					S.maxlen = intAttr(this, 'maxlen', null); render(this, S);
				} else if (name === 'trigger' && newVal && newVal.length === 1) {
					S.trigger = newVal; render(this, S);
				} else if (name === 'name') {
					syncForm(this, S);
				} else if (name === 'progress') {
					var pn = newVal == null || newVal === '' ? NaN : parseFloat(newVal);
					S.progress = isFinite(pn) ? pn : null;
					render(this, S);
				} else if (name === 'data-strings') {
					applyProps(this, S, { strings: cleanStrings(parseJSON(newVal, {})) });
				}
			}
			formResetCallback() {
				var S = this.__cmPromptComposer;
				if (!S) return;
				S.value = ''; S.valueNegative = ''; S.histIndex = -1;
				render(this, S);
			}
		};
		try { CmPromptComposer.formAssociated = true; } catch (e) {}
		if (window.customElements && !window.customElements.get('cm-prompt-composer')) {
			window.customElements.define('cm-prompt-composer', CmPromptComposer);
		}
	} catch (e) { warn('custom element unavailable: ' + (e && e.message)); }

	var api = {
		bind: function (input) {
			var el = null;
			if (isStr(input)) { try { el = document.querySelector(input); } catch (e) {} }
			else if (input && input.nodeType === 1) el = input;
			if (!el) { warn('bind: no element found.'); return null; }
			bindOne(el);
			return el;
		},
		init: function (root) { return init(root); },
		set: function (el, props) {
			if (!el) return el;
			if (!el.__cmPromptComposer) bindOne(el);
			var S = el.__cmPromptComposer;
			if (!S) return el;
			return applyProps(el, S, props || {});
		},
		get: function (el) {
			if (!el || !el.__cmPromptComposer) return null;
			var S = el.__cmPromptComposer;
			return {
				value: S.value, negative: S.valueNegative,
				tags: S.tags.slice(), history: S.history.slice(),
				state: S.effective, progress: S.progress,
				strings: (function () {
					var out = {};
					Object.keys(S.strings).forEach(function (k) { out[k] = S.strings[k]; });
					return out;
				}()),
			};
		},
	};
	try {
		window.cliMono = window.cliMono || {};
		window.cliMono.studio = window.cliMono.studio || {};
		window.cliMono.studio.promptComposer = api;
	} catch (e) {}
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', function () { init(document); });
	} else {
		init(document);
	}
	window.__cmPromptComposerApi = api;
})();
