#!/usr/bin/env python3
"""
N-style plumbing and kit verification.

What this checks, by RUNNING the real tools rather than reading their prose:

  * `scripts/install.sh --styles void,iris,solstice` installs every
    listed style's leaves flat, not just the first, emits a link for each
    non-void style and no link for the base look `void`; an unknown
    style and a path-like style are refused with a message that names
    them; `--styles ""` is byte-identical to the default install.
  * `scripts/make-scoped-entry.mjs` builds a scoped entry for three
    styles, copies the third palette and deltas in, skips `void`, and
    goes stale when the third style's palette changes; a style with no
    delta file is accepted (the leaf is optional), a lane that has not
    landed yet is skipped so a page axis can build, and the installer
    still refuses an unknown name.
  * The kit entry points and the studio page contract, including the
    built pages: three options with aria-pressed, exactly one pressed,
    no radio role, no state class, and no link to a style that has no
    files on disk.
  * The source guards the previous work pinned: the style guard and kit
    stay style-agnostic, and the style toggle is driven by attributes,
    not an author class.

This is stdlib only on purpose: `npm run verify` has to work in the
consumers' checkout, not just where pytest happens to be installed.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
INSTALL = REPO / "scripts" / "install.sh"
GENERATOR = REPO / "scripts" / "make-scoped-entry.mjs"
TMP = Path(tempfile.mkdtemp(prefix="cm-plumbing-"))

PASS = 0
FAILURES: list[tuple[str, str]] = []


def check(name: str, fn) -> None:
    global PASS
    try:
        fn()
    except Exception as exc:  # noqa: BLE001 - a failing check must be named, not a traceback
        FAILURES.append((name, str(exc)))
        print(f"FAIL  {name}\n        {exc}")
    else:
        PASS += 1
        print(f"  ok  {name}")


def read(path: Path) -> str:
    return Path(path).read_text(encoding="utf-8")


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def run(cmd: list[str], cwd: Path | None = None) -> subprocess.CompletedProcess:
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True)


def tree(root: Path) -> dict[str, bytes]:
    """Every file under root, by relative path and bytes - for parity."""
    out: dict[str, bytes] = {}
    for path in sorted(root.rglob("*")):
        if path.is_file():
            out[str(path.relative_to(root))] = path.read_bytes()
    return out


def synth_style(root: Path, name: str, base: str = "iris", *, css: bool = True, font: bool = True) -> None:
    """A style this repo does not ship, derived from a real one by rename.

    The point is that the N=3 cases pass without lane A landing: the
    third style is synthetic, so a green run proves the plumbing handles
    any declared list, not just one that happens to be checked in.
    """
    styles = root / "src" / "styles" / "styles"
    styles.mkdir(parents=True, exist_ok=True)
    for leaf in (["tokens.css", "font.css", "css"] if css else ["tokens.css"]) + (["font.css"] if font and not css else []):
        src = REPO / "src" / "styles" / "styles" / f"{base}.{leaf}"
        if not src.is_file():
            continue
        write(styles / f"{name}.{leaf}", read(src).replace(base, name))


def make_source(root: Path, *, solstice_css: bool = True, solstice_font: bool = True) -> Path:
    """A minimal --from tree: the layers, the runtime, and a synthetic third style.

    install.sh takes the REPOSITORY ROOT as --from (it reads
    $FROM/src/styles), so this returns the root, not `root/src`.
    """
    src = root / "src"
    for name in ("tokens.css", "base.css", "components.css"):
        write(src / "styles" / name, read(REPO / "src" / "styles" / name))
    for name in ("cli-mono.js", "cli-mono-theme-guard.js", "cli-mono-style-guard.js"):
        write(src / "js" / name, read(REPO / "src" / "js" / name))
    synth_style(root, "iris", base="iris")
    synth_style(root, "solstice", css=solstice_css, font=solstice_font)
    return root


def install(target: Path, source: Path, styles: str | None) -> subprocess.CompletedProcess:
    cmd = ["bash", str(INSTALL), str(target), "--from", str(source)]
    if styles is not None:
        cmd += ["--styles", styles]
    return run(cmd)


def make_generator_tree(root: Path, *, solstice_css: bool = True, solstice_font: bool = True) -> Path:
    """A temp copy of the generator with the same hardcoded ROOT layout.

    The generator reads styles from its own repository, not from
    --style-dir, so the N=3 cases run against a temp repo that carries a
    synthetic solstice rather than against the real (possibly absent)
    studio directory.
    """
    write(root / "scripts" / "make-scoped-entry.mjs", read(GENERATOR))
    for name in ("tokens.css", "base.css", "components.css"):
        write(root / "src" / "styles" / name, read(REPO / "src" / "styles" / name))
    for leaf in ("tokens.css", "font.css", "css"):
        write(root / "src" / "styles" / "styles" / f"iris.{leaf}", read(REPO / "src" / "styles" / "styles" / f"iris.{leaf}"))
    synth_style(root, "solstice", css=solstice_css, font=solstice_font)
    return root


def scoped_entry(root: Path, styles: str, out: Path, *, extra: list[str] | None = None) -> subprocess.CompletedProcess:
    # The components path also sets the style directory (the generator's
    # default), so no --style-dir: the emitted imports match the temp
    # layout, which mirrors a consumer's `src/styles/<name>.tokens.css`.
    cmd = [
        "node",
        str(root / "scripts" / "make-scoped-entry.mjs"),
        "--out",
        str(out),
        "--components",
        "src/styles/components.css",
        "--styles",
        styles,
    ]
    if extra:
        cmd += extra
    return run(cmd, cwd=root)


def append_to_doc_block(css: str, name: str, declaration: str) -> str:
    """Add one declaration inside a style's dark document block."""
    # Search from the first rule that starts the block, not the first
    # textual mention: the header documents the selector in a comment.
    pattern = re.compile(
        r"^:root\[data-cm-style='" + re.escape(name) + r"'\]:not\(\[data-theme='light'\]\)",
        re.M,
    )
    match = pattern.search(css)
    if not match:
        raise AssertionError(f"the {name} document block is missing")
    brace = css.find("{", match.start())
    depth = 0
    for i in range(brace, len(css)):
        if css[i] == "{":
            depth += 1
        elif css[i] == "}":
            depth -= 1
            if depth == 0:
                return css[:i] + f"\n\t{declaration}" + css[i:]
    raise AssertionError("the document block is not closed")


