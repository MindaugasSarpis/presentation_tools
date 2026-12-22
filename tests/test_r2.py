"""The R2 target (r2.py) against moto's S3 server: a real local endpoint over HTTP."""
import hashlib
import json
import subprocess

import pytest

boto3 = pytest.importorskip("boto3")
moto_server = pytest.importorskip("moto.server")

from slidev_videos import pipeline, r2  # noqa: E402

BUCKET = "talks-test"
TAG = "videos-t"


@pytest.fixture(scope="module")
def endpoint():
    server = moto_server.ThreadedMotoServer(ip_address="127.0.0.1", port=0, verbose=False)
    server.start()
    host, port = server.get_host_and_port()
    yield f"http://{host}:{port}"
    server.stop()


@pytest.fixture
def s3(endpoint, monkeypatch, tmp_path):
    """A fresh bucket, the R2 env pointed at it, and a HOME with no credentials file."""
    home = tmp_path / "home"
    home.mkdir()
    monkeypatch.setenv("HOME", str(home))
    for k in ("R2_CREDENTIALS_FILE", "R2_BUCKET", "AWS_PROFILE"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("R2_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("R2_SECRET_ACCESS_KEY", "testing")
    monkeypatch.setenv("R2_ENDPOINT", endpoint)
    client = boto3.client("s3", endpoint_url=endpoint, aws_access_key_id="testing",
                          aws_secret_access_key="testing", region_name="us-east-1")
    for page in client.get_paginator("list_objects_v2").paginate(Bucket=BUCKET) if _exists(client) else []:
        for o in page.get("Contents", []):
            client.delete_object(Bucket=BUCKET, Key=o["Key"])   # the test's own reset, not the CLI's
    if not _exists(client):
        client.create_bucket(Bucket=BUCKET)
    # no gh in these tests: the release is whatever a test says
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {})
    return client


def _exists(client):
    try:
        client.head_bucket(Bucket=BUCKET)
        return True
    except Exception:
        return False


def make_talk(root, files=None, names=("a.mp4", "b.webm")):
    (root / "videos").mkdir(parents=True)
    (root / "videos.toml").write_text(
        f'[defaults]\nrepo = "someone/talks_repo"\nshared = false\nr2_bucket = "{BUCKET}"\n', encoding="utf-8")
    (root / "videos" / "manifest.toml").write_text(
        f'[defaults]\nrelease_tag = "{TAG}"\n'
        + "".join(f'[[videos]]\nname = "{n}"\nprofile = "standard"\n' for n in names), encoding="utf-8")
    web = root / "public" / "videos"
    web.mkdir(parents=True)
    for name, data in (files or {"a.mp4": b"aaaa", "b.webm": b"bbbbbb"}).items():
        (web / name).write_bytes(data)
    (root / "deck.md").write_text("".join(f'<VideoPlayer src="{n}" />\n' for n in names), encoding="utf-8")
    return root


def run(root, *argv):
    return pipeline.main(["--project", str(root), *argv])


def keys(client):
    return sorted(o["Key"] for o in client.list_objects_v2(Bucket=BUCKET).get("Contents", []))


def test_key_mirrors_the_release_url():
    assert r2.object_key("someone/cern_outreach_talks", "videos-2026-11-18-tokyo", "globe.mp4") \
        == "cern_outreach_talks/videos-2026-11-18-tokyo/globe.mp4"
    assert r2.object_key("MindaugasSarpis/slidev-videos", "videos-shared", "x.mp4") == "slidev-videos/videos-shared/x.mp4"
    with pytest.raises(r2.R2Error):
        r2.object_key("o/r", TAG, "../x.mp4")


@pytest.mark.parametrize("name,ctype", [
    ("a.mp4", "video/mp4"), ("a.webm", "video/webm"), ("a.m4a", "audio/mp4"), ("a.mp3", "audio/mpeg"),
    ("a.json", "application/json"), ("a.png", "image/png"), ("a.JPG", "image/jpeg"), ("a.webp", "image/webp"),
    ("a.pdf", "application/pdf"), ("a.glb", "model/gltf-binary"), ("a.zip", "application/zip"),
    ("a.xyz", "application/octet-stream"),
])
def test_content_types(name, ctype):
    assert r2.content_type(name) == ctype


def test_dry_run_uploads_nothing(tmp_path, s3, capsys):
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish") == 0
    out = capsys.readouterr().out
    assert "credentials: env" in out and "testing" not in out
    assert "+ talks_repo/videos-t/a.mp4  4 B  video/mp4" in out
    assert "2 would be uploaded" in out
    assert keys(s3) == []


def test_yes_uploads_with_key_type_cache_and_sha(tmp_path, s3, capsys):
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish", "--yes") == 0
    assert keys(s3) == ["talks_repo/videos-t/a.mp4", "talks_repo/videos-t/b.webm"]
    h = s3.head_object(Bucket=BUCKET, Key="talks_repo/videos-t/b.webm")
    assert h["ContentType"] == "video/webm"
    assert h["CacheControl"] == "public, max-age=31536000, immutable"
    assert h["Metadata"]["sha256"] == hashlib.sha256(b"bbbbbb").hexdigest()
    assert s3.get_object(Bucket=BUCKET, Key="talks_repo/videos-t/b.webm")["Body"].read() == b"bbbbbb"

    capsys.readouterr()
    assert run(root, "r2-publish", "--yes") == 0
    out = capsys.readouterr().out
    assert "= talks_repo/videos-t/a.mp4: unchanged, skipping" in out
    assert "0 uploaded" in out


def test_only_limits_the_upload(tmp_path, s3):
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish", "--yes", "--only", "a.mp4") == 0
    assert keys(s3) == ["talks_repo/videos-t/a.mp4"]


def test_changed_content_under_the_same_name_is_refused(tmp_path, s3, capsys):
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish", "--yes") == 0
    (root / "public" / "videos" / "a.mp4").write_bytes(b"new bytes")
    capsys.readouterr()
    assert run(root, "r2-publish", "--yes") == 1
    cap = capsys.readouterr()
    assert "a name never changes content" in cap.out.lower()
    assert "a2.mp4" in cap.out
    assert "refused" in cap.err
    assert s3.get_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4")["Body"].read() == b"aaaa"
    # the dry run says the same
    assert run(root, "r2-publish") == 1


def test_an_object_without_sha_metadata_falls_back_to_the_single_part_etag(tmp_path, s3, capsys):
    root = make_talk(tmp_path / "talk")
    s3.put_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4", Body=b"aaaa")
    assert run(root, "r2-publish", "--yes", "--only", "a.mp4") == 0
    assert "unchanged" in capsys.readouterr().out
    assert "Metadata" not in s3.head_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4") or \
        not s3.head_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4")["Metadata"]


