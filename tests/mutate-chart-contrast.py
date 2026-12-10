#!/usr/bin/env python3
"""mutate-chart-contrast.py - prove the guard can fail.

A guard that has never been seen red is not a guard. This reverts each
chart tone in turn to its pre-floor value, in EVERY block that declares
that theme's ramp (the document root and the scoped void subtree must
move together, or the guard would still see one clean block), asserts
the guard goes red, then restores the file and asserts it is green.

The old values are the pre-fix ramp from the commit that added the
3:1 floor: in the dark ramp the faintest tone was #525252 (2.23:1 on
--panel-nested), and in the light ramp #999999 (2.41:1). Reverting a
middle tone also breaks the 1.30 adjacent-separation rule, so each of
the three tones per theme is a real mutant, not a rounding edge.

Usage: python3 tests/mutate-chart-contrast.py
"""
import os
import re
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TOKENS = os.path.join(ROOT, "src", "styles", "tokens.css")
GUARD = os.path.join(HERE, "verify-chart-contrast.py")

# theme -> token -> value before the floor was enforced
OLD = {
    "dark": {
        "chart-c3": "#8a8a8a",
        "chart-c4": "#6b6b6b",
        "chart-c5": "#525252",
    },
    "light": {
        "chart-c3": "#5f5f5f",
        "chart-c4": "#7d7d7d",
        "chart-c5": "#999999",
    },
}


def top_level_blocks(css):
    """Return (selector, body, body_start, body_end) per top-level block.

    Comment- and string-aware: a brace inside a comment or a string must
    not move a block boundary, or every block after it is misread.
    """
    out = []
    depth = 0
    block_start = 0
    body_start = None
    i = 0
    n = len(css)
    while i < n:
        ch = css[i]
        if ch == "/" and i + 1 < n and css[i + 1] == "*":
            j = css.find("*/", i + 2)
            i = n if j < 0 else j + 2
            continue
        if ch in "\"'":
            quote = ch
            i += 1
            while i < n and css[i] != quote:
                if css[i] == "\\":
                    i += 1
                i += 1
            i += 1
            continue
        if ch == "{":
            if depth == 0:
                body_start = i + 1
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0 and body_start is not None:
                out.append((css[block_start:body_start - 1],
                            css[body_start:i], body_start, i))
                block_start = i + 1
                body_start = None
        i += 1
    return out


def apply_mutation(css, theme, token, old):
    """Replace the token's value in every block of `theme`; None if absent."""
    edits = []
    for sel, body, start, end in top_level_blocks(css):
        if ("light" in sel.lower()) != (theme == "light"):
            continue
        if "--%s:" % token not in body:
            continue
        new_body, n = re.subn(
            r"--%s:\s*#[0-9a-fA-F]{3,6}\s*;" % token,
            "--%s: %s;" % (token, old), body, count=1)
        if n != 1:
            return None
        edits.append((start, end, new_body))
    if not edits:
        return None
    # Apply from the end so the earlier offsets stay valid.
    for start, end, new_body in reversed(edits):
        css = css[:start] + new_body + css[end:]
    return css


def run_guard():
    p = subprocess.run([sys.executable, GUARD], capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


def main():
    backup = TOKENS + ".mutbak"
    shutil.copy2(TOKENS, backup)
    original = open(TOKENS, encoding="utf-8").read()
    try:
        rc, out = run_guard()
        if rc != 0:
            print("FAIL: guard is red on the CURRENT tokens (should be green)")
            print(out)
            return 1
        print("baseline: guard GREEN on current tokens")

        bad = 0
        try:
            for theme, tokens in OLD.items():
                for token, old in tokens.items():
                    mutated = apply_mutation(original, theme, token, old)
                    if mutated is None:
                        print("FAIL: %s %s not found in a %s block"
                              % (theme, token, theme))
                        bad += 1
                        continue
                    open(TOKENS, "w", encoding="utf-8").write(mutated)
                    rc, out = run_guard()
                    if rc == 0:
                        print("FAIL: guard stayed GREEN with %s %s reverted "
                              "to %s" % (theme, token, old))
                        bad += 1
                    else:
                        print("mutant %-5s %-9s -> %-8s : guard RED (correct)"
                              % (theme, token, old))
        finally:
            shutil.copy2(backup, TOKENS)
            os.remove(backup)

        rc, out = run_guard()
        if rc != 0:
            print("FAIL: guard red after restore")
            print(out)
            return 1
        print("restore : guard GREEN again")

        if bad:
            return 1
        print("MUTATION: OK (guard fails on every reverted tone)")
        return 0
    finally:
        if os.path.exists(backup):
            shutil.copy2(backup, TOKENS)
            os.remove(backup)


if __name__ == "__main__":
    sys.exit(main())