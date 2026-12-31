#!/usr/bin/env python3
"""Check that the version in the files is the tag's: scripts/check_version.py [TAG | --head]

The rc.8 and rc.9 tags shipped with every file still reading 1.0.0-rc.7: a deck
that pinned rc.9 saw rc.7 in `slidev-videos --version` and in its lockfile. Run
this before `git tag -a vX.Y.Z…` (and CI runs it with --head):

    python scripts/check_version.py v1.0.0-rc.11

It reads, never imports, the version sites: pyproject.toml, package.json,
src/slidev_videos/__init__.py, packages/stage/package.json,
packages/explain3d/package.json, packages/course-slides/package.json and the
install lines of README.md, packages/stage/README.md,
packages/explain3d/README.md and packages/course-slides/README.md. All must name one
version, and with a TAG that version is the tag's (less its "v"), and
CHANGELOG.md has its dated section (`## 1.0.0-rc.11 — YYYY-MM-DD`, or
`## v1.2.0 — YYYY-MM-DD` for a release).

--head: the tags at HEAD that look like versions (none: the files are checked
against each other only). No argument: the files against each other.

Exit codes: 0 all agree, 1 a mismatch (each printed), 2 bad usage.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VERSION = r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?"
TAG = re.compile(rf"^v({VERSION})$")
INSTALL_LINE = re.compile(rf"slidev-videos[@#]v({VERSION})")
INSTALL_DOCS = ("README.md", "packages/stage/README.md", "packages/explain3d/README.md", "packages/course-slides/README.md")
PACKAGES = ("package.json", "packages/stage/package.json", "packages/explain3d/package.json", "packages/course-slides/package.json")


def sites(root: Path = ROOT) -> dict[str, list[str]]:
    """file → the versions it names (one for a manifest, one per install line in a README)."""
    out: dict[str, list[str]] = {}
    with (root / "pyproject.toml").open("rb") as f:
        out["pyproject.toml"] = [tomllib.load(f)["project"]["version"]]
    for rel in PACKAGES:
        out[rel] = [json.loads((root / rel).read_text(encoding="utf-8"))["version"]]
    init = (root / "src/slidev_videos/__init__.py").read_text(encoding="utf-8")
    out["src/slidev_videos/__init__.py"] = re.findall(rf'^__version__\s*=\s*"({VERSION})"', init, re.M)
    for rel in INSTALL_DOCS:
        out[rel] = INSTALL_LINE.findall((root / rel).read_text(encoding="utf-8"))
    return out


def problems(root: Path = ROOT, tag: str | None = None) -> list[str]:
    """What disagrees: each a line. tag: 'vX.Y.Z[-pre]' or None."""
    found = sites(root)
    bad = [f"{rel}: no version found" for rel, vs in found.items() if not vs]
    versions = sorted({v for vs in found.values() for v in vs})
    if len(versions) > 1:
        for v in versions:
            bad.append(f"{v}: {', '.join(rel for rel, vs in found.items() if v in vs)}")
    if tag is None:
        return bad
    m = TAG.match(tag)
    if not m:
        return bad + [f"{tag}: not a version tag (vX.Y.Z or vX.Y.Z-pre)"]
    want = m.group(1)
    for rel, vs in found.items():
        if vs and set(vs) != {want}:
            bad.append(f"{rel} reads {', '.join(sorted(set(vs)))}, the tag is {tag}")
    changelog = (root / "CHANGELOG.md").read_text(encoding="utf-8")
    head = rf"^## v?{re.escape(want)} — \d{{4}}-\d{{2}}-\d{{2}}$"
    if not re.search(head, changelog, re.M):
        bad.append(f"CHANGELOG.md has no dated '## {want} — YYYY-MM-DD' section")
    return bad


def head_tags(root: Path = ROOT) -> list[str]:
    out = subprocess.run(["git", "tag", "--points-at", "HEAD"], cwd=root, capture_output=True, text=True, check=True).stdout
    return [t for t in out.split() if TAG.match(t)]


def main(argv: list[str]) -> int:
    if len(argv) > 1 or (argv and argv[0].startswith("-") and argv[0] != "--head"):
        print(__doc__.split("\n\n")[0], file=sys.stderr)
        return 2
    tags = head_tags() if argv == ["--head"] else argv or [None]
    bad = [p for t in (tags or [None]) for p in problems(ROOT, t)]
    for p in bad:
        print(f"check_version: {p}", file=sys.stderr)
    if not bad:
        v = sites()["pyproject.toml"][0]
        print(f"check_version: every file reads {v}" + (f"; the tag{'s' if len(tags) > 1 else ''} {', '.join(t for t in tags if t)} agree" if tags and tags[0] else ""))
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
