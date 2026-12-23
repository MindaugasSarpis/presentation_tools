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
    r2-check     per name: same / different / unknown / missing on R2, plus
                 objects under the talk's prefix that the manifest does not
                 list; --public also asks the public address (cdn_base) for
                 each file: 206 to a range request, its type, no
                 Content-Encoding, CORS

Configuration, first found wins: the environment, then the owner's file
(``R2_CREDENTIALS_FILE`` or ``~/.config/slidev-videos/r2.env``: KEY=VALUE
lines, outside any repository, readable by its owner only), then
``[defaults]`` in videos.toml. ``R2_ACCESS_KEY_ID`` and
``R2_SECRET_ACCESS_KEY`` come only from the first two; ``R2_ENDPOINT``
(it names the Cloudflare account) and ``R2_BUCKET`` belong in the file too,
while videos.toml's ``r2_endpoint`` / ``r2_bucket`` stay accepted. The
endpoint is never printed. ``cdn_base`` (videos.toml, or ``VIDEO_CDN``) is
the public address in front of the bucket; the players get it at build time
as ``VITE_VIDEO_CDN``.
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
RETRIES = 5            # botocore's standard mode, per request
PROBE_ORIGIN = "https://mindaugassarpis.github.io"   # the decks' site: what --public sends as Origin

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


# the endpoint names the Cloudflare account: any message that would show it shows where it came from instead
_HIDE: dict[str, str] = {}


def _hidden(msg: str) -> str:
    for text, instead in sorted(_HIDE.items(), key=lambda kv: -len(kv[0])):
        msg = msg.replace(text, instead)
    return msg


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
    endpoint_from: str = ""   # where the endpoint came from: shown instead of it (it names the account)


def settings(defaults: dict, project_root: Path | None = None) -> Settings:
    found = owner_file(project_root)
    values = found[1] if found else {}
    where = found[0] if found else ""

    def pick(env_key: str, toml_key: str) -> tuple[str | None, str]:
        if os.environ.get(env_key):
            return os.environ[env_key], "env"
        if values.get(env_key):
            return values[env_key], where
        if defaults.get(toml_key):
            return str(defaults[toml_key]), "videos.toml"
        return None, ""

    bucket, _ = pick("R2_BUCKET", "r2_bucket")
    endpoint, endpoint_from = pick("R2_ENDPOINT", "r2_endpoint")
    endpoint = (endpoint or "").strip().rstrip("/") or None
    if endpoint and not endpoint.split("://", 1)[-1].strip("/"):
        endpoint = None   # "https://" alone
    missing = [k for k, v in (("R2_BUCKET", bucket), ("R2_ENDPOINT", endpoint)) if not v]
    if missing:
        raise R2Error("R2 is not configured: put " + " and ".join(missing)
                      + f" in {DEFAULT_CREDENTIALS} (or the environment)")
    endpoint = str(endpoint)
    instead = f"the endpoint from {endpoint_from}"
    host = endpoint.split("://", 1)[-1].split("/", 1)[0]
    for text in (endpoint, host):
        if len(text) >= 4:
            _HIDE[text] = instead
    if not endpoint.startswith(("https://", "http://")):
        raise R2Error(f"R2_ENDPOINT ({instead}) is not an address: it should read https://<account id>.r2.cloudflarestorage.com")
    return Settings(bucket=str(bucket), endpoint=endpoint, endpoint_from=endpoint_from)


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
        value = value.strip()
        if value[:1] in ("'", '"') and value[1:].find(value[0]) >= 0:   # a quoted value: up to its closing quote
            value = value[1:1 + value[1:].find(value[0])]
        else:                                                           # bare: an inline " # …" is a comment
            value = value.split(" #", 1)[0].split("\t#", 1)[0].strip()
        values[key] = value
    return values