# --------------------------------------------------------------------------
# installer
# --------------------------------------------------------------------------


def test_install_n_styles_copies_every_leaf_and_skips_void() -> None:
    with tempfile.TemporaryDirectory(dir=TMP) as td:
        root = Path(td)
        src = make_source(root)
        target = root / "target"
        r = install(target, src, "void,iris,solstice")
        assert r.returncode == 0, r.stderr
        cli = target / "src" / "styles" / "cli-mono"
        assert cli.is_dir(), "the flat style directory is missing"
        for name in ("iris", "solstice"):
            for leaf in ("tokens.css", "font.css", "css"):
                copied = cli / f"{name}.{leaf}"
                assert copied.is_file(), f"{name}.{leaf} was not installed"
                assert copied.read_bytes() == (src / "src/styles/styles" / f"{name}.{leaf}").read_bytes(), \
                    f"{name}.{leaf} is not byte-identical to the source"
        assert not list(cli.glob("void.*")), "void has no style leaves and must not be copied"
        out = r.stdout
        assert "/cli-mono/solstice.tokens.css" in out, "the load order does not link solstice"
        assert "/cli-mono/solstice.css" in out, "the load order does not link solstice.css"
        assert "/cli-mono/void.tokens.css" not in out, "void leaked a stylesheet link"
        assert "/cli-mono/void.css" not in out, "void leaked a stylesheet link"


