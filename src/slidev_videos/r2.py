"""Cloudflare R2 (S3 API) as a second home for a talk's published files.

Object key rule: ``<repo name>/<release tag>/<file name>``. It mirrors the
GitHub release download URL, so an old URL maps mechanically::

    https://github.com/<owner>/<repo>/releases/download/<tag>/<name>
    -> <cdn base>/<repo>/<tag>/<name>

e.g. ``cern_outreach_talks/videos-2026-11-18-tokyo/globe.mp4`` and
``slidev-videos/videos-shared/x.mp4``. The owner is not part of the key.

A name never changes content: objects are served with
``Cache-Control: public, max-age=31536000, immutable`` and carry their
SHA-256 in the user metadata ``sha256``. An upload under a name that already
holds other bytes is refused; nothing here overwrites or deletes an object.

Commands (see `add_parsers`):

    r2-publish   upload the manifest's web files (dry run unless --yes;
                 --from-release takes the bytes from the GitHub release)
    r2-check     per name: same / different / missing on R2, plus objects
                 under the talk's prefix that the manifest does not list

Configuration: ``[defaults]`` keys ``r2_bucket`` and ``r2_endpoint`` (the
videos.toml chain), overridden by the env ``R2_BUCKET`` / ``R2_ENDPOINT``.
``cdn_base`` (the public URL in front of the bucket) is read by the players,
not here. Credentials come only from the environment
(``R2_ACCESS_KEY_ID``, ``R2_SECRET_ACCESS_KEY``) or a KEY=VALUE file outside
the project: ``R2_CREDENTIALS_FILE`` or ``~/.config/slidev-videos/r2.env``,
readable by its owner only.
"""
from __future__ import annotations

import argparse
import hashlib
import os
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

CACHE_CONTROL = "public, max-age=31536000, immutable"
DEFAULT_CREDENTIALS = "~/.config/slidev-videos/r2.env"
INSTALL_HINT = "pip install 'slidev-videos[r2]'"
MB = 1024 * 1024

CONTENT_TYPES = {
    ".mp4": "video/mp4",
    ".m4v": "video/mp4",
    ".webm": "video/webm",
    ".mov": "video/quicktime",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".wav": "audio/wav",
    ".json": "application/json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
    ".glb": "model/gltf-binary",
    ".zip": "application/zip",
}


class R2Error(Exception):
    """A setup problem (config, credentials, boto3): the command exits 2."""


def object_key(repo: str, tag: str, name: str) -> str:
    """`owner/repo`, release tag, file name -> `repo/tag/name` (see the module docstring)."""
    repo_name = repo.rstrip("/").rsplit("/", 1)[-1]
    for part, what in ((repo_name, "repo"), (tag, "release tag"), (name, "file name")):
        if not part or "/" in part or part in (".", ".."):
            raise R2Error(f"bad {what} for an R2 key: {part!r}")
    return f"{repo_name}/{tag}/{name}"


def content_type(name: str) -> str:
    return CONTENT_TYPES.get(Path(name).suffix.lower(), "application/octet-stream")


def file_digests(path: Path) -> tuple[str, str]:
    """(sha256 hex, md5 hex) of a file, read once."""
    sha, md5 = hashlib.sha256(), hashlib.md5()
    with path.open("rb") as f:
        while chunk := f.read(4 * MB):
            sha.update(chunk)
            md5.update(chunk)
    return sha.hexdigest(), md5.hexdigest()


# ---------------------------------------------------------------------------
# configuration and credentials
# ---------------------------------------------------------------------------

@dataclass
class Settings:
    bucket: str
    endpoint: str


def settings(defaults: dict) -> Settings:
    bucket = os.environ.get("R2_BUCKET") or defaults.get("r2_bucket")
    endpoint = os.environ.get("R2_ENDPOINT") or defaults.get("r2_endpoint")
    missing = [k for k, v in (("r2_bucket / R2_BUCKET", bucket), ("r2_endpoint / R2_ENDPOINT", endpoint)) if not v]
    if missing:
        raise R2Error("R2 is not configured: set " + " and ".join(missing)
                      + " ([defaults] in videos.toml, or the environment)")
    return Settings(bucket=str(bucket), endpoint=str(endpoint))


def _git_toplevel(root: Path) -> Path | None:
    try:
        out = subprocess.run(["git", "-C", str(root), "rev-parse", "--show-toplevel"],
                             capture_output=True, text=True)
    except OSError:
        return None
    return Path(out.stdout.strip()).resolve() if out.returncode == 0 and out.stdout.strip() else None