def owner_file(project_root: Path | None) -> tuple[str, dict[str, str]] | None:
    """(where, values) of the owner's KEY=VALUE file, None when there is none; R2Error when it is
    inside the project or others can read it. Never prints the values."""
    named = os.environ.get("R2_CREDENTIALS_FILE")
    path = Path(os.path.expanduser(named or DEFAULT_CREDENTIALS))
    if not path.is_file():
        if named:
            raise R2Error(f"R2_CREDENTIALS_FILE names {_shown(path.absolute())}, which is not a file")
        return None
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
    own_top = _git_toplevel(path.parent)
    if own_top is not None and own_top != Path.home().resolve():   # a dotfiles repository at $HOME is not a project
        raise R2Error(f"refusing the credentials file {_shown(path)}: it is inside a git repository ({_shown(own_top)}); "
                      f"keep it outside any repository, e.g. {DEFAULT_CREDENTIALS}")
    mode = path.stat().st_mode
    if mode & 0o077:
        raise R2Error(f"refusing the credentials file {_shown(path)}: mode {mode & 0o777:o} lets others read it; "
                      f"chmod 600 {_shown(path)}")
    return _shown(path), _parse_env_file(path)


def credentials(project_root: Path | None) -> tuple[str, str, str]:
    """(access key id, secret, where they came from). Never prints the values."""
    key, secret = os.environ.get("R2_ACCESS_KEY_ID"), os.environ.get("R2_SECRET_ACCESS_KEY")
    if key and secret:
        return key, secret, "env"
    if key or secret:
        raise R2Error("only one of R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY is in the environment: set both, "
                      f"or neither (then {DEFAULT_CREDENTIALS} is read)")
    found = owner_file(project_root)
    if found is None:
        raise R2Error("no R2 credentials: set R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY, "
                      f"or write them to {DEFAULT_CREDENTIALS} (or R2_CREDENTIALS_FILE), mode 600")
    where, values = found
    key, secret = values.get("R2_ACCESS_KEY_ID"), values.get("R2_SECRET_ACCESS_KEY")
    if not (key and secret):
        raise R2Error(f"{where} lacks R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY")
    return key, secret, where


def client(endpoint: str, key: str, secret: str):
    try:
        import boto3
        from botocore.config import Config
    except ImportError:
        raise R2Error(f"the R2 commands need boto3: {INSTALL_HINT}") from None
    try:
        return boto3.client(
            "s3", endpoint_url=endpoint, aws_access_key_id=key, aws_secret_access_key=secret,
            region_name="auto",
            config=Config(retries={"max_attempts": RETRIES, "mode": "standard"}, connect_timeout=10, read_timeout=60),
        )
    except ValueError as e:
        raise R2Error(f"R2 endpoint refused by boto3: {e}") from None


def connect(defaults: dict, project_root: Path | None):
    """(boto3 client, Settings, credentials source) or R2Error."""
    s = settings(defaults, project_root)
    key, secret, source = credentials(project_root)
    return client(s.endpoint, key, secret), s, source


def where(s: Settings, source: str) -> str:
    return f"R2: bucket {s.bucket}, endpoint from {s.endpoint_from}; credentials: {source}"


def check_bucket(s3, bucket: str) -> None:
    """The bucket answers (read-only HeadBucket), or R2Error with what it said."""
    from botocore.exceptions import ClientError
    try:
        s3.head_bucket(Bucket=bucket)
    except ClientError as e:
        code = str(e.response.get("Error", {}).get("Code", "")) or "?"
        what = {"404": "no such bucket", "NoSuchBucket": "no such bucket", "403": "access denied (the key's bucket?)",
                "AccessDenied": "access denied (the key's bucket?)"}.get(code, code)
        raise R2Error(f"bucket {bucket!r}: {what}") from None


def _transfer_config():
    from boto3.s3.transfer import TransferConfig
    # files over 64 MB go up in 64 MB parts, four at a time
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
    """'missing', 'same', 'different' or 'unknown': an object against bytes we hold.

    The object's sha256 metadata decides. An object without it (not uploaded
    by this tool) of another size is different; of the same size, a
    single-part ETag decides against our MD5; a multipart ETag (or no MD5 of
    ours) leaves it unknown."""
    if h is None:
        return "missing"
    theirs = remote_sha256(h)
    if theirs:
        return "same" if theirs == sha else "different"
    if h.get("ContentLength") != size:
        return "different"
    etag = str(h.get("ETag", "")).strip('"')
    if md5 and etag and "-" not in etag:
        return "same" if etag == md5 else "different"
    return "unknown"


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


