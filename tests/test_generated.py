"""Generated entries (`generated = true`): the stage's recorded plates, which have no raw.

`talk record --plates` writes them into the manifest. sync, encode and fetch
leave them alone and check accepts them unreferenced in the deck; publish,
pull and preflight carry them like any clip, so the release, the venue
bundle and the preflight see what the live fallback will play.
"""
import json
import pathlib
import types

import pytest

from slidev_videos import config, pipeline
from test_prune_only import FakeGh, fake, run  # noqa: F401  (fake is a fixture)

MANIFEST = '''[[videos]]
name = "a.mp4"
profile = "standard"

# >>> plates
[[videos]]
name      = "03-plate.mp4"
profile   = "remux"
used_in   = ["slide 3"]
generated = true
# <<< plates
'''
H264 = {"streams": [{"codec_type": "video", "codec_name": "h264", "width": 1920, "height": 1080}],
        "format": {"bit_rate": "2000000", "duration": "26"}}


def make_talk(root, local=("a.mp4", "03-plate.mp4"), raw=("a.mp4",), source_remote=False):
    (root / "videos" / "raw").mkdir(parents=True)
    (root / "public" / "videos").mkdir(parents=True)
    (root / "videos.toml").write_text(
        '[defaults]\nrepo = "o/r"\nrelease_tag = "videos-t"\nshared = false\n'
        + ('source_remote = "gdrive:raw"\n' if source_remote else ""), encoding="utf-8")
    (root / "videos" / "manifest.toml").write_text(MANIFEST, encoding="utf-8")
    for n in local:
        (root / "public" / "videos" / n).write_bytes(b"x" * 10)
    for n in raw:
        (root / "videos" / "raw" / n).write_bytes(b"r" * 20)
    (root / "deck.md").write_text('<VideoPlayer src="a.mp4" />\n', encoding="utf-8")
    pipeline._init_paths(config.load_project(str(root)))
    return root


def test_the_manifest_reads_generated(tmp_path):
    make_talk(tmp_path)
    _, videos = pipeline.load_manifest()
    assert [(v.name, v.generated) for v in videos] == [("a.mp4", False), ("03-plate.mp4", True)]


def test_encode_leaves_a_generated_entry_alone(tmp_path, monkeypatch, capsys):
    root = make_talk(tmp_path)
    seen = []
    monkeypatch.setattr(pipeline, "_tools", lambda: types.SimpleNamespace(ffmpeg="ffmpeg", ffprobe="ffprobe"))
    monkeypatch.setattr(pipeline, "_encode_one", lambda v, force, edge: (seen.append(v.name), (v, "skipped", 20, 10))[1])
    assert run(root, "encode") == 0
    assert seen == ["a.mp4"]
    assert "~ 03-plate.mp4: generated (recorded by the stage), nothing to encode" in capsys.readouterr().out
    assert run(root, "encode", "--only", "03-plate.mp4") == 0      # named alone: nothing to do, not an error
    assert seen == ["a.mp4"]
    assert run(root, "encode", "--only", "nothing.mp4") == 2


def test_sync_never_asks_the_remote_for_a_generated_raw(tmp_path, monkeypatch):
    root = make_talk(tmp_path, source_remote=True)
    calls = []
    monkeypatch.setattr(pipeline.shutil, "which", lambda name: f"/usr/bin/{name}")
    monkeypatch.setattr(pipeline.subprocess, "call", lambda cmd, *a, **k: (calls.append(cmd), 0)[1])
    assert run(root, "sync", "--dry-run") == 0
    (cmd,) = calls
    assert "/a.mp4" in cmd and "/03-plate.mp4" not in cmd


def test_fetch_refuses_a_generated_name(tmp_path, monkeypatch, capsys):
    root = make_talk(tmp_path)
    monkeypatch.setattr(pipeline.shutil, "which", lambda name: f"/usr/bin/{name}")
    assert run(root, "fetch", "https://example.org/x", "--name", "03-plate") == 2
    assert "generated" in capsys.readouterr().err
    assert (root / "videos" / "manifest.toml").read_text() == MANIFEST


def test_check_accepts_a_generated_entry_the_deck_never_references(tmp_path, capsys):
    root = make_talk(tmp_path)
    assert run(root, "check") == 0
    assert "UNUSED MANIFEST" not in capsys.readouterr().out


