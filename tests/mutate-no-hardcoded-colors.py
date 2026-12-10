#!/usr/bin/env python3
"""mutate-no-hardcoded-colors.py - prove the guard can fail.

A guard that has never been seen red is not a guard. This reintroduces
each literal that the fix replaced with a token, one at a time, asserts
the guard goes red, then restores the file and asserts it is green
again. Every anchor is the exact token-backed declaration the fix
installed, so a mutation that silently fails to apply is a failure, not
a pass.

Usage: python3 tests/mutate-no-hardcoded-colors.py
"""
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CSS = os.path.join(ROOT, "src", "styles", "components.css")
GUARD = os.path.join(HERE, "verify-no-hardcoded-colors.py")

# (the exact token-backed text, the literal that must be rejected)
# Anchors are specific enough to match exactly once on master.
MUTANTS = [
    # header shadow (57c52df)
    ("\tbox-shadow: 0 8px 24px -18px var(--shadow-ink);",
     "\tbox-shadow: 0 8px 24px -18px rgba(0, 0, 0, 0.9);"),
    # nav scrim (57c52df) - anchored with its unique comment line
    ("\t/* The veil is --scrim, not a literal. MEASURED: the old rule painted\n"
     "\t   rgb(0 0 0 / 0.55) in BOTH themes, while --scrim is theme-aware\n"
     "\t   (0.72 black dark, #1818186b light). The same alpha over a\n"
     "\t   near-black page and a near-white one hides the page by very\n"
     "\t   different amounts - which is the reason --scrim exists at all. */\n"
     "\tbackground: var(--scrim);",
     "\t/* The veil is --scrim, not a literal. MEASURED: the old rule painted\n"
     "\t   rgb(0 0 0 / 0.55) in BOTH themes, while --scrim is theme-aware\n"
     "\t   (0.72 black dark, #1818186b light). The same alpha over a\n"
     "\t   near-black page and a near-white one hides the page by very\n"
     "\t   different amounts - which is the reason --scrim exists at all. */\n"
     "\tbackground: rgb(0 0 0 / 0.55);"),
    # jump-tail lift (d057ffe follow-up / also a hardcoded literal on master)
    ("\t/* The lift is a themed cast, not a fixed black. */\n"
     "\tbox-shadow: 0 2px 8px var(--shadow-float);",
     "\t/* The lift is a themed cast, not a fixed black. */\n"
     "\tbox-shadow: 0 2px 8px rgba(0,0,0,0.3);"),
]


def run_guard():
    p = subprocess.run([sys.executable, GUARD], capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def main():
    backup = CSS + ".mutbak"
    shutil.copy2(CSS, backup)
    original = open(CSS, encoding="utf-8").read()
    try:
        rc, out = run_guard()
        if rc != 0:
            print("FAIL: guard is red on the CURRENT stylesheets")
            print(out)
            return 1
        print("baseline: guard GREEN")

        bad = 0
        for good, mutant in MUTANTS:
            if original.count(good) != 1:
                print("FAIL: anchor occurs %d times, expected 1: %r"
                      % (original.count(good), good[:60]))
                bad += 1
                continue
            open(CSS, "w", encoding="utf-8").write(
                original.replace(good, mutant, 1))
            rc, out = run_guard()
            if rc == 0:
                print("FAIL: guard stayed GREEN with %r" % mutant.strip()[:60])
                bad += 1
            else:
                print("mutant %-60s : guard RED (correct)"
                      % mutant.strip()[-60:])
        if bad:
            return 1
    finally:
        shutil.copy2(backup, CSS)
        os.remove(backup)

    rc, out = run_guard()
    if rc != 0:
        print("FAIL: guard red after restore")
        print(out)
        return 1
    print("restore : guard GREEN again")
    print("MUTATION: OK (guard fails on every reintroduced literal)")
    return 0


if __name__ == "__main__":
    sys.exit(main())