UNKNOWN_HINT = "on R2 without a sha256 (not uploaded by this tool), same size: left as it is; compare it by hand"


def _local_against_release(name: str, sha: str, size: int, release: dict | None, tag: str) -> str | None:
    """Why a local file may not go up under its release name (None: it may). R2 serves it under the
    release's name for a year (immutable), so its bytes must be the release's."""
    if release is None:
        return None   # a dry run without the listing; --yes refuses earlier
    asset = release.get(name)
    if asset is None:
        return f"not on release {tag}: publish it there first (videos:publish), or it is not this name's bytes"
    digest = _release_digest(asset)
    if digest:
        return None if digest == sha else (f"the local file differs from the release's {name} (a new encode?): "
                                           f"publish it under a new name, e.g. {_next_name(name)}, or use --from-release")
    return (f"the release has no digest for {name}, so the local bytes cannot be checked against it: "
            "use --from-release")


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
    except R2Error as e:
        if really:
            raise
        s3, s = None, None
        print(f"R2 not consulted ({_hidden(str(e))}); listing every file.")
    if s3 is not None:
        print(where(s, source))
        check_bucket(s3, s.bucket)

    release = P._remote_assets(tag, repo)
    if release is None:
        if args.from_release or really:
            print(f"error: cannot list release {tag!r} of {repo} (gh missing, not logged in, or no such release)"
                  + ("" if args.from_release else ": the local files are checked against it before they go up"),
                  file=sys.stderr)
            return 2
        print(f"(release {tag} not listed: the local files are not checked against it in this dry run)")

    mode = "Uploading" if really else "Dry run (nothing is uploaded; --yes uploads)"
    print(f"{mode}: {repo} release {tag} -> {object_key(repo, tag, 'NAME')}"
          + (" (bytes from the GitHub release)" if args.from_release else ""))

    refused: list[str] = []
    unknown: list[str] = []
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
                    elif state == "unknown":
                        print(f"  ? {key}: {UNKNOWN_HINT}")
                        unknown.append(name)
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
                                      "--pattern", _glob_literal(name), "--dir", str(d), "--clobber"])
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
            else:
                why = _local_against_release(name, sha, size, release, tag)
                if why:
                    print(f"  ! {key}: refused, {why}")
                    refused.append(name)
                    continue
            state = compare(h, sha, size, md5)
            if state == "same":
                print(f"  = {key}: unchanged, skipping")
            elif state == "unknown":
                print(f"  ? {key}: {UNKNOWN_HINT}")
                unknown.append(name)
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

    tail = f", {len(unknown)} left as they are (no sha256 on R2)" if unknown else ""
    if really:
        print(f"{uploaded} uploaded, {len(refused)} refused{tail}.")
    else:
        print(f"{planned} would be uploaded, {len(refused)} refused{tail}. Re-run with --yes to upload.")
    if refused:
        print(f"refused: {', '.join(refused)}", file=sys.stderr)
        return 1
    return 0


def _glob_literal(name: str) -> str:
    """gh's --pattern is a glob: a name with * ? [ \\ matches itself only once they are bracketed."""
    return "".join(("[\\\\]" if c == "\\" else f"[{c}]") if c in "*?[\\" else c for c in name)


def _next_name(name: str) -> str:
    p = Path(name)
    return f"{p.stem}2{p.suffix}"


def cdn_base(defaults: dict) -> str:
    v = os.environ.get("VIDEO_CDN") or str(defaults.get("cdn_base") or "")
    v = v.strip().rstrip("/")
    return v if v.startswith(("https://", "http://")) else ""


