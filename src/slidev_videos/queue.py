"""`slidev-videos queue`: the machine's render slot as a queue.

Heavy renders (Playwright shots, stage recordings, venue suites, ffmpeg
encodes, Blender bakes) share one machine and one lock,
`/tmp/slidev-stage-shots.lock` ($SLIDEV_RENDER_LOCK). A bare
`flock <lock> cmd` blocks its caller and says nothing while it waits. Here a
caller submits a job and gets its id at once; one worker per machine runs
the jobs one at a time, by priority, then submit time, each under the same
flock, so a hand-run `flock <lock> …` and the queue still exclude each other.

    slidev-videos queue submit [--name N] [--priority P] [--cwd D] [--env K=V …] [--env-from-shell K …] -- CMD …
    slidev-videos queue wait ID [--timeout S]
    slidev-videos queue run [--wait-max S] [--name N] [--priority P] -- CMD …   (submit + wait)
    slidev-videos queue status [--json]
    slidev-videos queue cancel ID

State lives in $XDG_STATE_HOME/slidev-render-queue (default
~/.local/state/slidev-render-queue):

    jobs/<id>.json    the job: command, cwd, environment (an allowlist), state
                      (queued, running, done, failed, cancelled, expired), exit code,
                      start, end, the worker's pid; written atomically
    jobs/<id>.log     the command's stdout and stderr
    queue.lock        flock held for each short read-modify-write of the jobs
    worker.lock       flock the one worker holds for its whole life
    worker.pid        that worker's pid and start time
    worker.log        the worker's own messages

Beside the render lock the worker keeps the records the outreach talk CLI
(talk.py's RenderLock) reads and writes: `<lock>.who`, the holder, while a job
runs; `<lock>.q/<priority>-<ns>-<pid>.json`, its place among talk.py's waiters,
while it waits for the lock. Only the first ticket tries the lock.
"""
from __future__ import annotations

import argparse
import contextlib
import ctypes
import datetime as dt
import fcntl
import json
import os
import re
import secrets
import shlex
import signal
import statistics
import subprocess
import sys
import time
import traceback
from pathlib import Path

DEFAULT_LOCK = "/tmp/slidev-stage-shots.lock"
EXIT_TIMEOUT = 75          # EX_TEMPFAIL: `wait --timeout` ran out, the job goes on
EXIT_CANCELLED = 130       # a job cancelled before it started
EXIT_LOST = 1              # a job whose worker died has no exit code of its own
KEEP_DAYS = 7
EXPIRE_HOURS = 12          # a job still queued this long after its submit is dropped when a worker starts
TAIL_LINES = 20
FINISHED = ("done", "failed", "cancelled", "expired")
# The same order as talk.py's render queue: what blocks a venue first, then
# recordings, then looks, then the rest.
PRIORITY = {"deploy": 0, "ready": 0, "record": 1, "pptx": 1, "shots": 2, "review": 2}
PRIORITY_REST = 3
PRIORITIES = (0, 1, 2, 3)


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.environ[name])
    except (KeyError, ValueError):
        return default


def idle_s() -> float:
    """Seconds an idle worker waits for a job before it exits."""
    return _env_float("SLIDEV_RENDER_QUEUE_IDLE", 60.0)


def poll_s() -> float:
    return _env_float("SLIDEV_RENDER_QUEUE_POLL", 0.2)


def kill_after_s() -> float:
    """Seconds between a cancel's SIGTERM to a job's group and the SIGKILL that follows it."""
    return _env_float("SLIDEV_RENDER_QUEUE_KILL_AFTER", 10.0)


def lock_path() -> Path:
    return Path(os.environ.get("SLIDEV_RENDER_LOCK") or DEFAULT_LOCK)


def state_dir() -> Path:
    base = os.environ.get("XDG_STATE_HOME") or str(Path.home() / ".local" / "state")
    return Path(base) / "slidev-render-queue"


def now_iso(ts: float | None = None) -> str:
    return dt.datetime.fromtimestamp(time.time() if ts is None else ts).astimezone().isoformat(timespec="seconds")


def ago(seconds: float | None) -> str:
    if seconds is None:
        return "?"
    s = int(round(seconds))
    if s >= 3600:
        return f"{s // 3600}h{s % 3600 // 60:02d}m"
    if s >= 60:
        return f"{s // 60}m{s % 60:02d}s"
    return f"{s}s"


# ---------------------------------------------------------------- files

