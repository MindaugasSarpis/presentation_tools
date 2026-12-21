"""`slidev-videos queue`: order, priorities, one worker, crashes, wait/cancel codes, the flock."""
import fcntl
import json
import os
import signal
import subprocess
import sys
import time
from pathlib import Path

import pytest

from slidev_videos import pipeline, queue

SRC = str(Path(queue.__file__).resolve().parent.parent)


@pytest.fixture
def q(tmp_path, monkeypatch):
    """A private queue: its own state dir and render lock, a worker that idles out in 1.5 s."""
    monkeypatch.setenv("XDG_STATE_HOME", str(tmp_path / "state"))
    monkeypatch.setenv("SLIDEV_RENDER_LOCK", str(tmp_path / "render.lock"))
    monkeypatch.setenv("SLIDEV_RENDER_QUEUE_IDLE", "1.5")
    monkeypatch.setenv("SLIDEV_RENDER_QUEUE_POLL", "0.05")
    monkeypatch.delenv("SLIDEV_STAGE_SHOTS_LOCKED", raising=False)
    qq = queue.Queue()
    yield qq
    w = qq.worker()
    if w:
        os.kill(w["pid"], signal.SIGKILL)
    for j in qq.all_jobs():
        queue.kill_group(j.get("child_pid"), j.get("child_start"), signal.SIGKILL)


def until(pred, timeout=10.0, step=0.05):
    t0 = time.monotonic()
    while time.monotonic() - t0 < timeout:
        v = pred()
        if v:
            return v
        time.sleep(step)
    raise AssertionError("timed out")


def submit(q, cmd, **kw):
    rec, _ = q.submit(cmd, **kw)
    return rec["id"]


@pytest.fixture
def hold(q):
    """Take the render lock by hand, as `flock <lock> …` would."""
    q.lock.parent.mkdir(parents=True, exist_ok=True)
    f = open(q.lock, "a")
    fcntl.flock(f, fcntl.LOCK_EX)
    yield f
    f.close()


def test_submit_prints_the_id_at_once_and_wait_streams_and_exits_with_the_code(q, capsys, tmp_path):
    t0 = time.monotonic()
    assert queue.main(["submit", "--name", "three", "--", "sh", "-c", "echo out; echo err >&2; sleep 0.3; exit 3"]) == 0
    assert time.monotonic() - t0 < 1.0
    jid = capsys.readouterr().out.strip()
    assert q.get(jid)["state"] in ("queued", "running")
    assert queue.main(["wait", jid]) == 3
    out = capsys.readouterr().out
    assert "out" in out and "err" in out
    rec = q.get(jid)
    assert rec["state"] == "failed" and rec["exit"] == 3
    assert rec["start_ts"] <= rec["end_ts"] and rec["start"] and rec["end"]
    assert rec["worker_pid"] == q.worker()["pid"]
    # the job file is private and was written atomically (no temporaries left)
    assert oct(q.job_path(jid).stat().st_mode & 0o777) == "0o600"
    assert not [p for p in q.jobs.iterdir() if p.name.startswith(".")]


def test_the_cli_routes_queue_and_keeps_the_double_dash(q, capsys):
    assert pipeline.main(["queue", "run", "--", "sh", "-c", "echo routed -- kept"]) == 0
    assert "routed -- kept" in capsys.readouterr().out


def test_jobs_run_by_priority_then_submit_time_under_a_hand_taken_flock(q, hold, tmp_path, capsys):
    order = tmp_path / "order.txt"
    ids = {}
    for name, prio in (("a", 2), ("b", 3), ("c", 0), ("d", 2), ("e", 1)):
        ids[name] = submit(q, ["sh", "-c", f"echo {name} >> {order}"], name=name, priority=prio)
    time.sleep(0.4)
    assert all(q.get(i)["state"] == "queued" for i in ids.values())     # the hand flock excludes the queue
    s = queue.snapshot(q)
    assert s["holder"]["bare"] and s["holder"]["pid"] == os.getpid()
    assert [j["name"] for j in s["jobs"]] == ["c", "e", "a", "d", "b"]
    assert queue.main(["status"]) == 0
    assert "no holder record" in capsys.readouterr().out
    hold.close()                                                        # let go
    for i in ids.values():
        assert queue.wait(q, i) == 0
    assert order.read_text().split() == ["c", "e", "a", "d", "b"]