def test_install_refusals_and_default_parity() -> None:
    with tempfile.TemporaryDirectory(dir=TMP) as td:
        root = Path(td)
        src = make_source(root)
        unknown = install(root / "unknown", src, "void,iris,not-a-style")
        assert unknown.returncode != 0, "an unknown style was accepted"
        assert "no such style: not-a-style" in unknown.stderr, unknown.stderr[-400:]
        pathy = install(root / "path", src, "void,iris,../../etc")
        assert pathy.returncode != 0, "a path-like style was accepted"
        assert "not a path" in pathy.stderr.lower(), pathy.stderr[-400:]
        default = install(root / "default", src, None)
        empty = install(root / "empty", src, "")
        assert default.returncode == 0, default.stderr
        assert empty.returncode == 0, empty.stderr
        assert tree(root / "default") == tree(root / "empty"), \
            "--styles \"\" is not byte-identical to the default install"


# --------------------------------------------------------------------------
# scoped entry
# --------------------------------------------------------------------------


def test_scoped_entry_n_styles_copies_palette_and_deltas() -> None:
    with tempfile.TemporaryDirectory(dir=TMP) as td:
        root = Path(td)
        make_generator_tree(root)
        out = root / "out.css"
        r = scoped_entry(root, "void,iris,solstice", out)
        assert r.returncode == 0, r.stderr
        text = read(out)
        for name in ("iris", "solstice"):
            assert f'@import "src/styles/{name}.tokens.css";' in text, f"{name}.tokens.css was not imported"
            assert f'@import "src/styles/{name}.font.css";' in text, f"{name}.font.css was not imported"
        assert ":root[data-cm-style='solstice']:not([data-theme='light'])" in text, \
            "the third style's palette was not inlined"
        assert "solstice component deltas" in text, \
            "the third style's deltas were not inlined"
        delta = read(root / "src/styles/styles/solstice.css")
        delta_body = re.sub(r"/\*[\s\S]*?\*/", "", delta).strip()
        assert delta_body, "the synthetic solstice delta is empty"
        assert delta_body in text.split("solstice component deltas", 1)[1], \
            "the third style's delta file was not inlined after components.css"
        assert '@import "src/styles/void' not in text, "void was imported"
        assert ":root[data-cm-style='void']" not in text, "void was inlined as a palette"
        check = run(
            [
                "node",
                str(root / "scripts" / "make-scoped-entry.mjs"),
                "--check",
                str(out),
                "--components",
                "src/styles/components.css",
                "--styles",
                "void,iris,solstice",
            ],
            cwd=root,
        )
        assert check.returncode == 0, check.stderr
        assert "in sync" in check.stdout, check.stdout[-400:]

        # A palette change must be visible to --check; this is the
        # drift guard, not a snapshot test.
        tokens = root / "src" / "styles" / "styles" / "solstice.tokens.css"
        write(tokens, append_to_doc_block(read(tokens), "solstice", "--cm-plumbing-canary: 1;"))
        stale = run(
            [
                "node",
                str(root / "scripts" / "make-scoped-entry.mjs"),
                "--check",
                str(out),
                "--components",
                "src/styles/components.css",
                "--styles",
                "void,iris,solstice",
            ],
            cwd=root,
        )
        assert stale.returncode != 0, "a changed third palette was not detected as stale"
        assert "STALE" in stale.stderr, stale.stderr[-400:]


def test_scoped_entry_optional_delta_and_missing_style() -> None:
    # A style that ships tokens+font but no delta is a valid second look:
    # the entry imports its palette and font and inlines nothing extra.
    with tempfile.TemporaryDirectory(dir=TMP) as td:
        root = Path(td)
        make_generator_tree(root, solstice_css=False)
        out = root / "out.css"
        r = scoped_entry(root, "void,iris,solstice", out)
        assert r.returncode == 0, r.stderr
        text = read(out)
        assert '@import "src/styles/solstice.tokens.css";' in text
        assert '@import "src/styles/solstice.font.css";' in text
        assert "solstice: component deltas" not in text, \
            "a missing delta file was inlined or reported as one"

    # A lane that has not landed yet is skipped, not fatal: the page axis
    # may name studio before its files exist. The installer, which has a
    # real source tree and no pending lane, still refuses an unknown name.
    with tempfile.TemporaryDirectory(dir=TMP) as td:
        root = Path(td)
        make_generator_tree(root)  # iris + solstice, no studio
        out = root / "out.css"
        r = scoped_entry(root, "void,iris,studio", out)
        assert r.returncode == 0, r.stderr
        text = read(out)
        assert "src/styles/iris.tokens.css" in text
        assert "src/styles/studio" not in text, \
            "a missing lane was emitted as if it existed"
        assert "data-cm-style='studio'" not in text, \
            "a missing lane contributed a palette"