def _get(url: str, origin: str | None, timeout: float = 15) -> tuple[int, dict[str, str]]:
    """(status, headers) of a one-byte range GET; (0, {"error": ...}) when nothing answered."""
    import urllib.error
    import urllib.request
    req = urllib.request.Request(url, headers={"Range": "bytes=0-0", "User-Agent": "slidev-videos r2-check",
                                               **({"Origin": origin} if origin else {})})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            r.read(16)
            return r.status, {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in (e.headers or {}).items()}
    except (urllib.error.URLError, OSError) as e:
        return 0, {"error": str(getattr(e, "reason", e))}


def probe_public(url: str, name: str, origin: str = PROBE_ORIGIN) -> list[str]:
    """What is wrong with how the public address serves a file ([] when nothing). Asked first without
    an Origin (a plate, an old deck) and then with one (a CDN clip, crossorigin): a cached answer
    without CORS must not be what the second gets."""
    problems: list[str] = []
    status, hdr = _get(url, None)
    if status == 0:
        return [f"no answer ({hdr.get('error', '?')})"]
    if status != 206:
        problems.append(f"HTTP {status} to a range request, not 206")
    if status < 400:
        ctype = hdr.get("content-type", "").split(";")[0].strip()
        if ctype != content_type(name):
            problems.append(f"Content-Type {ctype or 'none'}, expected {content_type(name)}")
        enc = hdr.get("content-encoding", "").strip().lower()
        if enc and enc != "identity":
            problems.append(f"Content-Encoding {enc} (a range request needs the bytes as stored)")
    status2, hdr2 = _get(url, origin)
    ctype2 = hdr2.get("content-type", "").split(";")[0].strip()
    if status2 == 0:
        problems.append(f"no answer with Origin {origin} ({hdr2.get('error', '?')})")
    elif status2 != 206:
        problems.append(f"HTTP {status2} with Origin {origin}, not 206")
    elif ctype2 != content_type(name):
        problems.append(f"Content-Type {ctype2 or 'none'} with Origin {origin}, expected {content_type(name)}")
    elif hdr2.get("access-control-allow-origin", "").strip() not in ("*", origin):
        got = hdr2.get("access-control-allow-origin")
        problems.append(f"Access-Control-Allow-Origin {got!r} for Origin {origin}, after a request without one"
                        if got else f"no Access-Control-Allow-Origin for Origin {origin}, after a request without one")
    return problems