def test_a_running_job_excludes_a_hand_run_flock_and_names_itself_in_who(q, tmp_path):
    jid = submit(q, ["sleep", "1"], name="record x")
    until(lambda: q.get(jid)["state"] == "running")
    assert subprocess.run(["flock", "-n", str(q.lock), "true"]).returncode != 0
    who = json.loads(q.who.read_text())
    assert who["queue_job"] == jid and who["verb"] == "record x" and who["pid"] == q.worker()["pid"]
    h = queue.snapshot(q)["holder"]
    assert h["queue"] and h["queue_job"] == jid
    assert queue.wait(q, jid) == 0
    assert not q.who.exists()
    assert subprocess.run(["flock", "-n", str(q.lock), "true"]).returncode == 0


def test_a_hand_run_flock_after_a_queue_job_waits_for_it(q, tmp_path):
    stamp = tmp_path / "stamp"
    jid = submit(q, ["sh", "-c", f"sleep 0.6; date +%s.%N > {stamp}"])
    until(lambda: q.get(jid)["state"] == "running")
    t = subprocess.run(["flock", str(q.lock), "date", "+%s.%N"], capture_output=True, text=True).stdout
    assert float(t) >= float(stamp.read_text())


def test_the_job_runs_in_its_cwd_with_its_env_and_knows_the_slot_is_held(q, tmp_path, capsys):
    d = tmp_path / "work"
    d.mkdir()
    rc = queue.main(["run", "--cwd", str(d), "--env", "GREETING=hi there", "--",
                     "sh", "-c", 'echo "$PWD|$GREETING|$SLIDEV_STAGE_SHOTS_LOCKED"'])
    assert rc == 0
    assert f"{d}|hi there|{q.lock}" in capsys.readouterr().out


def test_run_inside_the_slot_runs_directly(q, monkeypatch, capsys):
    monkeypatch.setenv("SLIDEV_STAGE_SHOTS_LOCKED", str(q.lock))
    assert queue.main(["run", "--", "sh", "-c", "exit 4"]) == 4
    assert "running directly" in capsys.readouterr().err
    assert q.all_jobs() == []


def test_racing_submitters_start_exactly_one_worker_and_their_jobs_outlive_them(q, tmp_path):
    env = {**os.environ, "PYTHONPATH": SRC}
    marks = tmp_path / "marks"
    marks.mkdir()
    procs = [subprocess.Popen([sys.executable, "-m", "slidev_videos.queue", "submit", "--",
                               "sh", "-c", f"touch {marks}/{n}"], env=env,
                              stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True)
             for n in range(6)]
    ids = [p.communicate()[0].strip() for p in procs]                   # every submitter has exited
    for i in ids:
        assert queue.wait(q, i) == 0
    assert len(list(marks.iterdir())) == 6
    assert len({q.get(i)["worker_pid"] for i in ids}) == 1
    log = (q.root / "worker.log").read_text()
    assert log.count(": up (") == 1


def _fds_on(pid, path):
    """The descriptors process `pid` has open on `path`."""
    out = []
    try:
        fds = list(Path(f"/proc/{pid}/fd").iterdir())
    except OSError:
        return out
    for fd in fds:
        try:
            if os.readlink(fd) == str(path):
                out.append(int(fd.name))
        except OSError:
            pass
    return out


