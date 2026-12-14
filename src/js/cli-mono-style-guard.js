/* ============================================================
   cli-mono — FOUC guard (style)
   The second guard, and the only code that may run before the
   runtime bundle exists besides the theme guard.

   It sets ONE attribute, data-cm-style, on the root element, so
   the iris stylesheet is already in force at first paint. A
   visitor who chose iris and got void for one frame sees the
   whole page repaint: typeface, radii and palette all change
   together, so the flash is far louder than a theme flash.

   It is a SEPARATE FILE from cli-mono-theme-guard.js, and it
   stays separate. That file is byte-synced into consumers by
   scripts/check-design-sync.sh, and the suite asserts its
   snippet touches data-theme and nothing else. Extending it
   would break both.

   DO NOT PUT A SCRIPT-CLOSING TAG SEQUENCE, NOR AN HTML
   COMMENT OPENER, ANYWHERE IN THIS FILE - INCLUDING IN A
   COMMENT. It is inlined verbatim into the head, and the HTML
   parser ends a script element at the first closing tag
   sequence it sees, whether or not it is inside a comment.
   Describe the tags, never spell them.

   PRECEDENCE, highest first:

     1. ?cm-style=iris in the URL. A query parameter is how a
        compare view shows both styles side by side in two
        iframes without the two frames sharing a stored choice.
        It is deliberately NEVER persisted: the next page load
        without the parameter must fall through to what the
        visitor actually chose.
     2. the stored choice, under the key named by
        <html data-cm-style-key>, default cm-style.
     3. the author's own data-cm-style attribute.

   It acts only when <html data-cm-styles="void,iris"> lists
   the value it resolved. A page that declares no list is a
   page with one style, so the guard is a no-op there and
   every existing consumer is untouched. That is the whole
   reason the list exists.

   WHY THE LIST IS READ FROM THE DOM AND NOT BAKED IN: the
   guard runs before the runtime, so anything it asked the
   module for would still be empty - that is the original
   theme-guard bug, and the reason this is a file. The root
   element is parsed before the head, so one declaration
   serves the guard and the runtime and the two cannot drift.

   It must never write to storage: that is the runtime's job,
   on an explicit applyStyle, after the paint.

   HOW TO USE IT

   Astro: import the file with a ?raw suffix, then inline it
   with an is:inline script carrying set:html, straight after
   the theme guard and before any stylesheet.

   Plain HTML: reference this file with a plain script src in
   the head, ahead of every stylesheet.
   ============================================================ */

(function () {
	try {
		const d = document.documentElement;
		const g = function (a) {
			try {
				return d.getAttribute(a);
			} catch (e) {
				return null;
			}
		};
		const raw = g('data-cm-styles');
		if (!raw) return;
		const list = raw.split(',');
		const has = function (v) {
			for (const item of list) {
				if (item.trim() === v) return true;
			}
			return false;
		};
		const pick = function (v) {
			return v && has(v) ? v : null;
		};
		let q = null;
		try {
			q = new URLSearchParams(location.search).get('cm-style');
		} catch (e) {
			/* No URL to read: not fatal, the stored choice still applies. */
		}
		let s = null;
		try {
			s = localStorage.getItem(g('data-cm-style-key') || 'cm-style');
		} catch (e) {
			/* Storage unavailable (locked-down context): fall through. */
		}
		const one = pick(q) || pick(s) || pick(g('data-cm-style'));
		if (one) d.setAttribute('data-cm-style', one);
	} catch (e) {
		/* A guard that throws stops the page painting: swallow. */
	}
})();