def _inside(path: Path, root: Path) -> bool:
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def _shown(path: Path) -> str:
    home = Path.home()
    return "~/" + str(path.relative_to(home)) if _inside(path, home) else str(path)


def _parse_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        if key.startswith("export "):
            key = key[len("export "):].strip()
        values[key] = value.strip().strip("'\"")
    return values


def credentials(project_root: Path | None) -> tuple[str, str, str]:
    """(access key id, secret, where they came from). Never prints the values."""
    key, secret = os.environ.get("R2_ACCESS_KEY_ID"), os.environ.get("R2_SECRET_ACCESS_KEY")
    if key and secret:
        return key, secret, "env"
    path = Path(os.path.expanduser(os.environ.get("R2_CREDENTIALS_FILE") or DEFAULT_CREDENTIALS))
    if not path.is_file():
        raise R2Error("no R2 credentials: set R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY, "
                      f"or write them to {DEFAULT_CREDENTIALS} (or R2_CREDENTIALS_FILE), mode 600")
    path = path.resolve()
    roots = []
    if project_root is not None:
        roots.append(Path(project_root).resolve())
        top = _git_toplevel(Path(project_root))
        if top is not None:
            roots.append(top)
    for root in roots:
        if _inside(path, root):
            raise R2Error(f"refusing the credentials file {path}: it is inside the project ({root}); "
                          f"keep it outside any repository, e.g. {DEFAULT_CREDENTIALS}")
    mode = path.stat().st_mode
    if mode & 0o077:
        raise R2Error(f"refusing the credentials file {_shown(path)}: mode {mode & 0o777:o} lets others read it; "
                      f"chmod 600 {_shown(path)}")
    values = _parse_env_file(path)
    key, secret = values.get("R2_ACCESS_KEY_ID"), values.get("R2_SECRET_ACCESS_KEY")
    if not (key and secret):
        raise R2Error(f"{_shown(path)} lacks R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY")
    return key, secret, _shown(path)


def client(endpoint: str, key: str, secret: str):
    try:
        import boto3
        from botocore.config import Config
    except ImportError:
        raise R2Error(f"the R2 commands need boto3: {INSTALL_HINT}") from None
    return boto3.client(
        "s3", endpoint_url=endpoint, aws_access_key_id=key, aws_secret_access_key=secret,
        region_name="auto", config=Config(retries={"max_attempts": 5, "mode": "standard"}),
    )


def connect(defaults: dict, project_root: Path | None):
    """(boto3 client, Settings, credentials source) or R2Error."""
    s = settings(defaults)
    key, secret, source = credentials(project_root)
    return client(s.endpoint, key, secret), s, source


def _transfer_config():
    from boto3.s3.transfer import TransferConfig
    # files up to ~620 MB: 64 MB parts, a few at a time
    return TransferConfig(multipart_threshold=64 * MB, multipart_chunksize=64 * MB, max_concurrency=4)


# ---------------------------------------------------------------------------
# what R2 holds
# ---------------------------------------------------------------------------

def head(s3, bucket: str, key: str) -> dict | None:
    from botocore.exceptions import ClientError
    try:
        return s3.head_object(Bucket=bucket, Key=key)
    except ClientError as e:
        code = str(e.response.get("Error", {}).get("Code", ""))
        if code in ("404", "NoSuchKey", "NotFound"):
            return None
        raise


def remote_sha256(h: dict) -> str | None:
    return (h.get("Metadata") or {}).get("sha256")


def compare(h: dict | None, sha: str, size: int, md5: str | None = None) -> str:
    """'missing', 'same' or 'different': an object against bytes we hold.

    The object's sha256 metadata decides; an object without it (not uploaded
    by this tool) is the same only when its size matches and its ETag is a
    single-part MD5 equal to ours."""
    if h is None:
        return "missing"
    theirs = remote_sha256(h)
    if theirs:
        return "same" if theirs == sha else "different"
    etag = str(h.get("ETag", "")).strip('"')
    if md5 and "-" not in etag and h.get("ContentLength") == size and etag == md5:
        return "same"
    return "different"