def test_a_submit_under_a_hand_run_flock_leaves_the_worker_no_fd_on_the_lock(q, tmp_path):
    """`flock <lock> slidev-videos queue submit …`: flock(1)'s fd on the lock (no close-on-exec)
    reaches the submitter; a worker that inherited it held the lock after flock exited, then
    waited on its own flock of the same file, and the queue and every bare flock deadlocked."""
    q.lock.parent.mkdir(parents=True, exist_ok=True)
    mark = tmp_path / "ran"
    env = {**os.environ, "PYTHONPATH": SRC}
    r = subprocess.run(["flock", str(q.lock), sys.executable, "-m", "slidev_videos.queue", "submit", "--",
                        "touch", str(mark)], env=env, capture_output=True, text=True, timeout=30)
    assert r.returncode == 0, r.stderr
    jid = r.stdout.strip()
    w = until(q.worker)
    assert queue.wait(q, jid, timeout=10) == 0                            # flock has exited: the job runs
    assert mark.exists()
    until(lambda: _fds_on(w["pid"], q.lock) == [], timeout=1.0)          # the worker's own fd is closed after the job
    assert subprocess.run(["flock", "-n", str(q.lock), "true"]).returncode == 0


def test_two_workers_started_at_once_leave_one(q, monkeypatch):
    monkeypatch.setenv("SLIDEV_RENDER_QUEUE_IDLE", "10")                # the first outlives the second's retries
    q.mkdirs()
    queue.spawn_worker(q)
    queue.spawn_worker(q)
    until(lambda: (q.root / "worker.log").exists() and "another worker" in (q.root / "worker.log").read_text())
    log = (q.root / "worker.log").read_text()
    assert log.count(": up (") == 1


def test_a_worker_killed_mid_job_fails_the_job_and_the_next_submit_starts_another(q, tmp_path, capsys):
    jid = submit(q, ["sleep", "30"], name="doomed")
    rec = until(lambda: (lambda r: r if r["state"] == "running" and r.get("child_pid") else None)(q.get(jid)))
    child = rec["child_pid"]
    os.kill(rec["worker_pid"], signal.SIGKILL)
    until(lambda: not queue.alive(rec["worker_pid"]))
    nxt = submit(q, ["sh", "-c", "echo next"], name="next")
    lost = q.get(jid)
    assert lost["state"] == "failed" and lost["error"] == "worker lost"
    until(lambda: not queue.alive(child, rec["child_start"]))           # the orphaned command is stopped
    assert queue.wait(q, jid) == queue.EXIT_LOST
    assert queue.wait(q, nxt) == 0
    assert q.get(nxt)["worker_pid"] != rec["worker_pid"]


def test_wait_times_out_with_75_and_the_job_still_runs_later(q, hold, capsys):
    jid = submit(q, ["true"])
    assert queue.main(["wait", jid, "--timeout", "0.3"]) == queue.EXIT_TIMEOUT
    err = capsys.readouterr().err
    assert "queued, 0 ahead" in err and "no holder record" in err
    hold.close()
    assert queue.main(["wait", jid[:-2]]) == 0                         # a unique prefix will do


def test_run_wait_max_cancels_a_job_that_did_not_start(q, hold, tmp_path, capsys):
    mark = tmp_path / "ran"
    assert queue.main(["run", "--wait-max", "0.3", "--", "touch", str(mark)]) == queue.EXIT_TIMEOUT
    assert "did not start within --wait-max" in capsys.readouterr().err
    [rec] = q.all_jobs()
    assert rec["state"] == "cancelled" and rec["error"] == "wait-max"
    hold.close()
    assert queue.main(["run", "--wait-max", "5", "--", "true"]) == 0     # started in time: runs to the end
    assert not mark.exists()


