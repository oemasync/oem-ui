#!/usr/bin/env python3
"""Mutation proof for the reading-progress runtime (cmInitProgress).

Every claim the new checks make is inverted here, one at a time, in the
real source. A claim that no mutant can break is a guess, not a test.

The runner holds the originals IN MEMORY as the authority (the scratch
pruner has eaten a cp-based snapshot mid-run before), byte-verifies every
restore the moment it happens, asserts the tree is pristine before each
mutation, binds SIGINT/SIGTERM/SIGHUP plus uncaughtException to a
restore handler (finally does not run for a SIGKILL), and pre-flights
every pattern: a pattern that matches nothing is a NO-OP that would look
like a pass, so the run exits before mutating rather than shrinking.

A crash, a timeout or a broken build is a KILL - never a silent pass.
"""
import signal
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

MUTANTS = [
    # (name, path, old, new, target)
    ('the fill stops being written', 'src/js/cli-mono.js',
     "bar.style.setProperty('--cm-progress', pct + '%');",
     "", 'suite'),
    ('aria-valuenow stops being written (the pair splits)', 'src/js/cli-mono.js',
     "bar.setAttribute('aria-valuenow', String(pct));",
     "", 'suite'),
    ('the bar never paints at bind time', 'src/js/cli-mono.js',
     "cmWhileConnected(bar, window, 'resize', paint, { passive: true });\n\t\t\t\tpaint();",
     "cmWhileConnected(bar, window, 'resize', paint, { passive: true });", 'suite', 2),
    ('no scroll listener is bound', 'src/js/cli-mono.js',
     "cmWhileConnected(bar, src || window, 'scroll', paint, { passive: true });",
     "", 'suite'),
    ('no resize listener is bound', 'src/js/cli-mono.js',
     "\t\t\t\tcmWhileConnected(bar, window, 'resize', paint, { passive: true });",
     "", 'suite', 2),
    ('the rubber-band clamps are gone', 'src/js/cli-mono.js',
     'return pct < 0 ? 0 : pct > 100 ? 100 : pct;',
     'return pct;', 'suite', 2),
    ('the no-scroll page writes NaN', 'src/js/cli-mono.js',
     'if (max <= 0) return 100;', '', 'suite'),
    ('an orphan bar is written to', 'src/js/cli-mono.js',
     'if (!src) return;', '', 'suite'),
    ('a second bind double-binds the listeners', 'src/js/cli-mono.js',
     'if (bar.__cmProgressBound) return;', '', 'suite'),
    ('a container bar reads the PAGE instead of its container', 'src/js/cli-mono.js',
     'var box = src\n\t\t\t\t\t\t|| document.scrollingElement',
     'var box = document.scrollingElement', 'suite'),
    ('cmInitProgress leaves init()', 'src/js/cli-mono.js',
     '\t\tcmInitProgress(root);\n', '', 'suite'),
    ('initProgress leaves the handle', 'src/js/cli-mono.js',
     'initProgress: cmInitProgress', 'initProgress: null', 'suite'),
    ('the late-markup observer forgets the bar', 'src/js/cli-mono.js',
     "'[data-cm-navmenu], [data-cm-progress], .cm-readbar, .cm-prose-table'",
     "'[data-cm-navmenu], .cm-readbar, .cm-prose-table'", 'suite'),
    # Every live bar in ONE mutant. The sweep applies one mutation at a
    # time, so dropping only the hand-written specimen leaves the
    # <Progress scroll> bar rendering data-cm-progress and the check
    # stays green. The from-side therefore spans the whole region that
    # can render a live bar, and the to-side keeps every wrapper closed
    # - only the two bars and the now-empty stack go.
    ('the showcase stops shipping a live bar', 'src/pages/[...family].astro',
     '<div class="cm-progress" data-cm-progress style="--cm-progress:0%" role="progressbar" aria-valuenow="0" aria-valuemin="0" aria-valuemax="100" aria-label="Reading progress">\n\t\t\t\t\t\t\t\t\t<span class="cm-progress__fill"></span>\n\t\t\t\t\t\t\t\t</div>\n\t\t\t\t\t\t\t\t<p class="cm-lede" style="max-width:36ch; margin:0">\n\t\t\t\t\t\t\t\t\tThis bar tracks reading progress of the current page. It sets\n\t\t\t\t\t\t\t\t\t<code>--cm-progress</code> and <code>aria-valuenow</code> in lockstep,\n\t\t\t\t\t\t\t\t\tand clamps to 0–100 even under rubber-band and when nothing needs to scroll.\n\t\t\t\t\t\t\t\t</p>\n\t\t\t\t\t\t\t</div>\n\t\t\t\t\t\t</span>\n\t\t\t\t\t\t<span class="cm-spec__val"><code>page (live)</code></span>\n\t\t\t\t\t</div>\n\t\t\t\t</div>\n\n\t\t\t\t<h3 class="cm-kicker">progress component</h3>\n\t\t\t\t<p class="cm-hint">the same bar, rendered through the Astro wrapper: determinate values and a scroll-driven bar.</p>\n\t\t\t\t<div class="cm-stack">\n\t\t\t\t\t<Progress value={33} label="Loading" />\n\t\t\t\t\t<Progress value={66} label="Saving" />\n\t\t\t\t\t<Progress value={100} label="Done" />\n\t\t\t\t\t<Progress scroll label="Reading progress" />\n\t\t\t\t</div>',
     '<p class="cm-lede" style="max-width:36ch; margin:0">\n\t\t\t\t\t\t\t\t\tThis bar tracks reading progress of the current page. It sets\n\t\t\t\t\t\t\t\t\t<code>--cm-progress</code> and <code>aria-valuenow</code> in lockstep,\n\t\t\t\t\t\t\t\t\tand clamps to 0–100 even under rubber-band and when nothing needs to scroll.\n\t\t\t\t\t\t\t\t</p>\n\t\t\t\t\t\t\t</div>\n\t\t\t\t\t\t</span>\n\t\t\t\t\t\t<span class="cm-spec__val"><code>page (live)</code></span>\n\t\t\t\t\t</div>\n\t\t\t\t</div>\n\n\t\t\t\t<h3 class="cm-kicker">progress component</h3>\n\t\t\t\t<p class="cm-hint">the same bar, rendered through the Astro wrapper: determinate values and a scroll-driven bar.</p>\n\t\t\t\t<div class="cm-stack">\n\t\t\t\t</div>', 'suite'),
    ('the fill loses the property it draws from', 'src/styles/components.css',
     'transform: translateX(calc(var(--cm-progress, 0%) - 100%));',
     'transform: translateX(calc(50% - 100%));', 'suite'),
    ('the static specimen pair splits (aria authored, property gone)',
     'src/pages/[...family].astro',
     'style="--cm-progress:33%" role="progressbar" aria-valuenow="33"',
     'role="progressbar" aria-valuenow="33"', 'suite'),
]