def test_check_reports_same_missing_different_and_extra(tmp_path, s3, capsys):
    root = make_talk(tmp_path / "talk", files={"a.mp4": b"aaaa", "b.webm": b"bbbbbb", "c.mp4": b"cc"},
                     names=("a.mp4", "b.webm", "c.mp4"))
    assert run(root, "r2-publish", "--yes", "--only", "a.mp4", "b.webm") == 0
    (root / "public" / "videos" / "b.webm").write_bytes(b"changed")
    s3.put_object(Bucket=BUCKET, Key="talks_repo/videos-t/stray.mp4", Body=b"s")
    s3.put_object(Bucket=BUCKET, Key="talks_repo/videos-other/a.mp4", Body=b"s")
    capsys.readouterr()
    assert run(root, "r2-check", "--json") == 1
    cap = capsys.readouterr()
    data = json.loads(cap.out)
    assert data["command"] == "r2-check" and data["exit"] == 1
    states = {f["name"]: f["state"] for f in data["files"]}
    assert states == {"a.mp4": "same", "b.webm": "different", "c.mp4": "missing"}
    assert data["missing"] == ["c.mp4"] and data["different"] == ["b.webm"]
    assert data["extra"] == ["stray.mp4"]
    assert "not in manifest:" in cap.err and "stray.mp4" in cap.err


def test_check_uses_the_release_digest_when_there_is_no_local_file(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk", files={})
    s3.put_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4", Body=b"aaaa",
                  Metadata={"sha256": hashlib.sha256(b"aaaa").hexdigest()})
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {
        "a.mp4": {"size": 4, "digest": "sha256:" + hashlib.sha256(b"aaaa").hexdigest()},
        "b.webm": {"size": 6, "digest": "sha256:" + hashlib.sha256(b"bbbbbb").hexdigest()},
    })
    assert run(root, "r2-check") == 1
    out = capsys.readouterr().out
    assert "on R2, same sha256:" in out and "MISSING on R2:" in out
    assert "1 same, 0 different, 1 missing" in out


def test_all_present_is_exit_0(tmp_path, s3):
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish", "--yes") == 0
    assert run(root, "r2-check") == 0