def test_cancel_a_queued_job_it_never_runs(q, hold, tmp_path):
    mark = tmp_path / "ran"
    jid = submit(q, ["touch", str(mark)])
    assert queue.main(["cancel", jid]) == 0
    assert q.get(jid)["state"] == "cancelled"
    assert queue.wait(q, jid) == queue.EXIT_CANCELLED
    hold.close()
    after = submit(q, ["true"])
    assert queue.wait(q, after) == 0
    assert not mark.exists()
    assert queue.main(["cancel", jid]) == 1                             # already finished
    assert queue.main(["cancel", "nope"]) == 2


def test_cancel_a_running_job_stops_its_process_group(q):
    jid = submit(q, ["sh", "-c", "sleep 30 & wait"])
    until(lambda: q.get(jid).get("child_pid"))
    assert queue.main(["cancel", jid]) == 0
    assert queue.wait(q, jid, timeout=5) == 128 + signal.SIGTERM
    assert q.get(jid)["state"] == "cancelled"


def test_the_worker_waits_its_turn_behind_a_talk_cli_ticket(q, tmp_path):
    """talk.py's waiters queue in <lock>.q/; only the first ticket tries the lock."""
    q.tickets_dir.mkdir(parents=True)
    ticket = q.tickets_dir / f"0-{time.time_ns():020d}-{os.getpid()}.json"
    ticket.write_text(json.dumps({"verb": "deploy", "worktree": "/x"}))
    jid = submit(q, ["true"], priority=2)
    time.sleep(0.4)
    assert q.get(jid)["state"] == "queued"
    s = queue.snapshot(q)
    assert [w["verb"] for w in s["waiters"]] == ["deploy"]
    mine = [t for t in q.tickets() if t.get("queue_job") == jid]
    assert mine and mine[0]["priority"] == 2
    ticket.unlink()
    assert queue.wait(q, jid) == 0
    assert not list(q.tickets_dir.iterdir())                           # the worker's ticket is gone too


def test_status_gives_etas_from_the_median_of_done_jobs_with_the_same_name(q, hold):
    q.mkdirs()
    t = time.time() - 3600
    for n, d in enumerate((10, 20, 60)):
        q.put({"id": f"old-{n}", "name": "shots", "state": "done", "exit": 0, "priority": 2,
               "submitted_ns": 0, "start_ts": t, "end_ts": t + d, "start": "", "end": ""})
    a = submit(q, ["true"], name="shots")
    b = submit(q, ["true"], name="shots")
    c = submit(q, ["true"], name="other")
    jobs = {j["id"]: j for j in queue.snapshot(q)["jobs"]}
    assert jobs[a]["starts_in_s"] == 0 and jobs[a]["eta_s"] == 20
    assert jobs[b]["starts_in_s"] == 20 and jobs[b]["eta_s"] == 40
    assert jobs[c]["starts_in_s"] == 40 and jobs[c]["eta_s"] is None
    assert [r["id"] for r in queue.snapshot(q)["recent"]][:3] == ["old-2", "old-1", "old-0"]
    assert "env" not in json.dumps(queue.snapshot(q)["jobs"][0])       # the environment stays in the job file


def test_rotation_keeps_seven_days(q):
    q.mkdirs()
    old = time.time() - 8 * 86400
    for jid, state, end in (("old", "done", old), ("new", "failed", time.time()), ("waiting", "queued", None)):
        q.put({"id": jid, "name": "x", "state": state, "end_ts": end, "submitted_ns": int(old * 1e9)})
        q.log_path(jid).write_text("log\n")
    assert q.rotate() == 2
    assert sorted(p.name for p in q.jobs.iterdir()) == ["new.json", "new.log", "waiting.json", "waiting.log"]


def test_default_names_and_priorities():
    assert queue.default_name(["pnpm", "talk", "shots", "X"]) == "pnpm talk shots"
    assert queue.default_name(["/usr/bin/ffmpeg", "-i", "a.mp4"]) == "ffmpeg"
    assert queue.default_priority("pnpm talk shots") == 2
    assert queue.default_priority("pnpm talk deploy") == 0
    assert queue.default_priority("pnpm stage:record") == 1
    assert queue.default_priority("blender") == 3