# --------------------------------------------------------------------------
# kit and pages
# --------------------------------------------------------------------------


def test_kit_entry_points_and_page_contract() -> None:
    css = read(REPO / "src" / "styles" / "studio" / "kit.css")
    assert re.sub(r"/\*[\s\S]*?\*/", "", css).strip() == "", "kit.css has rules outside its header comment"
    assert "@import" in css and "one" in css, "kit.css does not tell the integrator to add one import per component"

    js = read(REPO / "src" / "js" / "studio" / "kit.js")
    assert "iris" not in js, "kit.js names a style; the kit must stay style-agnostic"
    harness = TMP / "kit-check.js"
    write(
        harness,
        "global.window = { cliMono: { runtime: 'kept' } };\n"
        + js
        + "\n"
        + "if (window.cliMono.runtime !== 'kept') process.exit(1);\n"
        + "if (!window.cliMono.studio || typeof window.cliMono.studio !== 'object') process.exit(2);\n",
    )
    r = run(["node", str(harness)])
    assert r.returncode == 0, r.stderr or r.stdout

    page = read(REPO / "src" / "astro" / "studio" / "StudioPage.astro")
    assert "STUDIO_STYLES" in page and "'void', 'iris', 'studio'" in page, \
        "StudioPage does not offer the three styles to Head"
    runtime = page.index('src="../../js/cli-mono.js"')
    kit = page.index('src="../../js/studio/kit.js"')
    assert runtime != -1 and kit != -1 and runtime < kit, "kit.js must load after the runtime"
    assert "../../styles/studio/kit.css" in page, "StudioPage does not load the kit sheet"
    assert not re.search(r"import\s+[^;]*kit\.js", page), "kit.js is imported in frontmatter, which the runtime tree-shakes"

    index = read(REPO / "src" / "pages" / "studio" / "index.astro")
    assert re.search(r"import\.meta\.glob\(\s*'[^']+\.astro'", index), "the studio index does not discover screens with a glob"
    assert "No studio screens yet" in index, "the studio index has no empty state"

    for rel in (
        "src/pages/[...family].astro",
        "src/pages/testing.astro",
        "src/pages/compare/[...family].astro",
    ):
        src = read(REPO / rel)
        assert "void,iris,studio" in src, f"{rel} does not declare the three-style axis"


def test_built_pages() -> None:
    dist = REPO / "dist"
    if not (dist / "studio" / "index.html").is_file():
        raise AssertionError("dist/ is missing or stale - run `npm run verify` (it builds first)")

    studio = read(dist / "studio" / "index.html")
    assert 'data-cm-styles="void,iris,studio"' in studio, "the studio page does not offer the three styles"
    opts = re.findall(r'<button\b[^>]*data-testid="style-toggle\.option"[^>]*>', studio)
    ids = re.findall(r'data-id="([^"]+)"', " ".join(opts))
    assert ids == ["void", "iris", "studio"], f"options are {ids}, expected void,iris,studio"
    assert sum('aria-pressed="true"' in tag for tag in opts) == 1, \
        "exactly one option must be pressed"
    assert "role=\"radio\"" not in studio and "aria-checked" not in studio, \
        "the toggle must be buttons with aria-pressed, not radio inputs"
    for tag in opts:
        assert "is-pressed" not in tag and "is-active" not in tag and "aria-checked" not in tag, \
            f"the toggle carries a state class/attribute: {tag[:200]}"
    # studio is optional: the page must not link files that do not exist.
    assert "studio.tokens.css" not in studio and "studio.css" not in studio, \
        "the studio page linked a style whose files are not on disk"

    compare_pages = sorted((dist / "compare").glob("*/index.html"))
    assert compare_pages, "no built compare page"
    compare = read(compare_pages[0])
    frames = re.findall(r"<iframe\b[^>]*>", compare)
    assert len(frames) == 3, f"{compare_pages[0].relative_to(dist)}: {len(frames)} frames, want 3"
    seq = [re.search(r"\?cm-style=([\w-]+)", f).group(1) if re.search(r"\?cm-style=([\w-]+)", f) else None for f in frames]
    assert seq == ["void", "iris", "studio"], f"compare frames are {seq}, expected void,iris,studio"
    assert "--compareTracks: 3" in compare, "the compare grid still asks for a different track count"

    showcase = read(dist / "index.html")
    assert 'data-cm-styles="void,iris,studio"' in showcase, "the showcase does not offer the three styles"
    show_opts = re.findall(r'data-id="([^"]+)"', " ".join(
        re.findall(r'<button\b[^>]*data-testid="style-toggle\.option"[^>]*>', showcase)
    ))
    assert show_opts == ["void", "iris", "studio"], f"showcase options are {show_opts}"


