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
    # no gh in these tests: the release is whatever a test says; by default it holds what the talk's
    # public/videos holds (as after `videos:publish`), read when asked
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: _release_of(pipeline.WEB_DIR))
    return client


def _release_of(web):
    out = {}
    for f in sorted(web.iterdir()) if web.is_dir() else []:
        b = f.read_bytes()
        out[f.name] = {"size": len(b), "digest": "sha256:" + hashlib.sha256(b).hexdigest()}
    return out


def _exists(client):
    try:
        client.head_bucket(Bucket=BUCKET)
        return True
    except Exception:
        return False


def make_talk(root, files=None, names=("a.mp4", "b.webm"), bucket_in_toml=True, extra=""):
    (root / "videos").mkdir(parents=True)
    (root / "videos.toml").write_text(
        '[defaults]\nrepo = "someone/talks_repo"\nshared = false\n'
        + (f'r2_bucket = "{BUCKET}"\n' if bucket_in_toml else "") + extra, encoding="utf-8")
    (root / "videos" / "manifest.toml").write_text(
        f'[defaults]\nrelease_tag = "{TAG}"\n'
        + "".join(f'[[videos]]\nname = "{n}"\nprofile = "standard"\n' for n in names), encoding="utf-8")
    web = root / "public" / "videos"
    web.mkdir(parents=True)
    for name, data in (files if files is not None else {"a.mp4": b"aaaa", "b.webm": b"bbbbbb"}).items():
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
    assert "1 same, 0 different, 0 unknown, 1 missing" in out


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


# --- r2.env alone (what-you-do.md step 6) ----------------------------------------------

