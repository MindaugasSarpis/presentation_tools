"""Every version string in the repo names the same release.

Read from the files, not imported: from a worktree, `slidev_videos` would
import from wherever the editable install points.
"""
import ast
import json
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEMVER = re.compile(r"^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$")
VERSION_PART = r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?"


def version() -> str:
    with (ROOT / "pyproject.toml").open("rb") as f:
        return tomllib.load(f)["project"]["version"]


def test_pyproject_version_is_semver():
    assert SEMVER.match(version())


def test_package_json_matches_pyproject():
    assert json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"] == version()


def test_init_matches_pyproject():
    tree = ast.parse((ROOT / "src/slidev_videos/__init__.py").read_text(encoding="utf-8"))
    found = [n.value.value for n in tree.body if isinstance(n, ast.Assign)
             and any(getattr(t, "id", None) == "__version__" for t in n.targets)]
    assert found == [version()]


def test_readme_install_lines_name_this_version():
    for rel in ("README.md", "packages/stage/README.md", "packages/explain3d/README.md", "packages/course-slides/README.md"):
        tags = re.findall(rf"slidev-videos[@#]v({VERSION_PART})", (ROOT / rel).read_text(encoding="utf-8"))
        assert tags, f"{rel} has no install line"
        assert set(tags) == {version()}, rel


def test_changelog_has_this_version_with_its_packages():
    stage = json.loads((ROOT / "packages/stage/package.json").read_text(encoding="utf-8"))["version"]
    explain3d = json.loads((ROOT / "packages/explain3d/package.json").read_text(encoding="utf-8"))["version"]
    assert SEMVER.match(stage) and SEMVER.match(explain3d)
    changelog = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    if "-" in version():  # a pre-release: "## <version> (unreleased)" until it is tagged, then dated
        section = re.search(rf"^## {re.escape(version())} (?:\(unreleased\)|— \d{{4}}-\d{{2}}-\d{{2}})\n\n(.*)$", changelog, re.M)
        assert section, f"CHANGELOG.md has no '## {version()} (unreleased)' or '## {version()} — YYYY-MM-DD' section"
    else:
        section = re.search(rf"^## v{re.escape(version())} — (\d{{4}}-\d{{2}}-\d{{2}})\n\n(.*)$", changelog, re.M)
        assert section, f"CHANGELOG.md has no dated '## v{version()} — YYYY-MM-DD' section"
    assert section.group(section.lastindex) == (f"slidev-videos {version()} · slidev-addon-stage {stage}"
                                f" · slidev-addon-videos {version()} · slidev-addon-explain3d {explain3d}")


# ---- scripts/check_version.py: the version in the files is the tag's (rc.8 and rc.9 shipped reading rc.7) ----
import importlib.util
import shutil
import subprocess

import pytest

_spec = importlib.util.spec_from_file_location("check_version", ROOT / "scripts/check_version.py")
check_version = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(check_version)


def _tree(tmp_path, version="1.0.0-rc.11", dated=True):
    for rel in ("pyproject.toml", "package.json", "src/slidev_videos/__init__.py", "packages/stage/package.json",
                "packages/explain3d/package.json", "packages/course-slides/package.json", "README.md",
                "packages/stage/README.md", "packages/explain3d/README.md", "packages/course-slides/README.md"):
        (tmp_path / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(ROOT / rel, tmp_path / rel)
    now = check_version.sites(ROOT)["pyproject.toml"][0]
    for rel in check_version.sites(tmp_path):
        p = tmp_path / rel
        p.write_text(p.read_text(encoding="utf-8").replace(now, version), encoding="utf-8")
    head = f"## {version} — 2026-12-23" if dated else f"## {version} (unreleased)"
    (tmp_path / "CHANGELOG.md").write_text(f"# Changelog\n\n{head}\n\nslidev-videos {version}\n", encoding="utf-8")
    return tmp_path


def test_check_version_passes_this_tree_against_itself():
    assert check_version.problems(ROOT) == []


def test_check_version_refuses_a_tag_the_files_do_not_name(tmp_path):
    root = _tree(tmp_path, "1.0.0-rc.7")
    bad = check_version.problems(root, "v1.0.0-rc.9")
    assert any("pyproject.toml reads 1.0.0-rc.7, the tag is v1.0.0-rc.9" in p for p in bad)
    assert any("packages/stage/package.json" in p for p in bad)
    assert any("CHANGELOG.md has no dated" in p for p in bad)
    assert check_version.problems(root, "v1.0.0-rc.7") == []


def test_check_version_wants_a_dated_section_and_one_version_everywhere(tmp_path):
    root = _tree(tmp_path, "1.0.0-rc.11", dated=False)
    assert check_version.problems(root, "v1.0.0-rc.11") == ["CHANGELOG.md has no dated '## 1.0.0-rc.11 — YYYY-MM-DD' section"]
    p = root / "packages/explain3d/package.json"
    p.write_text(p.read_text(encoding="utf-8").replace('"1.0.0-rc.11"', '"1.0.0-rc.10"', 1), encoding="utf-8")
    assert any(x.startswith("1.0.0-rc.10: packages/explain3d/package.json") for x in check_version.problems(root))
    assert check_version.problems(root, "1.0.0-rc.11")[-1].endswith("not a version tag (vX.Y.Z or vX.Y.Z-pre)")


def test_check_version_head_finds_the_version_tags_at_head(tmp_path):
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    run = lambda *a: subprocess.run(["git", "-C", str(tmp_path), *a], check=True, capture_output=True)
    run("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-q", "--allow-empty", "-m", "x")
    run("tag", "v1.0.0-rc.11"); run("tag", "notes")
    assert check_version.head_tags(tmp_path) == ["v1.0.0-rc.11"]