def test_check_names_the_recorder_for_a_plate_that_is_nowhere(tmp_path, monkeypatch, capsys):
    root = make_talk(tmp_path, local=("a.mp4",))
    monkeypatch.setattr(pipeline.shutil, "which", lambda name: None)      # no gh: no release to look at
    assert run(root, "check") == 1
    out = capsys.readouterr().out
    assert "MISSING LOCAL:    03-plate.mp4" in out and "talk record" in out and "videos:sync" not in out


def test_check_does_not_miss_a_raw_for_a_generated_entry(tmp_path, capsys):
    root = make_talk(tmp_path)
    assert run(root, "check") == 0
    assert "raw not synced" not in capsys.readouterr().out


def test_publish_only_carries_a_generated_plate(tmp_path, fake):
    root = make_talk(tmp_path)
    gh = fake({"a.mp4": 10})
    assert run(root, "publish", "--only", "03-plate.mp4") == 0
    (upload,) = gh.gh("upload")
    assert upload[-2:] == [str(root / "public" / "videos" / "03-plate.mp4"), "--clobber"]


def test_pull_downloads_a_generated_plate(tmp_path, fake):
    root = make_talk(tmp_path, local=("a.mp4",))
    gh = fake({"a.mp4": 10, "03-plate.mp4": 10})
    assert run(root, "pull") == 0
    (download,) = gh.gh("download")
    assert "03-plate.mp4" in download


def test_preflight_probes_the_plates_too(tmp_path, monkeypatch, capsys):
    root = make_talk(tmp_path)
    monkeypatch.setattr(pipeline, "_probe_media", lambda src: H264)
    monkeypatch.setattr(pipeline, "_release_assets", lambda *a: (None, None))
    assert pipeline.main(["--project", str(root), "preflight", "--json", "--no-loudness"]) == 0
    report = json.loads(capsys.readouterr().out)
    assert report["total"] == 2 and [c["name"] for c in report["clips"]] == ["03-plate.mp4", "a.mp4"]


def test_frames_has_nothing_to_cut_for_a_plate(tmp_path, capsys):
    root = make_talk(tmp_path)
    assert run(root, "frames", "--only", "03-plate.mp4") == 0
    assert "not referenced by the deck" in capsys.readouterr().out


class DatedGh(FakeGh):
    """FakeGh whose release listing carries each asset's upload time (`updatedAt`), as gh's does."""

    def __init__(self, assets, updated):
        super().__init__(assets)
        self.updated = updated

    def run(self, cmd, *a, **k):
        if cmd[:3] == ["gh", "release", "view"] and "--json" in cmd:
            self.calls.append(list(cmd))
            listing = {"assets": [{"name": n, "size": s, "url": f"https://x/{n}", "id": i, "updatedAt": self.updated}
                                  for i, (n, s) in enumerate(self.assets.items())]}
            return types.SimpleNamespace(returncode=0, stdout=json.dumps(listing), stderr="")
        return super().run(cmd, *a, **k)


@pytest.fixture
def dated(monkeypatch):
    def install(assets, updated="2026-12-16T10:00:00Z"):
        gh = DatedGh(assets, updated)
        monkeypatch.setattr(pipeline.subprocess, "run", gh.run)
        monkeypatch.setattr(pipeline.subprocess, "call", gh.call)
        monkeypatch.setattr(pipeline.shutil, "which", lambda name: f"/usr/bin/{name}")
        return gh
    return install


def _at(path, iso):
    import datetime
    import os
    t = datetime.datetime.fromisoformat(iso).timestamp()
    os.utime(path, (t, t))