def _owner_file(path, endpoint, bucket=BUCKET, mode=0o600):
    """The four lines of what-you-do.md step 6."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f"R2_ACCESS_KEY_ID=testing\nR2_SECRET_ACCESS_KEY=testing\nR2_ENDPOINT={endpoint}\n"
                    f"R2_BUCKET={bucket}\n", encoding="utf-8")
    path.chmod(mode)
    return path


def test_the_four_lines_of_r2_env_alone_configure_everything(tmp_path, s3, endpoint, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    monkeypatch.delenv("R2_ENDPOINT", raising=False)
    monkeypatch.delenv("R2_BUCKET", raising=False)
    _owner_file(tmp_path / "home" / ".config" / "slidev-videos" / "r2.env", endpoint)
    root = make_talk(tmp_path / "talk", bucket_in_toml=False)
    assert run(root, "r2-publish", "--yes") == 0
    assert keys(s3) == ["talks_repo/videos-t/a.mp4", "talks_repo/videos-t/b.webm"]
    assert run(root, "r2-check") == 0
    out = capsys.readouterr().out
    assert f"bucket {BUCKET}" in out and "testing" not in out
    assert endpoint not in out   # the endpoint carries the account id: shown as the file it came from


def test_the_environment_beats_r2_env_and_r2_env_beats_videos_toml(tmp_path, s3, endpoint, monkeypatch):
    _no_env_creds(monkeypatch)
    monkeypatch.delenv("R2_ENDPOINT", raising=False)
    monkeypatch.delenv("R2_BUCKET", raising=False)
    f = _owner_file(tmp_path / "home" / ".config" / "slidev-videos" / "r2.env", endpoint, bucket="from-file")
    s = r2.settings({"r2_bucket": "from-toml", "r2_endpoint": "https://toml.example.org"})
    assert (s.bucket, s.endpoint) == ("from-file", endpoint)
    monkeypatch.setenv("R2_BUCKET", "from-env")
    assert r2.settings({"r2_bucket": "from-toml"}).bucket == "from-env"
    f.chmod(0o644)   # a file others can read is refused for the endpoint too
    monkeypatch.delenv("R2_BUCKET")
    with pytest.raises(r2.R2Error, match="mode 644"):
        r2.settings({})


# --- r2-check that compared nothing ---------------------------------------------------

def test_check_is_exit_2_when_the_release_cannot_be_listed(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk", files={})
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: None)
    assert run(root, "r2-check", "--json") == 2
    cap = capsys.readouterr()
    assert json.loads(cap.out)["exit"] == 2 and "cannot list release" in cap.err


def test_check_is_exit_1_when_no_file_was_compared(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk", files={})
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {})
    assert run(root, "r2-check", "--json") == 1
    cap = capsys.readouterr()
    data = json.loads(cap.out)
    assert data["files"] == [] and data["exit"] == 1 and "nothing compared" in cap.err


# --- local bytes the release does not have --------------------------------------------

def test_a_local_file_that_differs_from_the_release_is_not_uploaded(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk")
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {
        "a.mp4": {"size": 4, "digest": "sha256:" + hashlib.sha256(b"AAAA").hexdigest()},   # an older encode
        "b.webm": {"size": 6, "digest": "sha256:" + hashlib.sha256(b"bbbbbb").hexdigest()}})
    assert run(root, "r2-publish", "--yes") == 1
    cap = capsys.readouterr()
    assert "a.mp4" in cap.out and "differs from the release" in cap.out
    assert keys(s3) == ["talks_repo/videos-t/b.webm"]


def test_a_local_file_not_on_the_release_is_not_uploaded(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk")
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {
        "b.webm": {"size": 6, "digest": "sha256:" + hashlib.sha256(b"bbbbbb").hexdigest()}})
    assert run(root, "r2-publish", "--yes") == 1
    assert "not on release" in capsys.readouterr().out
    assert keys(s3) == ["talks_repo/videos-t/b.webm"]


def test_local_upload_needs_the_release_listing(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk")
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: None)
    assert run(root, "r2-publish", "--yes") == 2
    assert "cannot list release" in capsys.readouterr().err
    assert keys(s3) == []


# --- S3 errors: one line, exit 2 ------------------------------------------------------

@pytest.mark.parametrize("argv", [("r2-check",), ("r2-publish",), ("r2-publish", "--yes")])
def test_a_wrong_bucket_is_one_line_and_exit_2(tmp_path, s3, monkeypatch, capsys, argv):
    monkeypatch.setenv("R2_BUCKET", "no-such-bucket")
    root = make_talk(tmp_path / "talk")
    assert run(root, *argv) == 2
    err = capsys.readouterr().err
    assert "Traceback" not in err and "no-such-bucket" in err
    assert keys(s3) == []


def test_an_unreachable_endpoint_is_one_line_and_exit_2(tmp_path, s3, monkeypatch, capsys):
    import socket
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()   # nothing listens there
    monkeypatch.setenv("R2_ENDPOINT", f"http://127.0.0.1:{port}")
    monkeypatch.setattr(r2, "RETRIES", 1)
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    err = capsys.readouterr().err
    assert "Traceback" not in err and err.count("\n") == 1


def test_an_upload_that_fails_is_one_line_and_exit_2(tmp_path, s3, monkeypatch, capsys):
    from boto3.exceptions import S3UploadFailedError

    def fail(*a, **kw):
        raise S3UploadFailedError("Failed to upload x: An error occurred (InternalError)")

    monkeypatch.setattr(r2, "upload", fail)
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish", "--yes") == 2
    err = capsys.readouterr().err
    assert "Traceback" not in err and "InternalError" in err


# --- bytes uploaded by another tool ---------------------------------------------------

def test_an_object_without_sha_and_with_a_multipart_etag_is_unknown_not_different(tmp_path, s3, capsys):
    data = b"x" * (5 * 1024 * 1024 + 1)
    root = make_talk(tmp_path / "talk", files={"a.mp4": data}, names=("a.mp4",))
    key = "talks_repo/videos-t/a.mp4"
    mp = s3.create_multipart_upload(Bucket=BUCKET, Key=key)
    parts = []
    for n, chunk in enumerate((data[:5 * 1024 * 1024], data[5 * 1024 * 1024:]), 1):
        parts.append({"PartNumber": n, "ETag": s3.upload_part(Bucket=BUCKET, Key=key, UploadId=mp["UploadId"],
                                                              PartNumber=n, Body=chunk)["ETag"]})
    s3.complete_multipart_upload(Bucket=BUCKET, Key=key, UploadId=mp["UploadId"], MultipartUpload={"Parts": parts})
    assert r2.compare(s3.head_object(Bucket=BUCKET, Key=key), hashlib.sha256(data).hexdigest(), len(data)) == "unknown"
    assert run(root, "r2-publish", "--yes") == 0   # left as it is, not refused for good
    out = capsys.readouterr().out
    assert "no sha256" in out and "refused" not in out.split("uploaded,")[0]
    assert run(root, "r2-check", "--json") == 1
    assert json.loads(capsys.readouterr().out)["unknown"] == ["a.mp4"]
    # a size that differs is still different
    assert r2.compare({"ContentLength": 3, "ETag": '"abc-2"'}, "00", len(data)) == "different"


# --- the public address (r2-check --public) -------------------------------------------

class _Cdn:
    """A stand-in for the public address in front of the bucket; `mode` picks what it gets wrong."""

    def __init__(self, mode="good"):
        import http.server
        import threading
        cdn = self
        self.mode, self.seen = mode, []

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                origin = self.headers.get("Origin")
                cdn.seen.append((self.path, origin, self.headers.get("Range")))
                m = cdn.mode
                if m == "404":
                    self.send_response(404)
                    self.end_headers()
                    return
                body = b"x"
                self.send_response(200 if m == "no-range" else 206)
                self.send_header("Content-Type", "text/html" if m == "html" else "video/mp4")
                if m != "no-range":
                    self.send_header("Content-Range", "bytes 0-0/4")
                if m == "gzip":
                    self.send_header("Content-Encoding", "gzip")
                if origin and m != "no-cors":
                    self.send_header("Access-Control-Allow-Origin", "*")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}/media"
        threading.Thread(target=self.server.serve_forever, daemon=True).start()

    def close(self):
        self.server.shutdown()


@pytest.mark.parametrize("mode,exit_,says", [
    ("good", 0, "public: ok"), ("404", 1, "404"), ("no-cors", 1, "Access-Control-Allow-Origin"),
    ("no-range", 1, "206"), ("html", 1, "text/html"), ("gzip", 1, "Content-Encoding"),
])
def test_check_public_probes_the_cdn_address(tmp_path, s3, capsys, mode, exit_, says):
    cdn = _Cdn(mode)
    try:
        root = make_talk(tmp_path / "talk", names=("a.mp4",), files={"a.mp4": b"aaaa"},
                         extra=f'cdn_base = "{cdn.url}"\n')
        assert run(root, "r2-publish", "--yes") == 0
        capsys.readouterr()
        assert run(root, "r2-check", "--public") == exit_
        assert says in capsys.readouterr().out
        paths = {p for p, _, _ in cdn.seen}
        assert paths == {"/media/talks_repo/videos-t/a.mp4"}
        # asked once without an Origin and then with one (a cached answer without CORS must not stick)
        assert [o for _, o, _ in cdn.seen][:2] == [None, "https://mindaugassarpis.github.io"] or mode == "404"
        assert all(r == "bytes=0-0" for _, _, r in cdn.seen)
    finally:
        cdn.close()


def test_check_public_without_a_cdn_base_is_exit_2(tmp_path, s3, capsys):
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check", "--public") == 2
    assert "cdn_base" in capsys.readouterr().err


# --- second review --------------------------------------------------------------------

def test_errors_never_show_the_endpoint(tmp_path, s3, monkeypatch, capsys):
    import socket
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    monkeypatch.setenv("R2_ENDPOINT", f"http://127.0.0.1:{port}")
    monkeypatch.setattr(r2, "RETRIES", 1)
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    err = capsys.readouterr().err
    assert f"127.0.0.1:{port}" not in err and "the endpoint from env" in err


def test_an_endpoint_without_a_scheme_is_one_line_and_not_echoed(tmp_path, s3, monkeypatch, capsys):
    monkeypatch.setenv("R2_ENDPOINT", "abc123accountid.r2.cloudflarestorage.com")
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    err = capsys.readouterr().err
    assert "Traceback" not in err and "abc123accountid" not in err and "https://" in err


def test_a_release_without_digests_is_not_trusted_by_size(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk", files={"a.mp4": b"aaaa"}, names=("a.mp4",))
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {"a.mp4": {"size": 4, "digest": ""}})
    assert run(root, "r2-publish", "--yes") == 1
    assert "no digest" in capsys.readouterr().out and keys(s3) == []
    # r2-check against a digest-less release: same size, other bytes is unknown, not same
    root2 = make_talk(tmp_path / "talk2", files={})
    s3.put_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4", Body=b"zzzz", Metadata={"sha256": "0" * 64})
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {"a.mp4": {"size": 4, "digest": ""}})
    capsys.readouterr()
    assert run(root2, "r2-check", "--json") == 1
    assert json.loads(capsys.readouterr().out)["unknown"] == ["a.mp4"]


def test_check_compares_r2_with_the_release_and_flags_a_local_file_that_differs(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk", files={"a.mp4": b"NEWW"}, names=("a.mp4",))
    s3.put_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4", Body=b"NEWW",
                  Metadata={"sha256": hashlib.sha256(b"NEWW").hexdigest()})
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {
        "a.mp4": {"size": 4, "digest": "sha256:" + hashlib.sha256(b"OLDD").hexdigest()}})
    assert run(root, "r2-check", "--json") == 1
    data = json.loads(capsys.readouterr().out)
    row = data["files"][0]
    assert row["state"] == "different" and row["against"] == "release" and row["local_differs"] is True


@pytest.mark.parametrize("second", [(0, {"error": "timed out"}), (403, {}), (206, {"access-control-allow-origin": "https://other.example.org"})])
def test_probe_public_needs_a_good_answer_with_the_origin(monkeypatch, second):
    good = (206, {"content-type": "video/mp4", "content-range": "bytes 0-0/4"})
    answers = iter([good, second])
    monkeypatch.setattr(r2, "_get", lambda url, origin, timeout=15: next(answers))
    assert r2.probe_public("https://m.example.org/r/t/a.mp4", "a.mp4") != []


def test_glob_literal_escapes_a_backslash():
    assert r2._glob_literal("a\\b*.mp4") == "a[\\\\]b[*].mp4"


def test_a_named_credentials_file_that_is_missing_is_an_error(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    monkeypatch.setenv("R2_CREDENTIALS_FILE", str(tmp_path / "nowhere" / "r2.env"))
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    assert "R2_CREDENTIALS_FILE" in capsys.readouterr().err


def test_a_credentials_file_inside_any_git_work_tree_is_refused(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    other = tmp_path / "other-repo"
    other.mkdir()
    subprocess.run(["git", "init", "-q", str(other)], check=True)
    monkeypatch.setenv("R2_CREDENTIALS_FILE", str(_creds_file(other / "r2.env", 0o600)))
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    assert "repository" in capsys.readouterr().err


def test_only_one_of_key_and_secret_in_the_environment_is_an_error(tmp_path, s3, monkeypatch, capsys):
    monkeypatch.delenv("R2_SECRET_ACCESS_KEY")
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    assert "both" in capsys.readouterr().err


# --- third look -----------------------------------------------------------------------

def test_a_dry_run_never_shows_the_endpoint(tmp_path, s3, monkeypatch, capsys):
    _no_env_creds(monkeypatch)
    monkeypatch.delenv("R2_ENDPOINT", raising=False)
    monkeypatch.delenv("R2_BUCKET", raising=False)
    f = tmp_path / "home" / ".config" / "slidev-videos" / "r2.env"
    f.parent.mkdir(parents=True)
    f.write_text("R2_ACCESS_KEY_ID=testing\nR2_SECRET_ACCESS_KEY=testing\n"
                 "R2_ENDPOINT=abc123accountid.r2.cloudflarestorage.com\nR2_BUCKET=media\n", encoding="utf-8")
    f.chmod(0o600)
    root = make_talk(tmp_path / "talk", bucket_in_toml=False)
    assert run(root, "r2-publish") == 0
    cap = capsys.readouterr()
    assert "abc123accountid" not in cap.out + cap.err and "R2 not consulted" in cap.out


def test_an_inline_comment_in_r2_env_is_not_part_of_the_value(tmp_path, s3, endpoint, monkeypatch):
    _no_env_creds(monkeypatch)
    monkeypatch.delenv("R2_ENDPOINT", raising=False)
    f = tmp_path / "home" / ".config" / "slidev-videos" / "r2.env"
    f.parent.mkdir(parents=True)
    f.write_text(f"R2_ACCESS_KEY_ID=testing\nR2_SECRET_ACCESS_KEY=testing\nR2_ENDPOINT={endpoint}  # mine\n", encoding="utf-8")
    f.chmod(0o600)
    assert r2.settings({"r2_bucket": BUCKET}).endpoint == endpoint


@pytest.mark.parametrize("value", [" ", "/", "https://"])
def test_a_blank_endpoint_is_not_configured_and_the_message_stays_short(tmp_path, s3, monkeypatch, capsys, value):
    monkeypatch.setenv("R2_ENDPOINT", value)
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-check") == 2
    err = capsys.readouterr().err
    assert len(err) < 300 and "R2_ENDPOINT" in err


def test_check_flags_a_local_file_whose_size_differs_from_a_digestless_release(tmp_path, s3, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk", files={"a.mp4": b"0123456789"}, names=("a.mp4",))
    s3.put_object(Bucket=BUCKET, Key="talks_repo/videos-t/a.mp4", Body=b"0123456789")
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {"a.mp4": {"size": 4, "digest": ""}})
    assert run(root, "r2-check", "--json") == 1
    assert json.loads(capsys.readouterr().out)["local_differs"] == ["a.mp4"]


@pytest.mark.parametrize("second", [(200, {"content-type": "video/mp4", "access-control-allow-origin": "*"}),
                                    (206, {"content-type": "text/html", "access-control-allow-origin": "*"})])
def test_probe_public_checks_the_second_answer_too(monkeypatch, second):
    good = (206, {"content-type": "video/mp4", "content-range": "bytes 0-0/4"})
    answers = iter([good, second])
    monkeypatch.setattr(r2, "_get", lambda url, origin, timeout=15: next(answers))
    assert r2.probe_public("https://m.example.org/r/t/a.mp4", "a.mp4") != []


def test_a_git_repository_at_home_does_not_refuse_the_default_file(tmp_path, s3, monkeypatch):
    _no_env_creds(monkeypatch)
    subprocess.run(["git", "init", "-q", str(tmp_path / "home")], check=True)
    _creds_file(tmp_path / "home" / ".config" / "slidev-videos" / "r2.env", 0o600)
    assert r2.credentials(None)[2] == "~/.config/slidev-videos/r2.env"


# --- fourth look ----------------------------------------------------------------------

def test_a_dry_run_hides_an_endpoint_boto3_refuses(tmp_path, s3, monkeypatch, capsys):
    # an https:// endpoint that passes settings() but that botocore rejects: its error names the endpoint
    monkeypatch.setenv("R2_ENDPOINT", "https://abc123accountid!.r2.cloudflarestorage.com")
    root = make_talk(tmp_path / "talk")
    assert run(root, "r2-publish") == 0
    cap = capsys.readouterr()
    assert "R2 not consulted" in cap.out
    assert "abc123accountid" not in cap.out + cap.err


def test_a_release_asset_without_a_size_is_not_a_local_difference(tmp_path, s3, endpoint, monkeypatch, capsys):
    root = make_talk(tmp_path / "talk")
    monkeypatch.setattr(pipeline, "_remote_assets", lambda tag, repo=None: {
        n: {"name": n} for n in _release_of(pipeline.WEB_DIR)})
    run(root, "r2-check", "--json")
    assert json.loads(capsys.readouterr().out)["local_differs"] == []