SUITE_CMD = 'npm test'


def run_check(cmd, timeout=1800):
    try:
        r = subprocess.run(cmd, shell=True, cwd=ROOT, capture_output=True,
                           text=True, timeout=timeout)
        return r.returncode, (r.stdout or '') + (r.stderr or '')
    except subprocess.TimeoutExpired:
        return -1, 'TIMEOUT (treated as a kill)'


def build():
    try:
        r = subprocess.run(['npm', 'run', 'build'], cwd=ROOT, capture_output=True,
                           text=True, timeout=1800)
        return r.returncode == 0
    except subprocess.TimeoutExpired:
        return False


if '--scan' in sys.argv:
    bad = 0
    for row in MUTANTS:
        name, path, old, _new, _t = row[:5]
        want = row[5] if len(row) > 5 else 1
        n = (ROOT / path).read_text().count(old)
        if n != want:
            print(f'  PATTERN ABSENT - {name}: {path} matches {n}, want {want}')
            bad += 1
    print(f'{len(MUTANTS) - bad}/{len(MUTANTS)} patterns present')
    sys.exit(2 if bad else 0)


originals = {p: (ROOT / p).read_text() for p in {m[1] for m in MUTANTS}}

# A sweep killed from outside leaves its mutant in the tree. Detect it
# BEFORE mutating: a working tree that already contains a mutant's `new`
# without its `old` is an interrupted run, not a design decision.
for row in MUTANTS:
    name, path, old, new, _t = row[:5]
    src = (ROOT / path).read_text()
    if new and new not in old and old not in src and new in src:
        print(f'POISONED TREE: {path} already carries mutant "{name}"')
        sys.exit(3)

restored = {'done': False}


def restore_all(signum=None, frame=None):
    if restored['done']:
        return
    restored['done'] = True
    for p, data in originals.items():
        try:
            (ROOT / p).write_text(data)
        except OSError:
            pass


for sig in (signal.SIGINT, signal.SIGTERM, signal.SIGHUP):
    signal.signal(sig, restore_all)


assert build(), 'baseline build broke'
rc, out = run_check(SUITE_CMD)
assert rc == 0, f'baseline suite not green:\n{out[-2000:]}'
print('baseline suite green')
for row in MUTANTS:
    name, path, old, _new, _t = row[:5]
    want = row[5] if len(row) > 5 else 1
    assert originals[path].count(old) == want, f'PATTERN ABSENT: {name}'

killed, survived = [], []
for row in MUTANTS:
    name, path, old, new, target = row[:5]
    mutated = originals[path].replace(old, new)
    assert mutated != originals[path], f'mutant "{name}" was a no-op on write'
    (ROOT / path).write_text(mutated)
    # byte-verify the mutation landed before measuring anything
    assert (ROOT / path).read_text() == mutated, f'MUTATION WRITE FAILED: {name}'
    for p, data in originals.items():
        assert (ROOT / p).read_text() == (mutated if p == path else data), \
            f'TREE NOT PRISTINE under {name}: {p}'
    try:
        if not build():
            rc, out, dead = -1, 'build broke under the mutation', True
        else:
            rc, out = run_check(SUITE_CMD, timeout=1800)
            dead = (rc != 0) or ('FAIL' in out) or ('not ok' in out)
        (killed if dead else survived).append(
            (name, 'BUILD BROKE' if 'build broke' in out else
             ('TIMEOUT' if rc == -1 else ('FAIL-line' if dead else f'rc={rc}'))))
    finally:
        (ROOT / path).write_text(originals[path])
        assert (ROOT / path).read_text() == originals[path], f'RESTORE FAILED: {path}'

restore_all()
for p, data in originals.items():
    assert (ROOT / p).read_text() == data, f'RESTORE FAILED: {p}'
assert build(), 'post-run rebuild failed'

print()
for name, how in killed:
    print(f'  killed - {name} :: {how}')
if survived:
    print('SURVIVED:')
    for name, _ in survived:
        print(f'  - {name}')
print(f'killed={len(killed)} survived={len(survived)} of {len(MUTANTS)}')
sys.exit(0 if not survived else 1)