SECRETS = {"GH_TOKEN": "ghp_sekrit1", "NPM_TOKEN": "sekrit2", "OPENAI_API_KEY": "sekrit3",
           "MY_SECRET_THING": "sekrit4", "ANTHROPIC_API_KEY": "sekrit5", "SLIDEV_UPLOAD_TOKEN": "sekrit6"}


def test_a_job_file_keeps_only_the_allowlist_and_never_a_secret(q, monkeypatch, capsys, tmp_path):
    for k, v in {**SECRETS, "UNLISTED_VAR": "nope", "CARRIED": "yes", "SLIDEV_X": "kept",
                 "LC_TIME": "C", "XDG_RUNTIME_DIR": "/run/x"}.items():
        monkeypatch.setenv(k, v)
    out = tmp_path / "env.txt"
    assert queue.main(["run", "--env-from-shell", "CARRIED", "--env", "PLAIN=1", "--",
                       "sh", "-c", f"env > {out}"]) == 0
    [rec] = q.all_jobs()
    raw = q.job_path(rec["id"]).read_text()
    assert not any(v in raw for v in SECRETS.values())
    assert "UNLISTED_VAR" not in rec["env"]
    assert {k: rec["env"][k] for k in ("CARRIED", "PLAIN", "SLIDEV_X", "LC_TIME", "XDG_RUNTIME_DIR", "PATH")} == {
        "CARRIED": "yes", "PLAIN": "1", "SLIDEV_X": "kept", "LC_TIME": "C", "XDG_RUNTIME_DIR": "/run/x",
        "PATH": os.environ["PATH"]}
    seen = out.read_text()
    assert "CARRIED=yes" in seen and "HOME=" in seen
    assert not any(v in seen for v in SECRETS.values())          # nor in the job's environment
    worker_env = Path(f"/proc/{q.worker()['pid']}/environ").read_bytes()
    assert not any(v.encode() in worker_env for v in SECRETS.values())   # nor in the worker's
    assert oct(q.root.stat().st_mode & 0o777) == "0o700" and oct(q.jobs.stat().st_mode & 0o777) == "0o700"
    assert oct(q.job_path(rec["id"]).stat().st_mode & 0o777) == "0o600"


@pytest.mark.parametrize("args", [
    ["--env-from-shell", "GH_TOKEN"], ["--env-from-shell", "NPM_TOKEN"], ["--env-from-shell", "OPENAI_API_KEY"],
    ["--env-from-shell", "MY_SECRET_THING"], ["--env", "DEPLOY_TOKEN=x"], ["--env", "client_secret=x"],
])
def test_a_secret_passed_on_purpose_is_refused(q, monkeypatch, capsys, args):
    for k, v in SECRETS.items():
        monkeypatch.setenv(k, v)
    assert queue.main(["submit", *args, "--", "true"]) == 2
    assert "never written to a job file" in capsys.readouterr().err
    assert q.all_jobs() == []
    with pytest.raises(queue.SecretEnv):
        q.submit(["true"], extra_env={args[1].split("=")[0]: "x"})


# ---------------------------------------------------------------- hardening (rc.10 review)

def test_a_job_command_dies_with_its_worker():
    """PR_SET_PDEATHSIG: a parent killed outright takes its child with it."""
    if queue.die_with_parent() is None:
        pytest.skip("no prctl here")
    code = ("import subprocess, sys, time\n"
            "from slidev_videos import queue\n"
            "p = subprocess.Popen(['sleep', '30'], preexec_fn=queue.die_with_parent())\n"
            "print(p.pid, flush=True)\n"
            "time.sleep(30)\n")
    parent = subprocess.Popen([sys.executable, "-c", code], env={**os.environ, "PYTHONPATH": SRC},
                              stdout=subprocess.PIPE, text=True)
    child = int(parent.stdout.readline())
    assert queue.alive(child)
    parent.kill()
    parent.wait()
    until(lambda: not queue.alive(child), timeout=5)