def test_from_release_downloads_then_uploads(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk", files={})
    blobs = {"a.mp4": b"aaaa", "b.webm": b"bbbbbb"}
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {
        n: {"size": len(b), "digest": "sha256:" + hashlib.sha256(b).hexdigest()} for n, b in blobs.items()})
    calls = []
    real_call = subprocess.call

    def fake_call(cmd, *a, **kw):
        if cmd[:3] != ["gh", "release", "download"]:
            return real_call(cmd, *a, **kw)
        calls.append(cmd)
        name, d = cmd[cmd.index("--pattern") + 1], cmd[cmd.index("--dir") + 1]
        assert cmd[cmd.index("--repo") + 1] == "someone/talks_repo" and cmd[3] == TAG
        (tmp_path / "x").mkdir(exist_ok=True)
        from pathlib import Path
        Path(d, name).write_bytes(blobs[name])
        return 0

    monkeypatch.setattr(r2.subprocess, "call", fake_call)
    assert run(root, "r2-publish", "--from-release") == 0
    assert "2 would be uploaded" in capsys.readouterr().out
    assert calls == [] and keys(s3) == []

    assert run(root, "r2-publish", "--from-release", "--yes") == 0
    assert len(calls) == 2
    assert keys(s3) == ["talks_repo/videos-t/a.mp4", "talks_repo/videos-t/b.webm"]
    assert s3.head_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4")["Metadata"]["sha256"] \
        == hashlib.sha256(b"aaaa").hexdigest()

    calls.clear()
    capsys.readouterr()
    assert run(root, "r2-publish", "--from-release", "--yes") == 0   # the digests match: no download
    assert calls == [] and "unchanged" in capsys.readouterr().out


def test_no_code_path_deletes(tmp_path, s3, monkeypatch):
    from botocore.client import BaseClient
    seen = []
    real = BaseClient._make_api_call

    def spy(self, operation, params):
        seen.append(operation)
        return real(self, operation, params)

    monkeypatch.setattr(BaseClient, "_make_api_call", spy)
    root = make_talk(tmp_path / "talk")
    run(root, "r2-publish", "--yes")
    (root / "public" / "videos" / "a.mp4").write_bytes(b"other")
    run(root, "r2-publish", "--yes")
    run(root, "r2-check")
    assert "PutObject" in seen and "HeadObject" in seen and "ListObjectsV2" in seen
    assert not [op for op in seen if op.startswith("Delete") or op == "CopyObject"]
    src = (r2.__file__ and open(r2.__file__, encoding="utf-8").read())
    assert "delete_object" not in src and "delete_objects" not in src


# --- credentials ------------------------------------------------------------

def _no_env_creds(monkeypatch):
    monkeypatch.delenv("R2_ACCESS_KEY_ID", raising=False)
    monkeypatch.delenv("R2_SECRET_ACCESS_KEY", raising=False)


def _creds_file(path, mode):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("# R2\nR2_ACCESS_KEY_ID=testing\nexport R2_SECRET_ACCESS_KEY='testing'\n", encoding="utf-8")
    path.chmod(mode)
    return path


def test_default_credentials_file_mode_600_is_used(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    _creds_file(tmp_path / "home" / ".config" / "slidev-videos" / "r2.env", 0o600)
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish", "--yes", "--only", "a.mp4") == 0
    out = capsys.readouterr().out
    assert "credentials: ~/.config/slidev-videos/r2.env" in out and "testing" not in out
    assert keys(s3) == ["talks_repo/videos-t/a.mp4"]


def test_credentials_file_readable_by_others_is_refused(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    f = _creds_file(tmp_path / "elsewhere" / "r2.env", 0o644)
    monkeypatch.setenv("R2_CREDENTIALS_FILE", str(f))
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish", "--yes") == 2
    err = capsys.readouterr().err
    assert "mode 644" in err and "chmod 600" in err and "testing" not in err
    assert keys(s3) == []


def test_credentials_file_inside_the_project_is_refused(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    root = make_talk(tmp_path / "talk")
    monkeypatch.setenv("R2_CREDENTIALS_FILE", str(_creds_file(root / "r2.env", 0o600)))
    assert run(root, "r2-check") == 2
    assert "inside the project" in capsys.readouterr().err


def test_credentials_file_inside_the_git_work_tree_is_refused(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    repo = tmp_path / "repo"
    repo.mkdir()
    subprocess.run(["git", "init", "-q", str(repo)], check=True)
    root = make_talk(repo / "talks" / "one")
    monkeypatch.setenv("R2_CREDENTIALS_FILE", str(_creds_file(repo / "secrets" / "r2.env", 0o600)))
    assert run(root, "r2-publish", "--yes") == 2
    assert "inside the project" in capsys.readouterr().err
    assert keys(s3) == []


def test_no_credentials_dry_run_still_lists(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish") == 0
    out = capsys.readouterr().out
    assert "R2 not consulted" in out and "2 would be uploaded" in out
    assert run(root, "r2-publish", "--yes") == 2


def test_missing_boto3_is_a_clear_error(tmp_path, s3, monkeypatch, capsys):
    import builtins
    real_import = builtins.__import__

    def no_boto(name, *a, **kw):
        if name == "boto3" or name.startswith("boto3.") or name.startswith("botocore"):
            raise ImportError(name)
        return real_import(name, *a, **kw)

    monkeypatch.setattr(builtins, "__import__", no_boto)
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    assert "pip install 'slidev-videos[r2]'" in capsys.readouterr().err