def list_prefix(s3, bucket: str, prefix: str) -> dict[str, int]:
    """{file name: size} of the objects directly under prefix."""
    out: dict[str, int] = {}
    for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket, Prefix=prefix):
        for o in page.get("Contents", []) or []:
            out[o["Key"][len(prefix):]] = o.get("Size", -1)
    return out


def upload(s3, bucket: str, key: str, path: Path, sha: str) -> None:
    s3.upload_file(
        str(path), bucket, key,
        ExtraArgs={"ContentType": content_type(path.name), "CacheControl": CACHE_CONTROL,
                   "Metadata": {"sha256": sha}},
        Config=_transfer_config(),
    )


# ---------------------------------------------------------------------------
# commands
# ---------------------------------------------------------------------------

def _release_digest(asset: dict | None) -> str | None:
    d = (asset or {}).get("digest") or ""
    return d.split(":", 1)[1] if d.startswith("sha256:") else None


def _talk(P) -> tuple[dict, list, str, str] | int:
    defaults, videos = P.load_manifest()
    repo = defaults.get("repo")
    if not repo:
        print("error: no repo (owner/name) in [defaults]: the R2 key starts with the repo's name", file=sys.stderr)
        return 2
    return defaults, videos, repo, defaults["release_tag"]


def cmd_r2_publish(args: argparse.Namespace) -> int:
    from . import pipeline as P
    talk = _talk(P)
    if isinstance(talk, int):
        return talk
    defaults, videos, repo, tag = talk
    chosen = P._filter_videos(videos, args.only)
    if isinstance(chosen, int):
        return chosen
    really = args.yes
    try:
        s3, s, source = connect(defaults, P.TALK)
        print(f"R2: bucket {s.bucket} at {s.endpoint}; credentials: {source}")
    except R2Error as e:
        if really:
            print(f"error: {e}", file=sys.stderr)
            return 2
        s3, s = None, None
        print(f"R2 not consulted ({e}); listing every file.")

    release = None
    if args.from_release:
        release = P._remote_assets(tag, repo)
        if release is None:
            print(f"error: cannot list release {tag!r} of {repo} (gh missing, not logged in, or no such release)",
                  file=sys.stderr)
            return 2

    mode = "Uploading" if really else "Dry run (nothing is uploaded; --yes uploads)"
    print(f"{mode}: {repo} release {tag} -> {object_key(repo, tag, 'NAME')}"
          + (" (bytes from the GitHub release)" if args.from_release else ""))

    refused: list[str] = []
    planned = uploaded = 0
    with tempfile.TemporaryDirectory(prefix="r2-") as tmp:
        for v in chosen:
            name, key = v.name, object_key(repo, tag, v.name)
            ctype = content_type(name)
            h = head(s3, s.bucket, key) if s3 else None

            if args.from_release:
                asset = release.get(name)
                if asset is None:
                    print(f"  ! skip {name}: not on release {tag}")
                    continue
                digest, size = _release_digest(asset), asset.get("size", -1)
                if h is not None and digest:
                    state = compare(h, digest, size)
                    if state == "same":
                        print(f"  = {key}: unchanged, skipping")
                    else:
                        print(f"  ! {key}: refused, R2 holds other bytes than the release under this name. "
                              f"A name never changes content: encode it under a new name, e.g. {_next_name(name)}")
                        refused.append(name)
                    continue
                if not really:
                    print(f"  + {key}  {P.human_size(size)}  {ctype}"
                          + ("  (on R2: compared after download)" if h is not None else ""))
                    planned += 1
                    continue
                d = Path(tmp)
                rc = subprocess.call(["gh", "release", "download", tag, "--repo", repo,
                                      "--pattern", name, "--dir", str(d), "--clobber"])
                path = d / name
                if rc != 0 or not path.is_file():
                    print(f"error: gh release download {tag} --pattern {name} failed", file=sys.stderr)
                    return rc or 1
            else:
                path = P.WEB_DIR / name
                if not path.is_file():
                    print(f"  ! skip {name}: no local web file (--from-release takes it from the release)")
                    continue

            size = path.stat().st_size
            sha, md5 = file_digests(path)
            if args.from_release:
                digest = _release_digest(release.get(name))
                if digest and digest != sha:
                    print(f"error: {name}: the download's sha256 differs from the release's digest", file=sys.stderr)
                    return 1
            state = compare(h, sha, size, md5)
            if state == "same":
                print(f"  = {key}: unchanged, skipping")
            elif state == "different":
                print(f"  ! {key}: refused, R2 holds other bytes under this name. "
                      f"A name never changes content: encode it under a new name, e.g. {_next_name(name)}")
                refused.append(name)
            elif not really:
                print(f"  + {key}  {P.human_size(size)}  {ctype}")
                planned += 1
            else:
                print(f"  + {key}  {P.human_size(size)}  {ctype}  uploading...")
                upload(s3, s.bucket, key, path, sha)
                uploaded += 1
            if args.from_release:
                path.unlink(missing_ok=True)   # the temporary download, not anything remote

    if really:
        print(f"{uploaded} uploaded, {len(refused)} refused.")
    else:
        print(f"{planned} would be uploaded, {len(refused)} refused. Re-run with --yes to upload.")
    if refused:
        print(f"refused (a name never changes content): {', '.join(refused)}", file=sys.stderr)
        return 1
    return 0