def test_die_with_parent_is_none_off_linux(monkeypatch):
    monkeypatch.setattr(queue.sys, "platform", "darwin")
    assert queue.die_with_parent() is None


def test_a_job_that_breaks_the_worker_fails_and_the_next_job_runs(q, capsys):
    q.mkdirs()
    q.put({"id": "bad", "name": "bad", "state": "queued", "priority": 0, "submitted_ns": time.time_ns()})
    good = submit(q, ["sh", "-c", "echo good"], name="good")
    assert queue.wait(q, good) == 0
    bad = q.get("bad")
    assert bad["state"] == "failed" and bad["error"].startswith("worker error: KeyError")
    assert queue.wait(q, "bad") == queue.EXIT_LOST
    assert (q.root / "worker.log").read_text().count(": up (") == 1      # one worker did both


def test_a_command_that_cannot_be_given_to_popen_fails_its_job_only(q, capsys):
    q.mkdirs()
    rec, _ = q.submit(["true"], name="first")
    with q.state_lock():
        r = q.get(rec["id"])
        r["cmd"] = None                                                   # Popen raises TypeError
        q.put(r)
    nxt = submit(q, ["true"], name="next")
    assert queue.wait(q, nxt) == 0
    first = q.get(rec["id"])
    assert first["state"] == "failed" and "TypeError" in first["error"]


def test_old_and_pre_boot_queued_jobs_expire_when_a_worker_starts(q, capsys):
    q.mkdirs()
    now = time.time()
    # "fresh" is submitted now: a CI runner may have booted less than a minute ago, and the worker below reads the
    # real boot time
    for jid, age in (("stale", 13 * 3600), ("fresh", 0)):
        q.put({"id": jid, "name": jid, "state": "queued", "priority": 3, "cmd": ["true"], "cwd": "/",
               "env": {}, "submitted_ns": int((now - age) * 1e9)})
    with q.state_lock():
        got = q.expire(now=now, boot=now - 600)                           # booted 10 min ago
    assert {r["id"]: r["error"] for r in got} == {
        "stale": "expired: submitted before the machine booted"}
    q.put({**q.get("stale"), "state": "queued"})
    with q.state_lock():
        [r] = q.expire(now=now, boot=now - 86400)
    assert r["id"] == "stale" and r["error"].startswith("expired: queued for 13h00m, over 12 h")
    assert q.get("fresh")["state"] == "queued"

    q.put({**q.get("stale"), "state": "queued", "error": None})
    nxt = submit(q, ["true"], name="now")                                 # a worker starts and drops it
    assert queue.wait(q, nxt) == 0
    assert q.get("stale")["state"] == "expired"
    assert queue.wait(q, "stale") == queue.EXIT_CANCELLED
    capsys.readouterr()
    assert queue.main(["status"]) == 0
    out = capsys.readouterr().out
    assert "expired: 1 job(s)" in out and "stale" in out
    assert queue.snapshot(q)["expired"] == ["stale"]


@pytest.mark.parametrize("name", ["DB_PASS", "PGPASSWORD", "MYSQL_PASSWD", "GH_PAT", "HF_AUTH", "SERVICE_APIKEY",
                                  "OPENAI_API_KEY", "AWS_CREDENTIALS", "SESSION_COOKIE", "SSH_AUTH_SOCK"])
def test_more_secret_names_are_refused(name):
    assert queue.secret_name(name)
    with pytest.raises(queue.SecretEnv):
        queue.job_env({}, {name: "x"})


@pytest.mark.parametrize("name", ["PATH", "PYTHONPATH", "LD_LIBRARY_PATH", "XDG_RUNTIME_DIR", "SLIDEV_RENDER_LOCK",
                                  "NODE_OPTIONS", "PNPM_HOME", "MAMBA_ROOT_PREFIX", "GIT_AUTHOR_NAME"])