def test_pull_keeps_a_newer_local_plate(tmp_path, dated, capsys):
    """T5 (the LPPM harvest): a second worktree's videos:pull replaced the plates just recorded with the release's."""
    root = make_talk(tmp_path)
    plate = root / "public" / "videos" / "03-plate.mp4"
    # recorded after the release's was uploaded, not yet published: kept, and said so
    _at(plate, "2026-12-16T12:00:00+00:00")
    gh = dated({"a.mp4": 10, "03-plate.mp4": 8})
    assert run(root, "pull") == 0
    assert gh.gh("download") == []
    out = capsys.readouterr().out
    assert "~ 03-plate.mp4: kept, the local plate is newer than the release's: written 2026-12-16 12:00 UTC, after the release's was uploaded (2026-12-16 10:00 UTC)" in out
    assert "videos:publish --only 03-plate.mp4" in out
    assert plate.read_bytes() == b"x" * 10

    # older than the release's upload: the release's take comes down
    _at(plate, "2026-12-15T12:00:00+00:00")
    gh = dated({"a.mp4": 10, "03-plate.mp4": 12})
    assert run(root, "pull") == 0
    (download,) = gh.gh("download")
    assert "03-plate.mp4" in download
    assert plate.read_bytes() == b"r" * 12
    plate.write_bytes(b"x" * 10)

    # older by its time, but the take videos/plates.json records (its size): kept
    (root / "videos" / "plates.json").write_text(json.dumps({"fingerprint": "f", "slides": [3], "bytes": {"03-plate.mp4": 10}}), encoding="utf-8")
    gh = dated({"a.mp4": 10, "03-plate.mp4": 12})
    assert run(root, "pull") == 0
    assert gh.gh("download") == []
    assert "kept, the local plate is newer than the release's: it is the take videos/plates.json records (10 B; the release's is 12 B)" in capsys.readouterr().out

    # --force takes the release's
    gh = dated({"a.mp4": 10, "03-plate.mp4": 12})
    assert run(root, "pull", "--force") == 0
    assert any("03-plate.mp4" in d for d in gh.gh("download"))

    # a clip is not a plate: a newer local clip of another size is replaced, as before
    _at(root / "public" / "videos" / "a.mp4", "2026-12-20T12:00:00+00:00")
    gh = dated({"a.mp4": 11, "03-plate.mp4": 10})
    assert run(root, "pull") == 0
    (download,) = gh.gh("download")
    assert "a.mp4" in download


def test_pull_no_plates_leaves_the_plates_alone(tmp_path, dated, capsys):
    root = make_talk(tmp_path, local=("a.mp4",))
    gh = dated({"a.mp4": 11, "03-plate.mp4": 10})
    assert run(root, "pull", "--no-plates") == 0
    (download,) = gh.gh("download")
    assert "a.mp4" in download and "03-plate.mp4" not in download
    assert "~ 1 plate(s) left as they are (--no-plates): 03-plate.mp4" in capsys.readouterr().out
    assert not (root / "public" / "videos" / "03-plate.mp4").exists()
    # only plates asked for: nothing to pull
    gh = dated({"a.mp4": 11, "03-plate.mp4": 10})
    assert run(root, "pull", "--no-plates", "--only", "03-plate.mp4") == 0
    assert gh.calls == []


def test_pull_replaces_a_truncated_plate_newer_than_the_release(tmp_path, dated, capsys):
    """An interrupted download leaves a short file written after the upload: not a newer take."""
    root = make_talk(tmp_path)
    plate = root / "public" / "videos" / "03-plate.mp4"
    _at(plate, "2026-12-16T12:00:00+00:00")                     # 10 B, after the 12 B asset's upload
    gh = dated({"a.mp4": 10, "03-plate.mp4": 12})
    assert run(root, "pull") == 0
    (download,) = gh.gh("download")
    assert "03-plate.mp4" in download
    assert "kept" not in capsys.readouterr().out
    assert plate.read_bytes() == b"r" * 12


def test_pull_downloads_beside_the_file_and_moves_it_only_when_gh_succeeds(tmp_path, dated, monkeypatch):
    root = make_talk(tmp_path)
    web = root / "public" / "videos"
    plate = web / "03-plate.mp4"
    _at(plate, "2026-12-15T12:00:00+00:00")
    gh = dated({"a.mp4": 10, "03-plate.mp4": 12})

    def interrupted(cmd, *a, **k):                            # gh writes part of the file, then fails
        gh.calls.append(list(cmd))
        d = pathlib.Path(cmd[cmd.index("--dir") + 1])
        assert d.parent == web and d.name.startswith(".pull-")   # a temporary in the same directory
        (d / "03-plate.mp4").write_bytes(b"r" * 3)
        return 1
    monkeypatch.setattr(pipeline.subprocess, "call", interrupted)
    assert run(root, "pull") == 1
    assert plate.read_bytes() == b"x" * 10                    # the old file, whole
    assert sorted(p.name for p in web.iterdir()) == ["03-plate.mp4", "a.mp4"]   # no temporary left

    monkeypatch.setattr(pipeline.subprocess, "call", gh.call)
    assert run(root, "pull") == 0
    assert plate.read_bytes() == b"r" * 12
    assert sorted(p.name for p in web.iterdir()) == ["03-plate.mp4", "a.mp4"]