def _next_name(name: str) -> str:
    p = Path(name)
    return f"{p.stem}2{p.suffix}"


def cmd_r2_check(args: argparse.Namespace) -> int:
    from . import pipeline as P
    report = P._report(args)
    talk = _talk(P)
    if isinstance(talk, int):
        return talk
    defaults, videos, repo, tag = talk
    try:
        s3, s, source = connect(defaults, P.TALK)
    except R2Error as e:
        print(f"error: {e}", file=sys.stderr)
        return 2
    prefix = object_key(repo, tag, "x")[:-1]
    print(f"R2: bucket {s.bucket} at {s.endpoint}; credentials: {source}; prefix {prefix}")
    release = P._remote_assets(tag, repo) or {}

    rows: list[dict] = []
    for v in videos:
        name = v.name
        local = P.WEB_DIR / name
        asset = release.get(name)
        if not local.is_file() and asset is None:
            continue
        key = prefix + name
        h = head(s3, s.bucket, key)
        if local.is_file():
            size = local.stat().st_size
            sha, md5 = file_digests(local)
            against = "local"
        else:
            size, sha, md5 = asset.get("size", -1), _release_digest(asset), None
            against = "release"
        if h is None:
            state = "missing"
        elif sha:
            state = compare(h, sha, size, md5)
        else:   # a release asset without a digest: the size is all we have
            state = "same" if h.get("ContentLength") == size else "different"
        rows.append({"name": name, "key": key, "state": state, "against": against})
        label = {"same": "on R2, same sha256", "different": "on R2, DIFFERENT sha256",
                 "missing": "MISSING on R2"}[state]
        print(f"  {label + ':':<26}{name}  (against the {against} file)")

    listed = {v.name for v in videos}
    extra = sorted(n for n in list_prefix(s3, s.bucket, prefix) if n not in listed)
    for name in extra:
        print(f"  {'not in manifest:':<26}{name}  (report only)")

    missing = [r["name"] for r in rows if r["state"] == "missing"]
    different = [r["name"] for r in rows if r["state"] == "different"]
    report.update({"bucket": s.bucket, "prefix": prefix, "files": rows,
                   "missing": missing, "different": different, "extra": extra})
    same = len(rows) - len(missing) - len(different)
    print(f"{same} same, {len(different)} different, {len(missing)} missing, {len(extra)} not in manifest.")
    return 1 if missing or different else 0


def add_parsers(sub, parents=()) -> None:
    p = sub.add_parser("r2-publish", parents=list(parents),
                       help="upload web files to Cloudflare R2 (dry run unless --yes; never overwrites or deletes)")
    p.add_argument("--yes", action="store_true", help="really upload (default: list what would be uploaded)")
    p.add_argument("--only", nargs="+", metavar="NAME", help="limit to named file(s)")
    p.add_argument("--from-release", action="store_true", dest="from_release",
                   help="take the bytes from the talk's GitHub release instead of the local web dir")
    p.set_defaults(func=_guarded(cmd_r2_publish))
    c = sub.add_parser("r2-check", parents=list(parents),
                       help="compare the manifest's published files with R2: same / different / missing / extra")
    c.set_defaults(func=_guarded(cmd_r2_check))


def _guarded(fn):
    """A setup error raised mid-command (boto3 missing, R2 unreachable) is exit 2 with one line."""
    def run(args: argparse.Namespace) -> int:
        try:
            return fn(args)
        except R2Error as e:
            print(f"error: {e}", file=sys.stderr)
            return 2
    run.__name__ = fn.__name__
    return run