def test_ordinary_names_are_not_secrets(name):
    assert not queue.secret_name(name)


def test_flock_holders_match_device_and_inode(tmp_path):
    lock = tmp_path / "l"
    lock.touch()
    st = lock.stat()
    dev = f"{os.major(st.st_dev):02x}:{os.minor(st.st_dev):02x}"
    other = f"{os.major(st.st_dev) + 1:02x}:{os.minor(st.st_dev):02x}"
    text = (f"1: FLOCK  ADVISORY  WRITE 111 {dev}:{st.st_ino} 0 EOF\n"
            f"2: FLOCK  ADVISORY  WRITE 222 {other}:{st.st_ino} 0 EOF\n"     # same inode, another filesystem
            f"3: FLOCK  ADVISORY  WRITE 333 {dev}:{st.st_ino + 1} 0 EOF\n")
    assert queue.flock_holders(lock, text) == {111}
    with open(lock) as f:                                                  # and against the real /proc/locks
        fcntl.flock(f, fcntl.LOCK_EX)
        assert os.getpid() in queue.flock_holders(lock)


def test_a_ticket_whose_pid_was_reused_is_dropped(q):
    q.tickets_dir.mkdir(parents=True)
    me = os.getpid()
    started = queue.proc_started_at(me)
    if started is None:
        pytest.skip("no /proc start times here")
    live = q.tickets_dir / f"2-{time.time_ns():020d}-{me}.json"
    live.write_text("{}")
    # written an hour before this process started: its writer is gone, the pid is another's now
    reused = q.tickets_dir / f"2-{int((started - 3600) * 1e9):020d}-{me}.json"
    reused.write_text("{}")
    # a record that names its writer's start time, which is not this process's
    wrong = q.tickets_dir / f"3-{time.time_ns():020d}-{me}.json"
    wrong.write_text(json.dumps({"pid_start": "1"}))
    # an older worker's ticket, named for its job's submit, before the worker started: kept
    older_worker = q.tickets_dir / f"1-{int((started - 3600) * 1e9):020d}-{me}.json"
    older_worker.write_text(json.dumps({"queue_job": "j"}))
    assert [t["ticket"] for t in q.tickets()] == [older_worker.name, live.name]
    assert not reused.exists() and not wrong.exists()


def test_cancel_kills_a_job_that_ignores_sigterm(q, monkeypatch):
    monkeypatch.setenv("SLIDEV_RENDER_QUEUE_KILL_AFTER", "0.5")
    jid = submit(q, ["sh", "-c", "trap '' TERM; sleep 30"])
    until(lambda: q.get(jid).get("child_pid"))
    assert queue.main(["cancel", jid]) == 0
    assert queue.wait(q, jid, timeout=10) == 128 + signal.SIGKILL
    assert q.get(jid)["state"] == "cancelled"
    assert "SIGKILL" in (q.root / "worker.log").read_text()


def test_run_interrupted_returns_only_when_the_slot_is_free(q, monkeypatch, tmp_path):
    monkeypatch.setenv("SLIDEV_RENDER_QUEUE_KILL_AFTER", "0.5")
    env = {**os.environ, "PYTHONPATH": SRC}
    p = subprocess.Popen([sys.executable, "-m", "slidev_videos.queue", "run", "--",
                          "sh", "-c", "trap '' TERM; sleep 30"], env=env,
                         stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    rec = until(lambda: next((j for j in q.all_jobs() if j.get("child_pid")), None))
    p.send_signal(signal.SIGINT)
    _, err = p.communicate(timeout=30)
    assert p.returncode == 128 + signal.SIGINT, err
    assert q.get(rec["id"])["state"] == "cancelled"
    assert subprocess.run(["flock", "-n", str(q.lock), "true"]).returncode == 0    # free on return