# --------------------------------------------------------------------------
# source guards
# --------------------------------------------------------------------------


def test_source_guards() -> None:
    def code_without_block_comments(text: str) -> str:
        return re.sub(r"/\*[\s\S]*?\*/", "", text)

    guard = read(REPO / "src" / "js" / "cli-mono-style-guard.js")
    assert "iris" not in code_without_block_comments(guard), \
        "the style guard names a style in its code; it must be style-agnostic"
    assert "iris" not in read(REPO / "src" / "js" / "studio" / "kit.js"), \
        "kit.js names a style; the kit must stay style-agnostic"

    js = read(REPO / "src" / "js" / "cli-mono.js")
    start = js.find("var STYLE_TOGGLE_SEL")
    func = js.find("function syncStyleToggles", start)
    assert start != -1 and func != -1 and func > start, "the style toggle block is missing"
    end = js.find("\n\tfunction ", func + 1)
    assert end != -1, "the style toggle function is not followed by another function"
    sync = js[start:end]
    assert "aria-pressed" in sync, "the style toggle does not expose its state with aria-pressed"
    assert "classList" not in sync, "the style toggle carries an author class instead of the attribute"

    # The segmented group's key layer lives in init(); it must be in the
    # same function that binds the group, not a separate document listener.
    group = js.find('root.querySelectorAll(\'[data-testid="style-toggle"]\').forEach')
    keys = js.find("syncStyleToggles();", group)
    assert group != -1 and keys != -1 and keys > group, "the style toggle group listener is missing"
    keys = js[group:keys]
    for key in ("ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End", "Enter", "Spacebar"):
        assert key in keys, f"the style toggle does not handle {key}"


def main() -> int:
    print(f"oem-ui plumbing verification — {REPO}")
    print(f"scratch: {TMP}")
    tests = [
        ("install: --styles void,iris,solstice copies every leaf and skips void", test_install_n_styles_copies_every_leaf_and_skips_void),
        ("install: unknown/path styles refuse, --styles '' equals the default", test_install_refusals_and_default_parity),
        ("scoped entry: three styles, palette+deltas inlined, void skipped, stale detected", test_scoped_entry_n_styles_copies_palette_and_deltas),
        ("scoped entry: optional delta file and a missing lane is skipped", test_scoped_entry_optional_delta_and_missing_style),
        ("kit and page contract: entry points, load order, three-style axis", test_kit_entry_points_and_page_contract),
        ("built pages: three options/frames, one pressed, no state class, no optional links", test_built_pages),
        ("source guards: style-agnostic guard/kit, attribute-driven toggle", test_source_guards),
    ]
    for name, fn in tests:
        check(name, fn)
    print(f"\n{PASS} passed, {len(FAILURES)} failed")
    if FAILURES:
        print("\nfailures:")
        for name, why in FAILURES:
            print(f"  - {name}: {why}")
        return 1
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    finally:
        shutil.rmtree(TMP, ignore_errors=True)