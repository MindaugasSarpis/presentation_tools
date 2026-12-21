# Handing renders to the queue: `pnpm talk render` and `visuals`

`slidev-videos queue` (README, "Render queue") runs jobs under the same
flock, `/tmp/slidev-stage-shots.lock`, and keeps the records the talk CLI
already reads (`<lock>.who`, the tickets in `<lock>.q/`). Two callers still
take the flock themselves. The edits below hand their runs to the queue.
Each falls back to today's flock when `slidev-videos` has no `queue` verb
(a CLI older than this branch), so the edits can land before or after a
toolkit release.

Both rest on one rule: the process that calls `queue run` must not carry
`SLIDEV_STAGE_SHOTS_LOCKED`. With it set, `queue run` takes itself to be
inside the slot already and runs the command directly. The worker sets the
variable for the job, so the tools inside the job (the stage bins,
`visuals` re-run, `pnpm talk`) do not wait for the lock again.

## outreach_talks: `scripts/talk.py`, the local render backend

Today `render_plan()` returns `{"lock": RENDER_LOCK, "env": {TALK_RENDER_SLOT,
SLIDEV_STAGE_SHOTS_LOCKED}}` for the local backend, and `render_run()` wraps
the command in `RenderLock`. With the queue, the plan becomes a `queue run`
argv with no lock; the priority, name and `--wait-max` are the ones
`RenderLock` uses today.

1. Next to `cluster_gpus()`, a probe:

   ```python
   def queue_cli(env: dict) -> str | None:
       """`slidev-videos` with a `queue` verb on the tools' PATH, or None (then the flock, as before).
       RENDER_QUEUE=0 turns it off."""
       if truthy(cfg()["RENDER_QUEUE"]) is False:
           return None
       exe = which("slidev-videos", env)
       if not exe:
           return None
       r = run([exe, "queue", "status", "--json"], env=env, capture=True, timeout=20, quiet=True)
       return exe if r.returncode == 0 else None
   ```

2. `CONFIG_KEYS` gains `"RENDER_QUEUE"`, and the config's `pick` list gains
   `pick("RENDER_QUEUE", "auto")` after `RENDER_LOCK`.

3. In `render_plan()`, the `if backend == "local":` branch:

   ```python
   if backend == "local":
       lock = str(cfg()["RENDER_LOCK"])
       q = queue_cli(env)
       if q:
           verb = RUN.get("verb") or "render"
           pr = RUN.get("priority")
           prio = int(pr) if pr is not None else PRIORITY.get(verb, PRIORITY_REST)
           name = " ".join(x for x in (verb, LOG.ctx[1] if LOG.ctx else None) if x)
           wait = ["--wait-max", f"{RUN['wait_max']:g}"] if RUN.get("wait_max") is not None else []
           argv = [q, "queue", "run", "--name", name, "--priority", str(prio), *wait,
                   "--env", "TALK_RENDER_SLOT=local", "--", *cmd]
           # no SLIDEV_STAGE_SHOTS_LOCKED here: the worker sets it for the job
           return {"backend": "local", "argv": argv, "lock": None, "queue": True, "gpu": None,
                   "env": {"SLIDEV_RENDER_LOCK": lock}}
       return {"backend": "local", "argv": cmd, "lock": lock, "gpu": None,
               "env": {"TALK_RENDER_SLOT": "local", "SLIDEV_STAGE_SHOTS_LOCKED": lock}}
   ```

   The job runs in `render_run`'s `cwd` (the queue takes the caller's
   directory) with the allowlisted part of `render_run`'s `env` (the GL
   settings are `SLIDEV_STAGE_*`, so they pass; a variable outside the
   list needs `--env-from-shell K` in `argv`), and its output comes back through
   `run(..., log=True)` as before: `queue run` streams the job's log to its
   stdout.

4. In `render_run()`, after the run, `--wait-max` keeps its exit and its
   message:

   ```python
   r = run(plan["argv"], cwd=cwd, env=env, log=True)
   if plan.get("queue") and r.returncode == WAIT_EXIT and "did not start within --wait-max" in (r.stdout or ""):
       raise RenderWaitTimeout(f"the render queue did not start the job within --wait-max {RUN['wait_max']:g} s",
                               lock=env.get("SLIDEV_RENDER_LOCK"), waited=RUN["wait_max"])
   return r, plan
   ```

5. In `run_stage_bin()`, report the queue: `("backend", "lock", "gpu")`
   becomes `("backend", "lock", "queue", "gpu")`.

Unchanged: `RenderLock` stays for `talk sessions` and for a CLI without
the queue; its `holder()` and `tickets()` read the worker's records as they
read its own. A Ctrl-C reaches `queue run` with the rest of the process
group, and `queue run` cancels the job, as the flock's command would have
stopped.

## presentation_tools: `packages/visuals/bin/visuals.mjs`, `underLock()`

(On the branches that carry `packages/visuals`, e.g. `feat/ve-petpix`.)
Today `underLock()` re-runs the process as
`flock <LOCK> node visuals.mjs …` with `SLIDEV_STAGE_SHOTS_LOCKED` set.
With the queue it re-runs it as a queue job:

```js
// `slidev-videos queue` on PATH (a CLI with the queue verb), or null: the bare flock, as before.
function queueCli() {
  if (process.env.VISUALS_NO_QUEUE) return null;
  return spawnSync('slidev-videos', ['queue', 'status', '--json'], { stdio: 'ignore' }).status === 0 ? 'slidev-videos' : null;
}
function underLock() {
  if (process.env.SLIDEV_STAGE_SHOTS_LOCKED === LOCK || lockHeldByAncestor(LOCK)) { process.env.SLIDEV_STAGE_SHOTS_LOCKED = LOCK; return; }
  const q = queueCli();
  if (q) {
    // the job re-runs this command; the worker sets SLIDEV_STAGE_SHOTS_LOCKED for it, so the
    // first line above lets it through. Its output (stdout and stderr together) streams here.
    const name = `visuals ${process.argv.slice(2).filter((a) => !a.startsWith('-')).slice(0, 2).join(' ')}`;
    const r = spawnSync(q, ['queue', 'run', '--name', name, '--', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  if (!onPath('flock')) { process.stderr.write('visuals: note: no flock(1) on PATH; running without the shared render slot\n'); return; }
  if (spawnSync('flock', ['-n', LOCK, 'true']).status !== 0) process.stderr.write(`visuals: waiting for ${LOCK} (another render holds it)\n`);
  const r = spawnSync('flock', [LOCK, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, SLIDEV_STAGE_SHOTS_LOCKED: LOCK } });
  process.exit(r.status ?? 1);
}
```

The job's name is `visuals bake <id>`, `visuals check <id>` …, so `queue
status` gives each its own ETA; its priority is 3 (the rest). The job's
stdin is `/dev/null`: a locked verb (`bake`, `check`) that read stdin
would get end-of-file. A long bake can also be started without blocking the session:
`slidev-videos queue submit --name "visuals bake X" -- node packages/visuals/bin/visuals.mjs bake X`,
then `slidev-videos queue wait ID`.

## The stage bins

`slidev-stage-shots`, `-record` and `-safe` take the flock through a helper
(`holdLock` in `packages/stage/bin/shots.mjs`) and need no edit: started
inside a queue job they see `SLIDEV_STAGE_SHOTS_LOCKED` and go ahead. To
queue one by hand: `slidev-videos queue run -- pnpm stage:venue`.