def write_json(path: Path, obj: dict) -> None:
    """Atomically: a private temporary beside it, fsynced, then renamed over it."""
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(json.dumps(obj, indent=1, ensure_ascii=False) + "\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp, path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def read_json(path: Path) -> dict | None:
    try:
        obj = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return obj if isinstance(obj, dict) else None


# ---------------------------------------------------------------- processes

def proc_start(pid) -> str | None:
    """The process's start time in clock ticks since boot (/proc/<pid>/stat), to tell a reused pid."""
    try:
        return Path(f"/proc/{int(pid)}/stat").read_text().rsplit(")", 1)[1].split()[19]
    except (OSError, ValueError, IndexError, TypeError):
        return None


def alive(pid, start: str | None = None) -> bool:
    try:
        pid = int(pid)
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        pass
    except (TypeError, ValueError, OverflowError):
        return False
    if start is not None:
        now = proc_start(pid)
        if now is not None and now != start:
            return False
    try:     # a zombie is dead for our purposes
        state = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[0]
        return state != "Z"
    except (OSError, IndexError):
        return True


def boot_time() -> float | None:
    """The machine's boot time (epoch seconds, /proc/stat btime), or None where there is none."""
    try:
        return float(next(int(l.split()[1]) for l in Path("/proc/stat").read_text().splitlines()
                          if l.startswith("btime ")))
    except (OSError, ValueError, IndexError, StopIteration):
        return None


def proc_started_at(pid) -> float | None:
    """When the process started (epoch seconds), or None where /proc cannot say."""
    try:
        ticks = int(proc_start(pid) or "")
        btime = boot_time()
        return None if btime is None else btime + ticks / os.sysconf("SC_CLK_TCK")
    except (OSError, ValueError):
        return None


def proc_age(pid: int) -> float | None:
    started = proc_started_at(pid)
    return None if started is None else max(0.0, time.time() - started)


def record_alive(pid, start: str | None = None, since: float | None = None) -> bool:
    """A record's process is alive and is the one that wrote it: by its start time in clock
    ticks (`start`, as proc_start gives it) when the record has one, else by its start being no
    later than the record's own time (`since`, epoch seconds): a pid reused after the writer died
    belongs to a process that started after the record was written."""
    if not alive(pid, start):
        return False
    if start is None and since is not None:
        started = proc_started_at(pid)
        if started is not None and started > since + 2.0:      # btime is whole seconds
            return False
    return True


def cmdline(pid: int) -> str | None:
    try:
        raw = Path(f"/proc/{pid}/cmdline").read_bytes()
    except OSError:
        return None
    parts = [p.decode("utf-8", "replace") for p in raw.split(b"\0") if p]
    return shlex.join(parts) if parts else None


def flock_holders(lock: Path, locks: str | None = None) -> set[int]:
    """The pids /proc/locks (or the text `locks`) names as holding a flock on `lock` (a hand-run
    flock(1) included), matched by device and inode: an inode number alone repeats across
    filesystems."""
    try:
        st = lock.stat()
        text = Path("/proc/locks").read_text() if locks is None else locks
    except OSError:
        return set()
    want = (os.major(st.st_dev), os.minor(st.st_dev), st.st_ino)
    holders = set()
    for line in text.splitlines():
        parts = line.split()
        if len(parts) > 5 and parts[1] == "FLOCK" and "->" not in parts:
            try:                       # MAJOR:MINOR:INODE, the device numbers in hex
                major, minor, ino = parts[5].split(":")
                if (int(major, 16), int(minor, 16), int(ino)) == want:
                    holders.add(int(parts[4]))
            except ValueError:
                continue
    return holders


def held_by_caller(lock: Path) -> bool:
    """This run is already inside the slot: told so, or an ancestor holds the flock."""
    if os.environ.get("SLIDEV_STAGE_SHOTS_LOCKED") == str(lock):
        return True
    holders = flock_holders(lock)
    if not holders:
        return False
    pid = os.getppid()
    for _ in range(64):
        if pid in holders:
            return True
        try:
            pid = int(Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()[1])
        except (OSError, ValueError, IndexError):
            return False
        if pid <= 1:
            return False
    return False


def exit_code(rc: int) -> int:
    """Popen's -N (killed by signal N) as a shell says it, 128 + N."""
    return 128 - rc if rc < 0 else rc


# prctl(2): PR_SET_PDEATHSIG, the signal a child gets when the thread that forked it dies
PR_SET_PDEATHSIG = 1


def die_with_parent(sig: int = signal.SIGTERM):
    """A preexec_fn for a job's command: on Linux the kernel sends it `sig` when the worker
    dies, killed or not, so a slot freed by a dead worker does not leave its command running.
    None where prctl is not to be had (the reap in the next worker stops the group there)."""
    if not sys.platform.startswith("linux"):
        return None
    try:
        libc = ctypes.CDLL(None, use_errno=True)
        prctl = libc.prctl
    except (OSError, AttributeError):
        return None
    parent = os.getpid()

    def preexec() -> None:
        prctl(PR_SET_PDEATHSIG, int(sig), 0, 0, 0)
        if os.getppid() != parent:     # the worker died before prctl took: no signal will come
            os.kill(os.getpid(), sig)
    return preexec


def kill_group(pid, start, sig=signal.SIGTERM) -> bool:
    """Signal a job's process group (its leader started it in a session of its own)."""
    if not pid or not alive(pid, start):
        return False
    try:
        os.killpg(int(pid), sig)
        return True
    except (ProcessLookupError, PermissionError):
        return False


# ---------------------------------------------------------------- the job's environment
# A job file stores only these of the submitter's variables (no tokens on disk), plus what
# --env and --env-from-shell name; the worker lays them over its own minimal environment.
ENV_NAMES = frozenset((
    "PATH", "HOME", "USER", "LANG", "TZ", "DISPLAY", "WAYLAND_DISPLAY", "LD_LIBRARY_PATH",
    "NODE_OPTIONS", "NODE_PATH", "PNPM_HOME", "CONDA_PREFIX"))
ENV_PREFIXES = ("LC_", "XDG_", "SLIDEV_", "OUTREACH_", "TALK_", "VISUALS_", "MESA_", "LIBGL_",
                "GALLIUM_", "npm_config_", "PYTHON", "MAMBA_")
# the worker's own base for every job
BASE_NAMES = ("PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "TMPDIR")


# Never written to a job file: a name containing one of SECRET_PARTS anywhere, or one of
# SECRET_WORDS as a whole word between underscores (PAT, not the PAT in PATH), or ANTHROPIC_*.
SECRET_PARTS = ("SECRET", "PASSWORD", "PASSWD", "APIKEY", "API_KEY", "CREDENTIAL", "COOKIE")
SECRET_WORDS = frozenset(("TOKEN", "KEY", "PASS", "PAT", "AUTH", "OAUTH"))
SECRET_RULE = ("GH_TOKEN, *TOKEN*, *KEY*, *PASS*, *PAT*, *AUTH* (as words), *SECRET*, *PASSWORD*, "
               "*PASSWD*, *APIKEY*, *API_KEY*, *CREDENTIAL*, *COOKIE*, ANTHROPIC_*")


def secret_name(name: str) -> bool:
    """A variable that is never written to a job file (SECRET_RULE)."""
    n = name.upper()
    return (n.startswith("ANTHROPIC_") or any(p in n for p in SECRET_PARTS)
            or any(w in SECRET_WORDS for w in re.split(r"_+", n)))


def allowed_name(name: str) -> bool:
    return (name in ENV_NAMES or name.startswith(ENV_PREFIXES)) and not secret_name(name)


class SecretEnv(ValueError):
    pass


def job_env(base: dict, extra: dict | None = None) -> dict:
    """The variables a job file stores: the allowlisted part of `base`, then `extra` (the
    caller's --env and --env-from-shell). A secret name in `extra` raises SecretEnv."""
    bad = sorted(k for k in (extra or {}) if secret_name(k))
    if bad:
        raise SecretEnv(f"{', '.join(bad)}: a token, key or secret is never written to a job file "
                        f"(names matching {SECRET_RULE})")
    return {**{k: v for k, v in base.items() if allowed_name(k)}, **(extra or {})}


def base_env() -> dict:
    """The worker's minimal environment, under each job's stored one."""
    env = {k: os.environ[k] for k in BASE_NAMES if k in os.environ}
    env.setdefault("PATH", "/usr/local/bin:/usr/bin:/bin")
    return env


# ---------------------------------------------------------------- the queue

def default_name(cmd: list[str]) -> str:
    """The program and up to two words after it, stopping at the first option:
    `pnpm talk shots X` -> "pnpm talk shots", `ffmpeg -i …` -> "ffmpeg"."""
    words = [Path(cmd[0]).name]
    for a in cmd[1:3]:
        if a.startswith("-") or "=" in a:
            break
        words.append(Path(a).name if "/" in a else a)
    return " ".join(words)


def default_priority(name: str) -> int:
    for w in name.replace(":", " ").split():
        if w in PRIORITY:
            return PRIORITY[w]
    return PRIORITY_REST


class Queue:
    def __init__(self, root: Path | None = None, lock: Path | None = None):
        self.root = root or state_dir()
        self.jobs = self.root / "jobs"
        self.lock = lock or lock_path()
        self.who = Path(f"{self.lock}.who")
        self.tickets_dir = Path(f"{self.lock}.q")

    def mkdirs(self) -> None:
        # private: a job file holds part of its submitter's environment
        self.root.parent.mkdir(parents=True, exist_ok=True)
        self.root.mkdir(exist_ok=True, mode=0o700)
        self.jobs.mkdir(exist_ok=True, mode=0o700)

    def job_path(self, jid: str) -> Path:
        return self.jobs / f"{jid}.json"

    def log_path(self, jid: str) -> Path:
        return self.jobs / f"{jid}.log"

    @contextlib.contextmanager
    def state_lock(self):
        self.mkdirs()
        f = open(self.root / "queue.lock", "a")
        try:
            fcntl.flock(f, fcntl.LOCK_EX)
            yield
        finally:
            fcntl.flock(f, fcntl.LOCK_UN)
            f.close()

    # ---- jobs
    def all_jobs(self) -> list[dict]:
        out = []
        try:
            paths = [p for p in self.jobs.iterdir() if p.suffix == ".json" and not p.name.startswith(".")]
        except OSError:
            return out
        for p in paths:
            rec = read_json(p)
            if rec and rec.get("id") == p.stem:
                out.append(rec)
        return out

    @staticmethod
    def order(rec: dict) -> tuple:
        return (rec.get("priority", PRIORITY_REST), rec.get("submitted_ns", 0), rec["id"])

    def queued(self, jobs: list[dict] | None = None) -> list[dict]:
        return sorted((j for j in (jobs if jobs is not None else self.all_jobs()) if j.get("state") == "queued"),
                      key=self.order)

    def get(self, jid: str) -> dict | None:
        return read_json(self.job_path(jid))

    def put(self, rec: dict) -> None:
        write_json(self.job_path(rec["id"]), rec)

    def find(self, ref: str) -> dict | None:
        """A job by its id or a unique prefix of it."""
        rec = self.get(ref) if "/" not in ref else None
        if rec:
            return rec
        hits = [j for j in self.all_jobs() if j["id"].startswith(ref)]
        return hits[0] if len(hits) == 1 else None

    def submit(self, cmd: list[str], *, name: str | None = None, priority: int | None = None,
               cwd: str | None = None, env: dict | None = None, extra_env: dict | None = None
               ) -> tuple[dict, bool]:
        """Write a queued job; start a worker if none is alive. -> (job, started a worker).
        `env` (default: this process's) is cut to the allowlist; `extra_env` is kept whole, but a
        secret name in it raises SecretEnv before anything is written."""
        stored = job_env(os.environ if env is None else env, extra_env)
        name = name or default_name(cmd)
        rec = {
            "id": None, "name": name,
            "priority": priority if priority is not None else default_priority(name),
            "cmd": list(cmd), "cwd": str(Path(cwd or os.getcwd()).resolve()),
            "env": stored,
            "submitted": now_iso(), "submitted_ns": time.time_ns(), "submitter_pid": os.getpid(),
            "state": "queued", "exit": None, "start": None, "end": None, "start_ts": None, "end_ts": None,
            "worker_pid": None, "worker_start": None, "child_pid": None, "child_start": None,
            "error": None, "cancel_requested": False, "lock": str(self.lock),
        }
        with self.state_lock():
            while True:
                jid = f"{time.strftime('%Y%m%d-%H%M%S')}-{secrets.token_hex(3)}"
                if not self.job_path(jid).exists():
                    break
            rec["id"] = jid
            rec["log"] = str(self.log_path(jid))
            self.put(rec)
            self.reap()
            started = self.ensure_worker()
        return rec, started

    def reap(self) -> list[str]:
        """Under the state lock: running jobs whose worker died are failed ("worker lost"), and
        what is left of their command is stopped. -> the ids failed."""
        lost = []
        for rec in self.all_jobs():
            if rec.get("state") != "running" or alive(rec.get("worker_pid"), rec.get("worker_start")):
                continue
            kill_group(rec.get("child_pid"), rec.get("child_start"))
            rec.update(state="failed", error="worker lost", end_ts=time.time(), end=now_iso())
            self.put(rec)
            lost.append(rec["id"])
        return lost

    # ---- the worker's pidfile
    def worker(self) -> dict | None:
        """The live worker's record, or None."""
        rec = read_json(self.root / "worker.pid")
        if rec and alive(rec.get("pid"), rec.get("start")):
            return rec
        return None

    def worker_alive(self) -> bool:
        if self.worker():
            return True
        # one that has its lock but not yet its pidfile
        try:
            f = open(self.root / "worker.lock", "a")
        except OSError:
            return False
        try:
            fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return True
        finally:
            f.close()
        return False

    def ensure_worker(self) -> bool:
        """Under the state lock, so an idle worker's exit and a submit cannot cross."""
        if self.worker_alive():
            return False
        spawn_worker(self)
        return True

    # ---- the render lock's records, shared with talk.py
    def holder(self) -> dict | None:
        """Who holds the render lock: the record in <lock>.who (the queue's or talk.py's), else a
        bare flock's pid from /proc/locks; None when free."""
        holders = flock_holders(self.lock)
        rec = read_json(self.who)
        if rec and record_alive(rec.get("pid"), rec.get("pid_start"), _num(rec.get("started_ts"))) \
                and (not holders or int(rec["pid"]) in holders):
            started = rec.get("started_ts")
            return {**rec, "age": time.time() - started if isinstance(started, (int, float)) else None,
                    "queue": bool(rec.get("queue_job"))}
        if holders:
            pid = min(holders)
            return {"pid": pid, "bare": True, "age": proc_age(pid), "cmd": cmdline(pid), "queue": False}
        return None

    def tickets(self) -> list[dict]:
        """The live waiters in <lock>.q/ (talk.py's and the worker's), in queue order."""
        out = []
        try:
            names = sorted(p.name for p in self.tickets_dir.iterdir()
                           if p.suffix == ".json" and not p.name.startswith("."))
        except OSError:
            return out
        for n in names:
            try:
                prio, ns, pid = n[:-5].split("-")
                rec = {**(read_json(self.tickets_dir / n) or {}), "ticket": n,
                       "priority": int(prio), "pid": int(pid), "since_ns": int(ns)}
            except ValueError:
                continue
            # a talk CLI ticket is named for the time its own process wrote it; a worker's for its
            # job's submit, which can be before the worker started, so a worker's ticket without
            # pid_start (an older worker's) is checked by its pid alone
            since = None if rec.get("queue_job") else rec["since_ns"] / 1e9
            if not record_alive(rec["pid"], rec.get("pid_start"), since):
                (self.tickets_dir / n).unlink(missing_ok=True)
                continue
            out.append(rec)
        return out

    # ---- upkeep
    def expire(self, now: float | None = None, boot: float | None = None) -> list[dict]:
        """Under the state lock: queued jobs submitted more than EXPIRE_HOURS ago, or before the
        machine booted (`boot`, default /proc/stat's btime), are set `expired`: whoever asked for
        them has long stopped waiting, and a render after a reboot is run against what has since
        changed. -> the jobs expired."""
        now = time.time() if now is None else now
        boot = boot_time() if boot is None else boot
        out = []
        for rec in self.queued():
            submitted = (rec.get("submitted_ns") or 0) / 1e9
            if boot is not None and submitted < boot:
                why = "submitted before the machine booted"
            elif now - submitted > EXPIRE_HOURS * 3600:
                why = f"queued for {ago(now - submitted)}, over {EXPIRE_HOURS} h"
            else:
                continue
            rec.update(state="expired", error=f"expired: {why}", end_ts=now, end=now_iso(now))
            self.put(rec)
            out.append(rec)
        return out

    def rotate(self, keep_days: float = KEEP_DAYS) -> int:
        """Drop finished jobs (record and log) that ended more than `keep_days` ago, and logs and
        temporaries with no record of that age. -> files removed."""
        cut = time.time() - keep_days * 86400
        n = 0
        with self.state_lock():
            for rec in self.all_jobs():
                if rec.get("state") in FINISHED and (rec.get("end_ts") or rec.get("submitted_ns", 0) / 1e9) < cut:
                    for p in (self.log_path(rec["id"]), self.job_path(rec["id"])):
                        if p.exists():
                            p.unlink()
                            n += 1
            for p in self.jobs.iterdir():
                stray = (p.suffix == ".log" and not self.job_path(p.stem).exists()) or p.name.startswith(".")
                try:
                    if stray and p.stat().st_mtime < cut:
                        p.unlink()
                        n += 1
                except OSError:
                    pass
        wlog = self.root / "worker.log"
        try:
            if wlog.stat().st_size > 1_000_000:
                os.replace(wlog, self.root / "worker.log.1")
        except OSError:
            pass
        return n

    def durations(self) -> dict[str, float]:
        """The median run time of the done jobs, by name."""
        by: dict[str, list[float]] = {}
        for rec in self.all_jobs():
            if rec.get("state") == "done" and rec.get("start_ts") and rec.get("end_ts"):
                by.setdefault(rec["name"], []).append(rec["end_ts"] - rec["start_ts"])
        return {k: statistics.median(v) for k, v in by.items()}


# ---------------------------------------------------------------- the worker

def spawn_worker(q: Queue) -> None:
    """A detached worker: double fork, a session of its own, stdio on worker.log, and no other
    descriptor of its caller's. It runs this very package (PYTHONPATH), whichever checkout the
    caller imported it from."""
    q.mkdirs()
    log = open(q.root / "worker.log", "ab")
    pkg_parent = str(Path(__file__).resolve().parent.parent)
    env = {**base_env(), **job_env(os.environ)}       # the worker carries no tokens either
    env["PYTHONPATH"] = pkg_parent + (os.pathsep + env["PYTHONPATH"] if env.get("PYTHONPATH") else "")
    env["SLIDEV_RENDER_LOCK"] = str(q.lock)
    env["XDG_STATE_HOME"] = str(q.root.parent)
    argv = [sys.executable, "-m", "slidev_videos.queue", "worker"]
    pid = os.fork()
    if pid == 0:                                    # first child
        try:
            os.setsid()
            if os.fork() != 0:
                os._exit(0)
            devnull = os.open(os.devnull, os.O_RDONLY)
            os.dup2(devnull, 0)
            os.dup2(log.fileno(), 1)
            os.dup2(log.fileno(), 2)
            # Close everything else the caller had open. Under `flock <lock> slidev-videos queue
            # submit …` fd 3 is flock(1)'s descriptor on the render lock, opened without
            # close-on-exec: a worker that kept it would hold the lock after flock exits, then
            # block on its own flock of the same file, and the queue and every bare flock with it.
            os.closerange(3, _max_fd())
            os.chdir("/")
            os.execve(sys.executable, argv, env)
        finally:
            os._exit(127)
    log.close()
    os.waitpid(pid, 0)


def _num(x) -> float | None:
    return float(x) if isinstance(x, (int, float)) else None


def _max_fd() -> int:
    try:
        n = os.sysconf("SC_OPEN_MAX")
    except (OSError, ValueError):
        n = -1
    return n if n > 0 else 65536


class _Stop(Exception):
    pass


def _raise_stop(signum, _frame):
    raise _Stop(signal.Signals(signum).name)


class Worker:
    def __init__(self, q: Queue):
        self.q = q
        self.pid = os.getpid()
        self.start = proc_start(self.pid)
        self.ticket: Path | None = None
        self.current: str | None = None        # the id of the job being taken or run

    def fail_current(self, e: BaseException) -> bool:
        """Mark the job self.current failed with the error `e`, if it is still queued or running;
        stop what is left of its command. -> whether a job was marked."""
        jid = self.current
        with self.q.state_lock():
            rec = self.q.get(jid)
            if not rec or rec.get("state") not in ("queued", "running"):
                return False
            if rec.get("state") == "running":
                kill_group(rec.get("child_pid"), rec.get("child_start"), signal.SIGKILL)
            rec.update(state="failed", error=f"worker error: {type(e).__name__}: {e}"[:500],
                       end_ts=time.time(), end=now_iso())
            if not isinstance(rec.get("exit"), int):
                rec["exit"] = EXIT_LOST
            self.q.put(rec)
        self.say(f"{jid}: failed, {rec['error']}")
        return True

    def say(self, msg: str) -> None:
        print(f"{now_iso()} worker {self.pid}: {msg}", flush=True)

    def main(self) -> int:
        q = self.q
        q.mkdirs()
        signal.signal(signal.SIGHUP, signal.SIG_IGN)
        wl = open(q.root / "worker.lock", "a")
        deadline = time.monotonic() + 2.0          # a submitter's liveness test holds it for an instant
        while True:
            try:
                fcntl.flock(wl, fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() > deadline:
                    self.say("another worker holds worker.lock; exiting")
                    return 0
                time.sleep(0.05)
        write_json(q.root / "worker.pid", {"pid": self.pid, "start": self.start, "started": now_iso()})
        self.say(f"up (lock {q.lock}, idle exit after {idle_s():g} s)")
        signal.signal(signal.SIGTERM, _raise_stop)
        signal.signal(signal.SIGINT, _raise_stop)
        try:
            with q.state_lock():
                for rec in q.expire():
                    self.say(f"{rec['id']}: {rec['error']}")
            q.rotate()
            rotated = time.monotonic()
            idle_since = time.monotonic()
            unblamed = 0
            while True:
                with q.state_lock():
                    for jid in q.reap():
                        self.say(f"{jid}: failed, worker lost")
                    waiting = q.queued()
                    if not waiting and time.monotonic() - idle_since >= idle_s():
                        # exit inside the state lock: a submit either sees this worker's job scan
                        # or finds worker.lock free and starts another
                        (q.root / "worker.pid").unlink(missing_ok=True)
                        fcntl.flock(wl, fcntl.LOCK_UN)
                        wl.close()
                        self.say("idle; exiting")
                        return 0
                if not waiting:
                    time.sleep(poll_s())
                    continue
                self.current = None
                try:
                    self.run_next()
                    unblamed = 0
                except _Stop:
                    raise
                except Exception as e:
                    # one job's error must not take the worker down: the next worker would
                    # pick the same job and die on it too
                    self.say(f"error: {e!r}\n{traceback.format_exc().rstrip()}")
                    if self.current is None or not self.fail_current(e):
                        unblamed += 1          # no job to blame: retry a few times, then give up
                        if unblamed >= 5:
                            self.say("five errors in a row that no job explains; exiting")
                            return 1
                        time.sleep(1.0)
                idle_since = time.monotonic()
                if time.monotonic() - rotated > 3600:
                    q.rotate()
                    rotated = time.monotonic()
        except _Stop as e:
            self.say(f"stopped by {e}")
            return 0
        finally:
            self.drop_ticket()
            rec = read_json(q.root / "worker.pid")
            if rec and rec.get("pid") == self.pid:
                (q.root / "worker.pid").unlink(missing_ok=True)

    # ---- the render lock, in turn with talk.py's waiters
    def drop_ticket(self) -> None:
        if self.ticket:
            self.ticket.unlink(missing_ok=True)
            self.ticket = None

    def place_ticket(self, job: dict) -> None:
        name = f"{job['priority']}-{job['submitted_ns']:020d}-{self.pid}.json"
        if self.ticket and self.ticket.name == name and self.ticket.exists():
            return
        self.drop_ticket()
        self.q.tickets_dir.mkdir(parents=True, exist_ok=True)
        self.ticket = self.q.tickets_dir / name
        write_json(self.ticket, {"pid": self.pid, "pid_start": self.start, "worktree": job["cwd"], "talk": None,
                                 "verb": job["name"],
                                 "priority": job["priority"], "queue_job": job["id"],
                                 "started_ts": time.time(), "started": now_iso()})

    def acquire(self, f) -> dict | None:
        """Take the render lock for the best queued job. -> that job, now running, or None when
        nothing is queued any more (the lock not taken)."""
        q = self.q
        said = None
        try:
            while True:
                with q.state_lock():
                    waiting = q.queued()
                if not waiting:
                    return None
                best = waiting[0]
                self.current = best.get("id")
                got = False
                if self.ticket is None and not q.tickets():
                    got = _try_flock(f)
                if not got:
                    self.place_ticket(best)
                    line = q.tickets()
                    if line and line[0]["ticket"] == self.ticket.name:
                        got = _try_flock(f)
                if got:
                    self.write_who(best)                # the holder is named before the job reads running
                    with q.state_lock():
                        rec = q.get(best["id"])
                        if rec and rec.get("state") == "queued":
                            rec.update(state="running", start_ts=time.time(), start=now_iso(),
                                       worker_pid=self.pid, worker_start=self.start)
                            q.put(rec)
                            return rec
                    self.drop_who()                     # cancelled meanwhile: pick again
                    fcntl.flock(f, fcntl.LOCK_UN)
                    continue
                h = q.holder()
                news = (h or {}).get("pid")
                if news != said:
                    self.say(f"{best['id']} waits for {q.lock}: "
                             + (f"held by pid {h['pid']}" + (f" ({h.get('verb')})" if h.get("verb") else "")
                                if h else "free, another waiter goes first"))
                    said = news
                time.sleep(poll_s())
        finally:
            self.drop_ticket()

    def write_who(self, job: dict) -> None:
        write_json(self.q.who, {"pid": self.pid, "pid_start": self.start, "worktree": job["cwd"], "talk": None,
                                "verb": job["name"],
                                "priority": job["priority"], "queue_job": job["id"], "cmd": shlex.join(job["cmd"]),
                                "started_ts": time.time(), "started": now_iso()})

    def drop_who(self) -> None:
        if (read_json(self.q.who) or {}).get("pid") == self.pid:
            self.q.who.unlink(missing_ok=True)

    def run_next(self) -> None:
        q = self.q
        q.lock.parent.mkdir(parents=True, exist_ok=True)
        f = open(q.lock, "a")
        try:
            job = self.acquire(f)
            if job is None:
                return
            try:
                self.run(job)
            finally:
                self.drop_who()
                fcntl.flock(f, fcntl.LOCK_UN)
        finally:
            f.close()

    def run(self, job: dict) -> None:
        q = self.q
        jid = job["id"]
        env = {**base_env(), **job["env"], "SLIDEV_STAGE_SHOTS_LOCKED": str(q.lock), "SLIDEV_RENDER_QUEUE_JOB": jid}
        self.say(f"{jid}: start {job['name']} (priority {job['priority']})")
        p = None
        rc, error = None, None
        with open(q.log_path(jid), "ab") as log:
            log.write(f"# queue {jid} ({job['name']}) started {now_iso()} in {job['cwd']}: "
                      f"{shlex.join(job['cmd'])}\n".encode())
            log.flush()
            try:
                p = subprocess.Popen(job["cmd"], cwd=job["cwd"], env=env, stdin=subprocess.DEVNULL,
                                     stdout=log, stderr=subprocess.STDOUT, start_new_session=True,
                                     preexec_fn=die_with_parent())
            except OSError as e:
                rc, error = 127, f"could not start: {e}"
                log.write(f"# queue: {error}\n".encode())
            try:
                if p is not None:
                    with q.state_lock():
                        rec = q.get(jid) or job
                        rec.update(child_pid=p.pid, child_start=proc_start(p.pid))
                        q.put(rec)
                    rc = exit_code(self.watch(p, jid))
            except _Stop:
                if p is None:
                    raise
                kill_group(p.pid, None)
                try:
                    p.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    kill_group(p.pid, None, signal.SIGKILL)
                    p.wait()
                with q.state_lock():
                    rec = q.get(jid) or job
                    rec.update(state="failed", error="worker stopped", exit=exit_code(p.returncode),
                               end_ts=time.time(), end=now_iso())
                    q.put(rec)
                log.write(f"# queue: worker stopped; job failed\n".encode())
                raise
            except Exception:
                if p is not None and p.poll() is None:     # the worker goes on; the command must not
                    kill_group(p.pid, None, signal.SIGKILL)
                    p.wait()
                raise
            with q.state_lock():
                rec = q.get(jid) or job
                state = "cancelled" if rec.get("cancel_requested") else "done" if rc == 0 else "failed"
                rec.update(state=state, exit=rc, end_ts=time.time(), end=now_iso(), error=error)
                q.put(rec)
            log.write(f"# queue {jid}: {state}, exit {rc} after {ago(rec['end_ts'] - rec['start_ts'])}\n".encode())
        self.say(f"{jid}: {state}, exit {rc}")


    def watch(self, p: subprocess.Popen, jid: str) -> int:
        """Wait for the job's command. A cancel (its record's cancel_requested) sends SIGTERM to
        its group, then SIGKILL when the group is still there kill_after_s() later. -> Popen's code."""
        termed, killed = None, False
        while True:
            try:
                return p.wait(timeout=max(poll_s(), 0.05) * 2)
            except subprocess.TimeoutExpired:
                pass
            if killed:
                continue
            rec = self.q.get(jid) or {}
            if not rec.get("cancel_requested"):
                continue
            if termed is None:
                termed = _num(rec.get("cancel_ts")) or time.time()
                kill_group(p.pid, None)
            elif time.time() - termed >= kill_after_s():
                self.say(f"{jid}: still running {kill_after_s():g} s after SIGTERM; SIGKILL")
                kill_group(p.pid, None, signal.SIGKILL)
                killed = True


def _try_flock(f) -> bool:
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return True
    except BlockingIOError:
        return False


# ---------------------------------------------------------------- status

def snapshot(q: Queue) -> dict:
    """The holder, the worker, the jobs in order with ETAs, other waiters, the last 10 finished,
    the ids of the expired jobs still kept."""
    with q.state_lock():
        q.reap()
    jobs = q.all_jobs()
    med = q.durations()
    now = time.time()
    holder = q.holder()
    running = [j for j in jobs if j.get("state") == "running"]
    line, t, known = [], 0.0, True
    for j in running:
        elapsed = now - (j.get("start_ts") or now)
        m = med.get(j["name"])
        left = max(0.0, m - elapsed) if m is not None else None
        if left is None:
            known = False
        else:
            t += left
        line.append({**_public(j), "elapsed_s": round(elapsed, 1), "median_s": m,
                     "eta_s": round(left, 1) if left is not None else None})
    for pos, j in enumerate(q.queued(jobs)):
        m = med.get(j["name"])
        start_in = round(t, 1) if known else None
        if m is None:
            known = False
        else:
            t += m
        line.append({**_public(j), "position": pos + 1, "median_s": m, "starts_in_s": start_in,
                     "eta_s": round(t, 1) if known else None})
    mine = {j["id"] for j in jobs}
    others = [x for x in q.tickets() if x.get("queue_job") not in mine]
    done = sorted((j for j in jobs if j.get("state") in FINISHED), key=lambda j: j.get("end_ts") or 0, reverse=True)
    return {
        "lock": str(q.lock), "state_dir": str(q.root),
        "holder": holder, "worker": q.worker(),
        "foreign_holder_first": bool(holder and not holder.get("queue")),
        "jobs": line, "waiters": others,
        "expired": [j["id"] for j in done if j.get("state") == "expired"],
        "recent": [{**_public(j), "duration_s": round(j["end_ts"] - j["start_ts"], 1)
                    if j.get("start_ts") and j.get("end_ts") else None} for j in done[:10]],
    }


def _public(j: dict) -> dict:
    """A job without its environment (status output is shown and logged)."""
    return {k: v for k, v in j.items() if k != "env"}


def describe_holder(h: dict | None) -> str:
    if not h:
        return "free"
    if h.get("queue"):
        return f"queue job {h['queue_job']} ({h.get('verb')}), worker pid {h['pid']}, for {ago(h.get('age'))}"
    if h.get("bare"):
        return (f"pid {h['pid']} for {ago(h.get('age'))}, no holder record"
                + (f": {h['cmd']}" if h.get("cmd") else ""))
    what = ", ".join(str(x) for x in (h.get("verb"), h.get("talk"), h.get("worktree")) if x)
    return f"pid {h['pid']} ({what}) for {ago(h.get('age'))}"


def print_status(s: dict) -> None:
    print(f"render lock {s['lock']}: {describe_holder(s['holder'])}")
    w = s["worker"]
    print(f"worker: pid {w['pid']}, up since {w['started']}" if w else "worker: none (the next submit starts one)")
    if s["jobs"]:
        print("queue" + (" (after the current holder)" if s["foreign_holder_first"] else "") + ":")
        for j in s["jobs"]:
            if j["state"] == "running":
                when = f"running {ago(j['elapsed_s'])}, done in ~{ago(j['eta_s'])}" if j["eta_s"] is not None \
                    else f"running {ago(j['elapsed_s'])}"
            else:
                when = (f"#{j['position']}, starts in ~{ago(j['starts_in_s'])}" if j["starts_in_s"] is not None
                        else f"#{j['position']}") + (f", done in ~{ago(j['eta_s'])}" if j["eta_s"] is not None else "")
            print(f"  {j['id']}  p{j['priority']}  {j['name']:<24}  {when}")
    else:
        print("queue: empty")
    if s["waiters"]:
        print("other waiters (outside the queue):")
        for x in s["waiters"]:
            print(f"  pid {x['pid']}  p{x['priority']}  {x.get('verb') or ''}  {x.get('worktree') or ''}")
    if s["expired"]:
        print(f"expired: {len(s['expired'])} job(s) a worker dropped on its start, queued over "
              f"{EXPIRE_HOURS} h or from before the machine booted: {', '.join(s['expired'])}")
    if s["recent"]:
        print("last finished:")
        for j in s["recent"]:
            extra = f"  ({j['error']})" if j.get("error") else ""
            print(f"  {j['id']}  {j['state']:<9} exit {str(j.get('exit')):<4} {ago(j['duration_s']):>7}  "
                  f"{j['name']}  ended {j['end']}{extra}")


# ---------------------------------------------------------------- commands

def finished_code(rec: dict) -> int:
    if rec["state"] == "done":
        return 0
    if isinstance(rec.get("exit"), int):
        return rec["exit"] or 1
    return EXIT_CANCELLED if rec["state"] in ("cancelled", "expired") else EXIT_LOST


def wait(q: Queue, jid: str, timeout: float | None = None, *, from_start: bool = False,
         start_max: float | None = None) -> int:
    """Follow the job's log until it finishes; its exit code, or EXIT_TIMEOUT when `timeout`
    seconds pass, or when the job is still queued after `start_max` seconds (it is then cancelled)."""
    rec = q.get(jid)
    if rec is None:
        print(f"queue: no job {jid}", file=sys.stderr)
        return 2
    log = q.log_path(jid)
    pos = 0
    if not from_start:
        try:
            data = log.read_bytes()
            lines = data.splitlines(keepends=True)
            tail = b"".join(lines[-TAIL_LINES:])
            pos = len(data) - len(tail)
        except OSError:
            pass
    out = sys.stdout.buffer if hasattr(sys.stdout, "buffer") else None

    def pump() -> None:
        nonlocal pos
        try:
            with open(log, "rb") as f:
                f.seek(pos)
                chunk = f.read()
        except OSError:
            return
        if chunk:
            pos += len(chunk)
            if out is not None:
                out.write(chunk)
                out.flush()
            else:
                sys.stdout.write(chunk.decode("utf-8", "replace"))
                sys.stdout.flush()

    if rec["state"] == "queued" and held_by_caller(q.lock):
        print(f"queue: warning: this process is inside the render slot ({q.lock}); "
              f"job {jid} cannot start until it lets go", file=sys.stderr)
    t0 = time.monotonic()
    checked = 0.0
    said = None
    while True:
        rec = q.get(jid) or rec
        pump()
        if rec["state"] in FINISHED:
            pump()
            code = finished_code(rec)
            if rec["state"] != "done":
                print(f"queue: {jid} {rec['state']}" + (f" ({rec['error']})" if rec.get("error") else "")
                      + f", exit {code}", file=sys.stderr)
            return code
        if time.monotonic() - checked > 1.0:
            checked = time.monotonic()
            with q.state_lock():
                q.reap()
                if rec["state"] == "queued":
                    q.ensure_worker()
            if rec["state"] == "queued":
                ahead = [j for j in q.queued() if q.order(j) < q.order(rec)]
                news = (len(ahead), describe_holder(q.holder()))
                if news != said:
                    print(f"queue: {jid} queued, {news[0]} ahead; render lock {news[1]}", file=sys.stderr)
                    said = news
        if start_max is not None and time.monotonic() - t0 >= start_max and cancel_if_queued(q, jid):
            print(f"queue: {jid} did not start within --wait-max {start_max:g} s "
                  f"(render lock {describe_holder(q.holder())}); cancelled", file=sys.stderr)
            return EXIT_TIMEOUT
        if timeout is not None and time.monotonic() - t0 >= timeout:
            print(f"queue: {jid} still {rec['state']} after {timeout:g} s; "
                  f"`slidev-videos queue wait {jid}` follows it again", file=sys.stderr)
            return EXIT_TIMEOUT
        time.sleep(poll_s())


def cancel_if_queued(q: Queue, jid: str) -> bool:
    with q.state_lock():
        rec = q.get(jid)
        if not rec or rec["state"] != "queued":
            return False
        rec.update(state="cancelled", cancel_requested=True, error="wait-max", end_ts=time.time(), end=now_iso())
        q.put(rec)
        return True


def cancel(q: Queue, jid: str) -> int:
    with q.state_lock():
        rec = q.get(jid)
        if rec is None:
            print(f"queue: no job {jid}", file=sys.stderr)
            return 2
        state = rec["state"]
        if state in FINISHED:
            print(f"queue: {jid} already {state}", file=sys.stderr)
            return 1
        if state == "queued":
            rec.update(state="cancelled", cancel_requested=True, end_ts=time.time(), end=now_iso())
            q.put(rec)
            print(f"queue: {jid} cancelled (it had not started)", file=sys.stderr)
            return 0
        rec.update(cancel_requested=True, cancel_ts=time.time())
        q.put(rec)
        sent = kill_group(rec.get("child_pid"), rec.get("child_start"))
    print(f"queue: {jid} running; " + ("sent SIGTERM to its process group" if sent
                                       else "it stops as soon as its command starts")
          + f" (SIGKILL after {kill_after_s():g} s)", file=sys.stderr)
    return 0


def wait_slot_free(q: Queue, jid: str, limit: float) -> bool:
    """After a cancel: wait until the job has finished and the worker no longer holds the render
    lock for it, at most `limit` seconds. -> whether it did."""
    t0 = time.monotonic()
    while time.monotonic() - t0 < limit:
        rec = q.get(jid) or {}
        if rec.get("state") in FINISHED and (read_json(q.who) or {}).get("queue_job") != jid:
            return True
        time.sleep(poll_s())
    return False


def _parse_env(pairs: list[str]) -> dict:
    out = {}
    for p in pairs:
        k, sep, v = p.partition("=")
        if not sep or not k:
            raise SystemExit(f"queue: --env wants K=V, not {p!r}")
        out[k] = v
    return out


def _add_job_args(p: argparse.ArgumentParser) -> None:
    p.add_argument("--name", help="what the job is called in status and ETAs (default: the command's first words)")
    p.add_argument("--priority", type=int, choices=PRIORITIES,
                   help="0 deploy/ready, 1 record, 2 shots/review, 3 the rest (default: from the name)")
    p.add_argument("--cwd", help="directory to run in (default: here)")
    p.add_argument("--env", action="append", default=[], metavar="K=V", help="set a variable for the command (repeatable)")
    p.add_argument("--env-from-shell", action="append", default=[], dest="env_from_shell", metavar="K",
                   help="carry this variable from here to the command (repeatable); the job file keeps only an "
                        "allowlist of the rest (PATH, HOME, LANG, LC_*, XDG_*, SLIDEV_*, …); tokens, keys "
                        "and secrets are refused")
    p.add_argument("command", nargs=argparse.REMAINDER, help="the command, after --")


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="slidev-videos queue", description=__doc__.split("State lives")[0].strip(),
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="verb", required=True)
    p = sub.add_parser("submit", help="queue a command; print its id at once")
    _add_job_args(p)
    p = sub.add_parser("run", help="submit and wait: the command's output and exit code (for scripts)")
    p.add_argument("--wait-max", type=float, dest="wait_max", metavar="S",
                   help="cancel the job and exit 75 if it has not started after S seconds (flock -w)")
    _add_job_args(p)
    p = sub.add_parser("wait", help="follow a job's log until it ends; its exit code (75: --timeout ran out)")
    p.add_argument("id")
    p.add_argument("--timeout", type=float, help="give up waiting after S seconds (exit 75); the job goes on")
    p = sub.add_parser("status", help="the lock's holder, the queue with ETAs, the last 10 finished")
    p.add_argument("--json", action="store_true")
    p = sub.add_parser("cancel", help="cancel a queued job, or stop a running one (SIGTERM to its group, "
                                      "SIGKILL 10 s later)")
    p.add_argument("id")
    return ap


def _split(argv: list[str]) -> tuple[list[str], list[str] | None]:
    """Options before the first `--`, the command after it."""
    if "--" in argv:
        i = argv.index("--")
        return argv[:i], argv[i + 1:]
    return argv, None


def main(argv: list[str] | None = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv[:1] == ["--"]:                 # pnpm forwards its own `--`
        argv = argv[1:]
    opts, tail = _split(argv)
    q = Queue()
    if opts == ["worker"]:                 # internal: what spawn_worker runs
        return Worker(q).main()
    args = build_parser().parse_args(opts)
    if args.verb in ("submit", "run"):
        cmd = list(args.command or []) + list(tail or [])
        if not cmd:
            print(f"queue {args.verb}: no command (slidev-videos queue {args.verb} -- CMD …)", file=sys.stderr)
            return 2
        extra = {}
        for k in args.env_from_shell:
            if k in os.environ:
                extra[k] = os.environ[k]
            else:
                print(f"queue: --env-from-shell {k}: not set here; left out", file=sys.stderr)
        extra.update(_parse_env(args.env))
        try:
            job_env({}, extra)
        except SecretEnv as e:
            print(f"queue {args.verb}: refused: {e}", file=sys.stderr)
            return 2
        env = {**os.environ, **extra}
        if args.verb == "run" and held_by_caller(q.lock):
            # already inside the slot (a queue job, `flock <lock> …`, talk render): queueing would deadlock
            print(f"queue: inside the render slot already; running directly", file=sys.stderr)
            return exit_code(subprocess.call(cmd, cwd=args.cwd, env=env))
        rec, started = q.submit(cmd, name=args.name, priority=args.priority, cwd=args.cwd, extra_env=extra)
        ahead = len([j for j in q.queued() if q.order(j) < q.order(rec)])
        print(f"queue: {rec['id']} ({rec['name']}, priority {rec['priority']}) queued, {ahead} ahead; "
              + ("started a worker" if started else "the worker is running")
              + f"; log {rec['log']}", file=sys.stderr)
        if args.verb == "submit":
            print(rec["id"], flush=True)
            return 0
        return _run_wait(q, rec["id"], args.wait_max)
    rec = None
    if args.verb in ("wait", "cancel"):
        rec = q.find(args.id)
        if rec is None:
            print(f"queue: no job {args.id} (or more than one starts so) in {q.jobs}", file=sys.stderr)
            return 2
    if args.verb == "wait":
        return wait(q, rec["id"], args.timeout)
    if args.verb == "cancel":
        return cancel(q, rec["id"])
    if args.verb == "status":
        s = snapshot(q)
        if args.json:
            print(json.dumps(s, indent=2, ensure_ascii=False))
        else:
            print_status(s)
        return 0
    return 2


def _run_wait(q: Queue, jid: str, wait_max: float | None = None) -> int:
    """`run`'s wait: like flock(1), a signal to the caller stops the job too."""
    def stop(signum, _frame):
        raise _Stop(signum)
    old = {s: signal.signal(s, stop) for s in (signal.SIGTERM, signal.SIGHUP)}
    try:
        return wait(q, jid, from_start=True, start_max=wait_max)
    except (_Stop, KeyboardInterrupt) as e:
        cancel(q, jid)
        signum = e.args[0] if isinstance(e, _Stop) else signal.SIGINT
        # like flock(1): return only once the command has stopped and the slot is free; the worker
        # sends SIGKILL kill_after_s() after the SIGTERM, so this ends; a second signal gives up
        limit = kill_after_s() + 10.0
        try:
            if not wait_slot_free(q, jid, limit):
                print(f"queue: {jid} still holds the render lock {limit:g} s after the cancel; "
                      f"`slidev-videos queue status` shows it", file=sys.stderr)
        except (_Stop, KeyboardInterrupt):
            pass
        return 128 + int(signum)
    finally:
        for s, h in old.items():
            signal.signal(s, h)


if __name__ == "__main__":
    sys.exit(main())