def cmd_r2_check(args: argparse.Namespace) -> int:
    from . import pipeline as P
    report = P._report(args)
    talk = _talk(P)
    if isinstance(talk, int):
        return talk
    defaults, videos, repo, tag = talk
    public = cdn_base(defaults) if args.public else ""
    if args.public and not public:
        raise R2Error("--public needs the public address: cdn_base in [defaults] of videos.toml, or VIDEO_CDN")
    s3, s, source = connect(defaults, P.TALK)
    prefix = object_key(repo, tag, "x")[:-1]
    print(where(s, source) + f"; prefix {prefix}")
    check_bucket(s3, s.bucket)
    release = P._remote_assets(tag, repo)
    if release is None:
        print(f"error: cannot list release {tag!r} of {repo} (gh missing, not logged in, or no such release): "
              "it says which files there are to compare", file=sys.stderr)
        return 2

    rows: list[dict] = []
    for v in videos:
        name = v.name
        local = P.WEB_DIR / name
        asset = release.get(name)
        if not local.is_file() and asset is None:
            continue
        key = prefix + name
        h = head(s3, s.bucket, key)
        digest = _release_digest(asset)
        local_differs = False
        if digest:   # the release is what the fallback serves: R2 must hold its bytes
            size, sha, md5 = asset.get("size", -1), digest, None
            against = "release"
            if local.is_file():
                lsha, lmd5 = file_digests(local)
                local_differs = lsha != digest
                if not local_differs:
                    md5 = lmd5
        elif local.is_file():
            size = local.stat().st_size
            sha, md5 = file_digests(local)
            against = "local (the release has no digest)" if asset else "local"
            local_differs = bool(asset) and asset.get("size") is not None and asset["size"] != size
        else:   # a release asset without a digest and no local file: the size alone proves nothing
            size, sha, md5 = asset.get("size", -1), None, None
            against = "release (no digest)"
        if h is None:
            state = "missing"
        elif sha:
            state = compare(h, sha, size, md5)
        else:
            state = "unknown" if h.get("ContentLength") == size else "different"
        row = {"name": name, "key": key, "state": state, "against": against, "local_differs": local_differs}
        label = {"same": "on R2, same sha256", "different": "on R2, DIFFERENT sha256",
                 "unknown": "on R2, sha256 unknown", "missing": "MISSING on R2"}[state]
        print(f"  {label + ':':<26}{name}  (against the {against} file)"
              + ("  LOCAL FILE DIFFERS from the release" if local_differs else ""))
        if public and state != "missing":
            row["public"] = probe_public(f"{public}/{key}", name)
            print(f"  {'public: ok' if not row['public'] else 'public: PROBLEM':<26}{name}"
                  + ("" if not row["public"] else "  " + "; ".join(row["public"])))
        rows.append(row)

    listed = {v.name for v in videos}
    extra = sorted(n for n in list_prefix(s3, s.bucket, prefix) if n not in listed)
    for name in extra:
        print(f"  {'not in manifest:':<26}{name}  (report only)")

    by = lambda st: [r["name"] for r in rows if r["state"] == st]  # noqa: E731
    missing, different, unknown = by("missing"), by("different"), by("unknown")
    bad_public = [r["name"] for r in rows if r.get("public")]
    local_differ = [r["name"] for r in rows if r["local_differs"]]
    report.update({"bucket": s.bucket, "prefix": prefix, "files": rows, "missing": missing,
                   "different": different, "unknown": unknown, "extra": extra, "local_differs": local_differ,
                   **({"public": public, "public_problems": bad_public} if public else {})})
    same = len(by("same"))
    print(f"{same} same, {len(different)} different, {len(unknown)} unknown, {len(missing)} missing, "
          f"{len(extra)} not in manifest." + (f" Public address: {len(bad_public)} with problems." if public else ""))
    if not rows:
        print(f"nothing compared: no manifest file is on release {tag} or in {P.WEB_DIR}", file=sys.stderr)
        return 1
    return 1 if missing or different or unknown or bad_public or local_differ else 0


def add_parsers(sub, parents=()) -> None:
    p = sub.add_parser("r2-publish", parents=list(parents),
                       help="upload web files to Cloudflare R2 (dry run unless --yes; never overwrites or deletes)")
    p.add_argument("--yes", action="store_true", help="really upload (default: list what would be uploaded)")
    p.add_argument("--only", nargs="+", metavar="NAME", help="limit to named file(s)")
    p.add_argument("--from-release", action="store_true", dest="from_release",
                   help="take the bytes from the talk's GitHub release instead of the local web dir")
    p.set_defaults(func=_guarded(cmd_r2_publish))
    c = sub.add_parser("r2-check", parents=list(parents),
                       help="compare the manifest's published files with R2: same / different / unknown / missing / extra")
    c.add_argument("--public", action="store_true",
                   help="also ask the public address (cdn_base) for each file on R2: 206, type, encoding, CORS")
    c.set_defaults(func=_guarded(cmd_r2_check))


def _guarded(fn):
    """A setup or S3 error (config, boto3 missing, no bucket, R2 unreachable, an upload that failed)
    is exit 2 with one line, never a traceback."""
    def run(args: argparse.Namespace) -> int:
        try:
            return fn(args)
        except R2Error as e:
            return _fail(args, str(e))
        except Exception as e:   # botocore / boto3 errors, imported lazily: matched by module
            mod = type(e).__module__ or ""
            if not mod.startswith(("botocore", "boto3", "s3transfer")):
                raise
            return _fail(args, f"R2: {type(e).__name__}: {e}")
    run.__name__ = fn.__name__
    return run


def _fail(args: argparse.Namespace, msg: str) -> int:
    print(f"error: {_hidden(' '.join(str(msg).split()))}", file=sys.stderr)
    return 2
